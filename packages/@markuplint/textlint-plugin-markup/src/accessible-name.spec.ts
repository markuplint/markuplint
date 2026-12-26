import { parser as ejsParser } from '@markuplint/ejs-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { describe, expect, test } from 'vitest';

import { readProse } from './prose.js';

const readHTML = (source: string) => readProse(createTestDocument(source));
const readJSX = (source: string) =>
	readProse(
		createTestDocument(source, {
			parser: jsxParser,
			pretenders: [{ selector: 'Icon', as: { element: 'img', aria: { name: { fromAttr: 'label' } } } }],
		}),
	);

type Blocks = ReturnType<typeof readProse>;

const textOfBlock = ({ chunks }: Blocks[number]) => chunks.map(({ text }) => text).join('');

/** The text of each block, and what the block is. */
const read = (blocks: Blocks) =>
	blocks.map(block => ({
		text: textOfBlock(block),
		...(block.isPartial ? { isPartial: true } : {}),
		...(block.isLabel ? { isLabel: true } : {}),
		...(block.isName ? { isName: true } : {}),
	}));

const whole = (text: string) => ({ text });
const partial = (text: string) => ({ text, isPartial: true });
const label = (text: string) => ({ text, isLabel: true });
const named = (text: string) => ({ text, isName: true });

describe('a name that stands in the sentence', () => {
	test.each([
		['the alternative of an image', '<p>一<img alt="二">三</p>', [whole('一二三')]],
		['the alternative of an image that is all a paragraph has', '<p><img alt="二"></p>', [label('二')]],
		['that of an image in a link that is all it has', '<p><a href="/"><img alt="二"></a></p>', [label('二')]],
		['one that is a sentence', '<p><img alt="二です。"></p>', [whole('二です。')]],
		['one that has words beside it', '<p><img alt="二">三</p>', [whole('二三')]],
		['a reference to a character', '<p>一<img alt="A&amp;B">二</p>', [whole('一A&B二')]],
		['white space at both ends', '<p>一<img alt="  二  ">三</p>', [whole('一二三')]],
		['the title of an image without an alternative', '<p>一<img title="二">三</p>', [whole('一二三')]],
		[
			'an element with the role of an image',
			'<p>一<span role="img" aria-label="二">★</span>三</p>',
			[whole('一二三')],
		],
		['an svg with a label', '<p>一<svg role="img" aria-label="二"></svg>三</p>', [whole('一二三')]],
		['an svg with a title', '<p>一<svg><title>二</title></svg>三</p>', [whole('一二三')]],
		['a link without content', '<p>一<a href="/" aria-label="二"></a>三</p>', [whole('一二三')]],
		['a link with an icon', '<p>一<a href="/" aria-label="二"><i class="icon"></i></a>三</p>', [whole('一二三')]],
		['a button role over a sign', '<p>一<span role="button" aria-label="二">×</span>三</p>', [whole('一二三')]],
		['an image in a link', '<p>一<a href="/"><img alt="二"></a>三</p>', [whole('一二三')]],
		[
			'an image with sources',
			'<p>一<picture><source srcset="a.webp"><img alt="二"></picture>三</p>',
			[whole('一二三')],
		],
	])('%s: %s', (_, source, blocks) => {
		expect(read(readHTML(source))).toStrictEqual(blocks);
	});

	test('is placed where the attribute has it', () => {
		const source = '<p>一<img alt="二">三</p>';
		const [block] = readHTML(source);
		expect(block?.chunks).toContainEqual({ start: source.indexOf('二'), raw: '二', text: '二' });
	});

	test('a reference to a character is placed where it is written', () => {
		const source = '<p><img alt="A&amp;B"></p>';
		const [block] = readHTML(source);
		expect(block?.chunks).toContainEqual({ start: source.indexOf('&'), raw: '&amp;', text: '&' });
	});
});

describe('a picture that says nothing', () => {
	test.each([
		'<p>一<img alt="">二</p>',
		'<p>一<img alt="" role="presentation">二</p>',
		'<p>一<svg role="presentation"></svg>二</p>',
		'<p>一<svg role="none"></svg>二</p>',
		'<p>一<svg aria-hidden="true"></svg>二</p>',
		'<p>一<img src="a" aria-hidden="true">二</p>',
		'<p>一<img src="a" role="presentation">二</p>',
		'<p>一<span aria-hidden="true"><img src="a"></span>二</p>',
		'<p>一<img src="a" alt="三" aria-hidden="true">二</p>',
		'<p>一<span aria-hidden="true"><svg></svg></span>二</p>',
	])('%s: the text goes on through it', source => {
		expect(read(readHTML(source))).toStrictEqual([whole('一二')]);
	});

	test.each([['<p>一<svg></svg>二</p>'], ['<p>一<img src="a">二</p>']])(
		'%s: a picture that does not say so cuts the text',
		source => {
			expect(read(readHTML(source))).toStrictEqual([partial('一'), partial('二')]);
		},
	);

	test('one that shows words is read as before', () => {
		expect(read(readHTML('<p>一<svg aria-hidden="true"><text>三</text></svg>二</p>'))).toStrictEqual([
			partial('一'),
			partial('三'),
			partial('二'),
		]);
	});

	test('a spread may give it a name', () => {
		expect(read(readJSX('const a = <p>一<img alt="" {...p} />二</p>;'))).toStrictEqual([
			partial('一'),
			partial('二'),
		]);
	});
});

