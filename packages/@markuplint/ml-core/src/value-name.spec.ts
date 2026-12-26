import type { Pretender } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from './test/index.js';

describe('an element that has its name from a string', () => {
	test.each([
		['svelte', '<ul><svelte:element this="p">a</svelte:element></ul>', 'svelte:element', 'svelte:element'],
		['vue', '<template><ul><component is="p">a</component></ul></template>', 'component', 'component'],
		['vue', `<template><ul><component :is="'p'">a</component></ul></template>`, 'component', 'component'],
		['pug', 'ul\n  #{"p"} a', '#{"p"}', undefined],
	])('%s: %s', async (language, code, rawName, rawNameOfEndTag) => {
		const doc = createTestDocument(code, { parser: await import(`@markuplint/${language}-parser`) });
		const el = doc.querySelector('ul > p');
		expect(el?.localName).toBe('p');
		expect(el?.nodeName).toBe('P');
		expect(el?.rawName).toBe(rawName);
		expect(el?.isNamedByValue).toBe(true);
		expect(el?.closeTag?.rawName).toBe(rawNameOfEndTag);
		expect(el?.attributes.filter(attr => !attr.isDirective)).toHaveLength(0);
		expect(doc.querySelector('ul')?.isNamedByValue).toBe(false);
	});
});

describe('the compiler goes by the tag for the white space, not by the name that a string gives', () => {
	async function readTexts(language: 'svelte' | 'vue', code: string, pretenders: readonly Pretender[] = []) {
		const doc = createTestDocument(code, { parser: await import(`@markuplint/${language}-parser`), pretenders });
		return [...doc.nodeList].flatMap(node =>
			node.is(node.TEXT_NODE) ? [node.renderedText.map(({ text }) => text).join('')] : [],
		);
	}

	test.each([
		['<pre>a\n  b</pre>', ['a\n  b']],
		['<component is="pre">a\n  b</component>', ['a b']],
		['<component is="textarea">a\n  b</component>', ['a b']],
	])('Vue: %j', async (code, expected) => {
		expect(await readTexts('vue', `<template>${code}</template>`)).toStrictEqual(expected);
	});

	test('Vue: a component that a pretender makes a pre', async () => {
		const pretenders = [{ selector: 'Foo', as: 'pre' }];
		expect(await readTexts('vue', '<template><Foo>a\n  b</Foo></template>', pretenders)).toStrictEqual(['a b']);
	});

	test.each([
		['<pre>a\n  b\n</pre>', ['a\n  b\n']],
		['<svelte:element this="pre">\n  a\n</svelte:element>', ['a']],
		['<svelte:element this="textarea">\n  a\n</svelte:element>', ['a']],
		['<tr><td></td>\n<td></td></tr>', ['']],
		['<svelte:element this="tr"><td></td>\n<td></td></svelte:element>', [' ']],
		['<g></g>\n<g></g>', ['']],
		['<svelte:element this="g" />\n<svelte:element this="g" />', [' ']],
		// In SVG, as the parser has told
		['<a href="/"><path /></a>\n<g></g>', ['']],
		['<Foo><g></g>\n<g></g></Foo>', ['']],
		['<div>{#snippet s()}<g></g>\n<g></g>{/snippet}</div>', ['']],
		['{#if x}<g></g>\n<g></g>{/if}', ['']],
		['<g></g>\n<div></div>', [' ']],
		['<Foo><div></div>\n<div></div></Foo>', [' ']],
	])('Svelte: %j', async (code, expected) => {
		expect(await readTexts('svelte', code)).toStrictEqual(expected);
	});
});

test('what a pretender makes of a component has the name of its element, not of the tag', async () => {
	const doc = createTestDocument('<template><component is="Foo">a</component></template>', {
		parser: await import('@markuplint/vue-parser'),
		pretenders: [{ selector: 'Foo', as: 'p' }],
	});
	const context = doc.querySelector('p')?.pretenderContext;
	const as = context?.type === 'pretender' ? context.as : null;
	expect(as?.rawName).toBe('p');
	expect(as?.isNamedByValue).toBe(false);
});
