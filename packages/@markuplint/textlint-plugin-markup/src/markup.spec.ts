import fs from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ParserError } from '@markuplint/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createProject } from '../test/project.js';
import { parseMarkup, resolveSettings } from './markup.js';

const JSX = { '\\.[jt]sx$': '@markuplint/jsx-parser' };

let project = '';

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	await rm(project, { recursive: true, force: true });
});

async function useConfig(config: unknown) {
	project = await createProject({ '.markuplintrc.json': JSON.stringify(config) });
}

async function read(source: string, name: string) {
	return parseMarkup(source, await resolveSettings(source, path.join(project, name)));
}

/** Each start tag, and the name of the element that it stands for. */
async function elementsOf(source: string, name: string) {
	const { nodeList } = await read(source, name);
	return nodeList.filter(node => node.is(node.ELEMENT_NODE)).map(({ raw, localName }) => [raw, localName]);
}

describe('the configuration of markuplint', () => {
	test('gives the parser and the pretenders', async () => {
		await useConfig({ parser: JSX, pretenders: [{ selector: 'Text', as: 'p' }] });
		expect(await elementsOf('const a = <Text>a</Text>;', 'a.tsx')).toStrictEqual([['<Text>', 'p']]);
	});

	test('gives the specifications', async () => {
		project = await createProject({
			'.markuplintrc.json': JSON.stringify({ specs: { '\\.html$': './spec.json' } }),
			'spec.json': JSON.stringify({ def: { '#contentModels': { '#phrasing': ['x-note'] } } }),
		});
		const { specs } = await read('<p>a</p>', 'a.html');
		expect(specs.def['#contentModels']['#phrasing']).toStrictEqual(expect.arrayContaining(['span', 'x-note']));
	});

	test('gives the options of the parser', async () => {
		const source = '---\na: b\n---\n<p>a</p>';
		await useConfig({ parserOptions: { ignoreFrontMatter: true } });
		const { nodeList } = await read(source, 'a.html');
		expect(nodeList.map(({ raw }) => raw)).toStrictEqual(['---\na: b\n---\n', '<p>', 'a']);
	});

	test('is read again for each file', async () => {
		await useConfig({ parser: JSX });
		expect(await elementsOf('const a = <Text>a</Text>;', 'a.tsx')).toStrictEqual([['<Text>', 'Text']]);
		await writeFile(
			path.join(project, '.markuplintrc.json'),
			JSON.stringify({ parser: JSX, pretenders: [{ selector: 'Text', as: 'p' }] }),
		);
		expect(await elementsOf('const a = <Text>a</Text>;', 'a.tsx')).toStrictEqual([['<Text>', 'p']]);
	});

	const component = (element: string) => `export const T = ({ children }) => <${element}>{children}</${element}>;`;

	test.each([
		['is imported', { auto: true }],
		['is scanned', { scan: [{ files: './t.tsx' }] }],
	])('a component that %s is read again for each file', async (_, pretenders) => {
		const source = 'import { T } from "./t";\nconst a = <T>a</T>;';
		await useConfig({ parser: JSX, pretenders });
		await writeFile(path.join(project, 't.tsx'), component('button'));
		expect(await elementsOf(source, 'a.tsx')).toStrictEqual([['<T>', 'button']]);
		await writeFile(path.join(project, 't.tsx'), component('p'));
		expect(await elementsOf(source, 'a.tsx')).toStrictEqual([['<T>', 'p']]);
	});

	test.each([
		['is imported', { auto: true }],
		['is scanned', { scan: [{ files: './t.tsx' }] }],
	])('a component that %s: the project config is read once for the files that have it', async (_, pretenders) => {
		project = await createProject({
			'.markuplintrc.json': JSON.stringify({ parser: JSX, pretenders }),
			'tsconfig.json': '{}',
			't.tsx': component('p'),
		});
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10_000 });
		const source = 'import { T } from "./t";\nconst a = <T>a</T>;';
		const readFile = vi.spyOn(fs, 'readFileSync');
		for (const name of ['a.tsx', 'b.tsx', 'c.tsx']) {
			expect(await elementsOf(source, name)).toStrictEqual([['<T>', 'p']]);
		}
		expect(readFile.mock.calls.filter(([file]) => path.basename(String(file)) === 'tsconfig.json')).toHaveLength(1);
	});

	test('a name that several pretenders with a file have is resolved again for each file', async () => {
		const source = 'import { T } from "./index";\nconst a = <T>a</T>;';
		project = await createProject({
			'.markuplintrc.json': JSON.stringify({
				parser: JSX,
				pretenders: ['button', 'p'].map(as => ({ selector: 'T', as, filePath: `./${as}.tsx` })),
			}),
			'button.tsx': component('button'),
			'p.tsx': component('p'),
			'index.ts': 'export { T } from "./button";',
		});
		expect(await elementsOf(source, 'a.tsx')).toStrictEqual([['<T>', 'button']]);
		await writeFile(path.join(project, 'index.ts'), 'export { T } from "./p";');
		expect(await elementsOf(source, 'a.tsx')).toStrictEqual([['<T>', 'p']]);
	});

	test('HTML needs none', async () => {
		project = await createProject({});
		expect(await elementsOf('<p>a</p>', 'a.html')).toStrictEqual([['<p>', 'p']]);
	});

	test('no rule is set to a node, whatever the configuration has', async () => {
		await useConfig({
			rules: { 'required-attr': true },
			nodeRules: [{ selector: 'p', rules: { 'id-duplication': true } }],
		});
		const { nodeList } = await read('<p>a</p>', 'a.html');
		expect(nodeList.map(node => Object.keys(node.rules))).toStrictEqual([[], []]);
	});

	test.each([
		['a rule that does not exist', { rules: { 'no-such-rule': true } }],
		['a selector of a rule that is not one', { nodeRules: [{ selector: 'p[', rules: {} }] }],
		['a severity that is not one', { rules: { 'id-duplication': { severity: 'warn' } } }],
		['a file that markuplint does not check', { excludeFiles: ['./a.html'] }],
	])('%s is no reason not to read', async (_, config) => {
		await useConfig(config);
		expect(await elementsOf('<p>a</p>', 'a.html')).toStrictEqual([['<p>', 'p']]);
	});
});

