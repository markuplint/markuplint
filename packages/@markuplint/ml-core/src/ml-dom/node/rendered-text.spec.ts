import type { MLParser } from '@markuplint/ml-ast';

import { parser as astroParser } from '@markuplint/astro-parser';
import { parser as ejsParser } from '@markuplint/ejs-parser';
import { parser as erbParser } from '@markuplint/erb-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { parser as markdownParser } from '@markuplint/markdown-parser';
import { parser as phpParser } from '@markuplint/php-parser';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { parser as vueParser } from '@markuplint/vue-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

function textsOf(source: string, parser?: MLParser) {
	const document = createTestDocument(source, parser && { parser });
	return document.nodeList.filter(node => node.is(node.TEXT_NODE));
}

/** What each text renders, in the order of the source */
function renderedOf(source: string, parser: MLParser) {
	return textsOf(source, parser).map(node => node.renderedText.map(piece => piece.text).join(''));
}

/** What each text of a PHP source renders, which is its data as well */
function phpTextsOf(source: string) {
	const texts = renderedOf(source, phpParser);
	expect(textsOf(source, phpParser).map(node => node.data)).toStrictEqual(texts);
	return texts;
}

const vueOf = (template: string) => renderedOf(`<template>${template}</template>`, vueParser);

function blocksOf(source: string) {
	const document = createTestDocument(source, { parser: jsxParser });
	return document.nodeList.filter(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK));
}

