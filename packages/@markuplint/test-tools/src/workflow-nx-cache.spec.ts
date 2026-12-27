import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { readEntries, readItems, readJobs, readTopLevel, readValue } from './workflow-reader.js';

/**
 * Guards that a workflow which saves or restores the Nx cache tells Nx to
 * keep it where the step looks.
 *
 * Nx 24 keeps its cache in a directory of the user's home unless
 * `NX_CACHE_DIRECTORY` (or `cacheDirectory` of `nx.json`) says otherwise, and
 * uses only the entries recorded in its database, whose file is named after
 * the machine unless `NX_DB_NAME` names it (`<name>-<schema>.db` in
 * `.nx/workspace-data`). A workflow that caches `.nx/cache` without both, or
 * without the database file, saves nothing or restores entries Nx does not
 * use, and the run still passes: it only builds every package again. The same
 * holds when the restore and the save of a key list different paths, as
 * `actions/cache` versions an entry by its paths. `NX_MAX_CACHE_SIZE` bounds
 * what each run saves and restores, as nothing else prunes the entry now.
 * `nx.json` keeps the default on purpose, so that the worktrees of a machine
 * share one cache; the setting is the workflow's, at its top level, and a job
 * or step does not override it.
 *
 * The check reads the top-level `env:`, every line elsewhere that sets a
 * variable named `NX_*`, and the `path` and `key` of every step whose paths
 * name something under `.nx` (a `./` prefix, a trailing `/` and quotes
 * removed).
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const workflowsDir = path.join(rootDir, '.github/workflows');

const SETTINGS = ['NX_CACHE_DIRECTORY', 'NX_DB_NAME', 'NX_MAX_CACHE_SIZE'] as const;

interface NxCacheStep {
	readonly line: number;
	readonly key: string | undefined;
	readonly paths: readonly string[];
}

interface NxCacheUse {
	/** The top-level `env:` entries, by name. */
	readonly env: ReadonlyMap<string, string>;
	/** The lines of an `NX_*` entry outside the top-level `env:`. */
	readonly overrides: readonly number[];
	/** The steps whose paths name something under `.nx`. */
	readonly steps: readonly NxCacheStep[];
}

