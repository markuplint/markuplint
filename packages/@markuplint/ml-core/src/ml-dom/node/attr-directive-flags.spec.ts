import type { MLParser } from '@markuplint/ml-ast';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

type Language = 'alpine' | 'vue' | 'astro';

/** The names of the attributes of the element `b` that have the flag */
async function namesWith(
	flag:
		| 'isInnerHTML'
		| 'isTextContent'
		| 'togglesDisplay'
		| 'rendersTemplateContent'
		| 'rendersTemplateContentElsewhere',
	source: string,
	language: Language,
) {
	const { parser }: { parser: MLParser } = await import(`@markuplint/${language}-parser`);
	const extendedSpec: { default: ExtendedSpec } | null =
		language === 'astro' ? null : await import(`@markuplint/${language}-spec`);
	const document = createTestDocument(source, {
		parser,
		specs: schemaToSpec([htmlSpec as unknown as MLMLSpec, ...(extendedSpec ? [extendedSpec.default] : [])]),
	});
	const element = document.querySelector('b');
	return [...(element?.attributes ?? [])].filter(attr => attr[flag] === true).map(attr => attr.name);
}

/**
 * An attribute that replaces the children of an element with a text (`isTextContent`) is not one that replaces them
 * with markup (`isInnerHTML`), which can have an element.
 */
describe('MLAttr#isTextContent', () => {
	test.each<[Language, string, string[], string[]]>([
		['alpine', '<b x-text="t" x-html="h" x-show="s"></b>', ['x-text'], ['x-html']],
		['vue', '<template><b v-text="t" v-html="h" v-show="s"></b></template>', ['v-text'], ['v-html']],
		['astro', '<b set:text={t} set:html={h} class:list={c}></b>', ['set:text'], ['set:html']],
	])('%s: %s', async (language, source, textContent, innerHTML) => {
		expect(await namesWith('isTextContent', source, language)).toStrictEqual(textContent);
		expect(await namesWith('isInnerHTML', source, language)).toStrictEqual(innerHTML);
	});
});

describe('MLAttr#togglesDisplay', () => {
	test.each<[Language, string, string[]]>([
		['alpine', '<b x-show="s" x-text="t" x-cloak hidden></b>', ['x-show']],
		['vue', '<template><b v-show="s" v-text="t" v-if="i" hidden></b></template>', ['v-show']],
	])('%s: %s: it is of a style that the value turns on and off', async (language, source, names) => {
		expect(await namesWith('togglesDisplay', source, language)).toStrictEqual(names);
	});
});

describe('MLAttr#rendersTemplateContent', () => {
	test.each<[Language, string, string[]]>([
		// `x-if` and `x-for` of a `<template>` make its parser read the tag as a block, so another element has them here
		['alpine', '<b x-if="i" x-for="a in b" x-ref="r" x-data="{}" x-show="s"></b>', ['x-if', 'x-for']],
		['alpine', '<b x-teleport="body" x-text="t"></b>', []],
		['alpine', '<b x-teleport.append="#a" x-id="[]"></b>', []],
		[
			'vue',
			'<template><b v-if="i" v-for="a in b" v-slot v-slot:c #d v-show="s" v-if-not @click="f"></b></template>',
			['v-if', 'v-for', 'v-slot', 'v-slot:c', '#d'],
		],
		['vue', '<template><b v-else-if="i"></b></template>', ['v-else-if']],
		['vue', '<template><b v-else></b></template>', ['v-else']],
	])('%s: %s: it is of a directive that renders the content of a `<template>`', async (language, source, names) => {
		expect(await namesWith('rendersTemplateContent', source, language)).toStrictEqual(names);
	});
});

describe('MLAttr#rendersTemplateContentElsewhere', () => {
	test.each<[Language, string, string[]]>([
		['alpine', '<b x-teleport="body" x-if="i" x-text="t"></b>', ['x-teleport']],
		['alpine', '<b x-teleport.append="#a" x-ref="r"></b>', ['x-teleport.append']],
		['alpine', '<b x-teleport.prepend="#a" x-for="a in b"></b>', ['x-teleport.prepend']],
		['alpine', '<b x-teleport.after="#a"></b>', []],
		['vue', '<template><b v-if="i" v-slot></b></template>', []],
	])(
		'%s: %s: it is of a directive that renders the content of a `<template>` in another place',
		async (language, source, names) => {
			expect(await namesWith('rendersTemplateContentElsewhere', source, language)).toStrictEqual(names);
		},
	);
});
