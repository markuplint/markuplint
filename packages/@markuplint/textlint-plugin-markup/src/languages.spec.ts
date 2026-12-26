/**
 * A component file of Vue, Svelte and Astro, as textlint reads it with the plugin.
 */

import type { TextlintKernelOptions, TextlintKernelRule } from '@textlint/kernel';
import type { TextlintMessage } from '@textlint/types';

import { rm } from 'node:fs/promises';
import path from 'node:path';

import { TextlintKernel } from '@textlint/kernel';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { load } from '../test/load.js';
import { DICTIONARY, createProject } from '../test/project.js';
import plugin from './index.js';

const EXTENSIONS = ['.vue', '.svelte', '.astro'] as const;

type Extension = (typeof EXTENSIONS)[number];

let project: string;

beforeAll(async () => {
	project = await createProject({
		'.markuplintrc.json': JSON.stringify({
			parser: {
				'\\.vue$': '@markuplint/vue-parser',
				'\\.svelte$': '@markuplint/svelte-parser',
				'\\.astro$': '@markuplint/astro-parser',
			},
		}),
		'prh.yml': DICTIONARY,
	});
});

afterAll(async () => {
	await rm(project, { recursive: true, force: true });
});

const PRH: TextlintKernelRule = {
	ruleId: 'prh',
	rule: load('textlint-rule-prh'),
	options: { rulePaths: ['./prh.yml'] },
};

const SENTENCE_LENGTH: TextlintKernelRule = {
	ruleId: 'sentence-length',
	rule: load('textlint-rule-sentence-length'),
	options: { max: 20 },
};

const COMMENTS = { ruleId: 'comments', rule: load('textlint-filter-rule-comments') };

const kernel = new TextlintKernel();

async function lint(
	source: string,
	extension: string,
	{
		rules = [PRH],
		partialTextRules = [],
	}: { readonly rules?: readonly TextlintKernelRule[]; readonly partialTextRules?: readonly string[] } = {},
): Promise<TextlintMessage[]> {
	const options: TextlintKernelOptions = {
		ext: extension,
		filePath: path.join(project, `example${extension}`),
		configBaseDir: project,
		plugins: [
			{ pluginId: '@markuplint/markup', plugin, options: { partialTextRules } },
			{ pluginId: 'markdown', plugin: load('@textlint/textlint-plugin-markdown'), options: true },
		],
		rules: [...rules],
		filterRules: [COMMENTS],
	};
	const { messages } = await kernel.lintText(source, options);
	return messages;
}

/** The line, the column and the word of each diagnostic. textlint counts them without a byte order mark. */
async function placesOf(source: string, extension: string, options?: Parameters<typeof lint>[2]) {
	const read = source.replace(/^\uFEFF/, '');
	const messages = await lint(source, extension, options);
	return messages.map(({ line, column, range }) => [line, column, read.slice(...range)]);
}

/** How a file of a component has its template, and the line that the template starts at */
const FILES: Readonly<Record<Extension, { readonly head: string; readonly tail: string; readonly line: number }>> = {
	'.vue': { head: '<template>\n', tail: '\n</template>\n', line: 2 },
	'.svelte': { head: '', tail: '\n', line: 1 },
	'.astro': { head: '', tail: '\n', line: 1 },
};

/** A file of a component whose template is the given one. */
function componentOf(extension: Extension, template: string) {
	return `${FILES[extension].head}${template}${FILES[extension].tail}`;
}

/** The line of the template that a file of a component starts with. */
function firstLineOf(extension: Extension) {
	return FILES[extension].line;
}

