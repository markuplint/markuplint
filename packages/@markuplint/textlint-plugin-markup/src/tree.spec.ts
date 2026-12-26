import type { Tree } from '../test/tree.js';

import { parser as alpineParser } from '@markuplint/alpine-parser';
import alpineSpec from '@markuplint/alpine-spec';
import { parser as ejsParser } from '@markuplint/ejs-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument, dummySchemas } from '@markuplint/ml-core';
import { schemaToSpec } from '@markuplint/ml-spec';
import { parser as vueParser } from '@markuplint/vue-parser';
import vueSpec from '@markuplint/vue-spec';
import { test as assertTxtAST } from '@textlint/ast-tester';
import { describe, expect, test } from 'vitest';

import { treeOf } from '../test/tree.js';
import { project } from './projection.js';
import { readProse } from './prose.js';

const pretenders = [
	{ selector: 'Item', as: 'li' },
	{ selector: 'Items', as: { element: '#fragment', contents: [{ slot: true }] } },
	{ selector: 'Rest', as: { element: '#fragment', contents: [{ dynamic: true }] } },
	{ selector: 'WithoutChildren', as: { element: 'div', contents: [{ text: '以上' }], slots: null } },
	{ selector: 'Fixed', as: { element: 'span', contents: [{ text: '以上' }], slots: null } },
	{ selector: 'Strong', as: 'strong' },
	{ selector: 'Break', as: { element: 'p', contents: [{ slot: true }, { element: 'br' }, { text: '以上' }] } },
] as const;

function readTree(document: ReturnType<typeof createTestDocument>): readonly Tree[] {
	const { ast } = project(readProse(document));
	assertTxtAST({ ...ast });
	return ast.children.map(child => treeOf(child));
}

/** The nodes in the document of the AST. */
const treeOfHTML = (source: string) => readTree(createTestDocument(source));
const treeOfJSX = (source: string) =>
	readTree(createTestDocument(`const a = ${source};`, { parser: jsxParser, pretenders }));

const [htmlSpec] = dummySchemas();
const languages = {
	alpine: { parser: alpineParser, specs: schemaToSpec([htmlSpec, alpineSpec]) },
	ejs: { parser: ejsParser },
	vue: { parser: vueParser, specs: schemaToSpec([htmlSpec, vueSpec]) },
} as const;
const treeOfTemplate = (language: keyof typeof languages, source: string) =>
	readTree(createTestDocument(source, languages[language]));

const link = (url: string) => ({ url });

