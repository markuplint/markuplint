import type { MLASTElement } from '@markuplint/ml-ast';

import { transform } from '@astrojs/compiler-rs';
import { keepsWhiteSpaceOfAstro } from '@markuplint/shared';
import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

const LINES = '\n  qq\n  ww\n';

/** Whether `@astrojs/compiler-rs` writes the lines of the text to the page as they are */
function isKeptByTheCompiler(source: string) {
	return !transform(source, { compact: 'jsx' }).code.includes('qq ww');
}

/** Whether the element of the name is why the white space of a text in it is kept */
function isKept(source: string, name: string) {
	const element = parser
		.parse(source)
		.nodeList.find((node): node is MLASTElement => node.type === 'starttag' && node.nodeName === name);
	const isRaw = element?.attributes.some(attr => attr.type === 'attr' && attr.nodeName === 'is:raw') ?? false;
	return !!element && keepsWhiteSpaceOfAstro({ elementType: element.elementType, name, isRaw }, true);
}

/**
 * What the compiler leaves as it is written is told by no document, so it is held to the compiler itself: an update of
 * it that changes the list of the elements fails here.
 */
describe('the white space that the compiler of Astro leaves as it is written', () => {
	test.each([
		'a',
		'button',
		'code',
		'div',
		'iframe',
		'li',
		'listing',
		'math',
		'noembed',
		'noframes',
		'noscript',
		'p',
		'plaintext',
		'pre',
		'slot',
		'span',
		'svg',
		'template',
		'textarea',
		'title',
		'xmp',
		'Card',
		'Fragment',
		'my-card',
		'motion.div',
		'font-face',
	])('directly in <%s>', name => {
		const source = `<${name}>${LINES}</${name}>`;
		expect(isKept(source, name)).toBe(isKeptByTheCompiler(source));
	});

	test.each([
		['pre', `<pre><b>${LINES}</b></pre>`],
		['math', `<math><mi>${LINES}</mi></math>`],
		['Card', `<Card><b>${LINES}</b></Card>`],
		['div', `<div is:raw><b>${LINES}</b></div>`],
	])('further in <%s>', (name, source) => {
		const element = parser
			.parse(source)
			.nodeList.find((node): node is MLASTElement => node.type === 'starttag' && node.nodeName === name);
		const isRaw = source.includes('is:raw');
		const kept = keepsWhiteSpaceOfAstro({ elementType: element!.elementType, name, isRaw }, false);
		expect(kept).toBe(isKeptByTheCompiler(source));
	});
});
