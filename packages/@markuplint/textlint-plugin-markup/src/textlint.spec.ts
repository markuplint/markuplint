import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { createLinter, loadTextlintrc } from 'textlint';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { DICTIONARY, createProject } from '../test/project.js';

/**
 * The plugin as a project uses it: named in the configuration of textlint, loaded by textlint (from the build output of
 * this package), and run by the command and by the Node.js API.
 */

/** The command of textlint is one of Node.js. Bun and Deno run its API below. */
const isNode = !('bun' in process.versions) && !('deno' in process.versions);

const textlintDirectory = path.dirname(createRequire(import.meta.url).resolve('textlint/package.json'));
const command = path.join(textlintDirectory, 'bin/textlint.js');

const plugins = { '@markuplint/markup': { partialTextRules: ['prh'] } };

const files = {
	'.markuplintrc.json': JSON.stringify({
		parser: { '\\.html$': '@markuplint/html-parser', '\\.[jt]sx$': '@markuplint/jsx-parser' },
	}),
	'prh.yml': DICTIONARY,
	// `prh` can fix
	'fixable.json': JSON.stringify({ plugins, rules: { prh: { rulePaths: ['./prh.yml'] } } }),
	// No rule can fix
	'unfixable.json': JSON.stringify({ plugins, rules: { 'sentence-length': { max: 100 } } }),
	'wrong.tsx': 'export const a = <p>{name}さん、ウ<span>エブ</span>。</p>;\n',
	'right.html': '\uFEFF<!doctype html>\r\n<p>ウェブ。</p>\r\n',
	// A plugin that textlint has reads it
	'other.txt': 'ウエブ。\n',
};

let project: string;

beforeEach(async () => {
	project = await createProject(files);
});

afterEach(async () => {
	await rm(project, { recursive: true, force: true });
});

function textlint(...args: readonly string[]) {
	return execa(process.execPath, [command, ...args], { cwd: project, reject: false });
}

async function linterOf(config: string, options: { readonly node_modulesDir?: string } = {}) {
	const descriptor = await loadTextlintrc({ configFilePath: path.join(project, config), ...options });
	return createLinter({ descriptor, cwd: project });
}

/** The files whose bytes are not those that were written. */
async function changedFiles() {
	const names = Object.keys(files) as (keyof typeof files)[];
	const contents = await Promise.all(names.map(name => readFile(path.join(project, name))));
	return names.filter((name, i) => !contents[i]?.equals(Buffer.from(files[name])));
}