describe('MLText#renderedText', () => {
	test.each([
		['<p>a</p>', [{ text: 'a', start: 0, end: 1 }]],
		[
			'<p>a&amp;b</p>',
			[
				{ text: 'a', start: 0, end: 1 },
				{ text: '&', start: 1, end: 6 },
				{ text: 'b', start: 6, end: 7 },
			],
		],
		['<p>\n\ta\n\tb\n</p>', [{ text: '\n\ta\n\tb\n', start: 0, end: 7 }]],
		// The tokenizer reads no reference here
		['<iframe>&lt;</iframe>', [{ text: '&lt;', start: 0, end: 4 }]],
		// A CDATA section is its characters as written
		[
			'<svg>a&amp;<![CDATA[&amp;]]>&lt;</svg>',
			[
				{ text: 'a', start: 0, end: 1 },
				{ text: '&', start: 1, end: 6 },
				{ text: '&amp;', start: 15, end: 20 },
				{ text: '<', start: 23, end: 27 },
			],
		],
		['<svg><![CDATA[a', [{ text: 'a', start: 9, end: 10 }]],
	])('of %j is the data, piece by piece', (source, pieces) => {
		const [text] = textsOf(source);
		expect(text?.renderedText).toStrictEqual(pieces);
		expect(text?.renderedText.map(piece => piece.text).join('')).toBe(text?.data);
	});

	test.each([
		['<![CDATA[a&amp;<?= $x ?>&amp;b]]>&amp;', ['a&amp;', '&amp;b&']],
		['<![CDATA[<?= $x ?>]]>', ['', '']],
		['<![CDATA[a<?= $x ?><?= $y ?>&lt;<?= $z ?>&gt;]]>&gt;', ['a', '&lt;', '&gt;>']],
		// `<![CDATA[` in a section is a part of it
		['<![CDATA[a<?= $x ?><![CDATA[&lt;<?= $y ?>&gt;]]>', ['a', '<![CDATA[&lt;', '&gt;']],
		['<![CDATA[a<?= $x ?>&lt;]]>&lt;<![CDATA[&lt;<?= $y ?>&lt;]]>', ['a', '&lt;<&lt;', '&lt;']],
		// The section is closed before the code
		['<![CDATA[a]]><?= $x ?>&lt;]]>', ['a', '<]]>']],
		['a<?= $x ?>&lt;<?= $y ?>&gt;', ['a', '<', '>']],
		['<?= $x ?>&lt;', ['<']],
		['<![CDATA[a]]><tspan><?= $x ?>&lt;</tspan>', ['a', '<']],
	])('of a CDATA section that code divides is as written in each part: %s', (content, texts) => {
		expect(phpTextsOf(`<svg><text>${content}</text></svg>`)).toStrictEqual(texts);
		expect(phpTextsOf(`<svg><title>${content}</title></svg>`)).toStrictEqual(texts);
	});

	test('of a CDATA section that code divides is as written to the end of the source when it is not closed', () => {
		expect(phpTextsOf('<svg><text><![CDATA[a<?= $x ?>&lt;')).toStrictEqual(['a', '&lt;']);
		expect(phpTextsOf('<svg><title><![CDATA[a<?= $x ?>&lt;')).toStrictEqual(['a', '&lt;']);
	});

	test.each([
		// In every branch
		['<![CDATA[a<?php if ($x): ?>&lt;<?php else: ?>&gt;<?php endif; ?>&amp;]]>', ['a', '&lt;', '&gt;', '&amp;']],
		// Opened in each branch, and closed after them
		[
			'<?php if ($x): ?><![CDATA[&lt;<?php else: ?>&gt;<![CDATA[&gt;<?php endif; ?>&amp;]]>&amp;',
			['&lt;', '>&gt;', '&amp;&'],
		],
		// Closed in each branch
		[
			'<![CDATA[a<?php if ($x): ?>&lt;]]>&lt;<?php else: ?>&gt;]]>&gt;<?php endif; ?>&amp;',
			['a', '&lt;<', '&gt;>', '&'],
		],
		[
			'<![CDATA[a<?php if ($x): ?>b]]><?php elseif ($y): ?>&lt;]]><?php else: ?>&gt;]]><?php endif; ?>&amp;',
			['a', 'b', '&lt;', '&gt;', '&'],
		],
		// A statement in a branch
		[
			'<![CDATA[a<?php if ($x): ?><?php if ($y): ?>b]]><?php else: ?>&lt;]]><?php endif; ?>&lt;<?php else: ?>&gt;]]><?php endif; ?>&amp;',
			['a', 'b', '&lt;', '<', '&gt;', '&'],
		],
		// Closed in one branch: what follows is what the parser, which reads the source from its start to its end, has
		['<![CDATA[a<?php if ($x): ?>b]]><?php else: ?>&lt;<?php endif; ?>&amp;', ['a', 'b', '&lt;', '&']],
		['<![CDATA[a<?php if ($x): ?>b]]><?php endif; ?>&amp;', ['a', 'b', '&']],
	])('of a CDATA section goes on in each branch from what is before the statement: %s', (content, texts) => {
		expect(phpTextsOf(`<svg><text>${content}</text></svg>`)).toStrictEqual(texts);
		expect(phpTextsOf(`<svg><title>${content}</title></svg>`)).toStrictEqual(texts);
	});

	test('of a CDATA section that the code of EJS and ERB divides is as written in each part', () => {
		const source = '<svg><title><![CDATA[a<%= x %>&lt;]]>&lt;</title></svg>';
		expect(renderedOf(source, ejsParser)).toStrictEqual(['a', '&lt;<']);
		expect(renderedOf(source, erbParser)).toStrictEqual(['a', '&lt;<']);
	});

	test('of a CDATA section is told to start in it where the section is open before the text', () => {
		const textsAndStarts = (source: string) =>
			textsOf(source, phpParser).map(({ raw, startsInCDATASection }) => [raw, startsInCDATASection]);
		expect(textsAndStarts('<svg><title><![CDATA[a<?= $x ?>b]]><?= $x ?>c</title></svg>')).toStrictEqual([
			['<![CDATA[a', false],
			['b]]>', true],
			['c', false],
		]);
		expect(textsAndStarts('<title><![CDATA[a<?= $x ?>b]]></title>')).toStrictEqual([
			['<![CDATA[a', false],
			['b]]>', false],
		]);
	});

	test('of a CDATA section that code divides tells where each part is', () => {
		const [, text] = textsOf('<svg><text><![CDATA[a<?= $x ?>&lt;]]>&lt;</text></svg>', phpParser);
		expect(text?.raw).toBe('&lt;]]>&lt;');
		expect(text?.renderedText).toStrictEqual([
			{ text: '&lt;', start: 0, end: 4 },
			{ text: '<', start: 7, end: 11 },
		]);
	});

	test('of HTML has no CDATA section, and code divides none', () => {
		const [first, second] = textsOf('<textarea><![CDATA[&lt;<?= $x ?>&lt;]]></textarea>', phpParser);
		expect(first?.data).toBe('<![CDATA[<');
		expect(second?.data).toBe('<]]>');
	});

	test('of JSX has its lines put together, which the data has not', () => {
		const [text] = textsOf('<p>\n\ta&lt;\n\tb\n</p>', jsxParser);
		expect(text?.data).toBe('\n\ta<\n\tb\n');
		expect(text?.renderedText).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '<', start: 3, end: 7 },
			{ text: ' ', start: 7, end: 9 },
			{ text: 'b', start: 9, end: 10 },
		]);
	});

	test('of the indentation in JSX is nothing', () => {
		expect(textsOf('<p>\n\t<b />\n</p>', jsxParser).map(text => text.renderedText)).toStrictEqual([[], []]);
	});

	test.each([
		// The parser reads the text otherwise than HTML does, and says only what it gives
		['`a&amp;b`', 'a&amp;b', [{ text: 'a&amp;b', start: 0, end: 7 }]],
		[String.raw`a\*b`, 'a*b', [{ text: 'a*b', start: 0, end: 4 }]],
	])('of %j of Markdown is the data that the parser gives', (source, data, pieces) => {
		const text = textsOf(source, markdownParser).find(node => node.data === data);
		expect(text?.renderedText).toStrictEqual(pieces);
	});
});

