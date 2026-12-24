import { parser as astroParser } from '@markuplint/astro-parser';
import { HtmlParser } from '@markuplint/html-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument } from '@markuplint/ml-core';
import { describe, expect, test } from 'vitest';

import { readProse } from './prose.js';

const pretenders = [
	{ selector: 'Text', as: 'p' },
	{ selector: 'Inline', as: 'span' },
	{ selector: 'WithIcon', as: { element: 'span', contents: [{ element: 'i' }, { slot: true }] } },
	{ selector: 'WithTitle', as: { element: 'p', contents: [{ element: 'strong' }, { slot: true }] } },
	{ selector: 'WithoutChildren', as: { element: 'span', slots: null } },
] as const;

const readHTML = (source: string) => readProse(createTestDocument(source));
const readJSX = (source: string) => readProse(createTestDocument(source, { parser: jsxParser, pretenders }));
const readAstro = (source: string) => readProse(createTestDocument(source, { parser: astroParser }));

const textOf = (blocks: ReturnType<typeof readProse>) =>
	blocks.map(({ chunks, isPartial }) => ({ text: chunks.map(({ text }) => text).join(''), isPartial }));

const whole = (text: string) => ({ text, isPartial: false });
const partial = (text: string) => ({ text, isPartial: true });

describe('paragraphs', () => {
	test.each([
		['<p>一つ目。</p>', [whole('一つ目。')]],
		['<div>一つ目。<div>二つ目。</div>三つ目。</div>', [whole('一つ目。'), whole('二つ目。'), whole('三つ目。')]],
		['<div><div><div>一つ目。</div></div></div>', [whole('一つ目。')]],
		['<div>ウ<abbr>エ</abbr><b><i>ブ</i></b>。</div>', [whole('ウエブ。')]],
		['<div>ウ<!-- comment -->エブ</div>', [whole('ウエブ')]],
		['<ul><li>一つ目<li>二つ目</ul>', [whole('一つ目'), whole('二つ目')]],
		['<dl><dt>語<dd>意味</dl>', [whole('語'), whole('意味')]],
		['<table><tr><th>一つ目<td>二つ目</table>', [whole('一つ目'), whole('二つ目')]],
		['<p>一つ目。\n<p>二つ目。', [whole('一つ目。'), whole('二つ目。')]],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([[''], ['<p></p>'], ['<div> <!-- comment --> <div></div> </div>'], ['<p><img alt="ウエブ"></p>']])(
		'%j has none',
		source => {
			expect(readHTML(source)).toStrictEqual([]);
		},
	);
});

describe('the top level', () => {
	test('is read as an element that takes flow content', () => {
		expect(textOf(readHTML('ウ<b>エブ</b>。<p>二つ目。</p>三つ目。'))).toStrictEqual([
			whole('ウエブ。'),
			whole('二つ目。'),
			whole('三つ目。'),
		]);
	});

	test('the elements that code stands between are apart', () => {
		expect(textOf(readJSX('const a = <b>ウ</b>, b = <b>エブ</b>;'))).toStrictEqual([whole('ウ'), whole('エブ')]);
	});

	test('an element in an attribute is apart from the element that has the attribute', () => {
		expect(textOf(readJSX('const a = <Foo icon={<p>中</p>}><p>外</p></Foo>;'))).toStrictEqual([
			whole('外'),
			whole('中'),
		]);
	});
});

describe('a text that is cut', () => {
	test.each([
		['a link', '<p>一<a href="/">二</a>三</p>', [partial('一'), partial('二'), partial('三')]],
		['an image', '<p>一<img alt="">二</p>', [partial('一'), partial('二')]],
		['a line break', '<p>一<br>二</p>', [partial('一'), partial('二')]],
		['a text that is no longer right', '<p>一<s>二</s>三</p>', [partial('一'), partial('二'), partial('三')]],
		['a fallback', '<p>一<object data="a">二</object>三</p>', [partial('一'), partial('二'), partial('三')]],
		['an obsolete element', '<div>一<font>二</font>三</div>', [partial('一'), partial('二'), partial('三')]],
		[
			'an element that cannot be in it',
			'<div><b>一<div>二</div>三</b></div>',
			[partial('一'), whole('二'), partial('三')],
		],
	])('by %s', (_, source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('an element that ends a paragraph does not cut it', () => {
		expect(textOf(readHTML('<div>一<img alt=""><hr>二</div>'))).toStrictEqual([partial('一'), whole('二')]);
	});
});

describe('an element whose content its nodes do not tell', () => {
	test.each([
		// A script or a style sheet can put something there
		['<p>一<span id="a"></span>二</p>'],
		['<p>一<i class="a"> <!-- comment -->\n</i>二</p>'],
		['<p>一<b></i></b>二</p>'],
	])('%j: with nothing in it, it cuts the text', source => {
		expect(textOf(readHTML(source))).toStrictEqual([partial('一'), partial('二')]);
	});

	test.each([
		['<b dangerouslySetInnerHTML={{ __html: a }} />'],
		['<span children={a} />'],
		['<span {...a} />'],
		['<Inline />'],
	])('%s: the attributes or the component can give it one, so it cuts the text', element => {
		expect(textOf(readJSX(`const a = <p>一${element}二</p>;`))).toStrictEqual([partial('一'), partial('二')]);
	});

	test('the nodes in it are read, as they take the place of what an attribute gives', () => {
		expect(textOf(readJSX('const a = <p>ウ<b {...a}>エ</b>ブ</p>;'))).toStrictEqual([whole('ウエブ')]);
	});

	test.each([
		['<p>一<b set:html={a}>二</b>三</p>', [partial('一'), partial('二'), partial('三')]],
		['<p set:html={a}>一</p>', [partial('一')]],
	])('%s: an attribute replaces them', (source, blocks) => {
		expect(textOf(readAstro(source))).toStrictEqual(blocks);
	});

	test.each([
		['<p>一<WithIcon>二</WithIcon>三</p>', [partial('一'), partial('二'), partial('三')]],
		['<p>一<WithoutChildren>二</WithoutChildren>三</p>', [partial('一'), partial('二'), partial('三')]],
		['<WithTitle>一</WithTitle>', [partial('一')]],
	])('%s: the component has something else, or leaves them out', (source, blocks) => {
		expect(textOf(readJSX(`const a = ${source};`))).toStrictEqual(blocks);
	});
});

describe('an end tag without its start tag', () => {
	test.each([['<p>一</i>二</p>'], ['<b>一</i></b>二'], ['<div><b>一</i></b>二</div>']])(
		'%s: in an element, it is not there',
		source => {
			expect(textOf(readHTML(source))).toStrictEqual([whole('一二')]);
		},
	);

	test('at the top level, it cuts the text, as another file can have the start tag', () => {
		expect(textOf(readHTML('一</div>二<p>三</p>'))).toStrictEqual([partial('一'), partial('二'), whole('三')]);
	});

	test.each([
		// HTML makes an element of the end tag of a paragraph
		['<div>一</p>二</div>', [whole('一'), whole('二')]],
		// The end tag is in an element that ends before it
		['<pre><i></pre></p>一', [whole('一')]],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});
});

describe('content that HTML moves out of a table, to the place before it', () => {
	test.each([
		['<table>外<tr><td>中</td></tr></table>後', [whole('外'), whole('中'), whole('後')]],
		['<table><b>外</b><tr><td>中</td></tr></table>後', [whole('外'), whole('中'), whole('後')]],
		[
			'<div>前<table>ウ<b>エ</b><tr><td>一</td></tr>ブ</table>後</div>',
			[whole('前ウエブ'), whole('一'), whole('後')],
		],
		[
			'<div>前<table>一<p>二</p><!-- comment -->三<tr><td>四</td></tr></table>後</div>',
			[whole('前一'), whole('二'), whole('三'), whole('四'), whole('後')],
		],
		[
			'<table><tr><td>一<table>二<tr><td>三</td></tr></table>四</td></tr>五</table>',
			[whole('五'), whole('一二'), whole('三'), whole('四')],
		],
		['<div>前<table>\n<tr><td>中</td></tr>\n</table>後</div>', [whole('前'), whole('中'), whole('後')]],
		// With an end tag that HTML drops
		['<div>前<table>一</i><tr><td>中</td></tr>二</table>後</div>', [whole('前一二'), whole('中'), whole('後')]],
		// A table without an end tag goes on until another table, or the end of what it is in
		['<div>前<table>一<tr><td>中</td></tr>二</div>後', [whole('前一二後'), whole('中')]],
		[
			'<div>前<table>一<table>二<tr><td>中</td></tr></table>後</div>',
			[whole('前一'), whole('二'), whole('中'), whole('後')],
		],
		['<div>前<template><table>一</template>後</div>', [partial('前'), partial('一'), partial('後')]],
		// The `tbody` that the parser adds has an offset that is not in its table: before it, and after its content
		['<table><b><table><i><td>中</td>前', [partial('前'), whole('中')]],
		[
			'<p><b>一</p><table>二<tr><td><table>三<tr><td>四</td></tr></table></td></tr>五</table>',
			[whole('一'), whole('二五'), whole('三'), whole('四')],
		],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([
		// The block may be a text, which would be moved as well
		['<div>前<table>一{{ x }}二<tr><td>中</td></tr></table>後</div>', [partial('前一'), partial('二')]],
		['<div>前<table>{{ x }}二<tr><td>中</td></tr></table>後</div>', [partial('前'), partial('二')]],
		['<div>前<table>{{ x }}<tr><td>中</td></tr></table>後</div>', [whole('前')]],
	])('%s: with a block of a template engine', (source, blocks) => {
		const parser = new HtmlParser({ ignoreTags: [{ type: 'block', start: '{{', end: '}}' }] });
		expect(textOf(readProse(createTestDocument(source, { parser })))).toStrictEqual([
			...blocks,
			whole('中'),
			whole('後'),
		]);
	});

	test.each([
		[
			'<div>前{{if}}<table class="a">{{else}}<table>{{end}}<tr><td>中</td></tr></table>後</div>',
			[partial('前'), whole('中'), whole('後')],
		],
		[
			'<div>前{{if}}<table class="a">{{else}}一<table>{{end}}<tr><td>中</td></tr></table>後</div>',
			[partial('前'), partial('一'), whole('中'), whole('後')],
		],
		[
			'<div>前{{if}}<table class="a"><tr><td>中</td></tr>{{else}}<section>{{end}}一</section>後</div>',
			[partial('前'), whole('中'), partial('一'), whole('後')],
		],
	])('%s: with the start tag of the table in a branch', (source, blocks) => {
		const parser = new HtmlParser({
			ignoreTags: [
				{
					type: 'block',
					start: '{{',
					end: '}}',
					readStatements: code =>
						code === 'if'
							? [{ kind: 'open', name: 'if', type: 'if', expression: 'a' }]
							: [code === 'else' ? { kind: 'next', type: 'else' } : { kind: 'close', name: 'if' }],
				},
			],
		});
		expect(textOf(readProse(createTestDocument(source, { parser })))).toStrictEqual(blocks);
	});

	test('nothing is moved in JSX', () => {
		const cell = '<Cell icon={<p>印</p>}>中</Cell>';
		expect(
			textOf(readJSX(`const a = <div>前<table>外<tbody><tr>${cell}</tr></tbody></table>後</div>;`)),
		).toStrictEqual([whole('前'), partial('外'), partial('中'), whole('後'), whole('印')]);
	});
});

describe('a text that is not known to form a paragraph', () => {
	test.each([
		['<button>登録</button>', [partial('登録')]],
		['<label>名前 <input></label>', [partial('名前')]],
		['<h2>見出し</h2>', [partial('見出し')]],
		['<details><summary>要約</summary>本文</details>', [partial('要約'), whole('本文')]],
		['<select><option>一つ目</option></select>', [partial('一つ目')]],
		['<svg><text>図</text></svg>', [partial('図')]],
		['<x-y>中</x-y>', [partial('中')]],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('a paragraph in it is one', () => {
		expect(textOf(readHTML('<a href="/">外<div>一つ目。</div><div>二つ目。</div></a>'))).toStrictEqual([
			partial('外'),
			whole('一つ目。'),
			whole('二つ目。'),
		]);
	});
});

describe('a text that is not shown', () => {
	test.each([
		['<div>前<script>const a = "ウエブ";</script></div>', [partial('前')]],
		['<div>前<style>.a { content: "ウエブ" }</style>後</div>', [whole('前'), whole('後')]],
		['<svg><style>.a {}</style><text>図</text></svg>', [partial('図')]],
		['<svg><script>const a = "ウエブ";</script></svg>', []],
		['<p>前<iframe>ウ<b>エブ</b></iframe>後</p>', [partial('前'), partial('後')]],
		['<p>前<noembed>ウ<b>エブ</b></noembed>後</p>', [partial('前'), partial('後')]],
		['<div>前<noframes>ウ<b>エブ</b></noframes>後</div>', [partial('前'), partial('後')]],
	])('%s: it is not read', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});
});

describe('an expression of JSX', () => {
	test.each([
		['<p>ウ{value}エブ</p>', [partial('ウ'), partial('エブ')]],
		['<p>ウ<b>{value}</b>エブ</p>', [partial('ウ'), partial('エブ')]],
		['<div>前{value}<p>中</p>後</div>', [partial('前'), whole('中'), whole('後')]],
	])('%s: the text beside it is cut', (source, blocks) => {
		expect(textOf(readJSX(`const a = ${source};`))).toStrictEqual(blocks);
	});

	test.each([
		['{ok ? <b>ウ</b> : <b>エブ</b>}', [partial('ウ'), partial('エブ')]],
		['{ok ? <p>ウ</p> : <p>エブ</p>}', [whole('ウ'), whole('エブ')]],
		['{ok && <>一<p>二</p>三</>}', [partial('一'), whole('二'), partial('三')]],
		['{list.map(i => <li key={i}>{i}です</li>)}', [partial('です')]],
	])('%s: what it renders is apart from what is beside it, and each branch from the others', (source, blocks) => {
		expect(textOf(readJSX(`const a = <div>${source}</div>;`))).toStrictEqual(blocks);
		expect(textOf(readJSX(`const a = <div>前${source}後</div>;`))).toStrictEqual([
			partial('前'),
			...blocks,
			partial('後'),
		]);
	});
});

describe('a component', () => {
	test.each([
		['<Text>ウ<Inline>エブ</Inline></Text>', [whole('ウエブ')]],
		['<p>ウ<Unknown>エブ</Unknown></p>', [partial('ウ'), partial('エブ')]],
		['<Unknown>外<p>中</p></Unknown>', [partial('外'), whole('中')]],
	])('%s', (source, blocks) => {
		expect(textOf(readJSX(`const a = ${source};`))).toStrictEqual(blocks);
	});

	test('a fragment is not an element', () => {
		expect(textOf(readJSX('const a = <>ウ<>エ</>ブ<p>二</p></>;'))).toStrictEqual([whole('ウエブ'), whole('二')]);
	});
});

describe('the characters', () => {
	test.each([
		['<p>\n\t一。\n\t二。\n</p>', '一。\n\t二。'],
		// The indentation of a Japanese paragraph
		['<p>\n\u3000一。\n</p>', '\u3000一。'],
		['<p>\u00A0一。\u00A0</p>', '\u00A0一。\u00A0'],
		['<p> <b> 一。 </b> </p>', '一。'],
	])('%j: the white space at both ends is not of the text', (source, text) => {
		expect(textOf(readHTML(source))).toStrictEqual([whole(text)]);
	});

	test('a long run of white space in the text', () => {
		// The time for it grows with its length. With the square of it, this would take a minute
		const text = `一${' '.repeat(200_000)}二`;
		expect(textOf(readHTML(`<p>${text}</p>`))).toStrictEqual([whole(text)]);
	});

	test('a character reference is the character it gives', () => {
		expect(readHTML('<p>&#32;ウ&#12456;ブ<b> &amp; </b>x</p>')).toStrictEqual([
			{
				chunks: [
					{ start: 3, raw: '&#32;ウ&#12456;ブ', text: 'ウエブ' },
					{ start: 21, raw: ' &amp; ', text: ' & ' },
					{ start: 32, raw: 'x', text: 'x' },
				],
				isPartial: false,
			},
		]);
	});

	test.each([
		['<div>\n\t一つ目。\n\t<b> 二つ目。 </b>\n\t<p>\r\n三つ目。</p>\r\n</div>'],
		['<table>外<tr><td>中</td></tr></table>後'],
		['<p>👩‍👩‍👧と<b>𠮷野家</b></p>'],
	])('%j: each chunk is where the source has it', source => {
		const chunks = readHTML(source).flatMap(block => block.chunks);
		expect(chunks.map(({ start, raw }) => source.slice(start, start + raw.length))).toStrictEqual(
			chunks.map(({ raw }) => raw),
		);
		expect(chunks.length).toBeGreaterThan(1);
	});
});