describe.runIf(isNode)('the command', () => {
	test('loads the plugin by its name, and reports the position in the source', async () => {
		const { stdout, exitCode } = await textlint('--config', 'fixable.json', '--format', 'json', 'wrong.tsx');
		expect(JSON.parse(stdout)).toStrictEqual([
			{
				filePath: path.join(project, 'wrong.tsx'),
				messages: [
					expect.objectContaining({
						ruleId: 'prh',
						message: 'ウエブ => ウェブ',
						severity: 2,
						line: 1,
						column: files['wrong.tsx'].indexOf('ウ') + 1,
					}),
				],
			},
		]);
		expect(exitCode).toBe(1);
	});

	test('fixes a file that another plugin reads', async () => {
		const { exitCode } = await textlint('--config', 'fixable.json', '--fix', 'other.txt');
		expect(exitCode).toBe(0);
		expect(await changedFiles()).toStrictEqual(['other.txt']);
	});

	test('fixes no file that the plugin reads, and the others of the run, when a rule can fix', async () => {
		const names = ['other.txt', 'wrong.tsx', 'right.html'];
		const { stderr, exitCode } = await textlint('--config', 'fixable.json', '--fix', ...names);
		expect(stderr).toBe('');
		expect(exitCode).not.toBe(0);
		expect(await changedFiles()).toStrictEqual(['other.txt']);
	});

	test('leaves a file as it is, when no rule can fix', async () => {
		await writeFile(path.join(project, 'only.html'), '<p>ウエブ。</p>');
		const { exitCode } = await textlint('--config', 'unfixable.json', '--fix', 'only.html');
		expect(exitCode).toBe(0);
		expect(await readFile(path.join(project, 'only.html'), 'utf8')).toBe('<p>ウエブ。</p>');
		expect(await changedFiles()).toStrictEqual([]);
	});

	test('tells what is left to do in a file that it does not fix', async () => {
		const { stdout } = await textlint('--config', 'fixable.json', '--fix', '--format', 'json', 'wrong.tsx');
		expect(JSON.parse(stdout)).toMatchObject([
			{
				output: files['wrong.tsx'],
				applyingMessages: [],
				remainingMessages: [{ ruleId: 'prh', line: 1, column: files['wrong.tsx'].indexOf('ウ') + 1 }],
			},
		]);
	});

	test('prints nothing when it has fixed nothing, and exits with 1 for what is left', async () => {
		const { stdout, stderr, exitCode } = await textlint('--config', 'fixable.json', '--fix', 'wrong.tsx');
		expect([stdout, stderr, exitCode]).toStrictEqual(['', '', 1]);
	});

	test.each([
		['a.vue', '<template>\n<p>ウ<span>エブ</span>。</p>\n</template>\n', 2],
		['a.svelte', '<p>ウ<span>エブ</span>。</p>\n', 1],
		['a.astro', '<p>ウ<span>エブ</span>。</p>\n', 1],
	])('reads the component %s, and --fix leaves it as it is', async (name, content, line) => {
		// A directory with its own configuration of markuplint
		await mkdir(path.join(project, 'component'));
		await writeFile(
			path.join(project, 'component', '.markuplintrc.json'),
			JSON.stringify({
				parser: {
					'\\.vue$': '@markuplint/vue-parser',
					'\\.svelte$': '@markuplint/svelte-parser',
					'\\.astro$': '@markuplint/astro-parser',
				},
			}),
		);
		const file = path.join(project, 'component', name);
		await writeFile(file, content);

		const { stdout, exitCode } = await textlint('--config', 'fixable.json', '--format', 'json', file);
		expect(JSON.parse(stdout)).toMatchObject([{ messages: [{ ruleId: 'prh', line, column: 4 }] }]);
		expect(exitCode).toBe(1);

		await textlint('--config', 'fixable.json', '--fix', file);
		expect(await readFile(file, 'utf8')).toBe(content);
	});

	test('fixes no file of a run that has one with an error of syntax', async () => {
		await writeFile(path.join(project, 'broken.tsx'), 'const a = <p>一</div>;');
		const { stderr, exitCode } = await textlint('--config', 'fixable.json', '--fix', 'other.txt', 'broken.tsx');
		expect(stderr).toContain('The markup cannot be read');
		expect(exitCode).not.toBe(0);
		expect(await changedFiles()).toStrictEqual([]);
	});

	test.each([
		['fixable.json', 'wrong.tsx', 1],
		['unfixable.json', 'wrong.tsx', 0],
		['fixable.json', 'right.html', 0],
	] as const)('gives the text from stdin as it is, with %s for %s', async (config, name, code) => {
		const options = ['--config', config, '--fix', '--format', 'fixed-result', '--stdin', '--stdin-filename', name];
		const { stdout, exitCode } = await execa(process.execPath, [command, ...options], {
			cwd: project,
			reject: false,
			input: files[name],
			encoding: 'buffer',
			stripFinalNewline: false,
		});
		// textlint reads stdin without the byte order mark, whatever the file is
		expect(Buffer.from(stdout).toString()).toBe(files[name].replace(/^\uFEFF/, ''));
		expect(exitCode).toBe(code);
		expect(await changedFiles()).toStrictEqual([]);
	});
});

describe('the Node.js API', () => {
	test('loads the plugin by its name, and reports the position in the source', async () => {
		const linter = await linterOf('fixable.json');
		const results = await linter.lintFiles([path.join(project, 'wrong.tsx')]);
		expect(
			results.flatMap(({ messages }) => messages.map(({ ruleId, line, column }) => [ruleId, line, column])),
		).toStrictEqual([['prh', 1, files['wrong.tsx'].indexOf('ウ') + 1]]);
	});

	/**
	 * Node.js does not read the `exports` of a package that it is given the directory of. On Windows, the name of a
	 * package with a scope is a path for it too, as textlint puts a `\` in it.
	 */
	test('loads the plugin from the directory of the packages', async () => {
		const linter = await linterOf('fixable.json', { node_modulesDir: path.dirname(textlintDirectory) });
		const results = await linter.lintFiles([path.join(project, 'wrong.tsx')]);
		expect(results.flatMap(({ messages }) => messages.map(({ ruleId }) => ruleId))).toStrictEqual(['prh']);
	});

	test.each(['wrong.tsx', 'right.html'] as const)(
		'gives the source as the output for %s when a rule can fix',
		async name => {
			const linter = await linterOf('fixable.json');
			await expect(linter.fixFiles([path.join(project, name)])).resolves.toMatchObject([{ output: files[name] }]);
			await expect(linter.fixText(files[name], path.join(project, name))).resolves.toHaveProperty(
				'output',
				files[name],
			);
			expect(await changedFiles()).toStrictEqual([]);
		},
	);

	test.each(['wrong.tsx', 'right.html'] as const)(
		'gives the source as the output for %s when no rule can fix',
		async name => {
			const linter = await linterOf('unfixable.json');
			const file = path.join(project, name);
			expect(await linter.fixFiles([file])).toMatchObject([{ output: files[name], applyingMessages: [] }]);
			expect(await linter.fixText(files[name], file)).toMatchObject({
				output: files[name],
				applyingMessages: [],
			});
		},
	);
});