describe('MLText#renderedText of Vue', () => {
	test('has each run of white space in one space, which keeps the offsets of the source', () => {
		const [text] = textsOf('<template><p>a \n\t b&#10;&#32;c</p></template>', vueParser);
		expect(text?.renderedText).toStrictEqual([
			{ text: 'a', start: 0, end: 1 },
			{ text: ' ', start: 1, end: 5 },
			{ text: 'b', start: 5, end: 6 },
			{ text: ' ', start: 6, end: 16 },
			{ text: 'c', start: 16, end: 17 },
		]);
	});

	test('keeps the offsets of a text with a CRLF, which the data has as an LF', () => {
		const [text] = textsOf('<template><p>&amp;\r\nb\r\nc</p></template>', vueParser);
		expect(text?.renderedText).toStrictEqual([
			{ text: '&', start: 0, end: 5 },
			{ text: ' ', start: 5, end: 7 },
			{ text: 'b', start: 7, end: 8 },
			{ text: ' ', start: 8, end: 10 },
			{ text: 'c', start: 10, end: 11 },
		]);
	});

	test('has an LF for a CRLF in an element that keeps the white space', () => {
		const [text] = textsOf('<template><pre>&amp;\r\nb</pre></template>', vueParser);
		expect(text?.renderedText).toStrictEqual([
			{ text: '&', start: 0, end: 5 },
			{ text: '\n', start: 5, end: 7 },
			{ text: 'b', start: 7, end: 8 },
		]);
	});

	test('keeps the characters that HTML does not take for white space', () => {
		expect(vueOf('<p>a\u3000\u00A0&nbsp;b</p>')).toStrictEqual(['a\u3000\u00A0\u00A0b']);
	});

	test.each([
		['<div>\n<b>a</b>\n</div>', ['', 'a', '']],
		['<div><b>a</b>\n<b>b</b></div>', ['a', '', 'b']],
		['<div><b>a</b> <b>b</b></div>', ['a', ' ', 'b']],
		// The build for production has no comment, so what is on both sides of one is beside each other
		['<div><b>a</b> <!-- c --><b>b</b></div>', ['a', ' ', 'b']],
		['<div><b>a</b><!-- c --> <b>b</b></div>', ['a', ' ', 'b']],
		['<div><b>a</b> <!-- c --> <b>b</b></div>', ['a', ' ', '', 'b']],
		['<div><b>a</b>\n<!-- c --> <b>b</b></div>', ['a', '', '', 'b']],
		['<div><!-- c --> <!-- d --><b>b</b></div>', ['', 'b']],
		['<div>x <!-- c --> <b>b</b></div>', ['x ', '', 'b']],
		['<div><b>a</b> <!-- c --> y</div>', ['a', ' ', 'y']],
		['<div> <!-- c -->\ny</div>', [' ', 'y']],
		['<div><b>a</b>\n{{ x }}\n<b>b</b></div>', ['a', ' ', ' ', 'b']],
		['<div>x\n<b>a</b></div>', ['x ', 'a']],
		['<p><span> </span></p>', ['']],
	])('drops the white space of %j where the compiler does', (template, texts) => {
		expect(vueOf(template)).toStrictEqual(texts);
	});

	test.each([
		['<pre>a\n  <b>b</b>\n  c</pre>', ['a\n  ', 'b', '\n  c']],
		['<textarea>a\n  b</textarea>', ['a\n  b']],
		['<title>a\n  b</title>', ['a\n  b']],
	])('keeps the white space of %j', (template, texts) => {
		expect(vueOf(template)).toStrictEqual(texts);
	});

	test('takes <Pre> for a component, whose text is condensed', () => {
		expect(vueOf('<Pre>a\n  b</Pre>')).toStrictEqual(['a b']);
	});
});