describe('what an element says of its words', () => {
	test.each<[source: string, content: readonly Tree[], ...asides: readonly Tree[]]>([
		['一<a href="/">二</a>三', ['一', ['Link', link('/'), '二'], '三']],
		[
			'一<a href="/" title="四">二</a>三',
			['一', ['Link', { title: '四', url: '/' }, '二'], '三'],
			['Paragraph', '四'],
		],
		['一<em>二</em>三', ['一', ['Emphasis', '二'], '三']],
		['一<strong>二</strong>三', ['一', ['Strong', '二'], '三']],
		['一<del>二</del>三', ['一', ['Delete', '二'], '三']],
		['一<s>二</s>三', ['一', ['Delete', '二'], '三']],
		['一<code>二</code>三', ['一', ['Code', '二'], '三']],
		['一<br>二', ['一', ['Break'], '二']],
		// It is no link
		['一<a>二</a>三', ['一二三']],
		// No node of TxtAST says what they say
		['一<b>二</b><i>三</i><ins>四</ins>', ['一二三四']],
	])('<p>%s</p>', (source, content, ...asides) => {
		expect(treeOfHTML(`<p>${source}</p>`)).toStrictEqual([['Paragraph', ...content], ...asides]);
	});

	test.each<[source: string, content: readonly Tree[]]>([
		['<strong>一<em>二</em></strong>', [['Strong', '一', ['Emphasis', '二']]]],
		['<strong><em>一</em>二</strong>', [['Strong', ['Emphasis', '一'], '二']]],
		['<em><b>一</b>二</em>', [['Emphasis', '一二']]],
		[
			'<em>一</em><em>二</em>',
			[
				['Emphasis', '一'],
				['Emphasis', '二'],
			],
		],
		['<a href="/"><strong>一</strong><br>二</a>', [['Link', link('/'), ['Strong', '一'], ['Break'], '二']]],
		// All that is in a code is code
		['<code>一<em>二</em><a href="/">三</a><br>四</code>', [['Code', '一二三\n四']]],
		['<strong><code>一</code></strong>', [['Strong', ['Code', '一']]]],
		// The marks around a quotation are of the element that the quotation is in
		['<em><q>あ</q></em>い', [['Emphasis', '「あ」'], 'い']],
		[
			'<code>一</code><code>二</code>',
			[
				['Code', '一'],
				['Code', '二'],
			],
		],
	])('one in another one: <p>%s</p>', (source, content) => {
		expect(treeOfHTML(`<p>${source}</p>`)).toStrictEqual([['Paragraph', ...content]]);
	});

	test('no link is in a link', () => {
		// The parser of HTML ends the first one before the second one, and that of JSX does not
		expect(treeOfHTML('<p><a href="/a">一<a href="/b">二</a></a></p>')).toStrictEqual([
			['Paragraph', ['Link', link('/a'), '一'], ['Link', link('/b'), '二']],
		]);
		expect(treeOfJSX('<p><a href="/a">一<em><a href="/b">二</a></em></a></p>')).toStrictEqual([
			['Paragraph', ['Link', link('/a'), '一', ['Emphasis', '二']]],
		]);
	});

	test('an element without a word is no node', () => {
		expect(treeOfHTML('<p>一<b> </b><em> 二 </em></p>')).toStrictEqual([
			['Paragraph', '一'],
			['Paragraph', ['Emphasis', '二']],
		]);
	});

	test('the white space at the edge of an element is that of the first one', () => {
		expect(treeOfHTML('<p>a <em> b </em> c</p>')).toStrictEqual([['Paragraph', 'a ', ['Emphasis', 'b '], 'c']]);
		expect(treeOfHTML('<p>一\n<em>\n二\n</em>\n三</p>')).toStrictEqual([
			['Paragraph', '一', ['Emphasis', '二'], '三'],
		]);
	});

	test('a link that has paragraphs is in each of them', () => {
		expect(treeOfHTML('<a href="/">一<div>二</div><div>三</div></a>')).toStrictEqual([
			['Paragraph', ['Link', link('/'), '一']],
			['Paragraph', ['Link', link('/'), '二']],
			['Paragraph', ['Link', link('/'), '三']],
		]);
	});

	// The parser of HTML makes such an element again in the block that ends the paragraph
	test.each<[source: string, ...content: readonly Tree[]]>([
		['<p><a href="/"><div>一</div></a></p>', ['Paragraph', ['Link', link('/'), '一']]],
		[
			'<p><a href="/" title="四">一<p>二</a>三',
			['Paragraph', ['Link', { title: '四', url: '/' }, '一']],
			['Paragraph', '四'],
			['Paragraph', ['Link', { title: '四', url: '/' }, '二'], '三'],
		],
		[
			'<a href="/a">一<p>二<a href="/b">三</a></p></a>',
			['Paragraph', ['Link', link('/a'), '一']],
			['Paragraph', ['Link', link('/a'), '二'], ['Link', link('/b'), '三']],
		],
		['<p><a>一<p>二</a>三', ['Paragraph', '一'], ['Paragraph', '二三']],
		['<p><em>一<p>二</em>三', ['Paragraph', ['Emphasis', '一']], ['Paragraph', ['Emphasis', '二'], '三']],
	])('one that a block in it ends goes on in the block: %s', (source, ...content) => {
		expect(treeOfHTML(source)).toStrictEqual(content);
	});

	test('a paragraph with an image that says nothing is not cut', () => {
		expect(treeOfHTML('<p>一<em>二<img alt="">三</em></p>')).toStrictEqual([
			['Paragraph', '一', ['Emphasis', '二三']],
		]);
	});

	test('a paragraph that is cut has it in each part', () => {
		expect(treeOfHTML('<p>一<em>二<img src="a">三</em></p>')).toStrictEqual([
			['Paragraph', '一', ['Emphasis', '二']],
			['Paragraph', ['Emphasis', '三']],
		]);
	});

	test('a component is what it renders', () => {
		expect(treeOfJSX('<p>一<Strong>二</Strong></p>')).toStrictEqual([['Paragraph', '一', ['Strong', '二']]]);
	});

	test.each<[source: string, ...content: readonly Tree[]]>([
		['<code hidden>二</code>', ['Code', '二']],
		['<a href="/" popover>二</a>', ['Link', link('/'), '二']],
		['<em hidden><strong>二</strong></em>', ['Emphasis', ['Strong', '二']]],
		['<svg><a href="/"><text>二</text></a></svg>', ['Link', link('/'), '二']],
	])('one that cuts the text has it all the same: %s', (source, ...content) => {
		expect(treeOfHTML(`<p>一${source}</p>`)).toStrictEqual([
			['Paragraph', '一'],
			['Paragraph', ...content],
		]);
	});
});

