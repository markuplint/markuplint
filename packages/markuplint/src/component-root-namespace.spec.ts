import { parser as astro } from '@markuplint/astro-parser';
import { parser as html } from '@markuplint/html-parser';
import { parser as jsx } from '@markuplint/jsx-parser';
import { parser as mdx } from '@markuplint/mdx-parser';
import { parser as pug } from '@markuplint/pug-parser';
import { parser as svelte } from '@markuplint/svelte-parser';
import { parser as vue } from '@markuplint/vue-parser';
import { describe, expect, test } from 'vitest';

/**
 * The namespaces of the elements at the root of a component, which the parsers of four languages infer from the names. The
 * one of JSX is native code. Svelte has another result (the last column) where its compiler has.
 */
const TABLE: readonly (readonly [string, string, readonly string[], (readonly string[])?])[] = [
	['an element of SVG only', '<g></g>', ['g:svg']],
	['what is in it', '<g><path /></g>', ['g:svg', 'path:svg']],
	['beside a title', '<title>T</title><path />', ['title:svg', 'path:svg'], ['title:html', 'path:html']],
	['beside an element of HTML', '<g /><div></div>', ['g:html', 'div:html']],
	['beside a custom element', '<my-el></my-el><g />', ['my-el:html', 'g:html']],
	['beside text', '<g />text', ['g:svg']],
	['beside a component', '<g /><Foo />', ['g:svg', 'Foo:svg']],
	['a font is of no language', '<font><g /></font>', ['font:html', 'g:html']],
	['an a with SVG in it', '<a href="/"><path /></a>', ['a:svg', 'path:svg']],
	['an a with text in it', '<a href="/">x</a>', ['a:html']],
	['beside an a with text in it', '<g /><a href="/">x</a>', ['g:svg', 'a:svg'], ['g:html', 'a:html']],
	['beside an svg', '<g /><svg><path /></svg>', ['g:svg', 'svg:svg', 'path:svg']],
	['foreignObject', '<g><foreignObject><div></div></foreignObject></g>', ['g:svg', 'foreignObject:svg', 'div:html']],
	['in an element of HTML', '<div><g /></div>', ['div:html', 'g:html']],
	['what a component is given is read by itself', '<g /><Foo><div></div></Foo>', ['g:svg', 'Foo:svg', 'div:html']],
	['SVG that a component is given', '<div><Foo><g /></Foo></div>', ['div:html', 'Foo:html', 'g:svg']],
	['what a component in SVG is given', '<svg><Foo><div></div></Foo></svg>', ['svg:svg', 'Foo:svg', 'div:svg']],
	['what a component in an inferred SVG is given', '<g><Foo><div></div></Foo></g>', ['g:svg', 'Foo:svg', 'div:svg']],
	['MathML alone is not inferred', '<mi>x</mi>', ['mi:html']],
];

/** The elements with the last part of their namespace */
function namespaces(parser: { parse: typeof html.parse }, code: string) {
	return parser
		.parse(code)
		.nodeList.flatMap(node =>
			node.type === 'starttag' && !node.isFragment
				? [`${node.nodeName}:${node.namespace.split('/').at(-1)?.replace('xhtml', 'html')}`]
				: [],
		);
}

describe.each(TABLE.map(([name, code, expected, ofSvelte = expected]) => ({ name, code, expected, ofSvelte })))(
	'$name',
	({ code, expected, ofSvelte }) => {
		test('Vue', () => {
			expect(namespaces(vue, `<template>${code}</template>`)).toStrictEqual(expected);
		});

		test('Astro', () => {
			expect(namespaces(astro, code)).toStrictEqual(expected);
		});

		test('JSX', () => {
			expect(namespaces(jsx, `<>${code}</>`)).toStrictEqual(expected);
		});

		test('Svelte', () => {
			expect(namespaces(svelte, code)).toStrictEqual(ofSvelte);
		});
	},
);

test.each([
	['HTML', html, '<g><path /></g>'],
	['Pug', pug, 'g\n  path'],
	['MDX', mdx, '<g><path /></g>'],
])('what is written in %s is no component, and nothing is inferred', (_, parser, code) => {
	expect(namespaces(parser, code)).toStrictEqual(['g:html', 'path:html']);
});
