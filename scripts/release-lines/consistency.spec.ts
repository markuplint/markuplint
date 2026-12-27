/**
 * Fails when a configuration that names a branch disagrees with `RELEASE_LINES`, so that a
 * rotation of the lines (the `major-rotation` skill) cannot leave one behind. Each check holds on
 * every line's tree: a file that only one line has is not read here.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { readEntries, readList, readTriggers } from '../../packages/@markuplint/test-tools/src/workflow-reader.ts';

import { RELEASE_LINES, linesWithRole } from './lines.ts';

const root = path.resolve(import.meta.dirname, '../..');

function read(file: string): string {
	return readFileSync(path.join(root, file), 'utf8');
}

const sorted = (values: Iterable<string>) => [...new Set(values)].toSorted();

const allBranches = sorted(RELEASE_LINES.map(line => line.branch));

/** The branch names that the triggers of a workflow have under `branches:` and `branches-ignore:`. */
function workflowBranches(source: string): readonly string[] {
	return (
		[...readTriggers(source)]
			// Its value is a list of times, and it has no branches
			.filter(([event]) => event !== 'schedule')
			.flatMap(([, trigger]) => {
				const entries = readEntries(trigger);
				return ['branches', 'branches-ignore'].flatMap(name => {
					const branches = entries.get(name);
					return branches ? readList(branches) : [];
				});
			})
	);
}

function unquote(value: string): string {
	return value.trim().replaceAll(/^['"]|['"]$/g, '');
}

describe('workflowBranches', () => {
	test('reads the block and the flow form', () => {
		const source = [
			'on:',
			'  pull_request:',
			'    branches:',
			'      - dev',
			"      - 'v4' # comment",
			'  push:',
			'    branches: [dev, "v6"]',
			'jobs: {}',
		].join('\n');
		expect(workflowBranches(source)).toStrictEqual(['dev', 'v4', 'dev', 'v6']);
	});

	test('reads a list with a comment in it, a list at the indentation of its key, and no branch of a schedule', () => {
		const source = [
			'on:',
			'  push:',
			'    branches:',
			'      # why',
			'      - dev',
			'  pull_request:',
			'    branches-ignore:',
			'    - v4',
			'  schedule:',
			"    - cron: '0 0 * * *'",
			'jobs: {}',
		].join('\n');
		expect(workflowBranches(source)).toStrictEqual(['dev', 'v4']);
	});
});

describe('the configurations follow RELEASE_LINES', () => {
	test('Renovate targets every line', () => {
		const config = JSON.parse(read('.github/renovate.json')) as { baseBranchPatterns: string[] };
		expect(sorted(config.baseBranchPatterns)).toStrictEqual(allBranches);
	});

	test('Renovate disables regular updates on the lts and experimental lines', () => {
		const config = JSON.parse(read('.github/renovate.json')) as {
			packageRules: { matchBaseBranches?: string[]; enabled?: boolean }[];
		};
		const disabled = config.packageRules
			.filter(rule => rule.enabled === false && rule.matchBaseBranches)
			.flatMap(rule => rule.matchBaseBranches ?? []);
		expect(sorted(disabled)).toStrictEqual(
			sorted([...linesWithRole('lts'), ...linesWithRole('experimental')].map(line => line.branch)),
		);
	});

	test('Renovate leaves to the stable line each crate that it has', () => {
		const config = JSON.parse(read('.github/renovate.json')) as {
			packageRules: { matchFileNames?: string[] }[];
		};
		const left = config.packageRules
			.flatMap(rule => rule.matchFileNames ?? [])
			.flatMap(pattern => /^!crates\/([^/]+)\/\*\*$/.exec(pattern)?.[1] ?? []);
		const crates = readdirSync(path.join(root, 'crates')).filter(name => name.startsWith('markuplint-'));
		// The tree of the next major has crates of its own, which are not in the list
		const isNextMajor = existsSync(path.join(root, 'packages/@markuplint/core/package.json'));
		expect(sorted(left)).toStrictEqual(sorted(crates.filter(name => !isNextMajor || left.includes(name))));
	});

	test('the PR labeler gives each line its major as a label', () => {
		const labels = new Map(
			[...read('.github/labeler.yml').matchAll(/^(v\d+):\n +- base-branch: \[([^\]]*)\]/gm)].map(
				([, label = '', branches = '']) => [label, sorted(branches.split(',').map(unquote))],
			),
		);
		expect(Object.fromEntries(labels)).toStrictEqual(
			Object.fromEntries(RELEASE_LINES.map(line => [`v${line.major}`, [line.branch]])),
		);
	});

	test('the commit guard covers the stable and experimental branches', () => {
		const guarded = [...read('.husky/pre-commit').matchAll(/"\$branch_name"\s*=\s*"([^"]+)"/g)].map(
			([, branch = '']) => branch,
		);
		const expected = [...linesWithRole('stable'), ...linesWithRole('experimental')].map(line => line.branch);
		expect(sorted(guarded)).toStrictEqual(sorted(expected));
	});

	test.each(readdirSync(path.join(root, '.github/workflows')).filter(file => /\.ya?ml$/.test(file)))(
		'%s triggers on line branches only',
		file => {
			const branches = workflowBranches(read(`.github/workflows/${file}`));
			expect(branches.filter(branch => !allBranches.includes(branch))).toStrictEqual([]);
		},
	);

	test.each([
		'SECURITY.md',
		'website/community/support-policy.mdx',
		'website/i18n/ja/docusaurus-plugin-content-docs-community/current/support-policy.mdx',
	])('the version table of %s lists each line with its status', file => {
		const status = { experimental: 'Experimental', stable: 'Stable', lts: 'LTS' } as const;
		const rows = [...read(file).matchAll(/^\| *v(\d+) *\| *(Experimental|Stable|LTS) *\|/gm)].map(
			([, major = '', label = '']) => `v${major} ${label}`,
		);
		expect(rows.toSorted()).toStrictEqual(
			RELEASE_LINES.map(line => `v${line.major} ${status[line.role]}`).toSorted(),
		);
	});

	test('the Branch Topology table of CLAUDE.md lists each line with its role', () => {
		const rows = [...read('CLAUDE.md').matchAll(/^\|\s*`([^`]+)`\s*\|\s*v(\d+)\s*\|\s*`([a-z]+)`/gm)].map(
			([, branch = '', major = '', role = '']) => ({ major: Number(major), role, branch }),
		);
		expect(rows.toSorted((a, b) => a.major - b.major)).toStrictEqual(
			RELEASE_LINES.map(({ major, role, branch }) => ({ major, role, branch })).toSorted(
				(a, b) => a.major - b.major,
			),
		);
	});
});