describe('a link whose address is not told', () => {
	test.each([
		['<p>一<a href={b}>二</a>三</p>'],
		['<p>一<a {...b}>二</a>三</p>'],
		['<p>一<a href={b}><em>二</em></a>三</p>'],
	])('%s: the text does not go on through it, and there is no link', source => {
		const blocks = readProse(createTestDocument(`const a = ${source};`, { parser: jsxParser }));
		expect(blocks.map(({ isPartial }) => isPartial)).toStrictEqual([true, true, true]);
		expect(JSON.stringify(treeOfJSX(source))).not.toContain('Link');
	});

	test.each([['<p>一<a href="<%= b %>">二<p>三</a>四</p>'], ['<p>一<a <%= b %>>二<p>三</a>四</p>']])(
		'%s: it is not told in the block that the link goes on in either',
		source => {
			const blocks = readProse(createTestDocument(source, { parser: ejsParser }));
			expect(blocks.map(({ isPartial }) => isPartial)).toStrictEqual([true, true, true, true]);
			expect(JSON.stringify(treeOfTemplate('ejs', source))).not.toContain('Link');
		},
	);

	test('one that has all the words of a paragraph: they are not known to be the whole of it', () => {
		const blocks = readProse(createTestDocument('const a = <p><a href={b}>一</a></p>;', { parser: jsxParser }));
		expect(blocks.map(({ isPartial }) => isPartial)).toStrictEqual([true]);
	});

	test('a paragraph in it is a whole one', () => {
		const blocks = readProse(createTestDocument('const a = <a href={b}><p>一</p></a>;', { parser: jsxParser }));
		expect(blocks.map(({ isPartial }) => isPartial)).toStrictEqual([false]);
		expect(treeOfJSX('<a href={b}><p>一</p></a>')).toStrictEqual([['Paragraph', '一']]);
	});
});

describe('the end of a line', () => {
	test.each<[source: string, content: readonly Tree[]]>([
		['一 <br> 二', ['一', ['Break'], '二']],
		['一\n<br>\n二', ['一', ['Break'], '二']],
		['a <br>\n<b> b</b>', ['a', ['Break'], 'b']],
		['一<br><br>二', ['一', ['Break'], ['Break'], '二']],
		['一<br> <br>二', ['一', ['Break'], ['Break'], '二']],
		['<br>一<br>', ['一']],
		['<br><br>一<br> <br> ', ['一']],
		['<em>一<br></em>二', [['Emphasis', '一', ['Break']], '二']],
	])('<p>%s</p>', (source, content) => {
		expect(treeOfHTML(`<p>${source}</p>`)).toStrictEqual([['Paragraph', ...content]]);
	});

	test('comes from the tag', () => {
		const source = '<p>一<br>二</p>';
		const { text, map } = project(readProse(createTestDocument(source)));
		expect(text).toBe('一\n二');
		expect(map.originOf([1, 2])?.range).toStrictEqual([source.indexOf('<br>'), source.indexOf('二')]);
	});

	test('one of a component is none of the file', () => {
		const document = createTestDocument('const a = <Break>一</Break>;', { parser: jsxParser, pretenders });
		const { text, map } = project(readProse(document));
		expect(text).toBe('一\n以上');
		expect(map.originOf([1, 2])).toBeNull();
	});

	test('one that may be hidden cuts the text', () => {
		expect(treeOfHTML('<p>一<br hidden>二</p>')).toStrictEqual([
			['Paragraph', '一'],
			['Paragraph', '二'],
		]);
	});
});