describe('MLText#renderedText of Astro', () => {
	test('has its lines put together as JSX, with the character references of HTML', () => {
		const [text] = textsOf('<p>\n\ta&lt;\n\tb&#10;\n</p>', astroParser);
		expect(text?.renderedText).toStrictEqual([
			{ text: 'a', start: 2, end: 3 },
			{ text: '<', start: 3, end: 7 },
			{ text: ' ', start: 7, end: 9 },
			{ text: 'b', start: 9, end: 10 },
			{ text: '\n', start: 10, end: 15 },
		]);
	});

	test.each([
		['<div>\n  <b>a</b>\n  <b>b</b>\n</div>', ['', 'a', '', 'b', '']],
		['<p>\n  a\n</p>', ['a']],
		['<p> <b>a</b> </p>', [' ', 'a', ' ']],
		['<p>a<!-- c -->\nb</p>', ['a', 'b']],
		['<>\n  a\n</>', ['a']],
		['<slot>\n  a\n</slot>', ['a']],
		['<foo>\n  a\n</foo>', ['a']],
		['<svg><text>\n  a\n</text></svg>', ['a']],
		['<p>a\tb</p>', ['a b']],
		['<p>a \t\tb</p>', ['a   b']],
		['<p>a&#9;b</p>', ['a\tb']],
		['<motion.div><b>\n  a\n</b></motion.div>', ['a']],
		['<p>{<b></b> x}</p>', [' x']],
		['<Card>{<b />\n x\n}</Card>', ['x']],
	])('drops the line breaks of %j', (source, texts) => {
		expect(renderedOf(source, astroParser)).toStrictEqual(texts);
	});

	// What the compiler of Astro 7 leaves as it is written
	test.each([
		'<pre>\n  a\n</pre>',
		'<pre><b>\n  a\n</b></pre>',
		'<textarea>\n  a\n</textarea>',
		'<listing>\n  a\n</listing>',
		'<xmp>\n  a\n</xmp>',
		'<math><mi>\n  a\n</mi></math>',
		'<div is:raw>\n  a\n</div>',
		'<Card>\n  a\n</Card>',
		'<my-card>\n  a\n</my-card>',
		'<Fragment>\n  a\n</Fragment>',
		'<motion.div>\n  a\n</motion.div>',
		'<iframe>\n  a\n</iframe>',
		'<noembed>\n  a\n</noembed>',
		'<noframes>\n  a\n</noframes>',
	])('keeps the line breaks of %j', source => {
		expect(renderedOf(source, astroParser)).toStrictEqual(['\n  a\n']);
	});

	test('keeps them in a component with `is:raw`, whatever the component renders', () => {
		const document = createTestDocument('<Code is:raw><b>\n  a\n</b></Code>', {
			parser: astroParser,
			pretenders: [{ selector: 'Code', as: 'div' }],
		});
		const text = document.nodeList.find(node => node.is(node.TEXT_NODE));
		expect(text?.renderedText).toStrictEqual([{ text: '\n  a\n', start: 0, end: 5 }]);
	});

	test('drops them in an element that a component is given', () => {
		expect(renderedOf('<Card>\n  <p>\n    a\n  </p>\n</Card>', astroParser)).toStrictEqual(['\n  ', 'a', '\n']);
	});
});