/** A YAML scalar without its quotes and trailing comment. */
function scalar(text: string): string {
	const value = text.replace(/\s+#.*$/, '').trim();
	return /^(['"]).*\1$/.test(value) ? value.slice(1, -1) : value;
}

/** A path of `actions/cache` in one spelling: no `./`, no trailing `/`. */
function normalized(item: string): string {
	return scalar(item).replace(/^\.\//, '').replace(/\/$/, '');
}

function nxCacheUseOf(source: string): NxCacheUse {
	const lines = source.split(/\r?\n/);
	const topLevelEnv = readTopLevel(source).get('env');
	const settings = [...(topLevelEnv ? readEntries(topLevelEnv) : [])];
	const env = new Map(settings.map(([name, entry]) => [name, readValue(entry)]));
	const topLevel = new Set(settings.map(([, { line }]) => line));
	const overrides: number[] = [];
	for (const [index, line] of lines.entries()) {
		if (!topLevel.has(index + 1) && /^\s+NX_[A-Z0-9_]*:/.test(line)) {
			overrides.push(index + 1);
		}
	}
	const steps: NxCacheStep[] = [];
	for (const job of readJobs(source).values()) {
		const own = readEntries(job).get('steps');
		for (const step of own ? readItems(own) : []) {
			const inputs = readEntries(step).get('with');
			const entries = inputs && readEntries(inputs);
			const paths = entries?.get('path');
			if (!paths) {
				continue;
			}
			const listed = /^[|>]/.test(paths.value)
				? paths.lines.map(item => item.trim()).filter(item => item !== '')
				: [readValue(paths)];
			const names = listed.map(item => normalized(item));
			if (!names.some(item => item === '.nx' || item.startsWith('.nx/'))) {
				continue;
			}
			const key = entries?.get('key');
			steps.push({ line: paths.line, key: key && readValue(key), paths: names });
		}
	}
	return { env, overrides, steps };
}

/** The problems of one workflow, as text. */
function problemsOf({ env, overrides, steps }: NxCacheUse): string[] {
	if (steps.length === 0) {
		return [];
	}
	const problems: string[] = [];
	for (const name of SETTINGS) {
		if (!env.has(name)) {
			problems.push(`caches Nx without \`${name}\` in the top-level env`);
		}
	}
	if (env.has('NX_CACHE_DIRECTORY') && env.get('NX_CACHE_DIRECTORY') !== '.nx/cache') {
		problems.push('`NX_CACHE_DIRECTORY` is not .nx/cache');
	}
	for (const line of overrides) {
		problems.push(`${line}: sets an NX_* variable outside the top-level env`);
	}
	const dbName = env.get('NX_DB_NAME');
	for (const step of steps) {
		if (!step.paths.includes('.nx/cache')) {
			problems.push(`${step.line}: caches under .nx without .nx/cache`);
		}
		if (dbName !== undefined && !step.paths.includes(`.nx/workspace-data/${dbName}-*.db`)) {
			problems.push(`${step.line}: caches Nx without .nx/workspace-data/${dbName}-*.db`);
		}
	}
	const byKey = Map.groupBy(steps, step => step.key ?? '');
	for (const [key, same] of byKey) {
		const lists = new Set(same.map(step => [...step.paths].toSorted().join('\n')));
		if (lists.size > 1) {
			problems.push(`${same.map(step => step.line).join(', ')}: the steps of key ${key} list different paths`);
		}
	}
	return problems;
}

const workflows = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));
const read = (file: string) => readFileSync(path.join(workflowsDir, file), 'utf8');

const SETTINGS_ENV = ['env:', '    NX_CACHE_DIRECTORY: .nx/cache', '    NX_DB_NAME: ci', '    NX_MAX_CACHE_SIZE: 1GB'];

/** A workflow of one job whose steps are given as their `with:` lines. */
function workflow(env: readonly string[], ...steps: (readonly string[])[]): string {
	return [
		'on: push',
		...env,
		'jobs:',
		'    build:',
		'        steps:',
		...steps.flatMap(withLines => [
			'            - uses: actions/cache@v1',
			'              with:',
			...withLines.map(line => `                  ${line}`),
		]),
	].join('\n');
}

const BOTH = ['path: |', '    .nx/cache', '    .nx/workspace-data/ci-*.db', 'key: nx'];

describe('the check of a workflow that caches Nx', () => {
	test.each<[string, string, string[]]>([
		['every setting and both paths', workflow(SETTINGS_ENV, BOTH, BOTH), []],
		['no Nx cache at all', workflow([], ['path: node_modules', 'key: deps']), []],
		[
			'quoted values with trailing comments, a `|-` block and a `./` path',
			workflow(
				[
					'env:',
					"    NX_CACHE_DIRECTORY: '.nx/cache' # where the steps look",
					'    NX_DB_NAME: "ci"',
					'# a comment at the margin',
					'    NX_MAX_CACHE_SIZE: 1GB',
				],
				['path: |-', '    ./.nx/cache/', "    '.nx/workspace-data/ci-*.db'", 'key: nx'],
			),
			[],
		],
		[
			'no setting',
			workflow([], BOTH),
			[
				'caches Nx without `NX_CACHE_DIRECTORY` in the top-level env',
				'caches Nx without `NX_DB_NAME` in the top-level env',
				'caches Nx without `NX_MAX_CACHE_SIZE` in the top-level env',
			],
		],
		[
			'another cache directory',
			workflow(
				['env:', '    NX_CACHE_DIRECTORY: tmp/nx', '    NX_DB_NAME: ci', '    NX_MAX_CACHE_SIZE: 1GB'],
				BOTH,
			),
			['`NX_CACHE_DIRECTORY` is not .nx/cache'],
		],
		[
			'a single-line path without the database',
			workflow(SETTINGS_ENV, ['path: .nx/cache', 'key: nx']),
			['11: caches Nx without .nx/workspace-data/ci-*.db'],
		],
		[
			'a `>` block with the database alone',
			workflow(SETTINGS_ENV, ['path: >', '    .nx/workspace-data/ci-*.db', 'key: nx']),
			['11: caches under .nx without .nx/cache'],
		],
		[
			'a restore and a save of one key with different paths',
			workflow(SETTINGS_ENV, BOTH, [
				'path: |',
				'    .nx/cache',
				'    .nx/workspace-data/ci-*.db',
				'    .nx/x',
				'key: nx',
			]),
			['11, 17: the steps of key nx list different paths'],
		],
		[
			'a key before its path, and a line of the paths that starts with `#`',
			workflow(
				SETTINGS_ENV,
				['key: nx', ...BOTH.slice(0, 3), '    # a'],
				['key: nx', ...BOTH.slice(0, 3), '    # b'],
			),
			['12, 19: the steps of key nx list different paths'],
		],
		[
			'a job that overrides a setting',
			workflow(SETTINGS_ENV, BOTH).replace(
				'    build:\n',
				'    build:\n        env:\n            NX_DB_NAME: other\n',
			),
			['9: sets an NX_* variable outside the top-level env'],
		],
	])('%s', (_, source, problems) => {
		expect(problemsOf(nxCacheUseOf(source))).toStrictEqual(problems);
	});
});

describe('workflows that cache Nx tell Nx where the cache is', () => {
	test('the workflows that cache Nx, and their steps, are the ones there are', () => {
		const counts = Object.fromEntries(
			workflows
				.map(file => [file, nxCacheUseOf(read(file)).steps.length] as const)
				.filter(([, count]) => count > 0),
		);
		expect(counts).toStrictEqual({ 'nightly.yml': 2, 'test.yml': 4 });
	});

	test.each(workflows)('%s sets what Nx needs to use the cache its steps keep', file => {
		expect(problemsOf(nxCacheUseOf(read(file)))).toStrictEqual([]);
	});
});