describe('the text of a component', () => {
	test.each(EXTENSIONS)('%s: a word with a tag in it is reported where the source has it', async extension => {
		const source = componentOf(extension, '<p>ウ<span>エブ</span>の段落。</p>');
		expect(await placesOf(source, extension)).toStrictEqual([[firstLineOf(extension), 4, 'ウ']]);
	});

	test.each(EXTENSIONS)(
		'%s: the position counts a CRLF and a character reference, and no byte order mark',
		async extension => {
			const source = `\uFEFF${componentOf(extension, '<p>&amp;\nウエブ。</p>').replaceAll('\n', '\r\n')}`;
			expect(await placesOf(source, extension)).toStrictEqual([[firstLineOf(extension) + 1, 1, 'ウ']]);
		},
	);

	test.each([
		[
			'.vue',
			'<template>\n<p>ウェブ。</p>\n</template>\n<script setup>\nconst a = "ウエブ";\n</script>\n<style>\n.a::after { content: "ウエブ"; }\n</style>\n<i18n>\n{ "a": "ウエブ" }\n</i18n>\n',
		],
		[
			'.svelte',
			'<script>\nconst a = "ウエブ";\n</script>\n<p>ウェブ。</p>\n<style>\n.a::after { content: "ウエブ"; }\n</style>\n',
		],
		[
			'.astro',
			'---\nconst a = "ウエブ";\n---\n<p>ウェブ。</p>\n<script>\nconst b = "ウエブ";\n</script>\n<style>\n.a::after { content: "ウエブ"; }\n</style>\n',
		],
	])('%s: the code, the style sheets and the other blocks are not read', async (extension, source) => {
		expect(await lint(source, extension)).toStrictEqual([]);
	});

	test.each(EXTENSIONS)('%s: an empty file has nothing to report', async extension => {
		expect(await lint('', extension)).toStrictEqual([]);
	});

	test('.astro: the content of an element with is:raw is read as elements, and its braces as characters', async () => {
		const source = '<div is:raw><p>ウ<b>エブ</b>の{段落}。</p></div>\n';
		const { preProcess } = new plugin.Processor().processor('.astro');
		const { text } = await preProcess(source, path.join(project, 'example.astro'));
		expect(text).toContain('ウエブの{段落}。');
		expect(await placesOf(source, '.astro')).toStrictEqual([[1, 16, 'ウ']]);
	});

	test.each([
		'ウ{/* c */}エブ。',
		'<span>ウ{/* c */}</span>エブ。',
		'<span><b>ウ{"エ" /* c */}</b></span>ブ。',
		'<div><span>ウ{/* c */}</span>エブ。</div>',
	])('.astro: a comment does not divide the sentence %j', async source => {
		expect(await placesOf(source, '.astro')).toHaveLength(1);
	});

	test.each(['.vue', '.svelte', '.astro'] as const)(
		'%s: a <slot> shows what the component is given, so that the sentence around it is not known to be whole',
		async extension => {
			const wrap = (markup: string) => (extension === '.vue' ? `<template>${markup}</template>` : markup);
			expect(await placesOf(wrap('<p>ウエブ<slot />。</p>'), extension)).toStrictEqual([]);
			expect(await placesOf(wrap('<p><slot>ウエブ</slot>。</p>'), extension)).toStrictEqual([]);
			expect(
				await placesOf(wrap('<p><slot>ウエブ</slot>。</p>'), extension, { partialTextRules: ['prh'] }),
			).toHaveLength(1);
		},
	);

	test.each([
		'<p>{<b>ウ</b>エブ}の段落。</p>',
		'<p>{<b>今日の</b>ウエブ}の段落。</p>',
		'<p>{<b>今日の</b><i>ウ</i>エブ}の段落。</p>',
	])('.astro: a text after an element of an expression is read, as in %j', async source => {
		expect(await placesOf(source, '.astro')).toHaveLength(1);
	});

	test('.astro: an element that is written in braces goes on in the text around it', async () => {
		expect(await placesOf('<p>ウ{<b>エ</b>}ブの段落。</p>', '.astro')).toHaveLength(1);
		expect(await placesOf('<p>ウ{ok && <b>エ</b>}ブの段落。</p>', '.astro')).toStrictEqual([]);
	});

	test.each([
		'<p>ウエブ<Fragment set:html={a} />。</p>',
		'<p>ウエブ<Fragment set:text="x" />。</p>',
		'<p><Fragment set:html={a}>ウエブ。</Fragment></p>',
	])('.astro: what an attribute puts in a <Fragment> is not known, as in %j', async source => {
		expect(await placesOf(source, '.astro')).toStrictEqual([]);
	});

	test('.astro: a <Fragment> without such an attribute is read in its place', async () => {
		expect(
			await placesOf('<p>ウ<Fragment>エブ</Fragment><Fragment></Fragment>の段落。</p>', '.astro'),
		).toHaveLength(1);
	});

	test.each([
		['.vue', '<p>ウ{{ "エブ" }}の段落。</p>'],
		['.svelte', '<p>ウ{"エブ"}の段落。</p>'],
		['.astro', '<p>ウ{"エブ"}の段落。</p>'],
	] as const)('%s: a string in an expression is read', async (extension, template) => {
		const source = componentOf(extension, template);
		expect(await placesOf(source, extension)).toStrictEqual([[firstLineOf(extension), 4, 'ウ']]);
	});

	test.each([
		['.vue', '<p>{{ name }}さん、ウエブ。</p>'],
		['.svelte', '<p>{name}さん、ウエブ。</p>'],
		['.astro', '<p>{name}さん、ウエブ。</p>'],
	] as const)(
		'%s: a paragraph with an expression of an unknown value is a part, which partialTextRules names rules for',
		async (extension, template) => {
			const source = componentOf(extension, template);
			expect(await lint(source, extension)).toStrictEqual([]);
			expect(await lint(source, extension, { partialTextRules: ['prh'] })).toMatchObject([{ ruleId: 'prh' }]);
		},
	);

	test.each(EXTENSIONS)('%s: textlint-disable in a comment of HTML works', async extension => {
		const source = componentOf(
			extension,
			'<!-- textlint-disable prh -->\n<p>ウエブ。</p>\n<!-- textlint-enable prh -->\n<p>ウエブ。</p>',
		);
		expect(await placesOf(source, extension)).toStrictEqual([[firstLineOf(extension) + 3, 4, 'ウ']]);
	});

	test('.astro: textlint-disable in a comment of an expression works', async () => {
		const source = '{/* textlint-disable prh */}\n<p>ウエブ。</p>\n{/* textlint-enable prh */}\n<p>ウエブ。</p>\n';
		expect(await placesOf(source, '.astro')).toStrictEqual([[4, 4, 'ウ']]);
	});

	test('.astro: a comment of an expression does not divide a sentence', async () => {
		expect(await placesOf('<p>ウ{/* c */}エブ。</p>\n', '.astro')).toStrictEqual([[1, 4, 'ウ']]);
	});

	/**
	 * Vue removes the white space between two elements that has a line break, and Astro as JSX does. Svelte keeps it, as
	 * HTML does. English words, as a line break between two Japanese characters is nothing in HTML too.
	 */
	test.each([
		['.vue', 'website'],
		['.astro', 'website'],
		['.svelte', 'web site'],
	] as const)('%s: a line break between two elements is read as in %j', async (extension, text) => {
		const { preProcess } = new plugin.Processor().processor(extension);
		const source = componentOf(extension, '<p><span>web</span>\n<span>site</span></p>');
		const { ast } = await preProcess(source, path.join(project, `example${extension}`));
		expect(ast.children).toMatchObject([{ type: 'Paragraph', children: [{ type: 'Str', value: text }] }]);
	});

	test.each(EXTENSIONS)('%s: the diagnostics are those of the same text in Markdown', async extension => {
		const markdown =
			'# ウエブ\n\n- ウエブ。\n- ウ*エブ*。\n\n長い文です長い文です長い文です長い文です長い文です。\n';
		const component = componentOf(
			extension,
			'<h1>ウエブ</h1>\n<ul>\n<li>ウエブ。</li>\n<li>ウ<em>エブ</em>。</li>\n</ul>\n<p>長い文です長い文です長い文です長い文です長い文です。</p>',
		);
		const rules = [PRH, SENTENCE_LENGTH];
		// The line that a message of a rule names is one of the text that the rule gets
		const reportsOf = async (source: string, of: string) =>
			(await lint(source, of, { rules })).map(({ ruleId, message }) => [
				ruleId,
				message.replace(/Line \d+ /, ''),
			]);
		const expected = await reportsOf(markdown, '.markdown');
		expect(expected.map(([ruleId]) => ruleId)).toStrictEqual(['prh', 'prh', 'sentence-length']);
		expect(await reportsOf(component, extension)).toStrictEqual(expected);
	});
});

