import type { TextlintKernelOptions, TextlintKernelRule } from '@textlint/kernel';
import type { TextlintFilterRuleReporter, TextlintMessage, TextlintRuleModule } from '@textlint/types';

import { rm } from 'node:fs/promises';
import path from 'node:path';

import { test as assertTxtAST } from '@textlint/ast-tester';
import { TextlintKernel } from '@textlint/kernel';
import { SentenceSplitterSyntax, split } from 'sentence-splitter';
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from 'vitest';

import { load } from '../test/load.js';
import { DICTIONARY, createProject } from '../test/project.js';
import plugin from './index.js';

let project: string;

beforeAll(async () => {
	project = await createProject({
		'.markuplintrc.json': JSON.stringify({
			parser: { '\\.html$': '@markuplint/html-parser', '\\.[jt]sx$': '@markuplint/jsx-parser' },
			pretenders: {
				data: [
					{
						selector: 'Note',
						as: { element: 'sup', contents: [{ element: 'a', contents: [{ slot: true }] }] },
					},
					{ selector: 'Middle', as: { element: 'b', contents: [{ text: 'エ' }] } },
					{ selector: 'Wrong', as: { element: 'b', contents: [{ text: 'ウエブ' }] } },
				],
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

/** A rule without a fixer. */
const SENTENCE_LENGTH: TextlintKernelRule = {
	ruleId: 'sentence-length',
	rule: load('textlint-rule-sentence-length'),
	options: { max: 20 },
};

const kernel = new TextlintKernel();

type Options = {
	readonly rules?: readonly TextlintKernelRule[];
	readonly partialTextRules?: readonly string[];
	readonly filterRules?: TextlintKernelOptions['filterRules'];
};

function kernelOptions(
	extension: string,
	{ rules = [PRH], partialTextRules = [], filterRules = [] }: Options = {},
): TextlintKernelOptions {
	return {
		ext: extension,
		filePath: path.join(project, `example${extension}`),
		configBaseDir: project,
		plugins: [
			{ pluginId: '@markuplint/markup', plugin, options: { partialTextRules } },
			{ pluginId: 'markdown', plugin: load('@textlint/textlint-plugin-markdown'), options: true },
		],
		rules: [...rules],
		filterRules,
	};
}

async function lint(source: string, extension: string, options?: Options): Promise<TextlintMessage[]> {
	const { messages } = await kernel.lintText(source, kernelOptions(extension, options));
	return messages;
}

/**
 * What a diagnostic says of the source: the rule, the message, and the part of the source it points at. `prh` points
 * at the first character of the word.
 */
function describeMessages(source: string, messages: readonly TextlintMessage[]) {
	return messages.map(({ ruleId, message, range }) => ({ ruleId, message, text: source.slice(...range) }));
}

function toAST(source: string, extension: string) {
	const { preProcess } = new plugin.Processor().processor(extension);
	return preProcess(source, path.join(project, `example${extension}`));
}

const paragraph = (text: string) => ({ type: 'Paragraph', children: [{ type: 'Str', value: text }] });

describe('the text of a paragraph', () => {
	test.each([
		['.html', '<p>ウエブ。</p>', 4],
		['.tsx', 'const a = <p>ウエブ。</p>;', 14],
	])('%s: a word in a p element is reported where the source has it', async (extension, source, column) => {
		const { ast } = await toAST(source, extension);
		expect(ast.children).toMatchObject([paragraph('ウエブ。')]);

		const messages = await lint(source, extension);
		expect(messages).toHaveLength(1);
		expect(messages[0]).toMatchObject({
			ruleId: 'prh',
			line: 1,
			column,
			index: column - 1,
			range: [column - 1, column],
			loc: { start: { line: 1, column }, end: { line: 1, column: column + 1 } },
		});
	});

	test('an element that the text AST has no node for is left out, and the text around it is one', async () => {
		const source = '<div>ウ<span>エブ</span>。</div>';
		const { text, ast } = await toAST(source, '.html');
		expect(text).toBe('ウエブ。');
		expect(ast.children).toMatchObject([paragraph('ウエブ。')]);

		const messages = await lint(source, '.html');
		expect(messages).toHaveLength(1);
		expect(messages[0]).toMatchObject({
			ruleId: 'prh',
			line: 1,
			column: 6,
			index: 5,
			range: [5, 6],
			loc: { start: { line: 1, column: 6 }, end: { line: 1, column: 7 } },
		});
	});

	test('the same in JSX', async () => {
		const source = 'const a = <div>ウ<span>エブ</span>。</div>;';
		const { ast } = await toAST(source, '.tsx');
		expect(ast.children).toMatchObject([paragraph('ウエブ。')]);
		expect(describeMessages(source, await lint(source, '.tsx'))).toStrictEqual([
			{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
		]);
	});

	test.each([
		['.html', '<div>ウ<div>エブ</div></div>'],
		['.tsx', 'const a = <div>ウ<div>エブ</div></div>;'],
	])('%s: an element that is not phrasing content ends the paragraph', async (extension, source) => {
		const { ast } = await toAST(source, extension);
		expect(ast.children).toMatchObject([paragraph('ウ'), paragraph('エブ')]);
		expect(await lint(source, extension)).toStrictEqual([]);
	});

	test('an expression is not read as if it rendered nothing', async () => {
		const source = 'const a = <p>ウ{value}エブ</p>;';
		const { ast } = await toAST(source, '.tsx');
		expect(ast.children).toMatchObject([paragraph('ウ'), paragraph('エブ')]);
		expect(await lint(source, '.tsx', { partialTextRules: ['prh'] })).toStrictEqual([]);
	});
});

describe('the text as it is shown', () => {
	const sentence = '一二三四五、六七八九十、六七。';

	test.each([
		['.html', '<p>\n\t一二三四五、\n\t六七八九十、\n\t六七。\n</p>'],
		['.html', '<p>\r\n  一二三四五、\r\n  六七八九十、\r\n  六七。\r\n</p>'],
	])('%s: %j: the fold of the source is not counted in the length of a sentence', async (extension, source) => {
		const withMax = (max: number) => ({ rules: [{ ...SENTENCE_LENGTH, options: { max } }] });
		expect((await toAST(source, extension)).text).toBe(sentence);
		expect(await lint(source, extension, withMax(sentence.length))).toStrictEqual([]);
		expect(await lint(source, extension, withMax(sentence.length - 1))).toHaveLength(1);
	});

	test.each([
		['.html', '<p>ウ<wbr>エブ。</p>'],
		['.html', '<p>ウ\n\tエブ。</p>'],
		['.html', '<p>ウ<!-- c -->エブ。</p>'],
		['.html', '<p>ウ<ruby>エ<rt>え</rt></ruby>ブ。</p>'],
		['.tsx', 'const a = <p>ウ{/* c */}エブ。</p>;'],
		['.tsx', 'const a = <p>ウ\n\t<b>エブ</b>。</p>;'],
		['.tsx', "const a = <p>ウ{'エブ'}。</p>;"],
		['.tsx', 'const a = <p>ウ{null}エブ。</p>;'],
	])('%s: %s: a word is one when it is shown as one', async (extension, source) => {
		expect(describeMessages(source, await lint(source, extension))).toStrictEqual([
			{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
		]);
	});

	test.each([
		['.html', '<p>ウ<sup><a href="#a">1</a></sup>エブ。</p><div id="a">注</div>'],
		['.html', '<p>文。<q>ウエブ</q>と言う。</p>'],
		['.tsx', 'const a = <p>ウ<Note>1</Note>エブ。</p>;'],
		['.tsx', 'const a = <p>ウ<Middle />ブ。</p>;'],
		['.tsx', 'const a = <p><Middle />、ウエブ。</p>;'],
	])(
		'%s: %s: what a browser or a component adds is there, and the mark of a note is not',
		async (extension, source) => {
			expect(describeMessages(source, await lint(source, extension))).toStrictEqual([
				{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
			]);
		},
	);

	test('a diagnostic about a text that the source does not have is left out', async () => {
		const source = 'const a = <p>一、<Wrong />。<q>二</q></p>;';
		expect((await toAST(source, '.tsx')).text).toBe('一、ウエブ。“二”');
		expect(await lint(source, '.tsx', { partialTextRules: ['prh'] })).toStrictEqual([]);
	});

	test('a diagnostic about the paragraph goes from its first character to its last one', async () => {
		const aboutParagraph: TextlintRuleModule = context => ({
			[context.Syntax.Paragraph](node) {
				context.report(node, new context.RuleError(context.getSource(node)));
			},
		});
		const source = '<p>\n\t一\n\t<b>二</b>\n\t三&amp;\n</p>';
		const rules = [{ ruleId: 'paragraph', rule: aboutParagraph }];
		expect(describeMessages(source, await lint(source, '.html', { rules }))).toStrictEqual([
			{ ruleId: 'paragraph', message: '一二三&', text: '一\n\t<b>二</b>\n\t三&amp;' },
		]);
	});
});

/** The rule is written for this spec, as those that are published differ in what they take for the end of a sentence. */
describe('a rule that wants a full stop at the end of a paragraph', () => {
	const fullStop: TextlintRuleModule = context => ({
		[context.Syntax.Paragraph](node) {
			const text = context.getSource(node);
			if (!text.endsWith('。')) {
				context.report(node, new context.RuleError(text));
			}
		},
	});
	const reported = async (source: string, extension = '.html') =>
		(await lint(source, extension, { rules: [{ ruleId: 'full-stop', rule: fullStop }] })).map(
			({ message }) => message,
		);

	test('has nothing to say about the words of a table, of a list or of a caption', async () => {
		const table = '<table><caption>料金</caption><tr><th>品名</th><td>りんご</td></tr></table>';
		const lists = '<ul><li>りんご</li></ul><dl><dt>品名</dt><dd>りんご</dd></dl>';
		const others = '<figure><figcaption>図１</figcaption></figure><h1>見出し</h1><div>もっと見る…</div>';
		expect(await reported(table + lists + others)).toStrictEqual([]);
	});

	test.each([
		['<p>りんご</p>', 'りんご'],
		['<table><tr><td>一つ目の文です。二つ目の文です</td></tr></table>', '一つ目の文です。二つ目の文です'],
		['<ul><li>一つ目の文です。二つ目の文です</li></ul>', '一つ目の文です。二つ目の文です'],
	])('%s: reports a paragraph', async (source, text) => {
		expect(await reported(source)).toStrictEqual([text]);
	});

	test('points at the end of the text when a mark that the source does not have is the last character', async () => {
		const source = '<p>彼が言ったのは<q>はい</q></p>';
		const messages = await lint(source, '.html', {
			rules: [
				{
					ruleId: 'last',
					rule: context => ({
						[context.Syntax.Paragraph](node) {
							const index = context.getSource(node).length - 1;
							context.report(node, new context.RuleError('last', { index }));
						},
					}),
				},
			],
		});
		expect(messages.map(({ index }) => index)).toStrictEqual([source.indexOf('</q>')]);
	});

	test('has nothing to say about a text whose paragraph is in another place', async () => {
		const source = `const label = <span>一つ目の文です。必須</span>;
const field = <Field label={<b>一つ目の文です。名前</b>}><p>文です。</p></Field>;`;
		expect(await reported(source, '.tsx')).toStrictEqual([]);
	});
});

describe('the position', () => {
	test.each([
		['LF', '一。\n二、ウエブ。\n三。\nウエブ'],
		['CR', '一。\r二、ウエブ。\r三。\rウエブ'],
		['CRLF', '一。\r\n二、ウエブ。\r\n三。\r\nウエブ'],
		['a byte order mark', '\uFEFFウエブ。\nウエブ'],
		['a character of two code units', '𠮷、ウエブ。\n👩‍👩‍👧、ウエブ'],
	])('%s: is the one that textlint gives in Markdown for the same text', async (_, source) => {
		const positionsOf = (messages: readonly TextlintMessage[]) =>
			messages.map(({ line, column, index, range, loc }) => ({ line, column, index, range, loc }));
		const markdown = positionsOf(await lint(source, '.markdown'));
		expect(markdown).toHaveLength(2);
		expect(positionsOf(await lint(source, '.html'))).toStrictEqual(markdown);
	});

	test.each([
		['LF', '\n', ''],
		['CR', '\r', ''],
		['CRLF', '\r\n', ''],
		['CRLF, after a byte order mark', '\r\n', '\uFEFF'],
	])('%s: the tags count', async (_, lineEnd, start) => {
		const html = ['<div>', '<p>一</p>', '<p>ウ<b>エブ</b></p>', '</div>'].join(lineEnd);
		const jsx = ['const a = (', '<p>一', '。ウ<b>エブ</b></p>', ');'].join(lineEnd);
		const positionsOf = (messages: readonly TextlintMessage[]) =>
			messages.map(({ line, column, index }) => ({ line, column, index }));
		expect(positionsOf(await lint(start + html, '.html'))).toStrictEqual([
			{ line: 3, column: 4, index: html.indexOf('ウ') },
		]);
		expect(positionsOf(await lint(start + jsx, '.tsx'))).toStrictEqual([
			{ line: 3, column: 2, index: jsx.indexOf('ウ') },
		]);
	});
});

describe('the AST', () => {
	test.each([
		['.html', ''],
		['.html', '<p></p>'],
		['.html', '<p>ウエブ。</p>'],
		['.html', '<div>ウ<span>エブ</span>。</div>'],
		['.html', '<p>一\n二</p>\n<p>三\r\n四</p>\r<p>五\r六</p>'],
		['.html', '<p>👩‍👩‍👧と𠮷野家</p>'],
		['.html', '<p>ウ&#12456;ブ &amp; x</p>'],
		['.html', '<p>文。<sup>1</sup><q>ウ<q>エ</q>ブ</q></p>'],
		['.html', '\uFEFF<p>ウエブ。</p>'],
		['.tsx', 'const a = 1;'],
		['.tsx', 'const a = <div>\n\t一つ目。\n\t<div>二つ目。</div>\n\t三つ目。\n</div>;'],
		['.tsx', 'const a = <p>{name}さん、ウエブ。</p>;'],
	])('%s: %j meets the contract of TxtAST', async (extension, source) => {
		const { text, ast } = await toAST(source, extension);
		assertTxtAST({ ...ast });
		expect(ast.raw).toBe(text);
	});
});

/**
 * The same sentences, as a paragraph that Markdown, HTML and JSX write in their own way.
 *
 * The rule that counts the sentences of a paragraph is written for this spec. It splits the sentences as the published
 * rules do, with `sentence-splitter`.
 */
describe('the same sentences in Markdown, HTML and JSX', () => {
	const sentences = 'しかし、この一つ目の文は二十文字よりも長い。しかし、ウエブ。三つ目の文。';

	const twoSentencesPerParagraph: TextlintRuleModule = context => ({
		[context.Syntax.Paragraph](node) {
			const parts = split(context.getSource(node));
			const count = parts.filter(({ type }) => type === SentenceSplitterSyntax.Sentence).length;
			if (count > 2) {
				context.report(node, new context.RuleError(`${count} sentences in a paragraph`));
			}
		},
	});

	const rules: readonly TextlintKernelRule[] = [
		PRH,
		SENTENCE_LENGTH,
		{ ruleId: 'no-doubled-conjunction', rule: load('textlint-rule-no-doubled-conjunction') },
		{ ruleId: 'two-sentences-per-paragraph', rule: twoSentencesPerParagraph },
	];

	test('the rules for a word, a sentence and a paragraph report the same', async () => {
		const sources = {
			'.markdown': sentences,
			'.html': `<p>${sentences}</p>`,
			'.tsx': `const a = <div>${sentences}</div>;`,
		};
		const [markdown, html, jsx] = await Promise.all(
			Object.entries(sources).map(async ([extension, source]) =>
				describeMessages(source, await lint(source, extension, { rules })),
			),
		);

		expect(markdown?.map(({ ruleId }) => ruleId).toSorted()).toStrictEqual(
			rules.map(({ ruleId }) => ruleId).toSorted(),
		);
		expect(html).toStrictEqual(markdown);
		expect(jsx).toStrictEqual(markdown);
	});
});

describe('partialTextRules', () => {
	const source = 'const a = <div><p>{name}さん、ウエブ。</p><p>ウエブ。</p></div>;';

	test('a diagnostic in a text beside an expression is left out unless its rule is named', async () => {
		expect(describeMessages(source, await lint(source, '.tsx'))).toStrictEqual([
			{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
		]);
		expect((await lint(source, '.tsx')).map(({ index }) => index)).toStrictEqual([source.lastIndexOf('ウエブ')]);
		expect((await lint(source, '.tsx', { partialTextRules: ['prh'] })).map(({ index }) => index)).toStrictEqual([
			source.indexOf('ウエブ'),
			source.lastIndexOf('ウエブ'),
		]);
	});

	test('a rule is named by the id that textlint reports it with, the preset included', async () => {
		const long = '静的な文章だがこの文の前に何が入るのかは分からない。';
		const partial = `const a = <p>{name}${long}</p>;`;
		const rules = [{ ...SENTENCE_LENGTH, ruleId: 'ja-technical-writing/sentence-length' }];
		expect(await lint(partial, '.tsx', { rules, partialTextRules: ['sentence-length'] })).toStrictEqual([]);
		expect(
			describeMessages(
				partial,
				await lint(partial, '.tsx', { rules, partialTextRules: ['ja-technical-writing/sentence-length'] }),
			),
		).toStrictEqual([{ ruleId: 'ja-technical-writing/sentence-length', message: expect.any(String), text: long }]);
	});

	test('a diagnostic about more than one text is left out when one of them is partial', async () => {
		const wholeDocument: TextlintRuleModule = context => ({
			[context.Syntax.Document](node) {
				context.report(node, new context.RuleError('about the document'));
			},
		});
		const options = { rules: [{ ruleId: 'whole', rule: wholeDocument }], partialTextRules: ['whole'] };
		expect(await lint(source, '.tsx', options)).toStrictEqual([]);

		const complete = 'const a = <div><p>一。</p><p>二。</p></div>;';
		expect(describeMessages(complete, await lint(complete, '.tsx', options))).toStrictEqual([
			{ ruleId: 'whole', message: 'about the document', text: '一。</p><p>二。' },
		]);
	});

	test('a diagnostic about the texts of two expressions is left out, as they are not known to be shown together', async () => {
		const wholeDocument: TextlintRuleModule = context => ({
			[context.Syntax.Document](node) {
				context.report(node, new context.RuleError('about the document'));
			},
		});
		const rules = [{ ruleId: 'whole', rule: wholeDocument }];
		const roots = 'const a = <p>一。</p>;\nconst b = <p>二。</p>;';
		expect(await lint(roots, '.tsx', { rules })).toStrictEqual([]);
		const branches = 'const a = <div>{b ? <p>一。</p> : <p>二。</p>}</div>;';
		expect(await lint(branches, '.tsx', { rules })).toStrictEqual([]);
		expect(await lint('<p>一。</p><p>二。</p>', '.html', { rules })).toHaveLength(1);
	});

	test.each([
		[
			'',
			'const a = <div><p>ウエブ。</p><p>[ウエブ]。</p><p>{name}さん、ウエブ。</p></div>;',
			['>ウエブ', '、ウエブ'],
		],
		[', with a character reference', 'const a = <p>ウエブ&amp;[ウエブ]。</p>;', ['>ウエブ']],
	])('a filter rule of textlint keeps out what it allows, and nothing else%s', async (_, allowing, reported) => {
		const inBrackets: TextlintFilterRuleReporter = context => ({
			[context.Syntax.Document](node) {
				for (const { index, 0: raw } of context.getSource(node).matchAll(/\[.*?\]/g)) {
					context.shouldIgnore([index, index + raw.length], {});
				}
			},
		});
		const filterRules = [{ ruleId: 'in-brackets', rule: inBrackets }];
		const messages = await lint(allowing, '.tsx', { filterRules, partialTextRules: ['prh'] });
		expect(messages.map(({ index }) => allowing.slice(index - 1, index + 3))).toStrictEqual(reported);
	});
});

describe('a source that cannot be read', () => {
	test.each([
		['an error of syntax', '.tsx', 'const a = (\n\t<p>ウエブ</div>\n);', /cannot be read \(2:10\)/],
		['no parser for the file', '.jsx', 'const a = <p>ウエブ</p>;', /no parser for example\.jsx.*jsx-parser/],
	])('%s is one diagnostic of the file', async (_, extension, source, message) => {
		const directory = await createProject({
			'.markuplintrc.json': JSON.stringify({ parser: { '\\.tsx$': '@markuplint/jsx-parser' } }),
		});
		onTestFinished(() => rm(directory, { recursive: true, force: true }));
		const options = { ...kernelOptions(extension), filePath: path.join(directory, `example${extension}`) };
		const { messages } = await kernel.lintText(source, options);
		expect(messages).toStrictEqual([
			expect.objectContaining({ severity: 2, message: expect.stringMatching(message) }),
		]);
	});
});

describe('runs on the same path', () => {
	const sources = Array.from(
		{ length: 20 },
		(_, i) => `${'\n'.repeat(i)}const a = <div>${' '.repeat(i)}<p>ウエブ。</p></div>;`,
	);
	const expected = sources.map((source, i) => [{ line: i + 1, index: source.indexOf('ウエブ') }]);
	const positionsOf = (messages: readonly TextlintMessage[]) => messages.map(({ line, index }) => ({ line, index }));

	test('one after another, each is reported by its own content', async () => {
		const positions = [];
		for (const source of sources) {
			positions.push(positionsOf(await lint(source, '.tsx')));
		}
		expect(positions).toStrictEqual(expected);
	});

	test('at the same time, each is reported by its own content', async () => {
		const results = await Promise.all(sources.map(source => lint(source, '.tsx')));
		expect(results.map(messages => positionsOf(messages))).toStrictEqual(expected);
	});
});

/**
 * textlint takes the text that the plugin gives for the text of the file, applies the fixes to it, and gives it as the
 * output. The plugin gives the text of the markup without the markup, so a fix that went through would replace the
 * file with its text.
 */
describe('fix', () => {
	test.each([
		['it has something to fix', '<p>ウエブ。</p>'],
		['it has nothing to fix', '<p>ウェブ。</p>'],
	])('is refused when a rule can fix, and %s', async (_, source) => {
		await expect(kernel.fixText(source, kernelOptions('.html'))).rejects.toThrow('only lints');
	});

	/**
	 * This is why the package is `private`. When no rule can fix, textlint does not call the plugin after it has read
	 * the text, so the plugin has no way to refuse. The expectation is what textlint does, not what the package needs:
	 * when it fails because the output is the source, textlint is safe to use with the package, and the lower bound of
	 * the `textlint` peer has to be the version that made it so.
	 */
	test('is not refused when no rule can fix, and the output is not the source', async () => {
		const result = await kernel.fixText('<p>ウエブ。</p>', kernelOptions('.html', { rules: [SENTENCE_LENGTH] }));
		expect(result.output).toBe('ウエブ。');
	});

	test('a diagnostic of lint has no fix, which would be for a text that is not the source', async () => {
		const messages = await lint('<p>ウエブ。</p>', '.html');
		expect(messages).toHaveLength(1);
		expect(messages[0]).not.toHaveProperty('fix');
	});
});