describe('a heading', () => {
	test.each([1, 2, 3, 4, 5, 6])('h%d has its level', depth => {
		expect(treeOfHTML(`<h${depth}>一<em>二</em></h${depth}>`)).toStrictEqual([
			['Header', { depth }, '一', ['Emphasis', '二']],
		]);
	});

	test('the mark of a note in it is none', () => {
		expect(treeOfHTML('<h2>見出し<sup>※1</sup></h2>')).toStrictEqual([
			['Header', { depth: 2 }, '見出し'],
			['Paragraph', '※1'],
		]);
	});

	test('what is given to a component in it, and is not rendered, is none', () => {
		expect(treeOfJSX('<h2>一<Fixed>二</Fixed></h2>')).toStrictEqual([
			['Header', { depth: 2 }, '一以上'],
			['Paragraph', '二'],
		]);
	});

	test('one whose words are not all told is one for each part', () => {
		expect(treeOfJSX('<h2>一{b}二</h2>')).toStrictEqual([
			['Header', { depth: 2 }, '一'],
			['Header', { depth: 2 }, '二'],
		]);
	});
});

describe('a list', () => {
	const item = (...content: readonly Tree[]): Tree => ['ListItem', ...content];

	test.each<[source: string, facts: Readonly<Record<string, unknown>>]>([
		['<ul><li>一<li>二</ul>', { ordered: false }],
		['<menu><li>一<li>二</menu>', { ordered: false }],
		['<ol><li>一<li>二</ol>', { ordered: true, start: 1 }],
		['<ol start="4"><li>一<li>二</ol>', { ordered: true, start: 4 }],
		['<ol reversed><li>一<li>二</ol>', { ordered: true }],
	])('%s', (source, facts) => {
		expect(treeOfHTML(source)).toStrictEqual([
			['List', facts, item(['Paragraph', '一']), item(['Paragraph', '二'])],
		]);
	});

	test('one in an item is in it', () => {
		expect(treeOfHTML('<ul><li>一<ol><li>二</ol>三<li>四</ul>')).toStrictEqual([
			[
				'List',
				{ ordered: false },
				item(
					['Paragraph', '一'],
					['List', { ordered: true, start: 1 }, item(['Paragraph', '二'])],
					['Paragraph', '三'],
				),
				item(['Paragraph', '四']),
			],
		]);
	});

	test('two lists are two', () => {
		const list: Tree = ['List', { ordered: false }, item(['Paragraph', '一'])];
		expect(treeOfHTML('<ul><li>一</ul><ul><li>一</ul>')).toStrictEqual([list, list]);
	});

	test('an element of SVG is none, whatever its name is', () => {
		expect(treeOfJSX('<svg><ul><li>一</li></ul></svg>')).toStrictEqual([['Paragraph', '一']]);
	});

	test('an item without a word is none', () => {
		expect(treeOfHTML('<ul><li><img alt=""><li>一</ul>')).toStrictEqual([
			['List', { ordered: false }, item(['Paragraph', '一'])],
		]);
	});

	test.each([
		['<ol start="3"><Unknown /><li>一</li></ol>'],
		['<ol>{b}<li>一</li></ol>'],
		['<ol>{b.map(c => <Unknown />)}<li>一</li></ol>'],
		['<ol>{b.map(c => <li>一</li>)}</ol>'],
		['<ol>{b && <li>一</li>}</ol>'],
		['<ol>{b ? <li value="5">一</li> : <Unknown />}</ol>'],
		['<ol><Rest /><li>一</li></ol>'],
		['<ol><my-item>{b}</my-item><li>一</li></ol>'],
		// It can write one there
		['<ol><script>{b}</script><li>一</li></ol>'],
		['<ol><li hidden>{b}</li><li>一</li></ol>'],
		['<ol><li hidden value="5">一</li></ol>'],
		['<ol><div hidden>{b}</div><li>一</li></ol>'],
		['<ol><div>{b}<li>一</li></div></ol>'],
		['<ol><WithoutChildren><li>一</li></WithoutChildren></ol>'],
		// What the component gives to its `li` is not told
		['<ol><Item>一</Item></ol>'],
	])('%s: the number is not told, as something can be the first item, or can give it another number', source => {
		expect(treeOfJSX(source)).toStrictEqual([['List', { ordered: true }, item(['Paragraph', '一'])]]);
	});

	test.each([
		['<ol>{/* b */}<li>一</li></ol>', 1],
		['<ol>{" "}<li>一</li></ol>', 1],
		['<ol><><li>一</li></></ol>', 1],
		['<ol><Items><li>一</li></Items></ol>', 1],
		['<ol><ul>{b}</ul><li>一</li></ol>', 1],
		['<ol><div><li value="7">一</li></div></ol>', 7],
		['<ol start={7}><div><li>一</li></div></ol>', 7],
	])('%s: nothing before the item can be one, so the number is told', (source, start) => {
		expect(treeOfJSX(source)).toStrictEqual([['List', { ordered: true, start }, item(['Paragraph', '一'])]]);
	});

	test.each<[language: keyof typeof languages, source: string]>([
		['alpine', '<ol x-html="a"><li>一</li><li>二</li></ol>'],
		['ejs', '<ol><% if (a) { %><li>一</li><% } %><li>二</li></ol>'],
		['ejs', '<% if (a) { %><ol><li>一<% } %></li><li>二</li></ol>'],
		['ejs', '<% if (a) { %><ol><% } %><li>一</li><li>二</li></ol>'],
		['vue', '<template><ol><li v-if="a">一</li><li>二</li></ol></template>'],
	])('%s: %s: the number is not told, as something else can be there', (language, source) => {
		expect(treeOfTemplate(language, source)).toStrictEqual([
			['List', { ordered: true }, item(['Paragraph', '一']), item(['Paragraph', '二'])],
		]);
	});

	test('the number of the first item is told when that item is there', () => {
		expect(treeOfHTML('<ol start="3"><li><img alt=""><li>一</ol>')).toStrictEqual([
			['List', { ordered: true }, item(['Paragraph', '一'])],
		]);
		expect(treeOfHTML('<ol><li>一</li>二<li>三</ol>')).toStrictEqual([
			['List', { ordered: true, start: 1 }, item(['Paragraph', '一'])],
			['Paragraph', '二'],
			['List', { ordered: true }, item(['Paragraph', '三'])],
		]);
	});

	test('what is no item divides the list', () => {
		expect(treeOfHTML('<ul><li>一</li>二<li>三</ul>')).toStrictEqual([
			['List', { ordered: false }, item(['Paragraph', '一'])],
			['Paragraph', '二'],
			['List', { ordered: false }, item(['Paragraph', '三'])],
		]);
	});

	test('an item whose list is in another file is in one that does not say whether it has numbers', () => {
		expect(treeOfJSX('<li>一</li>')).toStrictEqual([['List', item(['Paragraph', '一'])]]);
	});

	describe('the items of a list that is in another file', () => {
		const [one, two] = [item(['Paragraph', '一']), item(['Paragraph', '二'])];

		test.each([
			['<><li>一</li><li>二</li></>'],
			['<><li>一</li>{b && <li>二</li>}</>'],
			['<Unknown><li>一</li><li>二</li></Unknown>'],
			['<div><li>一</li><li>二</li></div>'],
		])('%s: those that are beside each other are in one', source => {
			expect(treeOfJSX(source)).toStrictEqual([['List', one, two]]);
		});

		test.each([
			['b ? <li>一</li> : <li>二</li>'],
			['<><div><li>一</li></div><div><li>二</li></div></>'],
			['<><li>一</li></>; const c = <><li>二</li></>'],
		])('%s: those that are not are in two', source => {
			expect(treeOfJSX(source)).toStrictEqual([
				['List', one],
				['List', two],
			]);
		});

		test('the list is in what the items are in', () => {
			expect(treeOfJSX('<blockquote><li>一</li><li>二</li></blockquote>')).toStrictEqual([
				['BlockQuote', ['List', one, two]],
			]);
		});

		test('in HTML, the end tag of the list ends it', () => {
			expect(treeOfHTML('<li>一</li><li>二</li>')).toStrictEqual([['List', one, two]]);
			expect(treeOfHTML('<li>一</li></ul><li>二</li>')).toStrictEqual([
				['List', one],
				['List', two],
			]);
		});
	});

	test('the items that an expression gives, and a component that is one', () => {
		expect(treeOfJSX('<ul>{b.map(c => <li>一</li>)}<Item>二</Item></ul>')).toStrictEqual([
			['List', { ordered: false }, item(['Paragraph', '一']), item(['Paragraph', '二'])],
		]);
	});
});