/**
 * Svelte writes the value of an expression into a quoted value of an attribute, and Vue and Astro write the braces as
 * they are.
 *
 * @see https://svelte.dev/docs/svelte/basic-markup#Element-attributes
 */
describe('braces in a quoted value of an attribute', () => {
	const REPORTS = { partialTextRules: ['prh'] };

	test.each([
		'<p><img alt="ウエブ{n}"></p>',
		"<p><img alt='{n}ウエブ'></p>",
		'<p><img alt=ウエブ{n}></p>',
		'<p><span title="ウエブ{n}">一</span></p>',
		'<p>一<span role="img" aria-label="ウエブ{n}"></span></p>',
		'<p id="a"><img alt="ウエブ{n}"></p>\n<p>一<span role="img" aria-labelledby="a"></span></p>',
	])('.svelte: a value with an expression in it is not known, as in %j', async source => {
		expect(await placesOf(source, '.svelte', REPORTS)).toStrictEqual([]);
	});

	test('.svelte: a brace that a character reference gives is a character', async () => {
		expect(await placesOf('<p><img alt="ウエブ&#123;n}"></p>', '.svelte', REPORTS)).toHaveLength(1);
	});

	test.each(['.vue', '.astro'] as const)('%s: the braces are characters', async extension => {
		const source = componentOf(extension, '<p><img alt="ウエブ{n}"></p>');
		expect(await placesOf(source, extension, REPORTS)).toHaveLength(1);
	});
});

test.each([
	['.astro', '<p>ウ<svg><title>{/* c */}エ</title></svg>ブ。</p>'],
	['.astro', '<p>ウ<svg><title>{"エ"}</title></svg>ブ。</p>'],
	['.svelte', '<p>ウ<svg><title>{"エ"}</title></svg>ブ。</p>'],
	['.vue', '<p>ウ<svg><title>{{ "エ" }}</title></svg>ブ。</p>'],
] as const)('%s: the title of an svg with code in braces is read, as in %j', async (extension, template) => {
	expect(await placesOf(componentOf(extension, template), extension)).toHaveLength(1);
});

describe('a file with an error of syntax', () => {
	test.each([
		['.svelte', '<p>一</p>\n<div></p>\n', '(2:6)'],
		['.astro', '<p>一</p>\n<p>{a b}</p>\n', '(2:7)'],
		// Vue reads most of the broken templates as it can
		['.vue', '<template>\n<p title="一>二</p>\n</template>\n', '(2:3)'],
	])('%s: the message has the position of the error', async (extension, source, position) => {
		// textlint reports an error of a plugin as a diagnostic of the file
		expect(await lint(source, extension)).toMatchObject([
			{ message: expect.stringContaining(`The markup cannot be read ${position}`) },
		]);
	});
});
