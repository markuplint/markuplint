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
import { treeOf } from '../test/tree.js';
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
					{ selector: 'Text', as: 'p' },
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

describe('what an element says of the text', () => {
	const childrenOf = async (source: string, extension = '.html') =>
		(await toAST(source, extension)).ast.children.map(child => treeOf(child));

	test('an element that the text AST has a node for is there, and prh reads the words on both sides of it as Markdown', async () => {
		const [source, markdown] = ['<div>ウ<em>エブ</em>。ウエブ</div>', 'ウ*エブ*。ウエブ'];
		expect(await childrenOf(source)).toStrictEqual([['Paragraph', 'ウ', ['Emphasis', 'エブ'], '。ウエブ']]);
		const messages = await lint(source, '.html');
		expect(messages.map(({ index }) => index)).toStrictEqual([source.lastIndexOf('ウエブ')]);
		expect((await lint(markdown, '.markdown')).map(({ index }) => index)).toStrictEqual([
			markdown.lastIndexOf('ウエブ'),
		]);
	});

	test('prh checks a link when its options say so', async () => {
		const source = '<p><a href="/x">ウエブ</a><strong>ウエブ</strong></p>';
		expect(await childrenOf(source)).toStrictEqual([
			['Paragraph', ['Link', { url: '/x' }, 'ウエブ'], ['Strong', 'ウエブ']],
		]);
		const indexesWith = async (options: object) => {
			const rules = [{ ...PRH, options: { ...(PRH.options as object), ...options } }];
			return (await lint(source, '.html', { rules })).map(({ index }) => index);
		};
		expect(await indexesWith({})).toStrictEqual([source.lastIndexOf('ウエブ')]);
		expect(await indexesWith({ checkLink: true })).toStrictEqual([
			source.indexOf('ウエブ'),
			source.lastIndexOf('ウエブ'),
		]);
	});

	test.each([
		['a quotation', '<blockquote>ウエブ</blockquote>', { checkBlockQuote: true }],
		[
			'the comments of a code',
			'<pre><code class="language-js">// ウエブ</code></pre>',
			{ checkCodeComment: ['js'] },
		],
	])('it checks %s when its options say so', async (_, source, options) => {
		expect(await lint(source, '.html')).toStrictEqual([]);
		const rules = [{ ...PRH, options: { ...(PRH.options as object), ...options } }];
		expect(describeMessages(source, await lint(source, '.html', { rules }))).toStrictEqual([
			{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
		]);
	});

	test('a link that has two paragraphs is in both', async () => {
		expect(await childrenOf('<a href="/x"><div>一つ目。</div><div>二つ目。</div></a>')).toStrictEqual([
			['Paragraph', ['Link', { url: '/x' }, '一つ目。']],
			['Paragraph', ['Link', { url: '/x' }, '二つ目。']],
		]);
	});

	test('a heading has the level that the markup gives', async () => {
		const source = '<h3>ウエブ</h3>';
		expect(await childrenOf(source)).toStrictEqual([['Header', { depth: 3 }, 'ウエブ']]);
		expect(describeMessages(source, await lint(source, '.html'))).toStrictEqual([
			{ ruleId: 'prh', message: 'ウエブ => ウェブ', text: 'ウ' },
		]);
	});

	test.each([
		['.html', '<div>ウ<abbr>エブ</abbr>。</div>', 'ウエブ。'],
		['.html', '<div>漢<ruby>字<rt>じ</rt></ruby>です。</div>', '漢字です。'],
		['.html', '<div><div><div>文章。</div></div></div>', '文章。'],
		['.tsx', 'const a = <Text>ウエブ。</Text>;', 'ウエブ。'],
	])('%s: %s is one paragraph', async (extension, source, text) => {
		expect(await childrenOf(source, extension)).toStrictEqual([['Paragraph', text]]);
	});

	test('the text around an element that is a paragraph is two', async () => {
		expect(await childrenOf('<div>一つ目。<div>二つ目。</div>三つ目。</div>')).toStrictEqual([
			['Paragraph', '一つ目。'],
			['Paragraph', '二つ目。'],
			['Paragraph', '三つ目。'],
		]);
	});

	test('no paragraph is made of nothing', async () => {
		expect((await toAST('const a = <div> {/* comment */} <div></div> </div>;', '.tsx')).ast.children).toStrictEqual(
			[],
		);
	});
});

describe('the words that prh finds', () => {
	const wordsOf = async (source: string, extension: string, partialTextRules: readonly string[]) =>
		(await lint(source, extension, { partialTextRules })).map(({ index }) => source.slice(index, index + 3));

	test.each([
		['.tsx', 'the branches of an expression', 'const a = <div>{ok ? <p>ウ</p> : <p>エブ</p>}</div>;'],
		['.tsx', 'the branches of the root', 'const a = ok ? <b>ウ</b> : <b>エブ</b>;'],
		['.tsx', 'two roots', 'const a = <p>ウ</p>;\nconst b = <p>エブ</p>;'],
		['.tsx', 'a component that is not known', 'const a = <p>ウ<Unknown>エブ</Unknown></p>;'],
		['.tsx', 'a string of the script', 'const text = "ウエブ";'],
		['.html', 'a script and a style sheet', '<script>const a = "ウエブ";</script><style>/* ウエブ */</style>'],
	])('%s: %s: none, even when the parts of a paragraph are checked', async (extension, _, source) => {
		expect(await wordsOf(source, extension, ['prh'])).toStrictEqual([]);
	});

	test.each([
		['.html', 'a button', '<button>ウエブで登録</button>'],
		['.tsx', 'a component that is not known', 'const a = <Unknown>ウエブ</Unknown>;'],
	])('%s: %s: one, when the parts of a paragraph are checked', async (extension, _, source) => {
		expect(await wordsOf(source, extension, [])).toStrictEqual([]);
		expect(await wordsOf(source, extension, ['prh'])).toStrictEqual(['ウエブ']);
	});
});

describe('the comments of textlint-filter-rule-comments', () => {
	const filterRules = [{ ruleId: 'comments', rule: load('textlint-filter-rule-comments') }];
	const indexesIn = async (source: string, extension: string, options: object = {}) =>
		(
			await lint(source, extension, {
				filterRules: filterRules.map(filterRule => ({ ...filterRule, options })),
				rules: [PRH, { ...SENTENCE_LENGTH, options: { max: 1 } }],
			})
		)
			.toSorted((a, b) => a.index - b.index || a.ruleId.localeCompare(b.ruleId))
			.map(({ ruleId, index }) => [ruleId, index]);

	const both = (index: number) => [
		['prh', index],
		['sentence-length', index],
	];

	test.each([
		['.html', (comment: string) => `<!-- ${comment} -->`, (content: string) => content],
		['.tsx', (comment: string) => `{/* ${comment} */}`, (content: string) => `const a = <div>${content}</div>;`],
	])('%s: what is between them is not reported', async (extension, comment, wrap) => {
		const [start, end] = [comment('textlint-disable'), comment('textlint-enable')];
		const word = '<p>ウエブ。</p>';
		const source = wrap(`${word}${start}${word}${end}${word}`);
		expect(await indexesIn(source, extension)).toStrictEqual([
			...both(source.indexOf('ウエブ')),
			...both(source.lastIndexOf('ウエブ')),
		]);

		const open = wrap(`${word}${start}${word}${word}`);
		expect(await indexesIn(open, extension)).toStrictEqual(both(open.indexOf('ウエブ')));

		const named = wrap(`${comment('textlint-disable prh')}${word}`);
		expect(await indexesIn(named, extension)).toStrictEqual([['sentence-length', named.indexOf('ウエブ')]]);
	});

	test('one in a paragraph is no part of the sentence, and counts from its place', async () => {
		const source = '<p>ウエブ。<!-- textlint-disable prh -->ウエブ。<!-- textlint-enable prh -->ウエブ。</p>';
		const { text } = await toAST(source, '.html');
		expect(text).toBe(
			'ウエブ。ウエブ。ウエブ。\n\n<!-- textlint-disable prh -->\n\n<!-- textlint-enable prh -->\n\n',
		);
		const reported = await indexesIn(source, '.html');
		expect(reported.filter(([ruleId]) => ruleId === 'prh')).toStrictEqual([
			['prh', source.indexOf('ウエブ')],
			['prh', source.lastIndexOf('ウエブ')],
		]);
	});

	test('one between the lines of a script counts as well', async () => {
		const source =
			'// textlint-disable\nconst a = <p>ウエブ。</p>;\n/* textlint-enable */\nconst b = <p>ウエブ。</p>;';
		expect(await indexesIn(source, '.tsx')).toStrictEqual(both(source.lastIndexOf('ウエブ')));
	});

	test.each([
		['// textlint-disable prh'],
		['//textlint-disable prh'],
		['// textlint-disable prh\r'],
		['/*textlint-disable prh*/'],
		['/* textlint-disable prh --> */'],
		['/** textlint-disable prh */'],
		['/*\n * textlint-disable prh\n */'],
		['/**\r\n\t * textlint-disable prh -- 一\r\n\t */'],
	])('%j can start what is not reported, however the script writes it', async comment => {
		const source = `const a = <p>ウエブ。</p>; ${comment}\nconst b = <p>ウエブ。</p>;`;
		const reported = await indexesIn(source, '.tsx');
		expect(reported.filter(([ruleId]) => ruleId === 'prh')).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test.each([
		['<p>ウエブ。</p><template><!-- textlint-disable prh --></template><p>ウエブ。</p>'],
		['<p>ウエブ。</p><svg><!-- textlint-disable prh --></svg><p>ウエブ。</p>'],
		['<table><tr><td>ウエブ。</td></tr><!-- textlint-disable prh --><tr><td>ウエブ。</td></tr></table>'],
		// HTML moves the last text to the place before the table
		['<table><tr><td>ウエブ。</td></tr><!-- textlint-disable prh -->ウエブ。</table>'],
	])('%s: they are for what comes after them in the source, whatever they are in', async source => {
		const reported = await indexesIn(source, '.html');
		expect(reported.filter(([ruleId]) => ruleId === 'prh')).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test('they are for a diagnostic at the end of a text that they follow as well', async () => {
		const atEnd: TextlintRuleModule = context => ({
			[context.Syntax.Paragraph](node) {
				const index = context.getSource(node).length;
				context.report(node, new context.RuleError('the end', { index }));
			},
		});
		const rules = [{ ruleId: 'end', rule: atEnd }];
		const reported = async (source: string) =>
			(await lint(source, '.html', { rules, filterRules })).map(({ index }) => index);
		expect(await reported('<!-- textlint-disable --><p>文です<!-- textlint-enable --></p>')).toStrictEqual([]);
		const disabled = '<p>文です<!-- textlint-disable --></p><p>文です</p>';
		expect(await reported(disabled)).toStrictEqual([disabled.indexOf('<!--')]);
	});

	test('the directives can have other names', async () => {
		const source = '<p>ウエブ。</p><!-- off --><p>ウエブ。</p>';
		expect(await indexesIn(source, '.html', { disablingComment: 'off', enablingComment: 'on' })).toStrictEqual(
			both(source.indexOf('ウエブ')),
		);
	});
});

describe('a comment that is no directive', () => {
	test.each([
		[
			'.html',
			'<!-- 一 --><p>ウエブ。</p><!-- 二 --><ul><li>ウ<!-- 三 -->エブ。</li><!-- 四 --><li>五</li></ul><!-- 六 -->',
		],
		[
			'.tsx',
			'/* 一 */ const a = <><p>ウエブ。</p>{/* 二 */}<ul><li>ウ{/* 三 */}エブ。</li>{/* 四 */}<li>五</li></ul></>; /* 六 */',
		],
	])('%s: it is the node that Markdown has, and one in another node is after that one', async (extension, source) => {
		const { ast } = await toAST(source, extension);
		expect(ast.children.map(child => treeOf(child))).toStrictEqual([
			['Html', '<!-- 一 -->'],
			['Paragraph', 'ウエブ。'],
			['Html', '<!-- 二 -->'],
			['List', { ordered: false }, ['ListItem', ['Paragraph', 'ウエブ。']], ['ListItem', ['Paragraph', '五']]],
			['Html', '<!-- 三 -->'],
			['Html', '<!-- 四 -->'],
			['Html', '<!-- 六 -->'],
		]);
		expect((await lint(source, extension)).map(({ index }) => source[index])).toStrictEqual(['ウ', 'ウ']);
	});

	/** Reports an end of the document, and a heading that nothing comes after. */
	const aboutDocument: TextlintRuleModule = context => ({
		[context.Syntax.Document](node) {
			const { length } = context.getSource(node);
			context.report(node, new context.RuleError('start', { index: 0 }));
			context.report(node, new context.RuleError('end', { index: length }));
			const last = node.children.at(-1);
			if (last?.type === context.Syntax.Header) {
				context.report(last, new context.RuleError('empty section'));
			}
		},
	});
	const reported = async (source: string) =>
		describeMessages(source, await lint(source, '.html', { rules: [{ ruleId: 'document', rule: aboutDocument }] }));

	test.each([
		['<!-- 一 --><h1>二</h1><p>三</p><h2>四</h2>'],
		['<h1>二</h1><!-- 一 --><p>三</p><h2>四</h2>'],
		['<h1>二</h1><p>三<!-- 一 --></p><h2>四</h2>'],
	])('%s: a rule about the document and its sections reports what it does without the comment', async source => {
		expect(await reported(source)).toStrictEqual(await reported(source.replace('<!-- 一 -->', '')));
	});

	test('one after the last block does not keep back what is about the end of the document', async () => {
		const source = '<h1>二</h1><p>三</p><!-- 一 -->';
		expect(await reported(source)).toStrictEqual([
			{ ruleId: 'document', message: 'start', text: '二' },
			{ ruleId: 'document', message: 'end', text: '<' },
		]);
	});

	test.each([
		['<!-- 一 --><p>二</p>'],
		['<p>二</p><!-- 一 --><p>三</p>'],
		['<p>二<!-- 一 --></p>'],
		['<!-- 一 --><!-- 一 --><p>二</p><!-- 一 --><!-- 一 -->'],
	])('%s: nothing is reported about the comment itself', async source => {
		const read: string[] = [];
		const aboutComment: TextlintRuleModule = context => ({
			[context.Syntax.Html](node) {
				const comment = context.getSource(node);
				read.push(comment);
				context.report(node, new context.RuleError('all of it'));
				for (const index of [0, 1, comment.length - 1, comment.length]) {
					context.report(node, new context.RuleError(`${index}`, { index }));
				}
			},
		});
		expect(await lint(source, '.html', { rules: [{ ruleId: 'comment', rule: aboutComment }] })).toStrictEqual([]);
		expect(read).toStrictEqual(source.match(/<!--.*?-->/g));
	});

	test.each([
		['white space', /\s/g],
		['runs of white space', /\s+/g],
		['lines without a character', /^\s*$/gm],
		['pairs of white space', /\s{2}/g],
		['comments', /<!--.*?-->/g],
		['comments, with what is around them', /\s*<!--.*?-->\s*/g],
	])('a filter rule that allows %s does not take one for a directive', async (_, allowed) => {
		const allow: TextlintFilterRuleReporter = context => ({
			[context.Syntax.Document](node) {
				for (const { index, 0: raw } of context.getSource(node).matchAll(allowed)) {
					context.shouldIgnore([index, index + raw.length], {});
				}
			},
		});
		const source = '<!-- 一 --><p>ウエブ。</p><!-- 二 --><!-- 三 --><p>ウ<!-- 四 -->エブ。ウエブ。</p>';
		const messages = await lint(source, '.html', { filterRules: [{ ruleId: 'allow', rule: allow }] });
		expect(messages).toHaveLength(3);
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

	test('has nothing to say about the words of a table or of a caption, but about those of an item of a list', async () => {
		const table = '<table><caption>料金</caption><tr><th>品名</th><td>りんご</td></tr></table>';
		const lists = '<ul><li>りんご</li></ul><dl><dt>品名</dt><dd>りんご</dd></dl>';
		const others = '<figure><figcaption>図１</figcaption></figure><h1>見出し</h1><div>もっと見る…</div>';
		// TxtAST has a node for the item, so a rule can leave it out by itself
		expect(await reported(table + lists + others)).toStrictEqual(['りんご']);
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

	test('a byte order mark in the page, as that of a file that is put in it, is a character of the text', async () => {
		const source = '<body>\uFEFF<p>一、ウエブ。</p><p>ウエブ。</p></body>';
		expect((await lint(source, '.html')).map(({ index }) => index)).toStrictEqual([
			source.indexOf('ウエブ'),
			source.lastIndexOf('ウエブ'),
		]);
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

describe('a text that the source writes with other characters', () => {
	test.each([
		['a character reference in a word', '<p>一、ウ&#12456;ブ。</p>', ['ウ']],
		['a character reference between two words', '<p>ウエブ&amp;ウエブ。</p>', ['ウ', 'ウ']],
		['an emoji before the word', '<p>👩‍👩‍👧と𠮷野家、ウエブ。</p>', ['ウ']],
		['CRLF and an indentation', '<div>\r\n\t<p>\r\n\t\t一、\r\n\t\tウエブ。\r\n\t</p>\r\n</div>', ['ウ']],
	])('%s: the position is that of the word', async (_, source, texts) => {
		const messages = await lint(source, '.html');
		expect(describeMessages(source, messages).map(({ text }) => text)).toStrictEqual(texts);
		expect(messages[0]?.index).toBe(source.indexOf('ウ'));
		expect(messages.at(-1)?.index).toBe(source.lastIndexOf('ウ'));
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
		['.html', '<h2>一<em>二<a href="/">三</a></em><br>四</h2><ol start="2"><li><p>五</p><ul><li>六</ul></ol>'],
		['.html', '<blockquote>一<pre><code>\n  a\n</code></pre></blockquote><!-- 二 -->'],
		['.html', '<!-- 一 -->'],
		['.html', '<!--\r\n一\r二\n--><p>三<!-- 四 -->五</p><!---->'],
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

	test.each([
		['strong', '**', '**', '<strong>', '</strong>'],
		['em', '*', '*', '<em>', '</em>'],
		['link', '[', '](/x)', '<a href="/x">', '</a>'],
	])(
		'a sentence that ends in a %s is one with the next for the rules that split the text',
		async (_, open, close, startTag, endTag) => {
			const rules = [{ ...SENTENCE_LENGTH, options: { max: 12 } }];
			const messagesOf = async (source: string, extension: string) =>
				(await lint(source, extension, { rules })).map(({ message }) => message);
			const markdown = await messagesOf(`${open}一つ目の文です。${close} 二つ目の文です。`, '.markdown');
			expect(markdown).toHaveLength(1);
			expect(
				await messagesOf(`<p>${startTag}一つ目の文です。${endTag} 二つ目の文です。</p>`, '.html'),
			).toStrictEqual(markdown);
			expect(await messagesOf('<p><b>一つ目の文です。</b> 二つ目の文です。</p>', '.html')).toStrictEqual([]);
		},
	);

	test('the presets report the same in links, headings, lists, quotations and code', async () => {
		const presets = ['ja-technical-writing', 'ja-spacing'].flatMap(name => {
			const { rules, rulesConfig } = load(`textlint-rule-preset-${name}`);
			return Object.keys(rules).map(id => ({
				ruleId: `${name}/${id}`,
				rule: rules[id],
				options: rulesConfig[id],
			}));
		});
		const markdown = `## ウエブ の見出し

詳しくは[ウエブ](/x)を見ることができる。**ウエブ** は、とても、とても、とても、とても良いです！次の\`code\`  
行。

3. 一つ目です。
4. 二つ目は English で見れる

   - ウエブ

> 引用は食べれる。

\`\`\`js
const a = 'ウエブ';
\`\`\`

最後の文です`;
		const html = `<h2>ウエブ の見出し</h2>
<p>詳しくは<a href="/x">ウエブ</a>を見ることができる。<strong>ウエブ</strong> は、とても、とても、とても、とても良いです！次の<code>code</code><br />
行。</p>
<ol start="3">
	<li>一つ目です。</li>
	<li><p>二つ目は English で見れる</p><ul><li>ウエブ</li></ul></li>
</ol>
<blockquote>引用は食べれる。</blockquote>
<pre><code class="language-js">const a = 'ウエブ';</code></pre>
<p>最後の文です</p>`;
		const jsx = `const a = <article>${html.replace('"3"', '{3}')}</article>;`;

		const reported = async (source: string, extension: string) =>
			describeMessages(source, await lint(source, extension, { rules: [PRH, ...presets] }));
		const expected = await reported(markdown, '.markdown');
		expect([...new Set(expected.map(({ ruleId }) => ruleId))].toSorted()).toStrictEqual([
			'ja-spacing/ja-space-between-half-and-full-width',
			'ja-technical-writing/arabic-kanji-numbers',
			'ja-technical-writing/ja-no-mixed-period',
			'ja-technical-writing/max-ten',
			'ja-technical-writing/no-dropping-the-ra',
			'ja-technical-writing/no-exclamation-question-mark',
			'ja-technical-writing/no-mix-dearu-desumasu',
			'prh',
		]);
		expect(await reported(html, '.html')).toStrictEqual(expected);
		expect(await reported(jsx, '.tsx')).toStrictEqual(expected);

		const treesOf = async (source: string, extension: string) =>
			(await toAST(source, extension)).ast.children.map(child => treeOf(child));
		expect(await treesOf(jsx, '.tsx')).toStrictEqual(await treesOf(html, '.html'));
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
 * What a rule would fix is in the text that the plugin gives, without the markup, and not in the file. So no diagnostic
 * has a fix, the plugin says that it supports none, and textlint gives the source as the output.
 */
describe('fix', () => {
	/** The same rule under another name: textlint asks the plugin for the diagnostics of each rule that can fix. */
	const WORDS: TextlintKernelRule = { ...PRH, ruleId: 'words' };

	const unfixable = '<p>ウ<b>エブ</b>の一つ目の文は、とても長い。</p>';

	test.each([
		['it has something to fix', '<p>ウエブ。</p>'],
		['it has nothing to fix', '<p>ウェブ。</p>'],
	])('gives the source when a rule can fix, and %s', async (_, source) => {
		await expect(kernel.fixText(source, kernelOptions('.html'))).resolves.toHaveProperty('output', source);
	});

	test('gives the source when no rule can fix', async () => {
		const result = await kernel.fixText('<p>ウエブ。</p>', kernelOptions('.html', { rules: [SENTENCE_LENGTH] }));
		expect(result.output).toBe('<p>ウエブ。</p>');
	});

	test.each([
		['a tag is in the word to fix', '<p>ウ<b>エブ</b>。</p>', [PRH], [['prh', 3]]],
		[
			'two rules can fix',
			'<p>ウエブ。</p><p>ウエブ。</p>',
			[PRH, WORDS],
			[
				['prh', 3],
				['prh', 14],
				['words', 3],
				['words', 14],
			],
		],
		// textlint runs the rules that can fix alone
		['one of the rules can fix', unfixable, [SENTENCE_LENGTH, PRH], [['prh', 3]]],
		['none of the rules that have something to say can fix', unfixable, [SENTENCE_LENGTH], []],
		['there is no rule', '<p>ウエブ。</p>', [], []],
		['the file has no markup', 'ウエブ。', [PRH], [['prh', 0]]],
		[
			'the file has other characters than the text',
			'\uFEFF<p>\r\n  &lt;ウエブ&gt;\r\n</p>\r\n',
			[PRH],
			[['prh', 11]],
		],
	] as const)('gives the source and what remains when %s', async (_, source, rules, remaining) => {
		const result = await kernel.fixText(source, kernelOptions('.html', { rules }));
		expect(result.output).toBe(source);
		expect(result.applyingMessages).toStrictEqual([]);
		expect(result.remainingMessages.map(({ ruleId, index }) => [ruleId, index])).toStrictEqual(remaining);
	});

	/** The text of a file without markup is the source, so that nothing but the word of the plugin keeps textlint from it. */
	test('is not applied even if a diagnostic had one', async () => {
		class Fixing extends plugin.Processor {
			override processor(extension: string) {
				const { postProcess, ...rest } = super.processor(extension);
				return {
					...rest,
					postProcess: (...args: Parameters<typeof postProcess>) => {
						const result = postProcess(...args);
						const messages = result.messages.map(message => ({
							...message,
							fix: { range: [0, 3] as const, text: 'ウェブ' },
						}));
						return { ...result, messages };
					},
				};
			}
		}
		const options = kernelOptions('.html');
		const plugins = [{ pluginId: '@markuplint/markup', plugin: { Processor: Fixing } }];
		const result = await kernel.fixText('ウエブ。', { ...options, plugins });
		expect(result.output).toBe('ウエブ。');
		expect(result.remainingMessages).toHaveLength(1);
	});

	test('a file with an error of syntax has no output', async () => {
		await expect(kernel.fixText('const a = <p>一</div>;', kernelOptions('.tsx'))).rejects.toThrow('cannot be read');
	});

	test('a diagnostic of lint has no fix, which would be for a text that is not the source', async () => {
		const messages = await lint('<p>ウエブ。</p>', '.html');
		expect(messages).toHaveLength(1);
		expect(messages[0]).not.toHaveProperty('fix');
	});
});

describe('the names and descriptions of elements', () => {
	/** A rule that says a number about the whole document. */
	const length: TextlintRuleModule = context => {
		let count = 0;
		return {
			[context.Syntax.Str](node) {
				count += node.value.length;
			},
			[context.Syntax.DocumentExit](node) {
				context.report(node, new context.RuleError(`${count} characters`));
			},
		};
	};

	/** Where each diagnostic points at, and by which rule. */
	const places = async (source: string, partialTextRules: readonly string[] = []) =>
		(await lint(source, '.html', { rules: [PRH], partialTextRules })).map(({ ruleId, range }) => [
			ruleId,
			range?.[0],
		]);

	test.each([
		['alt', '<p><img alt="ウエブ">を見る。</p>'],
		['aria-label', '<p><span role="img" aria-label="ウエブ"></span>を見る。</p>'],
		['aria-description', '<p aria-description="ウエブ。">一。</p>'],
		['title', '<p title="ウエブ。">一。</p>'],
		['a name over words', '<p><span role="button" aria-label="ウエブ">こちら</span>を見る。</p>'],
	])('%s: a word is reported where the attribute has it', async (_, source) => {
		expect(await places(source)).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test.each([
		['the alternative of an image that is all a paragraph has', '<p><img alt="ウエブ"></p>'],
		['a placeholder', '<input placeholder="ウエブ">'],
	])('%s: a word in a label is reported when the rule is named', async (_, source) => {
		expect(await places(source)).toStrictEqual([]);
		expect(await places(source, ['prh'])).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test('the name of a link is the text of the link, which prh reads when it is told to', async () => {
		const source = '<p><a href="/" aria-label="ウエブ"></a>を見る。</p>';
		expect(await places(source)).toStrictEqual([]);
		const rules = [{ ...PRH, options: { rulePaths: ['./prh.yml'], checkLink: true } }];
		expect((await lint(source, '.html', { rules })).map(({ range }) => range?.[0])).toStrictEqual([
			source.indexOf('ウエブ'),
		]);
	});

	test('a word that both readings have is told once', async () => {
		const source = '<p>ウエブの<a href="/" aria-label="料金">詳細</a>。</p>';
		expect(await places(source)).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test('a word in what aria-labelledby refers to is told where it is written', async () => {
		const source = '<p><span role="img" aria-labelledby="i"></span>を見る。</p><p id="i">ウエブ。</p>';
		expect(await places(source)).toStrictEqual([['prh', source.indexOf('ウエブ')]]);
	});

	test('nothing is said of the whole document that has a reading of the names', async () => {
		const rules = [{ ruleId: 'length', rule: length }];
		const without = await lint('<p>一。</p><p>二。</p>', '.html', { rules });
		const withName = await lint('<p><a href="/" aria-label="N">一</a>。</p><p>二。</p>', '.html', { rules });
		expect(without.map(({ message }) => message)).toStrictEqual(['4 characters']);
		expect(withName).toStrictEqual([]);
	});

	test('the presets say nothing of an image that is all a paragraph has', async () => {
		const rules = ['ja-technical-writing', 'ja-spacing'].flatMap(name => {
			const preset = load(`textlint-rule-preset-${name}`);
			return Object.keys(preset.rules).map(id => ({
				ruleId: `${name}/${id}`,
				rule: preset.rules[id],
				options: preset.rulesConfig[id],
			}));
		});
		expect(
			await lint('<p><img alt="外観写真"></p><p><a href="/"><img alt="詳細"></a></p>', '.html', { rules }),
		).toStrictEqual([]);
	});
});