describe('a quotation', () => {
	test('has the paragraphs in it', () => {
		expect(treeOfHTML('<blockquote><p>一</p><h2>二</h2><ul><li>三</ul>四</blockquote>')).toStrictEqual([
			[
				'BlockQuote',
				['Paragraph', '一'],
				['Header', { depth: 2 }, '二'],
				['List', { ordered: false }, ['ListItem', ['Paragraph', '三']]],
				['Paragraph', '四'],
			],
		]);
	});

	test('one in another one', () => {
		expect(treeOfHTML('<blockquote><blockquote>一</blockquote>二</blockquote>')).toStrictEqual([
			['BlockQuote', ['BlockQuote', ['Paragraph', '一']], ['Paragraph', '二']],
		]);
	});
});

describe('the code in a pre', () => {
	test.each<[source: string, content: readonly Tree[]]>([
		['<pre><code>a\n  b</code></pre>', [['CodeBlock', 'a\n  b']]],
		['<pre><code class="language-js">a</code></pre>', [['CodeBlock', { lang: 'js' }, 'a']]],
		['<pre>\n<code>\n  \n\ta\n  b\n\n</code>\n</pre>', [['CodeBlock', '\ta\n  b']]],
		['<pre><code><b>  a</b>\r\n<span>b</span></code></pre>', [['CodeBlock', '  a\nb']]],
		['<pre><code>\n  <b>a</b> b</code></pre>', [['CodeBlock', '  a b']]],
		['<pre><code>a<br>b</code></pre>', [['CodeBlock', 'a\nb']]],
		['<pre><code><em>a</em> <a href="/">b</a></code></pre>', [['CodeBlock', 'a b']]],
		['<pre><code> \n </code></pre>', []],
		// They are texts whose white space counts, and not known to be code
		['<pre>a\n  b</pre>', [['Paragraph', 'a\n  b']]],
		['<pre>\n  a <code>b</code></pre>', [['Paragraph', 'a ', ['Code', 'b']]]],
	])('%j', (source, content) => {
		expect(treeOfHTML(source)).toStrictEqual(content);
	});

	test('the language is that of a code that goes on in the pre', () => {
		expect(treeOfHTML('<p><code class="language-js">a<pre>b</pre></code>')).toStrictEqual([
			['Paragraph', ['Code', 'a']],
			['CodeBlock', { lang: 'js' }, 'b'],
		]);
	});

	test('an element that cannot be in it cuts it', () => {
		const source = '<pre><code class="language-js">a<div>b</div></code></pre>';
		expect(treeOfHTML(source)).toStrictEqual([
			['CodeBlock', { lang: 'js' }, 'a'],
			['CodeBlock', { lang: 'js' }, 'b'],
		]);
		expect(readProse(createTestDocument(source)).map(({ isPartial }) => isPartial)).toStrictEqual([true, true]);
	});

	test('the mark of a note in it is none', () => {
		expect(treeOfHTML('<pre><code>文です。<sup>1</sup></code></pre>')).toStrictEqual([
			['CodeBlock', '文です。'],
			['Paragraph', ['Code', '1']],
		]);
	});

	test('an expression in it cuts it', () => {
		expect(treeOfJSX('<pre><code>a{b}c</code></pre>')).toStrictEqual([
			['CodeBlock', 'a'],
			['CodeBlock', 'c'],
		]);
	});
});

test('the ranges are those of the projected text', () => {
	const { text, ast } = project(readProse(createTestDocument('<ul><li>一<a href="/">二</a></ul><h2>三</h2>')));
	expect(text).toBe('一二\n\n三');
	const [list, header] = ast.children;
	expect(list).toMatchObject({
		type: 'List',
		raw: '一二',
		range: [0, 2],
		loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 2 } },
		children: [
			{
				range: [0, 2],
				children: [{ range: [0, 2], children: [{ range: [0, 1] }, { range: [1, 2], raw: '二' }] }],
			},
		],
	});
	expect(header).toMatchObject({ raw: '三', range: [4, 5], loc: { start: { line: 3, column: 0 } } });
});