describe('a name over words that are seen', () => {
	test('both are read, apart', () => {
		const source = '<p>詳しくは<a href="/" aria-label="料金の詳細">こちら</a>を見てください。</p>';
		expect(read(readHTML(source))).toStrictEqual([
			whole('詳しくはこちらを見てください。'),
			named('詳しくは料金の詳細を見てください。'),
		]);
	});

	test('the reading of the names is of a fragment of its own', () => {
		const blocks = readHTML('<p>一<a href="/" aria-label="N">V</a></p><p>二<a href="/" aria-label="M">W</a></p>');
		const fragments = blocks.map(({ fragment }) => fragment);
		expect(new Set(fragments).size).toBe(3);
	});

	test('what aria-hidden hides is seen, and no name is read with it', () => {
		const source = '<p>x<span aria-hidden="true">※</span><a href="/" aria-label="N">V</a>y</p>';
		expect(read(readHTML(source))).toStrictEqual([whole('x※Vy'), named('xNy')]);
	});

	test('the name of a link in a heading is a label, and no heading', () => {
		const blocks = readHTML('<h2><a href="/" aria-label="N">V</a></h2>');
		expect(read(blocks)).toStrictEqual([whole('V'), { text: 'N', isLabel: true, isName: true }]);
		expect(blocks.map(({ headingLevel }) => headingLevel)).toStrictEqual([2, undefined]);
	});

	test('the name of a link whose address is not told does not go on through it', () => {
		const blocks = readJSX('const a = <p>一<a href={b} aria-label="N">V</a>二</p>;');
		// The texts around the link are the same in both readings, which are told once
		expect(read(blocks)).toStrictEqual([
			partial('一'),
			partial('V'),
			partial('二'),
			{ text: 'N', isPartial: true, isName: true },
		]);
	});
});

describe('a text that is read by itself', () => {
	test.each([
		['the description of a paragraph', '<p title="二">一</p>', [whole('一'), label('二')]],
		['the description of an abbreviation', '<p><abbr title="二">一</abbr></p>', [whole('一'), label('二')]],
		['the description of a link', '<p>一<a href="/" title="三">二</a></p>', [whole('一二'), label('三')]],
		['aria-description', '<p aria-description="二">一</p>', [whole('一'), label('二')]],
		['the placeholder of an input', '<input placeholder="例">', [label('例')]],
		['the words of a submit button', '<input type="submit" value="送信">', [label('送信')]],
		['the name of a landmark', '<nav aria-label="二"><p>一</p></nav>', [whole('一'), label('二')]],
		['the label of an option', '<select><option label="二">一</option></select>', [partial('一'), label('二')]],
		[
			'the label of a group',
			'<select><optgroup label="二"><option>一</option></optgroup></select>',
			[partial('一'), label('二')],
		],
		[
			'the label of an option that has another name',
			'<select><option label="二" aria-label="三"></option></select>',
			[label('三'), label('二')],
		],
		['the label of an element that does not show it', '<video><track label="二" src="a"></video>', []],
		['the alternative of an image with `hidden`', '<p><img hidden alt="二"></p>', [label('二')]],
		['the label of a hidden element', '<p><span hidden role="img" aria-label="二"></span></p>', [label('二')]],
		[
			'the label of an svg that is not displayed',
			'<p><svg display="none" role="img" aria-label="二"></svg></p>',
			[label('二')],
		],
		['the label of a closed dialog', '<dialog aria-label="二"></dialog>', [label('二')]],
		['the title of a frame', '<iframe src="a" title="二"></iframe>', [label('二')]],
		['the alternative of an area', '<map name="m"><area alt="二" href="/" coords="0,0,1,1"></map>', [label('二')]],
		['the name of a link with blocks', '<a href="/" aria-label="二"><p>一</p></a>', [whole('一'), label('二')]],
		['a sentence', '<p title="二です。">一</p>', [whole('一'), whole('二です。')]],
		[
			'the title of an icon that a name replaces',
			'<p>一<a href="/" aria-label="N"><i title="三"></i></a></p>',
			[whole('一N'), label('三')],
		],
	])('%s: %s', (_, source, blocks) => {
		expect(read(readHTML(source))).toStrictEqual(blocks);
	});

	test('the name of a button, which keeps the text around it apart', () => {
		expect(read(readHTML('<p>x<button aria-label="閉じる">×</button>y</p>'))).toStrictEqual([
			partial('x'),
			partial('×'),
			partial('y'),
			label('閉じる'),
		]);
	});

	test('a name is not read where the element is hidden from a reader', () => {
		expect(read(readHTML('<nav aria-hidden="true" aria-label="二"><p>一</p></nav>'))).toStrictEqual([whole('一')]);
	});
});

