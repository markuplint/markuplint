import { parser as astroParser } from '@markuplint/astro-parser';
import { HtmlParser } from '@markuplint/html-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument, dummySchemas } from '@markuplint/ml-core';
import { schemaToSpec } from '@markuplint/ml-spec';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { describe, expect, test } from 'vitest';

import { readProse } from './prose.js';

const pretenders = [
	{ selector: 'Text', as: 'p' },
	{ selector: 'Inline', as: 'span' },
	{ selector: 'WithIcon', as: { element: 'span', contents: [{ element: 'i' }, { slot: true }] } },
	{ selector: 'WithTitle', as: { element: 'p', contents: [{ element: 'strong' }, { slot: true }] } },
	{ selector: 'WithoutChildren', as: { element: 'span', slots: null } },
	{ selector: 'WithHeading', as: { element: 'div', contents: [{ element: 'h2' }, { slot: true }] } },
	{ selector: 'WithNote', as: { element: 'div', contents: [{ slot: true }, { element: 'small' }] } },
	{ selector: 'WithUnknown', as: { element: 'div', contents: [{ slot: true }, { dynamic: true }] } },
	{ selector: 'Wrapped', as: { element: 'p', slots: [{ element: 'span' }] } },
	{ selector: 'Card', as: { element: 'div', slots: [{ element: 'p' }] } },
	{ selector: 'Badge', as: { element: 'span', slots: [{ element: 'b' }] } },
	{
		selector: 'WrappedWithIcon',
		as: { element: 'p', slots: [{ element: 'span', contents: [{ element: 'i' }, { slot: true }] }] },
	},
	{ selector: 'TwoSlots', as: { element: 'div', slots: [{ element: 'p' }, { element: 'p' }] } },
] as const;

const readHTML = (source: string) => readProse(createTestDocument(source));
const readJSX = (source: string) => readProse(createTestDocument(source, { parser: jsxParser, pretenders }));
const readAstro = (source: string) => readProse(createTestDocument(source, { parser: astroParser }));
const readSvelte = (source: string) => readProse(createTestDocument(source, { parser: svelteParser }));

/** With the directives of the language */
async function readWithSpec(language: 'alpine' | 'vue', source: string) {
	const { parser } = await import(`@markuplint/${language}-parser`);
	const { default: extension } = await import(`@markuplint/${language}-spec`);
	const [html] = dummySchemas();
	return readProse(createTestDocument(source, { parser, specs: schemaToSpec([html, extension]) }));
}

const textOf = (blocks: ReturnType<typeof readProse>) =>
	blocks.map(({ chunks, isPartial }) => ({ text: chunks.map(({ text }) => text).join(''), isPartial }));

const whole = (text: string) => ({ text, isPartial: false });
const partial = (text: string) => ({ text, isPartial: true });

/** The text of each block, and a fact that the markup tells of it. */
const factOf = <Fact extends 'headingLevel' | 'isLabel'>(blocks: ReturnType<typeof readProse>, fact: Fact) =>
	blocks.map(block => [block.chunks.map(({ text }) => text).join(''), block[fact]]);

/** The texts of the blocks, those of one fragment together. */
function textsByFragment(blocks: ReturnType<typeof readProse>) {
	const texts = new Map<number | undefined, string[]>();
	for (const { chunks, fragment } of blocks) {
		texts.set(fragment, [...(texts.get(fragment) ?? []), chunks.map(({ text }) => text).join('')]);
	}
	return [...texts.values()];
}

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

	test.each([
		['', []],
		['<p></p>', []],
		['<div> <!-- comment --> <div></div> </div>', []],
		['<p><img alt="ウエブ"></p>', [whole('ウエブ')]],
	])('%j gives the texts that it has', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});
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
		expect(textOf(readJSX('const a = <b>ウ</b>, b = <b>エブ</b>;'))).toStrictEqual([
			partial('ウ'),
			partial('エブ'),
		]);
	});

	test('an element in an attribute is apart from the element that has the attribute', () => {
		expect(textOf(readJSX('const a = <Foo icon={<p>中</p>}><p>外</p></Foo>;'))).toStrictEqual([
			whole('外'),
			whole('中'),
		]);
	});

	test('a text after a tag that HTML drops is a paragraph of its own', () => {
		expect(textOf(readHTML('<select><select>一'))).toStrictEqual([whole('一')]);
	});
});