describe('MLText#renderedText of Svelte', () => {
	const svelteOf = (source: string) => renderedOf(source, svelteParser);

	// The expected texts are what the compiler of Svelte writes
	test.each([
		['<p>\n  a\n  b\n</p>', ['a\n  b']],
		['<p><span>web </span>site</p>', ['web', 'site']],
		['<p>\n  a\n  <span>b</span>\n</p>', ['a ', 'b', '']],
		['<p>a <!-- c --> b</p>', ['a ', 'b']],
		['<p>web\n<b>x</b>\nsite {y}\n</p>', ['web ', 'x', ' site ', '']],
		['<p>{y}\n <b> x </b> \n{y}</p>', [' ', 'x', ' ']],
		['<p>{a} <!-- c --> {b}</p>', [' ', '']],
		// The compiler looks at what it made of the text before, which has no white space when it came after some
		['a {#snippet s()}{/snippet}\n<!-- c -->\n{@html x}', ['a ', '', ' ']],
		// The end of the file is cut off with all that JavaScript takes for white space
		['<b></b> c\u3000 ', [' c']],
		['<b></b> c&#32;', [' c']],
		['{x}\t{@html x}', [' ']],
		['<p> a {#if y} b {:else} c {/if} d </p>', ['a ', 'b', 'c', ' d']],
		['<div>\n  {#if y}\n    <p> a </p>\n  {/if}\n</div>', ['', '', 'a', '', '']],
		['<p>a <Foo> b </Foo> c</p>', ['a ', 'b', ' c']],
		['<p> a </p>\n<script></script>\n<style></style>', ['a', '', '']],
		['{#each a as b}\n  {@const c = b}\n  <p></p>\n{/each}', ['', '', '']],
		['<table>\n  <tr></tr>\n  <tr></tr>\n</table>', ['', '', '']],
		['<p>a\u3000\u00A0</p>', ['a\u3000\u00A0']],
		['<svelte:options preserveWhitespace={false} />\n<p> a </p>', ['', 'a']],
	])('of %j is without the white space that the compiler removes', (source, texts) => {
		expect(svelteOf(source)).toStrictEqual(texts);
	});

	test.each([
		['<pre>  a  </pre>', ['  a  ']],
		['<pre><b>  a  </b></pre>', ['  a  ']],
		['<textarea>  a  </textarea>', ['  a  ']],
		['<svelte:options preserveWhitespace />\n<p> a </p>', ['\n', ' a ']],
		['<svelte:options preserveWhitespace={true} />\n<p> a </p>', ['\n', ' a ']],
	])('keeps the white space of %j', (source, texts) => {
		expect(svelteOf(source)).toStrictEqual(texts);
	});

	// What the compiler of Svelte writes of SVG
	test.each([
		['<svg><g></g> <g></g></svg>', ['']],
		['<svg><a></a> <a></a></svg>', ['']],
		['<svg><g><text>a</text> <text>b</text></g></svg>', ['a', '', 'b']],
		['<g></g> <g></g>', ['']],
		['{#if x}<g></g> <g></g>{/if}', ['']],
		['<svg><text><tspan>a</tspan> <tspan>b</tspan></text></svg>', ['a', ' ', 'b']],
		['<svg><foreignObject><p></p> <p></p></foreignObject></svg>', [' ']],
		['<a></a> <a></a>', [' ']],
		['<g></g> <div></div>', [' ']],
		['<math><mi></mi> <mi></mi></math>', [' ']],
	])('has no text for white space alone in SVG: %j', (source, texts) => {
		expect(svelteOf(source)).toStrictEqual(texts);
	});

	test('has for each character the place where it is written', () => {
		const [text] = textsOf('<p>\n  web\n  <b>x</b></p>', svelteParser);
		expect(text?.renderedText).toStrictEqual([
			{ text: 'web', start: 3, end: 6 },
			{ text: ' ', start: 6, end: 9 },
		]);
	});
});

describe('MLBlock#renderedText', () => {
	test('is what the parser says of the block', () => {
		expect(
			blocksOf("<p>{/* comment */}{'a'}{ok && 'b'}{value}</p>").map(block => block.renderedText),
		).toStrictEqual([
			[],
			[{ text: 'a', start: 2, end: 3 }],
			[null, { text: 'b', start: 8, end: 9 }, null],
			undefined,
		]);
	});
});