describe('what cannot be read', () => {
	test('a file that the configuration has no parser for: the error says how to set it', async () => {
		await useConfig({});
		await expect(read('const a = <p>a</p>;', 'a.tsx')).rejects.toThrow(
			/no parser for a\.tsx.*"\\\\\.\[jt\]sx\$": "@markuplint\/jsx-parser"/,
		);
	});

	test.each([
		['a.jsx', '"\\\\.[jt]sx$": "@markuplint/jsx-parser"'],
		['a.vue', '"\\\\.vue$": "@markuplint/vue-parser"'],
		['a.svelte', '"\\\\.svelte$": "@markuplint/svelte-parser"'],
		['a.astro', '"\\\\.astro$": "@markuplint/astro-parser"'],
	])('%s: the error has the setting of the parser of its language', async (name, setting) => {
		await useConfig({});
		await expect(read('<p>a</p>', name)).rejects.toThrow(`{ "parser": { ${setting} } }`);
	});

	test.each([
		['cannot be loaded', '{', /\.markuplintrc\.json/],
		['extends one that does not exist', '{ "extends": "./nothing.json" }', /nothing\.json/],
	])('a file whose configuration %s', async (_, config, message) => {
		project = await createProject({ '.markuplintrc.json': config });
		await expect(read('<p>a</p>', 'a.html')).rejects.toThrow(message);
	});

	test('a pretender with an invalid selector: the error names the configuration', async () => {
		await useConfig({ parser: JSX, pretenders: [{ selector: 'Text[', as: 'p' }] });
		await expect(read('const a = <Text>a</Text>;', 'a.tsx')).rejects.toThrow(
			/^Invalid selector: "Text\[".* in .*\.markuplintrc\.json$/,
		);
	});

	test('a pretender with an invalid selector, in a file of pretenders', async () => {
		project = await createProject({
			'.markuplintrc.json': JSON.stringify({ parser: JSX, pretenders: { files: ['./pretenders.json'] } }),
			'pretenders.json': JSON.stringify({ version: '1', data: [{ selector: 'Text[', as: 'p' }] }),
		});
		await expect(read('const a = <Text>a</Text>;', 'a.tsx')).rejects.toThrow(/^Invalid selector: "Text\["/);
	});

	test.each([
		['LF', 'const a = (\n\t<p>a</div>\n);', '(2:8)'],
		['CRLF', 'const a = (\r\n\t<p>a</div>\r\n);', '(2:8)'],
		// It ends a line for textlint, though not for markuplint
		['CR', 'const a = (\r\t<p>a</div>\r);', '(2:8)'],
	])(
		'an error of syntax: the message has the position that textlint gives to it (%s)',
		async (_, source, position) => {
			await useConfig({ parser: JSX });
			const error = await read(source, 'a.tsx').catch((error: unknown) => error);
			expect(error).toMatchObject({
				message: expect.stringMatching(/^The markup cannot be read \(\d+:\d+\): /),
				cause: expect.any(ParserError),
			});
			expect(error).toMatchObject({ message: expect.stringContaining(position) });
		},
	);

	test.each([
		['the line', { line: 0, col: 0 }],
		['the column', { line: 1 }],
	])('an error of syntax for which the parser does not tell %s', async (_, position) => {
		project = await createProject({});
		const settings = await resolveSettings('', path.join(project, 'a.html'));
		const parser: typeof settings.parser = {
			parse() {
				throw new ParserError('Unexpected token', position);
			},
		};
		expect(() => parseMarkup('', { ...settings, parser })).toThrow(/^The markup cannot be read: Unexpected token$/);
	});
});