describe('a text that something stands in', () => {
	test.each([
		['a link', '<p>一<a href="/">二</a>三</p>', [whole('一二三')]],
		['an image that says nothing', '<p>一<img alt="">二</p>', [whole('一二')]],
		['an image that has no name', '<p>一<img src="a">二</p>', [partial('一'), partial('二')]],
		['a line break', '<p>一<br>二</p>', [whole('一\n二')]],
		['a text that is no longer right', '<p>一<s>二</s>三</p>', [whole('一二三')]],
		['a fallback', '<p>一<object data="a">二</object>三</p>', [partial('一'), partial('二'), partial('三')]],
		['an obsolete element', '<div>一<font>二</font>三</div>', [partial('一'), partial('二'), partial('三')]],
		[
			'an element that cannot be in it',
			'<div><b>一<div>二</div>三</b></div>',
			[partial('一'), whole('二'), partial('三')],
		],
	])('%s', (_, source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('an element that ends a paragraph does not cut it', () => {
		expect(textOf(readHTML('<div>一<img alt=""><hr>二</div>'))).toStrictEqual([whole('一'), whole('二')]);
		expect(textOf(readHTML('<div>一<img src="a"><hr>二</div>'))).toStrictEqual([partial('一'), whole('二')]);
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
		['<p>一<WithIcon>二</WithIcon>三</p>', [partial('一'), partial('二三')]],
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
		['一<table>二<tr><td>中</td></tr></table>三', [partial('一二'), whole('中'), partial('三')]],
		// The tags that the parser ignores are no gap between the texts
		['<tr>一</tr>二', [partial('一二')]],
	])('%s: in a block that has it as its content', async (source, blocks) => {
		expect(textOf(await readWithSpec('alpine', `<template x-for="a in b">${source}</template>`))).toStrictEqual(
			blocks,
		);
	});

	test('an element that is moved out of a table goes on after the branch that it starts in', async () => {
		const { parser } = await import('@markuplint/ejs-parser');
		const source = '一<% if(a){ %>二<b><table></td>三<% } %></table>';
		expect(textOf(readProse(createTestDocument(source, { parser })))).toStrictEqual([
			partial('一'),
			partial('二三'),
		]);
	});

	test.each(['table', 'tbody', 'tr'])('nothing is moved out of a custom element that stands for a `%s`', as => {
		const read = (source: string) =>
			textOf(readProse(createTestDocument(source, { pretenders: [{ selector: 'x-a', as }] })));
		// The text is where it is written, but its parent is one that has no text of its own
		expect(read('<div>前<x-a>一<b>二</b></x-a>後</div>')).toStrictEqual([
			whole('前'),
			partial('一二'),
			whole('後'),
		]);
	});

	test.each(['table', 'tbody', 'tr'])('nor out of a cell, for a custom element in it that stands for a `%s`', as => {
		const read = (source: string) =>
			textOf(readProse(createTestDocument(source, { pretenders: [{ selector: 'x-a', as }] })));
		expect(read('<div>前<table><tr><td><x-a>一</x-a></td></tr></table>後</div>')).toStrictEqual([
			whole('前'),
			partial('一'),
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

describe('whether a text is known to be a whole one', () => {
	test.each([
		['<button>登録</button>', [partial('登録')]],
		['<label>名前 <input></label>', [partial('名前')]],
		['<h2>見出し</h2>', [whole('見出し')]],
		['<details><summary>要約</summary>本文</details>', [whole('要約'), whole('本文')]],
		['<select><option>一つ目</option></select>', [partial('一つ目')]],
		['<svg><text>図</text></svg>', [partial('図')]],
		['<x-y>中</x-y>', [partial('中')]],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('a paragraph in a link is one', () => {
		expect(textOf(readHTML('<a href="/">外<div>一つ目。</div><div>二つ目。</div></a>'))).toStrictEqual([
			whole('外'),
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
		expect(textOf(readJSX('const a = <>ウ<>エ</>ブ<p>二</p></>;'))).toStrictEqual([partial('ウエブ'), whole('二')]);
	});
});

describe('the characters', () => {
	test.each([
		['<p>\n\t一。\n\t二。\n</p>', '一。二。'],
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
		expect(textOf(readHTML(`<p>${text}</p>`))).toStrictEqual([whole('一 二')]);
	});

	test('a character reference is the character it gives', () => {
		expect(readHTML('<p>&#32;ウ&#12456;ブ<b> &amp; </b>x</p>')).toStrictEqual([
			{
				chunks: [
					{ start: 8, raw: 'ウ', text: 'ウ' },
					{ start: 9, raw: '&#12456;', text: 'エ' },
					{ start: 17, raw: 'ブ', text: 'ブ' },
					{ start: 21, raw: ' ', text: ' ' },
					{ start: 22, raw: '&amp;', text: '&' },
					{ start: 27, raw: ' ', text: ' ' },
					{ start: 32, raw: 'x', text: 'x' },
				],
				isPartial: false,
				fragment: 0,
			},
		]);
	});

	test.each([
		['<div>\n\t一つ目。\n\t<b> 二つ目。 </b>\n\t<p>\r\n三つ目。</p>\r\n</div>'],
		['<table>外<tr><td>中</td></tr></table>後'],
		['<p>👩‍👩‍👧と<b>𠮷野家</b></p>'],
	])('%j: each chunk is where the source has it', source => {
		const chunks = readHTML(source).flatMap(block => block.chunks);
		expect(
			chunks.map(({ start, raw }) => start !== undefined && source.slice(start, start + raw.length)),
		).toStrictEqual(chunks.map(({ raw }) => raw));
		expect(chunks.length).toBeGreaterThan(1);
	});
});

describe('an element that is seen through to find the paragraphs', () => {
	test.each([
		['<p>一<ins>二</ins>三。</p>', [whole('一二三。')]],
		['<p>一<map name="a">二<area></map>三。</p>', [whole('一二三。')]],
		['<ins>一つ目。<p>二つ目。</p>三つ</ins>目。', [whole('一つ目。'), whole('二つ目。'), whole('三つ目。')]],
	])('%s: it is as if it was not there', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([
		[
			'<div>一つ目。<a href="/"><div>二つ目。</div></a>三つ目。</div>',
			[whole('一つ目。'), whole('二つ目。'), whole('三つ目。')],
		],
		['<div>一つ目。<del><p>二つ目。</p>三</del>四</div>', [whole('一つ目。'), whole('二つ目。'), whole('三四')]],
		['<p><a href="/">一</a></p>', [whole('一')]],
		['<div><b>一<a href="/"><div>二</div></a>三</b></div>', [partial('一'), whole('二'), partial('三')]],
	])('%s: the text goes on through a link, and through a deletion', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	/** @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs */
	test('the paragraphs of the example in the HTML Standard', () => {
		const source = `<header>
 Welcome!
 <a href="about.html">
  This is home of...
  <h1>The Falcons!</h1>
  The Lockheed Martin multirole jet fighter aircraft!
 </a>
 This page discusses the F-16 Fighting Falcon's innermost secrets.
</header>`;
		expect(textOf(readHTML(source))).toStrictEqual([
			whole('Welcome! This is home of...'),
			whole('The Falcons!'),
			whole(
				"The Lockheed Martin multirole jet fighter aircraft! This page discusses the F-16 Fighting Falcon's innermost secrets.",
			),
		]);
	});
});

describe('noscript, whose text is shown when no script runs', () => {
	test.each([
		['<noscript>一。</noscript>', [whole('一。')]],
		['<p><noscript>一。</noscript></p>', [whole('一。')]],
		['<div>前。<noscript>一。</noscript></div>', [partial('前。'), partial('一。')]],
		// Without the element, the text goes on
		['<div>前。<noscript><p>一。</p></noscript>後。</div>', [partial('前。'), whole('一。'), partial('後。')]],
	])('%s', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});
});

describe('an element that shows nothing', () => {
	test.each([
		['<wbr>'],
		['<input type="hidden" name="a">'],
		['<meta itemprop="a" content="b">'],
		['<link rel="stylesheet" href="a.css">'],
	])('%s: the text goes on through it', element => {
		expect(textOf(readHTML(`<p>ウ${element}エブ。</p>`))).toStrictEqual([whole('ウエブ。')]);
	});

	test.each([
		['<p>漢<ruby>字<rt>じ</rt></ruby>です。</p>'],
		['<p><ruby>漢<rp>（</rp><rt>かん</rt><rp>）</rp>字<rp>（</rp><rt>じ</rt><rp>）</rp></ruby>です。</p>'],
		['<p><ruby><rb>漢</rb><rb>字</rb><rt>かん</rt><rt>じ</rt></ruby>です。</p>'],
		['<p><ruby>漢字<rt>かんじ</rt><rtc><rt>kanji</rt></rtc></ruby>です。</p>'],
	])('%s: a ruby annotation is not of the text', source => {
		expect(textOf(readHTML(source))).toStrictEqual([whole('漢字です。')]);
	});

	test.each([
		['<p>ウ<span hidden>一</span>エブ</p>', [partial('ウ'), partial('一'), partial('エブ')]],
		['<p>ウ<ins hidden>一</ins>エブ</p>', [partial('ウ'), partial('一'), partial('エブ')]],
		['<p>ウ<span popover>一</span>エブ</p>', [partial('ウ'), partial('一'), partial('エブ')]],
		['<div><p hidden>一。</p>二。</div>', [whole('一。'), whole('二。')]],
	])('%s: something can show a hidden element, so it cuts the text', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([['<p>一<b hidden>二<p>三</b>四</p>'], ['<p>一<b popover>二<p>三</b>四</p>']])(
		'%s: it is hidden in the block that it goes on in as well',
		source => {
			expect(textOf(readHTML(source))).toStrictEqual([
				partial('一'),
				partial('二'),
				partial('三'),
				partial('四'),
			]);
		},
	);

	test.each([
		['alpine', '<p>ウ<span x-show="a">一</span>エブ</p>'],
		['vue', '<template><p>ウ<span v-show="a">一</span>エブ</p></template>'],
		['vue', '<template><p>ウ<span :hidden="a">一</span>エブ</p></template>'],
	] as const)('%s: %s: the value of an attribute can hide it', async (language, source) => {
		expect(textOf(await readWithSpec(language, source))).toStrictEqual([
			partial('ウ'),
			partial('一'),
			partial('エブ'),
		]);
	});
});

describe('sup and sub', () => {
	test.each([
		['<p>CO<sub>2</sub>の量</p>', [whole('CO2の量')]],
		['<p>the 1<sup>st</sup> of May</p>', [whole('the 1st of May')]],
		['<p>広さは10m<sup>2</sup>です。</p>', [whole('広さは10m2です。')]],
		['<p>文です。<sub>2</sub></p>', [whole('文です。2')]],
	])('%s: the text in it is of the text around it', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([
		// Right after a sentence
		['<p>これは文です。<sup>1</sup></p>', [whole('これは文です。'), partial('1')]],
		['<p>「文です。」<sup>1</sup>次の文。</p>', [whole('「文です。」次の文。'), partial('1')]],
		['<p>A sentence. <sup>1</sup> Another.</p>', [whole('A sentence. Another.'), partial('1')]],
		['<p>文です。<sup>1</sup><sup>2</sup></p>', [whole('文です。'), partial('1'), partial('2')]],
		['<p>文です。<sup></sup>次の文。</p>', [whole('文です。次の文。')]],
		['<p><a href="/">文です。</a><sup>1</sup>次の文。</p>', [whole('文です。次の文。'), partial('1')]],
		// With nothing to read but a link
		['<p>これは文<sup><a href="#a">1</a></sup>です。</p>', [whole('これは文です。'), partial('1')]],
		['<p>文<sup>[<a href="#a">1</a>]</sup>です。</p>', [whole('文です。'), partial('[1]')]],
		[
			'<p>文<sup><b><a href="#a">1</a>, <a href="#b">2</a></b></sup>です。</p>',
			[whole('文です。'), partial('1, 2')],
		],
		// With the sign of a note
		['<p>製品<sup>※1</sup>の箱</p>', [whole('製品の箱'), partial('※1')]],
		['<p>製品<sup>（注1）</sup>の箱</p>', [whole('製品の箱'), partial('（注1）')]],
		// In an element of the paragraph
		['<p>一<b>二<sup>※</sup></b>三</p>', [whole('一二三'), partial('※')]],
		// In a paragraph that is not told
		['<p><b class="icon"></b>文です。<sup>1</sup></p>', [partial('文です。'), partial('1')]],
	])('%s: the mark of a note is not', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([
		['<p>x<sup>n<a href="/">1</a></sup>の和</p>', [whole('xn1の和')]],
		['<p>大<sup>注目</sup>の箱</p>', [whole('大注目の箱')]],
		['<p><sup>1</sup>注の本文。</p>', [whole('1注の本文。')]],
		['<p>文です。</p><p><sup>1</sup>注の本文。</p>', [whole('文です。'), whole('1注の本文。')]],
		['<p><sup>1</sup>注の本文。<br>\n<sup>2</sup>注の本文。</p>', [whole('1注の本文。\n2注の本文。')]],
	])('%s: another one is no mark of a note', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('the mark is of the same fragment as the text', () => {
		const source = 'const a = <p>文です。<sup>1</sup></p>, b = <p>別の文。</p>;';
		expect(textsByFragment(readJSX(source))).toStrictEqual([['文です。', '1'], ['別の文。']]);
	});
});

describe('q', () => {
	test.each([
		['<p lang="ja">彼は<q>はい</q>と言った。</p>', [whole('彼は「はい」と言った。')]],
		['<p lang="en">He said <q>yes</q>.</p>', [whole('He said “yes”.')]],
		['<p lang="en">He said <q>I said <q>yes</q></q>.</p>', [whole('He said “I said ‘yes’”.')]],
		['<p lang="en">He said <q><b>yes, <q>no</q></b></q> <q>so</q>.</p>', [whole('He said “yes, ‘no’” “so”.')]],
		['<div lang="de"><p>Er sagte <q>ja</q>.</p></div>', [whole('Er sagte „ja“.')]],
		['<html lang="ja"><p>He said <q>yes</q>.</p></html>', [whole('He said 「yes」.')]],
		// The language is that of the text around it
		['<p lang="en">He said <q lang="fr">oui</q>.</p>', [whole('He said “oui”.')]],
		['<p lang="en">He said <q lang="fr">oui, <q>non</q></q>.</p>', [whole('He said “oui, «non»”.')]],
		// An element that a block in it ends has its language in the block as well
		['<p><i lang="ja">文<p>He said <q>yes</q>.</i></p>', [whole('文'), whole('He said 「yes」.')]],
		// It is not told
		['<p>彼は<q>OK</q>と言った。</p>', [whole('彼は「OK」と言った。')]],
		['<p>He said <q>yes</q>.</p>', [whole('He said “yes”.')]],
		['<p lang="">彼は<q>OK</q>と言った。</p>', [whole('彼は「OK」と言った。')]],
	])('%s: it is in the marks that a browser shows', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('what the language is guessed from is the paragraph', () => {
		const source = '<div><p>He said <q>yes</q>.</p><p>彼は<q>OK</q>と<q>はい</q>。</p></div>';
		expect(textOf(readHTML(source))).toStrictEqual([whole('He said “yes”.'), whole('彼は「OK」と「はい」。')]);
	});

	test('a language that is written as code is not known', () => {
		const source = 'const a = <div lang="en"><p lang={b}>彼は<q>はい</q>と言った。</p></div>;';
		expect(textOf(readJSX(source))).toStrictEqual([whole('彼は「はい」と言った。')]);
	});

	test('the white space beside a mark is read as that beside a character of the text', () => {
		expect(textOf(readHTML('<p>あ\n<q>\nい\n</q>\nう</p>'))).toStrictEqual([whole('あ「い」う')]);
		expect(textOf(readHTML('<p>a\n<q>\nb\n</q>\nc</p>'))).toStrictEqual([whole('a “ b ” c')]);
	});

	test.each([
		['<p>あ<q></q>い</p>', [partial('あ'), partial('い')]],
		['<p>あ<q hidden>い</q>う</p>', [partial('あ'), partial('い'), partial('う')]],
		['<p>あ<q>い<br>う</q>え</p>', [whole('あ「い\nう」え')]],
		['<p>あ<q>い<br></q></p>', [whole('あ「い\n」')]],
	])('%s: with something in it that is no word, or that is not told', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test('the source does not have the marks', () => {
		const [block] = readHTML('<p>彼は<q>はい</q>と言った。</p>');
		expect(block?.chunks).toStrictEqual([
			{ start: 3, raw: '彼は', text: '彼は' },
			{ text: '「' },
			{ start: 8, raw: 'はい', text: 'はい' },
			{ text: '」' },
			{ start: 14, raw: 'と言った。', text: 'と言った。' },
		]);
	});

	test('in a pre', () => {
		expect(textOf(readHTML('<pre>\nあ\n<q> い</q>\n</pre>'))).toStrictEqual([partial('あ\n「 い」')]);
	});
});

describe('a paragraph that is cut', () => {
	test.each([
		['<p>一<wbr>二<img alt="">三</p>', [whole('一二三')]],
		['<p><img alt="">一</p>', [whole('一')]],
		['<div>一<img alt=""><p>二</p>三</div>', [whole('一'), whole('二'), whole('三')]],
	])('%s: no text of it is a part', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});

	test.each([
		['<p>一<wbr>二<img src="a">三</p>', [partial('一二'), partial('三')]],
		['<p><img src="a">一</p>', [partial('一')]],
		['<div>一<img src="a"><p>二</p>三</div>', [partial('一'), whole('二'), whole('三')]],
	])('%s: every text of it is a part', (source, blocks) => {
		expect(textOf(readHTML(source))).toStrictEqual(blocks);
	});
});

describe('a string in braces', () => {
	test.each([
		['<p>ウ{/* comment */}エブ</p>', [whole('ウエブ')]],
		['<p>ウ{null}{false}{undefined}エブ</p>', [whole('ウエブ')]],
		["<p>一{' '}二</p>", [whole('一 二')]],
		['<p>一{"二"}三</p>', [whole('一二三')]],
		["<p>{'ウエブ'}</p>", [whole('ウエブ')]],
		['<p>{`一`}{1}</p>', [whole('一1')]],
		['<p>一<b>{"二"}</b>三</p>', [whole('一二三')]],
	])('%s: what the code tells is of the text', (source, blocks) => {
		expect(textOf(readJSX(`const a = ${source};`))).toStrictEqual(blocks);
	});

	test.each([
		["<p>前{ok ? 'ウ' : 'エブ'}後</p>", ['前', 'ウ', 'エブ', '後']],
		["<p>{name || '名無し'}さん</p>", ['名無し', 'さん']],
		['<p>全{`${n}件の`}記事</p>', ['全', '件の記事']],
		["<p>前{ok ? <b>一</b> : '二'}後</p>", ['前', '一', '二', '後']],
		["<p>前{ok ? '一' : <b>二</b>}後</p>", ['前', '一', '二', '後']],
		["<p>{t('一')}二</p>", ['二']],
	])('%s: each text that it can give is a part', (source, texts) => {
		expect(textOf(readJSX(`const a = ${source};`))).toStrictEqual(texts.map(text => partial(text)));
	});

	test.each([['<b>{/* comment */}</b>'], ['<b>{null}</b>'], ["<b>{''}</b>"], ['<b>{" "}</b>']])(
		'%s: an element with nothing else in it has nothing in it',
		element => {
			expect(textOf(readJSX(`const a = <p>一${element}二</p>;`))).toStrictEqual([partial('一'), partial('二')]);
		},
	);
});

describe('the root of a JSX expression', () => {
	test.each([
		['const a = <span>一</span>;', [partial('一')]],
		['const a = <>一{b}</>;', [partial('一')]],
		['const a = <>一。</>;', [partial('一。')]],
		[
			'const a = <><p>一。</p>二。<p>三。</p>四。</>;',
			[whole('一。'), whole('二。'), whole('三。'), partial('四。')],
		],
		['const a = <p>一</p>;', [whole('一')]],
		['const a = <div>一</div>;', [whole('一')]],
		['const a = <Field label={<span>一</span>} help={<p>二</p>} />;', [partial('一'), whole('二')]],
		['const a = <Text>一</Text>;', [whole('一')]],
		['const a = <Inline>一</Inline>;', [partial('一')]],
	])('%s: what stands beside it is not told', (source, blocks) => {
		expect(textOf(readJSX(source))).toStrictEqual(blocks);
	});

	test('that of HTML is not beside a code', () => {
		expect(textOf(readHTML('<span>一</span>'))).toStrictEqual([whole('一')]);
	});
});

describe('a component whose pretender tells what it renders', () => {
	test.each([
		// The element around the children
		['<Wrapped>一</Wrapped>', [whole('一')]],
		['<Card>一</Card>', [whole('一')]],
		['<Card>一<p>二</p></Card>', [partial('一'), whole('二')]],
		['<p>一<Badge>二</Badge>三</p>', [whole('一二三')]],
		// What stands beside them
		['<WithHeading>一</WithHeading>', [whole('一')]],
		['<WithNote>一</WithNote>', [partial('一')]],
		['<WithNote>一<p>二</p></WithNote>', [whole('一'), whole('二')]],
		['<WithUnknown>一</WithUnknown>', [partial('一')]],
		['<WithUnknown>一<p>二</p>三</WithUnknown>', [partial('一'), whole('二'), partial('三')]],
		['<WrappedWithIcon>一</WrappedWithIcon>', [partial('一')]],
		// Which of the two has them is not known
		['<TwoSlots>一</TwoSlots>', [partial('一')]],
		// With no children, what it renders there is not told
		['<p>一<Badge />二</p>', [partial('一'), partial('二')]],
		['<p>一<Inline>{/* comment */}</Inline>二</p>', [partial('一'), partial('二')]],
	])('%s', (source, blocks) => {
		expect(textOf(readJSX(`const a = <div>${source}</div>;`))).toStrictEqual(blocks);
	});
});

describe('a component that has texts and elements of its own', () => {
	const own = [
		{ selector: 'Save', as: { element: 'span', contents: [{ text: '保存' }] } },
		{ selector: 'Named', as: { element: 'span', contents: [{ text: '「' }, { slot: true }, { text: '」さん' }] } },
		{
			selector: 'Titled',
			as: { element: 'div', contents: [{ element: 'h2', contents: [{ text: '題名' }] }, { slot: true }] },
		},
		{
			selector: 'Lead',
			as: {
				element: 'p',
				contents: [{ element: 'b', contents: [{ text: '重' }, { slot: true }] }, { text: 'です。' }],
			},
		},
		{
			selector: 'Mixed',
			as: { element: 'span', contents: [{ text: 'ウ' }, { dynamic: true }, { slot: true }, { text: 'ブ' }] },
		},
		{
			selector: 'Optional',
			as: {
				element: 'p',
				contents: [{ slot: true }, { element: 'b', optional: true, contents: [{ text: '新' }] }],
			},
		},
		{ selector: 'Fixed', as: { element: 'span', slots: null, contents: [{ text: '固定' }] } },
		{ selector: 'Empty', as: { element: '#fragment', slots: null, contents: [] } },
		{ selector: 'Group', as: { element: '#fragment', contents: [{ text: '第' }, { slot: true }, { text: '回' }] } },
		{ selector: 'Anything', as: '#fragment' },
		{ selector: 'Note', as: { element: 'sup', contents: [{ element: 'a', contents: [{ slot: true }] }] } },
		{ selector: 'Unused', as: { element: 'span', slots: null, contents: [{ text: '固' }, { dynamic: true }] } },
		{ selector: 'Icon', as: { element: 'span', contents: [{ element: 'b' }, { slot: true }] } },
		{ selector: 'Nested', as: { element: 'span', contents: [{ element: '#fragment' }, { slot: true }] } },
		{
			selector: 'MixedBold',
			as: {
				element: 'span',
				contents: [{ element: 'b', contents: [{ text: 'ウ' }] }, { dynamic: true }, { slot: true }],
			},
		},
		{ selector: 'NoIcon', as: { element: 'span', contents: [{ element: 'b', contents: [] }, { slot: true }] } },
	] satisfies NonNullable<Parameters<typeof createTestDocument>[1]>['pretenders'];
	const read = (source: string) =>
		readProse(createTestDocument(`const a = <div>${source}</div>;`, { parser: jsxParser, pretenders: own }));

	test.each([
		['<p>ここで<Save />する。</p>', [whole('ここで保存する。')]],
		['<p>次は<Named>山田</Named>です。</p>', [whole('次は「山田」さんです。')]],
		['<Titled>一つ目。</Titled>', [whole('一つ目。')]],
		['<Lead>要</Lead>', [whole('重要です。')]],
		['<p>これは<Group>三</Group>です。</p>', [whole('これは第三回です。')]],
		['<p>一<Empty />二</p>', [whole('一二')]],
		['<p>一<Note>1</Note>二</p>', [whole('一二'), partial('1')]],
		['<p>一<Named>{ok && <b>山</b>}</Named>二</p>', [partial('一「'), partial('山'), partial('」さん二')]],
	])('%s: they are read with the text that is given to it', (source, blocks) => {
		expect(textOf(read(source))).toStrictEqual(blocks);
	});

	test.each([
		// Where the expression of the component is among them is not known
		['<p>前<Mixed>エ</Mixed>後</p>', [partial('前'), partial('エ'), partial('後')]],
		['<Optional>一</Optional>', [partial('一')]],
		['<p>一<Anything />二</p>', [partial('一'), partial('二')]],
		['<p>一<Icon>二</Icon>三</p>', [partial('一'), partial('二三')]],
		['<p>一<Nested>二</Nested>三</p>', [partial('一'), partial('二三')]],
		['<p>前<MixedBold>エ</MixedBold>後</p>', [partial('前'), partial('エ'), partial('後')]],
		['<p>一<NoIcon>二</NoIcon>三</p>', [partial('一'), partial('二三')]],
	])('%s: what is not told cuts the text', (source, blocks) => {
		expect(textOf(read(source))).toStrictEqual(blocks);
	});

	test('what is given to a component that does not render it is apart', () => {
		const blocks = read('<p>一<Fixed>二</Fixed>三</p>');
		expect(textOf(blocks)).toStrictEqual([whole('一固定三'), partial('二')]);
		expect(textsByFragment(blocks)).toStrictEqual([['一固定三'], ['二']]);
		// It may render it where the pretender does not tell what it renders
		expect(textOf(read('<p>一<Unused>二</Unused>三</p>'))).toStrictEqual([
			partial('一'),
			partial('三'),
			partial('二'),
		]);
	});

	test('a text that is of the component alone is none of the file', () => {
		expect(read('<Save /><p><Save /></p><p> <Save /> </p><Titled />')).toStrictEqual([]);
		expect(textOf(read('<p>一<a href="/"><Save /></a></p>'))).toStrictEqual([whole('一保存')]);
	});

	test('the source does not have them', () => {
		const [block] = read('<p>次は<Named>山田</Named>です。</p>');
		expect(block?.chunks).toStrictEqual([
			{ start: 18, raw: '次は', text: '次は' },
			{ text: '「' },
			{ start: 27, raw: '山田', text: '山田' },
			{ text: '」さん' },
			{ start: 37, raw: 'です。', text: 'です。' },
		]);
	});

	test('what is given to a slot whose place is not told is apart', async () => {
		const { parser } = await import('@markuplint/vue-parser');
		const source = '<template><Card>一<template #head>二</template></Card></template>';
		const pretenders = [{ selector: 'Card', as: 'p' }];
		expect(textOf(readProse(createTestDocument(source, { parser, pretenders })))).toStrictEqual([
			partial('一'),
			partial('二'),
		]);
	});

	test('what is given to a slot of another name may be before what is given to the default one', async () => {
		const { parser } = await import('@markuplint/vue-parser');
		const source = '<template><p>前<Tag>一<template #icon>二</template></Tag>後</p></template>';
		const pretenders = [{ selector: 'Tag', as: { element: 'span', contents: [{ slot: true as const }] } }];
		expect(textOf(readProse(createTestDocument(source, { parser, pretenders })))).toStrictEqual([
			partial('前'),
			partial('一'),
			partial('二'),
			partial('後'),
		]);
	});
});

describe('code that renders nothing', () => {
	test.each([
		['---\nconst a = 1;\n---\n一つの文。<p>二</p>', readAstro],
		['<script>let a = 1;</script>\n一つの文。<p>二</p>\n<style>p {}</style>', readSvelte],
		['<p>二</p>一つの文。\n<script>let a = 1;</script>', readSvelte],
	])('%j: the text beside it is a whole paragraph', (source, read) => {
		expect(textOf(read(source))).toContainEqual(whole('一つの文。'));
	});

	test('a comment of a template engine', () => {
		const parser = new HtmlParser({
			ignoreTags: [
				{ type: 'comment', start: '<%#', end: '%>', renderedText: [] },
				{ type: 'output', start: '<%=', end: '%>', renderedText: [null] },
				{ type: 'code', start: '<%', end: '%>' },
			],
		});
		const read = (source: string) => textOf(readProse(createTestDocument(source, { parser })));
		expect(read('<p>ウ<%# a %><b>エブ</b>。</p>')).toStrictEqual([whole('ウエブ。')]);
		expect(read('<p>一<%= a %>二</p>')).toStrictEqual([partial('一'), partial('二')]);
		expect(read('<p>一<% a() %>二</p>')).toStrictEqual([partial('一'), partial('二')]);
	});

	test('a front matter of HTML', () => {
		const source = '---\na: b\n---\n一つの文。<p>二</p>';
		const document = createTestDocument(source, { config: { parserOptions: { ignoreFrontMatter: true } } });
		expect(textOf(readProse(document))).toStrictEqual([whole('一つの文。'), whole('二')]);
	});
});

describe('an attribute that replaces the text of an element', () => {
	test.each([
		['<p>一<b set:text={a}>二</b>三</p>', [partial('一'), partial('二'), partial('三')]],
		['<p set:text={a}>一</p>', [partial('一')]],
	])('%s', (source, blocks) => {
		expect(textOf(readAstro(source))).toStrictEqual(blocks);
	});

	test.each([
		['alpine', '<p x-text="a">一</p><p x-show="a">二</p>', [partial('一'), whole('二')]],
		[
			'alpine',
			'<p>一<b x-text="a">二<p>三</b>四</p>',
			[partial('一'), partial('二'), partial('三'), partial('四')],
		],
		['vue', '<template><p v-text="a">一</p><p v-show="a">二</p></template>', [partial('一'), whole('二')]],
	] as const)('%s: %s', async (language, source, blocks) => {
		expect(textOf(await readWithSpec(language, source))).toStrictEqual(blocks);
	});
});

describe('a branch of a template', () => {
	test.each([
		['<p>{#if a}ウ<b>エブ</b>。{:else}二{/if}</p>', ['ウエブ。', '二']],
		['<p>{#if a}ウ{#if b}一{/if}エブ{/if}</p>', ['ウ', '一', 'エブ']],
		['<p>{#each a as b}ウ<b>エブ</b>{/each}。</p>', ['ウエブ', '。']],
	])('%s: the nodes in it are read as one', (source, texts) => {
		expect(textOf(readSvelte(source))).toStrictEqual(texts.map(text => partial(text)));
	});

	test.each([
		['{#if a}<p>一</p><p>二</p>{:else}<p>三</p>{/if}<p>四</p>', [['一', '二'], ['三'], ['四']]],
		['{#if a}<p>一</p>{#if b}<p>二</p>{/if}<p>三</p>{/if}', [['一', '三'], ['二']]],
	])('%s: it is a fragment', (source, texts) => {
		expect(textsByFragment(readSvelte(source))).toStrictEqual(texts);
	});

	test.each([
		['<p>一<% if (a) { %>ウ<b>エブ</b>。<% } else { %>二<% } %>三</p>', [['一', '三'], ['ウエブ。'], ['二']]],
		['<p>一<% if (a) { %>二<% if (b) { %>三<% } %>四<% } %></p>', [['一'], ['二', '四'], ['三']]],
		['<p><% for (const a of b) { %>一<b>二</b><% } %>三</p>', [['一二'], ['三']]],
		['<% if (a) { %><p>一</p><p>二</p><% } else { %><p>三</p><% } %><p>四</p>', [['一', '二'], ['三'], ['四']]],
		// The start tag of the element is in the branches, and what is in it is not
		['<p>一<% if (a) { %><a href="b"><% } else { %><a><% } %>二</a>三</p>', [['一', '二', '三']]],
		[
			'<% if (a) { %><div class="b"><% } else { %><div><% } %><p>一</p><p>二</p></div><p>三</p>',
			[['一', '二', '三']],
		],
		['<% if (a) { %><div><p>一</p><% } else { %><div><p>二</p><% } %><p>三</p></div>', [['一'], ['二'], ['三']]],
	])('%s: so is one whose tags are beside its content', async (source, texts) => {
		const { parser } = await import('@markuplint/ejs-parser');
		expect(textsByFragment(readProse(createTestDocument(source, { parser })))).toStrictEqual(texts);
	});

	test.each([
		['<p>一<% if (a) { %>二<% } %>三</p>', [partial('一'), partial('二'), partial('三')]],
		['<div>一<% if (a) { %><p>二</p><% } %>三</div>', [partial('一'), whole('二'), partial('三')]],
		['<p>一<% if (a) { %><b class="b"><% } else { %><b><% } %>二</b>三</p>', ['一', '二', '三'].map(partial)],
		[
			'<div>一<% if (a) { %><p class="b"><% } else { %><p><% } %>二</p>三</div>',
			[partial('一'), partial('二'), whole('三')],
		],
		// It renders nothing, so it cuts nothing
		['<p>一<% const a = b %>二</p>', [whole('一二')]],
	])('%s: the text beside the tags of a template engine is cut', async (source, blocks) => {
		const { parser } = await import('@markuplint/ejs-parser');
		expect(textOf(readProse(createTestDocument(source, { parser })))).toStrictEqual(blocks);
	});

	test('what code stands between is not of one branch', () => {
		expect(textOf(readAstro('<p>{a ? <b>一</b> : <i>二</i>}</p>'))).toStrictEqual([partial('一'), partial('二')]);
	});

	test('an element with a condition is one', async () => {
		const inline = '<template><p>値は<b v-if="a">有効</b><b v-else>無効</b>です。</p></template>';
		expect(textOf(await readWithSpec('vue', inline))).toStrictEqual(
			['値は', '有効', '無効', 'です。'].map(text => partial(text)),
		);
		const blocks = '<template><p v-if="a">一<b>二</b></p><p v-else>三</p><p>四</p><p>五</p></template>';
		expect(textOf(await readWithSpec('vue', blocks))).toStrictEqual(
			['一二', '三', '四', '五'].map(text => whole(text)),
		);
		expect(textsByFragment(await readWithSpec('vue', blocks))).toStrictEqual([['一二'], ['三'], ['四', '五']]);
	});

	test('an element that is repeated is one', async () => {
		const source = '<template><p>一<b v-for="a in b">二</b></p></template>';
		expect(textOf(await readWithSpec('vue', source))).toStrictEqual([partial('一'), partial('二')]);
	});
});

describe('a text without a sentence', () => {
	test.each([
		['<table><caption>一覧</caption><tr><th>名前<td>りんご</table>', ['一覧', '名前', 'りんご'], true],
		['<dl><dt>語<dd>意味</dl>', ['語', '意味'], true],
		['<figure><img alt=""><figcaption>図1</figcaption></figure>', ['図1'], true],
		['<ul><li>一つ目<li>二つ目</ul>', ['一つ目', '二つ目'], undefined],
		['<details><summary>要約</summary></details>', ['要約'], true],
		['<fieldset><legend>連絡先</legend></fieldset>', ['連絡先'], true],
	])('%s: it is the words of a label, unless it is an item of a list', (source, texts, isLabel) => {
		expect(factOf(readHTML(source), 'isLabel')).toStrictEqual(texts.map(text => [text, isLabel]));
	});

	test.each([
		['<p>りんご</p>', ['りんご']],
		['<li>これは文です。</li>', ['これは文です。']],
		['<div>一つ目。<div>二つ目。</div></div>', ['一つ目。', '二つ目。']],
	])('%s: a `p` says that it is a paragraph, and a sentence that it is a text', (source, texts) => {
		expect(factOf(readHTML(source), 'isLabel')).toStrictEqual(texts.map(text => [text, undefined]));
	});

	test.each([
		['<h2>りんご</h2>', undefined],
		['<blockquote>りんご</blockquote>', undefined],
		['<pre><code>りんご</code></pre>', undefined],
		['<ul><li><div>りんご</div></ul>', undefined],
		['<ul><li><table><tr><td>りんご</table></ul>', true],
	])(
		'%s: what it is in says what it is, but not to what is in another element that divides it',
		(source, isLabel) => {
			expect(factOf(readHTML(source), 'isLabel')).toStrictEqual([['りんご', isLabel]]);
		},
	);
});

describe('a heading', () => {
	test.each([
		['<h3>ウエブ</h3>', [['ウエブ', 3]]],
		[
			'<h2>一<br>二</h2><p>三</p>',
			[
				['一\n二', 2],
				['三', undefined],
			],
		],
		[
			'<h2>一<b>二</b></h2><h6>三</h6>',
			[
				['一二', 2],
				['三', 6],
			],
		],
		[
			'<hgroup><h1>一</h1><p>二</p></hgroup>',
			[
				['一', 1],
				['二', undefined],
			],
		],
	])('%s: it has the level that the markup gives', (source, levels) => {
		expect(factOf(readHTML(source), 'headingLevel')).toStrictEqual(levels);
	});

	test('in a fragment, the level is not changed', () => {
		const source = 'const a = <><h4>一</h4><h2>{ok ? <b>二</b> : <b>三</b>}</h2></>;';
		expect(factOf(readJSX(source), 'headingLevel')).toStrictEqual([
			['一', 4],
			['二', 2],
			['三', 2],
		]);
	});
});

describe('the fragment that a text is of', () => {
	test.each([
		['<!doctype html><p>一</p><p>二</p>', undefined],
		['<html><body><p>一</p><p>二</p></body></html>', undefined],
		// The `html` and the `body` that a parser adds make no document
		['<p>一</p><p>二</p>', 0],
	])('%s: HTML is one, or a whole document', (source, fragment) => {
		expect(readHTML(source).map(block => block.fragment)).toStrictEqual([fragment, fragment]);
	});

	test.each([
		['const a = <><p>一</p><p>二</p></>;', [['一', '二']]],
		['const a = <p>一</p>, b = <p>二</p>;', [['一'], ['二']]],
		['const a = <Foo icon={<p>一</p>}><p>二</p></Foo>;', [['二'], ['一']]],
		['const a = <div>前{ok ? <p>一</p> : <p>二</p>}後</div>;', [['前', '後'], ['一'], ['二']]],
		['const a = <ul>{b.map(c => <li>一<p>二</p></li>)}<li>三</li></ul>;', [['一', '二'], ['三']]],
	])('%s: each root, and each branch of it, is one', (source, texts) => {
		expect(textsByFragment(readJSX(source))).toStrictEqual(texts);
	});
});

describe('what a framework renders in another place', () => {
	test.each([
		['<p>前<template x-teleport="body">中</template>後</p>', [partial('前'), partial('中'), partial('後')]],
		['<p>前</p><template x-teleport="body"><p>中</p></template><p>後</p>', [whole('前'), whole('中'), whole('後')]],
	])('alpine: %s: is read apart from what is around it', async (source, blocks) => {
		expect(textOf(await readWithSpec('alpine', source))).toStrictEqual(blocks);
	});

	test('jsx: is read apart, as something that no heading is around', () => {
		const blocks = readJSX('<h2>前{createPortal(<b>中</b>, document.body)}後</h2>');
		expect(textOf(blocks)).toStrictEqual([partial('前'), partial('中'), partial('後')]);
		expect(factOf(blocks, 'headingLevel')).toStrictEqual([
			['前', 2],
			['中', undefined],
			['後', 2],
		]);
	});
});