describe('aria-labelledby', () => {
	const source = '<p>一<span role="img" aria-labelledby="i"></span>三</p><p id="i">二</p>';

	test('is read where it refers from, and where it is written', () => {
		expect(read(readHTML(source))).toStrictEqual([whole('一二三'), whole('二')]);
	});

	test('is placed at the value of the attribute', () => {
		const [block] = readHTML(source);
		expect(block?.chunks).toContainEqual({
			start: source.indexOf('"i"') + 1,
			raw: 'i',
			text: '二',
			isBorrowed: true,
		});
	});

	test('the words of the element that refers are not repeated', () => {
		expect(read(readHTML('<div><button aria-labelledby="i"></button><span id="i">二</span></div>'))).toStrictEqual([
			partial('二'),
		]);
	});
});

describe('what the markup does not tell', () => {
	test.each([
		['a name of a role that cannot have one', '<p>一<span aria-label="三">二</span></p>', [whole('一二')]],
		['a code in the value', 'const a = <p>一<img alt={x} />二</p>;', [partial('一'), partial('二')]],
		[
			'a spread that may give another name',
			'const a = <p>一<img {...p} alt="三" />二</p>;',
			[partial('一'), partial('二'), label('三')],
		],
		['a name that a pretender tells', 'const a = <p>一<Icon label="三" />二</p>;', [partial('一'), partial('二')]],
	])('%s', (_, source, blocks) => {
		expect(read(source.startsWith('const') ? readJSX(source) : readHTML(source))).toStrictEqual(blocks);
	});

	test('a value that a template writes', () => {
		const blocks = readProse(createTestDocument('<p>一<img alt="<%= x %>">二</p>', { parser: ejsParser }));
		expect(read(blocks)).toStrictEqual([partial('一'), partial('二')]);
	});
});

test.each([
	'<p><img id="t" alt="  外観 &amp; 内観  "></p>',
	'<p><a id="t" href="/" aria-label="料金の\n詳細"></a></p>',
	'<p><span id="t" role="img" aria-label="★ 二つ星"></span></p>',
	'<p><img id="t" title="説明"></p>',
	'<p><span id="t" role="img" aria-labelledby="a b"></span></p><p id="a">一</p><p id="b">二</p>',
	'<p><svg id="t"><title> ロゴ </title></svg></p>',
])('%j: the name that is read is the one that is computed', source => {
	const document = createTestDocument(source);
	const name = document.querySelector('#t')!.getAccessibleName(ARIA_RECOMMENDED_VERSION);
	const [block] = readProse(document);
	const withoutSpace = (text: string) => text.replaceAll(/\s/g, '');
	expect(withoutSpace(textOfBlock(block!))).toBe(withoutSpace(name));
});

test.each([
	['<p>一<img style="display:none" alt="二">三</p>', [whole('一二三')]],
	['<p>一<img style="display:none" alt="">三</p>', [whole('一三')]],
])('an image that the style hides stands where it is written: %s', (source, blocks) => {
	expect(read(readHTML(source))).toStrictEqual(blocks);
});

describe('the title of an svg with code in braces', () => {
	test.each([
		['a comment', 'const a = <p>一<svg><title>{/* c */}二</title></svg>三</p>;', [whole('一二三')]],
		['a string', 'const a = <p>一<svg><title>{"二"}</title></svg>三</p>;', [whole('一二三')]],
		['a text and a string', 'const a = <p>一<svg><title>二{"三"}</title></svg>四</p>;', [whole('一二三四')]],
		[
			'code that does not tell its text',
			'const a = <p>一<svg><title>{x}</title></svg>三</p>;',
			[partial('一'), partial('三')],
		],
	])('%s: %s', (_, source, blocks) => {
		expect(read(readJSX(source))).toStrictEqual(blocks);
	});
});

describe('the title of an svg with the statements of a template language', () => {
	const readEJS = (source: string) => readProse(createTestDocument(source, { parser: ejsParser }));

	test('the text of each branch is read by itself', () => {
		const source = '<p>一<svg><title><% if (a) { %>開<% } else { %>閉<% } %></title></svg>三</p>';
		expect(read(readEJS(source))).toStrictEqual([partial('一'), partial('開'), partial('閉'), partial('三')]);
	});
});

describe('a name borrowed from a value of Svelte that has an expression', () => {
	test.each([
		['an element', '<span id="a"><img alt="二{x}"></span>'],
		['a loop', '<span id="a">{#each xs as x}<img alt="二{x}">{/each}</span>'],
		['a key block', '<span id="a">{#key k}<img alt="二{x}">{/key}</span>'],
	])('%s: is not read', (_, referred) => {
		const source = `${referred}<p>一<span role="img" aria-labelledby="a"></span></p>`;
		const blocks = readProse(createTestDocument(source, { parser: svelteParser }));
		expect(blocks.map(textOfBlock).filter(text => text.includes('{'))).toStrictEqual([]);
	});
});
