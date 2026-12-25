import type { TextlintMessage } from '@textlint/types';

import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { parser as jsxParser } from '@markuplint/jsx-parser';
import { TextlintKernel } from '@textlint/kernel';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { load } from '../test/load.js';
import { DICTIONARY, createProject } from '../test/project.js';
import plugin from './index.js';
import { parseMarkup, resolveSettings } from './markup.js';
import { project } from './projection.js';
import { readProse } from './prose.js';

vi.mock('./markup.js', { spy: true });
vi.mock('./projection.js', { spy: true });
vi.mock('./prose.js', { spy: true });

let directory: string;

const writeConfig = (config: object) =>
	writeFile(
		path.join(directory, '.markuplintrc.json'),
		JSON.stringify({ parser: { '\\.[jt]sx$': '@markuplint/jsx-parser' }, ...config }),
	);

beforeEach(async () => {
	directory = await createProject({ 'prh.yml': DICTIONARY });
	await writeConfig({});
});

afterEach(async () => {
	vi.restoreAllMocks();
	vi.clearAllMocks();
	await rm(directory, { recursive: true, force: true });
});

const RULES = [
	{ ruleId: 'prh', rule: load('textlint-rule-prh'), options: { rulePaths: ['./prh.yml'] } },
	{ ruleId: 'sentence-length', rule: load('textlint-rule-sentence-length'), options: { max: 3 } },
	{ ruleId: 'no-doubled-conjunction', rule: load('textlint-rule-no-doubled-conjunction') },
];

const kernel = new TextlintKernel();

/** Lints with the plugin as textlint loads it. */
async function lint(source: string, name = 'a.tsx'): Promise<TextlintMessage[]> {
	const { messages } = await kernel.lintText(source, {
		ext: path.extname(name),
		filePath: path.join(directory, name),
		configBaseDir: directory,
		plugins: [{ pluginId: '@markuplint/markup', plugin }],
		rules: RULES,
	});
	return messages;
}

const idsOf = (messages: readonly TextlintMessage[]) => messages.map(({ ruleId }) => ruleId).toSorted();

test('a file with several roots, paragraphs and rules is read once', async () => {
	const parse = vi.spyOn(jsxParser, 'parse');
	const source = `const a = <p>ウエブ。</p>;
const b = <div><p>ウエブ。</p>ウエブ。</div>;
const c = d ? <p>しかし、一。しかし、二。</p> : <p>ウエブ。</p>;`;
	expect(idsOf(await lint(source))).toStrictEqual([
		'no-doubled-conjunction',
		...Array.from({ length: 4 }, () => 'prh'),
		...Array.from({ length: 6 }, () => 'sentence-length'),
	]);
	for (const step of [parse, resolveSettings, parseMarkup, readProse, project]) {
		expect(step).toHaveBeenCalledTimes(1);
	}
});

describe('a run reads what the files have at that time', () => {
	const source = 'const a = <Text>ウエブ</Text>;';

	test('a change of a pretender', async () => {
		expect(await lint(source)).toStrictEqual([]);
		await writeConfig({ pretenders: { data: [{ selector: 'Text', as: 'p' }] } });
		expect(idsOf(await lint(source))).toStrictEqual(['prh']);
		await writeConfig({ pretenders: { data: [{ selector: 'Text', as: 'button' }] } });
		expect(await lint(source)).toStrictEqual([]);
	});

	test('a change of a component in another file', async () => {
		await writeConfig({ pretenders: { auto: true } });
		const component = (element: string) =>
			writeFile(
				path.join(directory, 'text.tsx'),
				`export const Text = ({ children }) => <${element}>{children}</${element}>;`,
			);
		const imported = `import { Text } from './text';\n${source}`;
		await component('p');
		expect(idsOf(await lint(imported))).toStrictEqual(['prh']);
		await component('button');
		expect(await lint(imported)).toStrictEqual([]);
	});
});

test('one that fails leaves nothing to the others, at the same time and after it', async () => {
	const right = 'const a = <p>ウエブ</p>;';
	const wrong = 'const a = <p>ウエブ</div>;';
	const results = await Promise.all([right, wrong, right, wrong, right].map(source => lint(source)));
	const word = [expect.objectContaining({ ruleId: 'prh' })];
	const failure = [expect.objectContaining({ message: expect.stringContaining('The markup cannot be read') })];
	expect(results).toStrictEqual([word, failure, word, failure, word]);
	expect(await lint(right)).toStrictEqual(word);
});
