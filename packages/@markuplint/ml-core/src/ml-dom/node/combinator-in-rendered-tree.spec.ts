import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';
import type { RegexSelector, RegexSelectorCombinator } from '@markuplint/selector';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { Selector } from '@markuplint/selector';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { MLElement } from './element.js';
import { MLNode } from './node.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	erb: () => import('@markuplint/erb-parser'),
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

type Language = keyof typeof parsers;

/** What tells the directives of a framework, where its parser does not */
const frameworkSpecs: { readonly [L in Language]?: () => Promise<{ readonly default: unknown }> } = {
	svelte: () => import('@markuplint/svelte-spec'),
	vue: () => import('@markuplint/vue-spec'),
};

const slot = { slot: true } as const;

const pretenders: readonly Pretender[] = [
	{ selector: 'Pass', as: { element: '#fragment', contents: [slot] } },
	{ selector: 'Lead', as: { element: '#fragment', contents: [{ element: 'i' }, slot] } },
	{ selector: 'Card', as: { element: 'section', contents: [slot] } },
	{ selector: 'Open', as: { element: 'section', inheritAttrs: true, contents: [slot] } },
	{ selector: 'Box', as: { element: 'section', contents: [{ element: 'div', contents: [slot] }] } },
	{ selector: 'Tmpl', as: 'template' },
	{ selector: 'x-pass', as: '#fragment' },
	{ selector: 'x-none', as: { element: '#fragment', contents: [{ element: 'i' }] } },
	{ selector: 'x-nest', as: { element: '#fragment', contents: [{ element: '#fragment', contents: [slot] }] } },
	{ selector: 'Drop', as: { element: 'div', slots: null } },
	{ selector: 'Stop', as: { element: 'Unknown', contents: [{ element: 'div', contents: [slot] }] } },
	{
		selector: 'Two',
		as: {
			element: 'div',
			contents: [
				{ element: 'header', contents: [{ dynamic: true }] },
				{ element: 'main', contents: [slot] },
			],
		},
	},
];

async function load(language: Language, code: string) {
	const parser = await parsers[language]();
	const frameworkSpec = await frameworkSpecs[language]?.();
	if (!frameworkSpec) {
		return createTestDocument(code, { parser, pretenders });
	}
	const specs = schemaToSpec([htmlSpec as unknown as MLMLSpec, frameworkSpec.default as ExtendedSpec]);
	return createTestDocument(language === 'vue' ? `<template>${code}</template>` : code, {
		parser,
		pretenders,
		specs,
	});
}

/**
 * The elements that a selector matches, by the `n` that each has in the source, with a `?` before the ones that the
 * markup does not decide.
 */
async function select(language: Language, code: string, selector: string | RegexSelector) {
	return selectIn(await load(language, code), selector);
}

function selectIn(doc: Readonly<ReturnType<typeof createTestDocument>>, selector: string | RegexSelector) {
	const selected: string[] = [];
	for (const node of doc.nodeList) {
		const n = node.is(node.ELEMENT_NODE) && /^<[^>]*? n="([^"]+)"/.exec(node.raw)?.[1];
		if (!n) {
			continue;
		}
		const result = node.matchMLSelector(selector);
		if (result.matched) {
			selected.push(n);
		} else if (result.unknown) {
			selected.push(`?${n}`);
		}
	}
	return selected;
}

/** The regular expression selector for `nodeName`, `combinator` and then `of` */
function regex(nodeName: string, combinator: RegexSelectorCombinator, of: string): RegexSelector {
	return { nodeName, combination: { combinator, nodeName: of } };
}

describe('the sibling combinators read the siblings of the output', () => {
	describe.each<readonly [Language, string, readonly string[]]>([
		// What is rendered away is passed through
		['jsx', '<ul><li n="1"/><><li n="2"/></></ul>', ['2']],
		['jsx', '<ul><><li n="1"/></><li n="2"/></ul>', ['2']],
		['jsx', '<><li n="1"/><li n="2"/></>', ['2']],
		['jsx', '<ul><li n="1"/><Pass><li n="2"/></Pass></ul>', ['2']],
		['vue', '<ul><template v-if="a"><li n="1"/></template><li n="2"/></ul>', ['2']],
		['vue', '<ul><template v-for="a in b"><li n="1"/></template><li n="2"/></ul>', ['2']],
		['astro', '<ul><li n="1"/><Fragment><li n="2"/></Fragment></ul>', ['2']],
		// What is in a condition is taken as rendered
		['jsx', '<ul><li n="1"/>{a && <li n="2"/>}</ul>', ['2']],
		['jsx', '<ul>{a && <li n="1"/>}<li n="2"/></ul>', ['2']],
		['jsx', '<ul>{a.map(b => <><li n="1"/><li n="2"/></>)}</ul>', ['2']],
		['svelte', '<ul><li n="1"/>{#if a}<li n="2"/>{/if}</ul>', ['2']],
		['svelte', '<ul>{#if a}<li n="1"/>{/if}<li n="2"/></ul>', ['2']],
		['svelte', '<ul>{#each a as b}<li n="1"/>{/each}<li n="2"/></ul>', ['2']],
		['vue', '<ul><li n="1" v-if="a"/><li n="2"/></ul>', ['2']],
		['erb', '<ul><li n="1"></li><%= a %><li n="2"></li></ul>', ['2']],
		['html', '<ul><li n="1"></li>a<!-- b --><li n="2"></li></ul>', ['2']],
		// Two branches of one condition are never rendered together
		['svelte', '<ul>{#if a}<li n="1"/>{:else}<li n="2"/>{/if}</ul>', []],
		['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', []],
		['erb', '<ul><% if a %><li n="1"></li><% else %><li n="2"></li><% end %></ul>', []],
		['vue', '<ul><template v-if="a"><li n="1"/></template><li n="2" v-else/></ul>', []],
		['svelte', '<ul><li n="1"/>{#if a}<li n="2"/>{:else}<li n="3"/>{/if}<li n="4"/></ul>', ['2', '3', '4']],
		['jsx', '<ul>{a ? <li n="1"/> : <li n="2"/>}</ul>', []],
		// Whether a render has the two is not told
		['jsx', '<ul>{a && <li n="1"/>}{b && <li n="2"/>}</ul>', ['?2']],
		['erb', '<ul><% if a %><li n="1"></li><% b do %><li n="2"></li><% else %></ul>', ['?2']],
		// Two components of one file are not in one tree
		['jsx', 'const x = <li n="1"/>; const y = <li n="2"/>;', []],
	])('%s: %s', (language, code, expected) => {
		test.each<string | RegexSelector>(['li + li', 'li ~ li', regex('li', '+', 'li'), regex('li', '~', 'li')])(
			'%j',
			async selector => {
				expect(await select(language, code, selector)).toStrictEqual(expected);
			},
		);
	});

	describe.each<readonly [Language, string, readonly string[]]>([
		['jsx', '<ul><li n="1"/><><li n="2"/></></ul>', ['1']],
		['jsx', '<ul><li n="1"/>{a && <li n="2"/>}</ul>', ['1']],
		['jsx', '<ul>{a && <li n="1"/>}<li n="2"/></ul>', ['1']],
		['svelte', '<ul>{#if a}<li n="1"/>{:else}<li n="2"/>{/if}</ul>', []],
		['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', []],
		['jsx', '<ul>{a ? <li n="1"/> : <li n="2"/>}</ul>', []],
		['jsx', '<ul>{a && <li n="1"/>}{b && <li n="2"/>}</ul>', ['?1']],
		['jsx', 'const x = <li n="1"/>; const y = <li n="2"/>;', []],
		['html', '<li n="1"></li><li n="2"></li>', ['1']],
	])('the following ones as well: %s: %s', (language, code, expected) => {
		test.each<string | RegexSelector>([
			'li:has(+ li)',
			'li:has(~ li)',
			regex('li', ':has(+)', 'li'),
			regex('li', ':has(~)', 'li'),
		])('%j', async selector => {
			expect(await select(language, code, selector)).toStrictEqual(expected);
		});
	});

	test.each<readonly [Language, string, string, readonly string[]]>([
		// The nearest one that is there when the element is decides, together with those between that may be there
		['jsx', '<div><b n="1"/>{a && <i n="2"/>}<u n="3"/></div>', 'b + u', []],
		['jsx', '<div><b n="1"/>{a && <i n="2"/>}<u n="3"/></div>', 'i + u', ['3']],
		['jsx', '<div><b n="1"/>{a && <i n="2"/>}{b && <u n="3"/>}</div>', 'b + u', ['?3']],
		['jsx', '<div><b n="1"/>{a && <i n="2"/>}{b && <u n="3"/>}</div>', 'i + u', ['?3']],
		['jsx', '<div><b n="1"/>{a && <b n="2"/>}{b && <u n="3"/>}</div>', 'b + u', ['3']],
		['jsx', '<div><b n="1"/>{a && <i n="2"/>}{b && <u n="3"/>}</div>', 'b ~ u', ['3']],
		['svelte', '<div><b n="1"/>{#if a}<i n="2"/>{:else}<u n="3"/>{/if}</div>', 'b + u', ['3']],
		['svelte', '<div><b n="1"/>{#if a}<i n="2"/>{:else}<u n="3"/>{/if}</div>', 'i + u', []],
		// What a component renders next to the children that it is given
		['jsx', '<ul><Lead><li n="1"/></Lead></ul>', 'i + li', ['1']],
		['jsx', '<ul><li n="1"/><Lead><li n="2"/></Lead></ul>', 'li + li', []],
		['jsx', '<ul><li n="1"/><Lead><li n="2"/></Lead></ul>', 'li ~ li', ['2']],
		['jsx', '<Box><li n="1"/></Box>', ':first-child', ['1']],
	])('%s: %s: %s', async (language, code, selector, expected) => {
		expect(await select(language, code, selector)).toStrictEqual(expected);
	});
});

test.each<readonly [Language, string, readonly string[]]>([
	['jsx', '<ul><li n="1"/><><li n="2"/></></ul>', ['1']],
	['jsx', '<ul><li n="1"/>{a && <li n="2"/>}</ul>', ['1']],
	['jsx', '<ul>{a && <li n="1"/>}<li n="2"/></ul>', ['1']],
	['jsx', '<ul>{a ? <li n="1"/> : <li n="2"/>}</ul>', ['1', '2']],
	['jsx', '<ul>{a && <li n="1"/>}{b && <li n="2"/>}</ul>', ['1', '?2']],
	['jsx', '<ul><Lead><li n="1"/></Lead></ul>', []],
	['svelte', '<ul><li n="1"/>{#if a}<li n="2"/>{/if}</ul>', ['1']],
	['svelte', '<ul>{#if a}<li n="1"/>{:else}<li n="2"/>{/if}</ul>', ['1', '2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/><li n="3"/></ul>', ['1', '2']],
	['vue', '<ul><template n="1" v-if="a"/><template n="2" v-else><li n="3"/></template></ul>', ['1', '2', '3']],
	['html', '<div><template shadowrootmode="open"></template><li n="1"></li></div>', ['1']],
])('`:first-child` is the first of the elements that are rendered: %s: %s', async (language, code, expected) => {
	expect(await select(language, code, ':first-child')).toStrictEqual(expected);
});

describe('what is rendered away is matched where it is written, by a compound that names it', () => {
	test.each<readonly [Language, string, string | RegexSelector, readonly string[]]>([
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'template > li', ['1']],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'ul > li', ['1']],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', '[v-if] > li', ['1']],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', ':is(ol, template) > li', ['1']],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'template li', ['1']],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'li:closest(template)', ['1']],
		['vue', '<ul n="1"><template v-if="a"><li/></template></ul>', 'ul:has(template)', ['1']],
		['vue', '<ul n="1"><template v-if="a"><li/></template></ul>', 'ul:has(> template > li)', ['1']],
		['vue', '<ul n="1"><template v-if="a"><li/></template></ul>', 'ul:has(> li)', ['1']],
		['vue', '<ul><template v-if="a"/><li n="1"/></ul>', 'template + li', ['1']],
		['vue', '<ul><template v-if="a"><b/></template><li n="1"/></ul>', 'template + li', ['1']],
		['vue', '<ul><template v-if="a"/><b/><li n="1"/></ul>', 'template ~ li', ['1']],
		['vue', '<ul><template v-if="a"/><li n="1" v-else/></ul>', 'template + li', []],
		['vue', '<ul><template v-if="a"/><li n="1" v-if="b"/></ul>', 'template + li', ['?1']],
		['vue', '<ul><li/><template n="1" v-if="a"/></ul>', 'li + template', ['1']],
		['vue', '<ul><li n="1"/><template v-if="a"/></ul>', 'li:has(+ template)', ['1']],
		['vue', '<ul><li n="1"/><template v-if="a"/></ul>', 'li:has(~ template)', ['1']],
		['vue', '<ul><template n="1" v-if="a"/><li/></ul>', 'template:has(~ li)', ['1']],
		['svelte', '<ul>{#if a}<Pass n="1"/><li/>{/if}</ul>', 'Pass:has(~ li)', ['1']],
		// It has the siblings that it is written with, in a condition or not
		['svelte', '<ul><Pass n="1"/><li/></ul>', ':has(~ li)', ['1']],
		['svelte', '<ul>{#if a}<Pass n="1"/><li/>{/if}</ul>', ':has(~ li)', ['1']],
		['astro', '<ul><li/><slot n="1"/></ul>', 'slot:has(~ li)', []],
		// At the top of a file, before what is in a condition
		['astro', '<Pass/>{a && <b/>}<li n="1"/>', 'Pass ~ li', ['1']],
		// The output has no element for the component, so what a selector ends with is about it as it is written, named or not
		['jsx', '<ul><b/>{a && <Pass n="1"/>}</ul>', ':not(:first-child)', ['1']],
		['astro', '<ul><b/>{a && <Pass n="1"/>}</ul>', ':not(:first-child)', ['1']],
		['svelte', '<ul><b/>{#if a}<Pass n="1"/>{/if}</ul>', ':not(:first-child)', ['1']],
		['vue', '<ul><Pass/><Pass n="1"/></ul>', ':first-child', ['1']],
		['jsx', '<ul>{a && <Pass n="1"/>}<li/></ul>', ':has(~ li)', ['1']],
		['jsx', '<ul>{a && <Pass n="1"/>}<li/></ul>', ':has(+ :not(b))', ['1']],
		['jsx', '<ul>{a && <Pass n="1"/>}{b && <li/>}</ul>', ':has(+ li)', ['?1']],
		['jsx', '<ul><b/>{a && <Pass n="1"/>}</ul>', 'b + :not(li)', ['1']],
		['jsx', '<ul><b/>{a && <Pass n="1"/>}</ul>', regex('b', '+', '/^(?!li$).+$/'), ['1']],
		// The `template` before the `li` is not found from it, though the `b` after both of them is reached
		['vue', '<ul><li n="1"/><template v-if="a"/><b/></ul>', 'li:has(~ template ~ b)', ['1']],
		['vue', '<ul><template v-if="a"/><li n="1"/><b/></ul>', 'li:has(~ template ~ b)', []],
		['jsx', '<ul><li n="1"/><Pass/><b/></ul>', 'li:has(~ Pass ~ b)', ['1']],
		['jsx', '<ul><Pass/><li n="1"/><b/></ul>', 'li:has(~ Pass ~ b)', []],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', regex('template', '>', 'li'), ['1']],
		['vue', '<ul><template v-if="a"/><li n="1"/></ul>', regex('template', '+', 'li'), ['1']],
		['jsx', '<ul><Pass><li n="1"/></Pass></ul>', regex('#fragment', '>', 'li'), ['1']],
		// The `<slot>` of Vue renders no element, so the parent of its fallback content is told
		['vue', '<main><p><slot><b n="1"/></slot></p></main>', 'slot > b', ['1']],
		['vue', '<main><p><slot><b n="1"/></slot></p></main>', 'p > b', ['1']],
		['vue', '<main><p><slot><b n="1"/></slot></p></main>', 'main > b', []],
		['vue', '<main><p><slot><b n="1"/></slot></p></main>', ':not(p) > b', []],
		['vue', '<main n="1"><p><slot><b/></slot></p></main>', 'main:has(> slot > b)', []],
		['vue', '<main><Unknown><slot><b n="1"/></slot></Unknown></main>', 'main > b', ['?1']],
		// A compound that names nothing is asked of the output
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', ':not(ul) > li', []],
		['jsx', '<ul><><li n="1"/></></ul>', ':not(ul) > li', []],
		['vue', '<div><template v-if="a"><li n="1"/></template></div>', '* > :not(div) > li', []],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'li:closest(:not(ul))', []],
		['vue', '<ul n="1"><template v-if="a"><li/></template></ul>', 'ul:has(:not(li))', []],
		['vue', '<ul><b/><template v-if="a"/><li n="1"/></ul>', ':not(b) + li', []],
		['jsx', '<ul><b/><Pass/><li n="1"/></ul>', ':not(b) + li', []],
		['vue', '<ul><Pass/><Pass/><Pass n="1"/></ul>', ':first-child + :not(li)', []],
		['jsx', '<ul><li n="1"/><Pass/></ul>', 'li:has(+ :not(b))', []],
		['jsx', '<Pass><li n="1"/></Pass>', 'li:closest(:not(b))', []],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', regex('/^(?!ul$).+$/', '>', 'li'), []],
		['jsx', '<ul><><li n="1"/></></ul>', regex('/^(?!ul$).+$/', '>', 'li'), []],
	])('%s: %s: %j', async (language, code, selector, expected) => {
		expect(await select(language, code, selector)).toStrictEqual(expected);
	});
});

// Whatever a component that no pretender resolves renders is an element, but not of which namespace
test.each([
	['* > b', ['1']],
	['*|* > b', ['1']],
	['svg|* > b', ['?1']],
	[':not(* > b)', []],
	[':not(*|* > b)', []],
])('%s: what is in a component that is not resolved', async (selector, expected) => {
	expect(await select('jsx', '<div><Foo><b n="1"/></Foo></div>', selector)).toStrictEqual(expected);
});

test.each([
	['* > b', ['1']],
	['svg|* > b', ['?1']],
	['|* > b', ['?1']],
])('%s: what is in such a component at the top of a file', async (selector, expected) => {
	expect(await select('jsx', '<Foo><b n="1"/></Foo>', selector)).toStrictEqual(expected);
});

test.each<readonly [Language, string, string | RegexSelector, readonly string[]]>([
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if] + [v-else]', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if] ~ li', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'li + [v-else]', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'li + :is([v-else], b)', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if]:has(+ [v-else])', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'li + li:not([v-if])', []],
	[
		'vue',
		'<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>',
		{ attrName: 'v-if', combination: { combinator: '+', nodeName: 'li' } },
		['2'],
	],
	[
		'vue',
		'<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>',
		{ nodeName: 'li', combination: { combinator: '+', attrName: 'v-else' } },
		['2'],
	],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if]:has(+ li)', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if]:has(~ *)', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if]:is(:has(+ li))', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:has(~ [v-else])', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:has(+ li)', []],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[n]:has(~ li)', []],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-else]:is(li + li)', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-else]:not(li + li)', []],
	['vue', '<ul><b/><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'b ~ li[v-if] ~ li', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/><b/></ul>', '[v-if]:has(~ li[v-else] ~ b)', ['1']],
	['vue', '<ul><li n="1" v-if="a"/><li n="2" v-else/><b/></ul>', '[v-else]:has(~ li[v-if] ~ b)', []],
	['astro', '<ul>{a ? <li n="1" client:load/> : <li n="2"/>}</ul>', '[client\\:load] ~ li', ['2']],
	['astro', '<ul>{a ? <li n="1" client:load/> : <li n="2"/>}</ul>', '[client\\:load]:has(~ li)', ['1']],
	// What is in two blocks is not written side by side
	['svelte', '<ul>{#if a}<li n="1" on:click={b}/>{:else}<li n="2"/>{/if}</ul>', '[on\\:click] ~ li', []],
	['svelte', '<ul>{#if a}<li n="1" on:click={b}/>{:else}<li n="2"/>{/if}</ul>', '[on\\:click]:has(~ li)', []],
	// What the output does not have is found where it is written, also in a block, whose elements the parent does not list
	[
		'svelte',
		'<ul>{#if a}<template n="1" on:click={b}><i/></template><li/>{/if}</ul>',
		'[on\\:click]:has(~ li)',
		['1'],
	],
	// What is in a `<template v-for>` is not written side by side with what is next to it
	[
		'vue',
		'<ul><li n="1" v-if="a"/><template v-for="b in c"><i v-if="b"/><li n="2" v-else/></template></ul>',
		'li[v-if] ~ li[v-else]',
		['?2'],
	],
	[
		'vue',
		'<ul><li n="1" v-if="a"/><template v-for="b in c"><i v-if="b"/><li n="2" v-else/></template></ul>',
		'li[v-if]:has(~ li[v-else])',
		['?1'],
	],
	// What is named is no directive, or that of another element
	['vue', '<ul><b/><li n="1" v-if="a"/><li n="2" v-else/></ul>', 'b ~ li[n] ~ li', []],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card[n] + li', []],
	[
		'vue',
		'<ul><li n="1" v-if="a"/><li n="2" v-else/></ul>',
		{ attrName: 'n', combination: { combinator: '+', nodeName: 'li' } },
		[],
	],
	[
		'vue',
		'<div><b v-if="a"/><ul n="1" v-else-if="b"><ol v-if="c"/><li v-else-if="d"/></ul></div>',
		'[v-else-if]:has(li:is(ol + li))',
		[],
	],
	// Of a list, it is the selector that matches the element that has to name one
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(ul[v-if], ol) + li', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(ol[v-if], b) + li', ['2']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'ol + :is(ul[v-else], li)', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'ol:has(+ :is(ul[v-else], li))', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(ul[v-if], ol):has(+ li)', []],
	['vue', '<ul><ol v-if="a" :type="t"/><li n="2" v-else/></ul>', ':is(ol[v-if][type=a], ol) + li', ['?2']],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else :type="t"/></ul>', 'ol + :is(li[v-else][type=a], li)', ['?2']],
	['vue', '<ul><ol n="1" v-if="a"/><li v-else :type="t"/></ul>', 'ol:has(+ :is(li[v-else][type=a], li))', ['?1']],
	['vue', '<ul><ol n="1" v-if="a"/><li v-else :type="t"/></ul>', 'ol:has(~ :is(li[v-else][type=a], li))', ['?1']],
	// What is in a list is one compound selector with what is around it, and with what is in another list
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(ol[v-if], b):has(+ li)', ['1']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'ol:where([v-if]):has(~ li)', ['1']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'ol:is([v-if]):is(:has(+ li))', ['1']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:is([v-else]):is(ol + li)', ['2']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:is(ol + li):is(:is([v-else]))', ['2']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(li, b[v-else]):is(ol + li)', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(li[v-else], b):not(ol ~ li)', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', ':is(li[v-else], li):not(ol ~ li)', ['2']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:not(ol ~ li)', ['2']],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'li:not(ol ~ li[v-else])', []],
	['vue', '<ul><ol n="1" v-if="a"/><li n="2" v-else/></ul>', 'ol:is([v-if]):has(+ li:is(:scope + li))', ['1']],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else :type="t"/></ul>', 'li:is([v-else][type=a], li):is(ol + li)', ['?2']],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else :type="t"/></ul>', 'li:is([v-else][type=a]):not(ol ~ li)', []],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else/></ul>', 'li:is(:is([v-else], b)):not(ol + li)', []],
	// What comes after the sibling, and what the sibling is before, are other elements
	['vue', '<ul><ol n="1" v-if="a"/><li v-else><b/></li></ul>', 'ol[v-if]:has(+ li b)', ['1']],
	['vue', '<ul><ol n="1" v-if="a"/><li v-else><b/></li></ul>', 'ol:has(+ li b)', []],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else><b/></li></ul>', 'li[v-else]:has(:is(ol + :scope > b))', ['2']],
	['vue', '<ul><ol v-if="a"/><li n="2" v-else><b/></li></ul>', 'li:has(:is(ol + :scope > b))', []],
	// A component has the directives that it is written with
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if] + li', ['2']],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card[v-if] ~ li', ['2']],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card[v-if]:has(+ li)', ['1']],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card + li[v-else]', ['2']],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'section[v-if] + li', []],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'section:is([v-if], *):has(+ li)', []],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card:is([v-if], b):has(+ li)', ['1']],
	['vue', '<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>', 'Card + li', []],
	['vue', '<ul><Pass n="1" v-if="a"/><li n="2" v-else/></ul>', 'Pass[v-if] + li', ['2']],
	['vue', '<ul><Tmpl n="1" v-if="a"/><li n="2" v-else/></ul>', '[v-if] + li', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><Card n="2" v-else/></ul>', 'li + Card[v-else]', ['2']],
	['vue', '<ul><li n="1" v-if="a"/><Card n="2" v-else/></ul>', 'li:has(+ [v-else])', ['1']],
	[
		'vue',
		'<ul><Card n="1" v-if="a"/><li n="2" v-else/></ul>',
		{ nodeName: 'Card', attrName: 'v-if', combination: { combinator: '+', nodeName: 'li' } },
		['2'],
	],
])(
	'a selector that names a directive is about what is written: %s: %s: %j',
	async (language, code, selector, expected) => {
		expect(await select(language, code, selector)).toStrictEqual(expected);
	},
);

describe('a component is matched by its name where a combinator reaches it, as it is where the selector ends', () => {
	test.each<readonly [string, string | RegexSelector, readonly string[]]>([
		['<Card><p n="1"/></Card>', 'Card p', ['1']],
		['<Card><p n="1"/></Card>', 'Card > p', ['1']],
		['<Card><p n="1"/></Card>', 'section > p', ['1']],
		['<Card><b><p n="1"/></b></Card>', 'Card p', ['1']],
		['<Card><b><p n="1"/></b></Card>', 'Card > p', []],
		['<Card a="b"><p n="1"/></Card>', 'Card[a] > p', ['1']],
		['<Card a="b"><p n="1"/></Card>', '[a="b"] > p', ['1']],
		['<Card><p n="1"/></Card>', ':is(Card, a) > p', ['1']],
		['<Card><p n="1"/></Card>', 'p:closest(Card)', ['1']],
		['<Card><Card n="1"/></Card>', 'Card Card', ['1']],
		// It is the parent as it is written, whatever element of it holds the children
		['<Box><p n="1"/></Box>', 'Box > p', ['1']],
		['<Box><p n="1"/></Box>', 'Box div > p', ['1']],
		['<Box><p n="1"/></Box>', 'section > div > p', ['1']],
		['<Box><p n="1"/></Box>', 'section > p', []],
		['<Card><Box><p n="1"/></Box></Card>', 'Card > Box > p', ['1']],
		['<Card><Box><p n="1"/></Box></Card>', 'Card > p', []],
		['<Pass><p n="1"/></Pass>', 'Pass > p', ['1']],
		['<div><Pass><p n="1"/></Pass></div>', 'div > p', ['1']],
		// Siblings, and what is in an element
		['<div><Card/><p n="1"/></div>', 'Card + p', ['1']],
		['<div><Card/><b/><p n="1"/></div>', 'Card ~ p', ['1']],
		['<div><Pass/><p n="1"/></div>', 'Pass + p', ['1']],
		['<div>{a ? <Card/> : <p n="1"/>}</div>', 'Card + p', []],
		['<div>{a && <Card/>}{b && <p n="1"/>}</div>', 'Card + p', ['?1']],
		['<div n="1"><b><Card/></b></div>', 'div:has(Card)', ['1']],
		['<div n="1"><b><Card/></b></div>', 'div:has(> Card)', []],
		['<div n="1"><Pass/></div>', 'div:has(> Pass)', ['1']],
		// The element is the parent if the component that nothing resolves renders none, so it is not told
		['<ul n="1"><Unknown><p/></Unknown></ul>', 'ul > p', []],
		['<ul n="1"><Unknown><p/></Unknown></ul>', 'ul:has(> p)', ['?1']],
		['<ul n="1"><Unknown><p/></Unknown></ul>', 'ul:not(:has(> p))', ['?1']],
		['<ul n="1"><Unknown><p/></Unknown></ul>', 'ul[n]:has(> p)', ['?1']],
		['<ul n="1"><Unknown><Unknown><p/></Unknown></Unknown></ul>', 'ul:has(> p)', ['?1']],
		['<ul n="1"><Unknown><b><p/></b></Unknown></ul>', 'ul:has(> b > p)', ['?1']],
		['<ul n="1"><Unknown><b><p/></b></Unknown></ul>', 'ul:has(> p)', []],
		['<ul n="1"><b><Unknown><p/></Unknown></b></ul>', 'ul:has(> p)', []],
		['<ul n="1"><Unknown><p/></Unknown></ul>', 'ul:has(p)', ['1']],
		['<Unknown n="1"><p/></Unknown>', 'Unknown:has(> p)', ['1']],
		['<Unknown n="1"><Other><p/></Other></Unknown>', 'Unknown:has(> p)', ['?1']],
		// What the component is in is told, whatever it renders
		['<main><ul><Unknown><p n="1"/></Unknown></ul></main>', 'main * > p', ['1']],
		['<main><ul><Unknown><p n="1"/></Unknown></ul></main>', 'ul * > p', ['?1']],
		['<main n="1"><ul><Unknown><p/></Unknown></ul></main>', 'main:has(* > p)', ['1']],
		['<main n="1"><ul><Unknown><p/></Unknown></ul></main>', 'main:has(> ul > p)', ['?1']],
		['<main n="1"><ul><Unknown><p/></Unknown></ul></main>', 'main:has(> dl > p)', []],
		['<Unknown><ul n="1"><p/></ul></Unknown>', 'ul:has(dl > * > p)', []],
		['<main>{a && <b n="1"/>}{b && <Unknown><p/></Unknown>}</main>', 'b:has(+ * > p)', ['?1']],
		// So is what a pretender has around the slot, whatever the component that it stops at renders
		['<Stop><p n="1"/></Stop>', 'div > p', ['1']],
		['<Stop><p n="1"/></Stop>', 'ul > p', []],
		['<Stop><p n="1"/></Stop>', ':not(ul > p)', ['1']],
		['<Stop><p n="1"/></Stop>', 'ul > div > p', ['?1']],
		// Whichever sibling is asked first
		['<div><b n="1"/><i {...p}/><Pass id="a"/></div>', 'b:has(~ [id])', ['1']],
		// A regular expression selector
		['<Card><p n="1"/></Card>', regex('Card', '>', 'p'), ['1']],
		['<Card><p n="1"/></Card>', regex('/^[A-Z]/', ' ', 'p'), ['1']],
		['<div><Card/><p n="1"/></div>', regex('Card', '+', 'p'), ['1']],
		// A compound selector that names nothing is about the element that the component stands for
		['<Card><p n="1"/></Card>', ':not(section) > p', []],
		['<Card><p n="1"/></Card>', 'p:closest(:not(section))', []],
		['<Card><p n="1"/></Card>', regex('/^(?!section$).+$/', '>', 'p'), []],
	])('%s: %j', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
	});

	// The value that code gives to the `title` of the component is not told
	test.each<readonly [string, string, readonly string[]]>([
		// The `section` has no `title`
		['<Card n="1" title={t}/>', 'Card[title=a]', ['?1']],
		['<Card title={t}><p n="1"/></Card>', 'Card[title=a] > p', ['?1']],
		['<Card n="1" title={t}/>', ':is(section, Card[title=a])', ['1']],
		['<Card title={t}><p n="1"/></Card>', ':is(section, Card[title=a]) > p', ['1']],
		// The `section` has the `title` of the component
		['<Open n="1" title={t}/>', 'section[title=a]', ['?1']],
		['<Open title={t}><p n="1"/></Open>', 'section[title=a] > p', ['?1']],
		['<Open n="1" title={t}/>', ':is(section[title=a], Open)', ['1']],
		['<Open title={t}><p n="1"/></Open>', ':is(section[title=a], Open) > p', ['1']],
	])('what the markup does not decide for one of the two: %s: %s', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
	});

	test.each<readonly [string | RegexSelector, boolean]>([
		['Card', true],
		['section', true],
		['Card:not(section)', true],
		['Card, :not(section)', true],
		[':is(Card, :not(section))', true],
		[':not(Card)', true],
		[regex('div', '>', 'Card'), true],
		// A compound selector that names nothing is about the element that the component stands for
		[':not(section)', false],
		['div > :not(section)', false],
		[':has(b):not(section)', false],
		[regex('div', '>', '/^(?!section$).+$/'), false],
	])('where the selector ends: %j: %s', async (selector, isMatched) => {
		const expected = isMatched ? ['1'] : [];
		expect(await select('jsx', '<div><Card n="1"><b/></Card></div>', selector)).toStrictEqual(expected);
	});
});

describe('a component is read as it is written for its own compound selector alone', () => {
	const card = '<main><i/><Card n="1"><b/></Card><u/></main>';
	const pass = '<main><i/><Pass n="1"><b/></Pass></main>';
	const tmpl = '<main><Tmpl n="1"><b/></Tmpl></main>';

	test.each<readonly [string, string | RegexSelector, readonly string[]]>([
		// What is before a combinator is about the `section` that the component stands for
		[card, 'main:has(> section) Card', ['1']],
		[card, 'main:has(> section > b) > Card', ['1']],
		[card, 'main:not(:has(> section)) Card', []],
		[card, 'main:has(> b) Card', []],
		[card, 'main:not(:has(> b)) > Card', ['1']],
		[card, 'main:has(> Card) Card', ['1']],
		[card, 'i:has(+ section) + Card', ['1']],
		[card, 'i:has(~ section + u) ~ Card', ['1']],
		[card, 'i:not(:has(+ section)) + Card', []],
		['<main><Card><b n="1"/></Card></main>', 'main:has(> section) Card > b', ['1']],
		['<main><Card><b n="1"/></Card></main>', 'main:has(> b) Card > b', []],
		['<main><Lead n="1"/></main>', 'main:has(> i) > Lead', ['1']],
		// So it is in a list
		[card, 'Card:is(main:has(> section) > Card)', ['1']],
		[card, 'Card:not(main:has(> section) > Card)', []],
		[card, 'Card:not(main:has(> b) > Card)', ['1']],
		[card, 'Card:closest(main:has(> section))', ['1']],
		[card, 'Card:closest(main:has(> b))', []],
		// What is in a component that renders no element is in the `main`, and what is in a `template` is not
		[pass, 'main:has(> b) > Pass', ['1']],
		[pass, 'main:not(:has(> b)) > Pass', []],
		[pass, regex('b', ':has(+)', 'i'), []],
		[pass, { nodeName: 'b', combination: { combinator: ':has(+)', ...regex('i', '+', 'Pass') } }, ['1']],
		[tmpl, 'main:has(> template) Tmpl', ['1']],
		[tmpl, 'main:has(b) Tmpl', []],
		// The argument of `:has()` is a part of the compound selector, whatever is matched in it
		[card, 'Card:has(> b)', ['1']],
		[pass, 'Pass:has(> b)', ['1']],
		[tmpl, 'Tmpl:has(> b)', ['1']],
		['<main><Pass n="1"><i/><Card/></Pass></main>', 'Pass:has(> i + Card)', ['1']],
		['<main><Pass n="1"><i/><Card/></Pass></main>', 'Pass:has(> Card:not(main > Card))', ['1']],
		['<Box n="1"><b/><em/></Box>', 'Box:has(> :role(emphasis))', ['1']],
		// The role is found with selectors of the specification
		['<Box n="1"><u><a/></u></Box>', 'Box:has(> u > :role(generic))', ['1']],
		['<Box n="1"><u><b/></u></Box>', 'Box:has(> u > b:closest(Box > u))', ['1']],
		['<Box n="1"><u><b/></u></Box>', 'Box:has(> u > b:closest(div > u))', []],
		// Another component in it is read as it is rendered
		['<Card n="1"><Box><b/></Box></Card>', 'Card:has(> section > div > b)', ['1']],
		['<Card n="1"><Box><b/></Box></Card>', 'Card:has(> section > b)', []],
		// What is found while the component is read as it is written is not so for another element, and the other way round
		['<ul><u/><Card n="1"/><i n="2"/><b/></ul>', ':is(Card, i):has(~ :is(u ~ section ~ b))', ['2']],
		['<main n="1"><u/><Card n="2"><b/></Card></main>', ':is(main, Card):has(:is(u ~ section > b))', ['1']],
		// Another component is read as it is written, and the one that the `:has()` is about as it was before
		['<Card n="1"><Open><b/></Open></Card>', 'section:has(:is(section > Open > b))', ['1']],
		['<Card n="1"><Open><b/></Open></Card>', 'Card:has(:is(Card > Open > b))', ['1']],
		['<Card n="1"><Open><b/></Open></Card>', 'Card:has(:is(section > Open > b))', []],
	])('%s: %j', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
	});

	// What it renders is told, however it is read
	test.each<readonly [string, string, readonly string[]]>([
		[card, 'Card:has(p > b)', []],
		[card, 'Card:not(:has(p > b))', ['1']],
		[card, 'Card:has(* > b)', []],
		[pass, 'Pass:not(:has(p > b))', ['1']],
		[tmpl, 'Tmpl:not(:has(p > b))', ['1']],
		['<Unknown n="1"><b/></Unknown>', 'Unknown:has(p > b)', ['?1']],
		['<Unknown n="1"><b/></Unknown>', 'Unknown:not(:has(p > b))', ['?1']],
	])('%s: %s', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
	});

	test.each([
		['Card', true],
		['section', false],
		[':not(section)', true],
		['main > Card', true],
		['main:has(> section) > Card', true],
		['main:has(> b) > Card', false],
	])('a caller may read the component as it is written for the selector: %s', async (selector, expected) => {
		const { nodeList } = await load('jsx', card);
		const el = nodeList.find(node => node.is(node.ELEMENT_NODE) && node.rawName === 'Card');
		expect(el?.is(el.ELEMENT_NODE) && el.readAsWritten(() => el.matches(selector))).toBe(expected);
	});

	// The `Pass` renders no element, but it is one as it is written
	test.each(['section', 'Card'])(
		'a caller may read another component as it is written for a selector about <%s>',
		async name => {
			const { nodeList } = await load('jsx', `<main><Pass/><${name}/></main>`);
			const [pass, el] = ['Pass', name].map(rawName =>
				nodeList.find(node => node.is(node.ELEMENT_NODE) && node.rawName === rawName),
			);
			const matches = () => el!.is(el!.ELEMENT_NODE) && el!.matches(':first-child');
			expect(matches()).toBe(true);
			expect(pass!.is(pass!.ELEMENT_NODE) && pass!.readAsWritten(matches)).toBe(false);
		},
	);

	test.each(['section > Open', regex('section', '>', 'Open')])(
		'a selector that a pseudo-class in the argument matches is about the output: %j',
		async inSection => {
			const selector = new Selector('Card:has(:in-section)', {
				'in-section': () => el => ({
					specificity: [0, 1, 0],
					...((el as MLElement<any, any>).matchMLSelector(inSection).matched
						? { matched: true, nodes: [el], has: [] }
						: { matched: false }),
				}),
			});
			const { nodeList } = await load('jsx', '<Card><Open/></Card>');
			expect(nodeList.map(node => selector.matchSubject(node) !== false)).toStrictEqual([true, false]);
		},
	);
});

describe('a regular expression for some names also matches a component by its own name', () => {
	test.each<readonly [string, boolean]>([
		['/^Q/', true],
		['/^[A-Z]/', true],
		['/a.d$/', true],
		['/u|z/', true],
		['/[einouy]/', true],
		[String.raw`/(.)\1/`, true],
		// The name of the element that the component stands for
		['/^x/', true],
		['/-/', true],
		// All names but some, which is only about the element that the component stands for
		['/^(?!x)/', false],
		['/^(?!x-)/', false],
		['/^[^x]/', false],
		['/^[^xyz]/', false],
		['/^[^-]+$/', false],
		['/^(?!.*-)/', false],
	])('%s', async (nodeName, expected) => {
		const doc = createTestDocument('<QuuxCard/>', {
			parser: await parsers.jsx(),
			pretenders: [{ selector: 'QuuxCard', as: 'x-card' }],
		});
		const el = doc.nodeList.find(node => node.is(node.ELEMENT_NODE));
		expect(el?.is(el.ELEMENT_NODE) && el.matchMLSelector({ nodeName }).matched).toBe(expected);
	});
});

test.each([
	['<Two><Card n="1" slot="x"/><li n="2"/></Two>', 'Card + li'],
	['<Two><Card n="1" slot="x"/><li n="2"/></Two>', 'Card:has(+ li)'],
	['<Two><b n="1" slot="x"/><Pass n="2"/></Two>', 'b ~ Pass'],
	['<Two><b n="1" slot="x"/><Pass n="2"/></Two>', 'b:has(~ Pass)'],
])(
	'two that are written side by side but rendered in different elements are no siblings: %s: %s',
	async (code, selector) => {
		expect(await select('svelte', code, selector)).toStrictEqual([]);
	},
);

describe.each([
	['only the first is given to a slot', '<div><template shadowrootmode="open"><slot></slot></template>', '</div>'],
	['none is given to a slot', '<Drop>', '</Drop>'],
])('three elements, of which %s', (_, open, close) => {
	test.each([
		['~ b', ['1']],
		['~ b + u', ['1']],
		['~ b ~ u', ['1']],
		['~ b:not(:scope ~ b)', []],
	])(
		'the first is a component, which has the same after it as the element that it stands for: %s',
		async (argument, expected) => {
			const code = `${open}<x-pass slot="x"><Card n="1"/><b slot="x"></b><u slot="x"></u></x-pass>${close}`;
			expect(await select('astro', code, `Card:has(${argument})`)).toStrictEqual(expected);
			expect(await select('astro', code, `section:has(${argument})`)).toStrictEqual(expected);
		},
	);
});

describe('`:has()` and a component that stands for a `template`, whose contents are a tree of their own', () => {
	const cases = [
		// The contents are in the component as it is written
		['Tmpl:has(b)', ['2']],
		['Tmpl:has(> b)', ['2']],
		['section:has(Tmpl)', ['1']],
		// They are not in the `template`
		[':has(b)', []],
		['template:has(b)', []],
		['section:has(b)', []],
		['section:not(:has(b))', ['1']],
		['template:not(:has(b))', ['2']],
	] as const;

	test.each(cases)('%s matches the same whatever was asked before', async (selector, expected) => {
		const code = '<section n="1"><Tmpl n="2"><b></b></Tmpl></section>';
		const [one, other] = [await load('svelte', code), await load('svelte', code)];
		expect(selectIn(one, selector)).toStrictEqual(expected);
		for (const [asked] of cases) {
			selectIn(other, asked);
		}
		expect(selectIn(other, selector)).toStrictEqual(expected);
	});
});

describe('`:has()` looks for what its argument says relative to the element', () => {
	test.each<readonly [Language, string, string, readonly string[]]>([
		// Each selector of the list is relative on its own
		['html', '<ul><li n="1"></li><li n="2"></li></ul>', 'li:has(b, + li)', ['1']],
		['html', '<ul><li n="1"></li><li n="2"></li></ul>', 'li:has(+ li, b)', ['1']],
		['html', '<ul><li n="1"></li><li n="2"></li></ul>', 'li:has(+ b, li)', []],
		['html', '<ul><li n="1"><b></b></li><li n="2"></li></ul>', 'li:has(~ i, b)', ['1']],
		// What is in a sibling
		['html', '<ul><li n="1"></li><li n="2"><a></a></li></ul>', 'li:has(+ li a)', ['1']],
		['html', '<ul><li n="1"></li><li n="2"><b><a></a></b></li></ul>', 'li:has(+ li > a)', []],
		['html', '<ul><li n="1"></li><li n="2"></li><li n="3"><a></a></li></ul>', 'li:has(~ li a)', ['1', '2']],
		// Nothing outside of the element is a part of what is looked for
		['html', '<section><div n="1"><p></p></div></section>', 'div:has(section p)', []],
		['html', '<section><div n="1"><p></p></div></section>', 'div:has(section > div > p)', []],
		['html', '<section><div n="1"><b><p></p></b></div></section>', 'div:has(b p)', ['1']],
		['html', '<div n="1"><p></p></div>', 'div:has(div p)', []],
		['html', '<div n="1"><p></p></div>', 'div:has(:scope > p)', ['1']],
		['html', '<div n="1"><b><p></p></b></div>', 'div:has(:scope > p)', []],
		// At the top of a file
		['html', '<h2 n="1">a</h2><p>b</p>', 'h2:has(+ p)', ['1']],
		['jsx', 'const a = <h2 n="1"/>; const b = <p/>;', 'h2:has(+ p)', []],
		// Two pieces of markup are no siblings, a component that renders only its contents included
		['jsx', 'const a = <Pass n="1"/>; const b = <b/>; const c = <Pass/>;', ':has(+ b)', []],
		['jsx', 'const a = <Pass n="1"/>; const b = <b/>; const c = <Pass/>;', ':has(+ :not(b))', []],
		// What is in a condition is taken as rendered
		['svelte', '<section n="1">{#if a}<b></b>{/if}</section>', 'section:has(b)', ['1']],
		['svelte', '<section n="1">{#if a}<b></b>{/if}</section>', 'section:has(> b)', ['1']],
		['erb', '<section n="1"><% if a %><b></b><% end %></section>', 'section:has(> b)', ['1']],
		[
			'erb',
			'<ul><li n="1"></li><% if a %><x-pass></x-pass><% else %><b></b><% end %></ul>',
			'li:has(+ x-pass)',
			['1'],
		],
		['erb', '<ul><li n="1"></li><% if a %><x-pass></x-pass><% else %><b></b><% end %></ul>', 'li:has(+ b)', ['1']],
		[
			'erb',
			'<ul><li n="1"></li><% if a %><x-pass></x-pass><% else %><b></b><% end %></ul>',
			'li:has(~ x-pass ~ b)',
			[],
		],
		['jsx', '<section n="1"><>{a && <b/>}</></section>', 'section:has(> b)', ['1']],
		['jsx', '<ul><li n="1"/>{a && <b/>}<Card/></ul>', 'li:has(+ Card)', []],
		['jsx', '<ul><li n="1"/>{a && <b/>}{c && <Card/>}</ul>', 'li:has(+ Card)', ['?1']],
		['jsx', '<ul><li n="1"/>{a ? <b/> : <Card/>}</ul>', 'li:has(+ Card)', ['1']],
		// One that may match does not decide whether another one does
		['jsx', '<ul>{a && <i n="1"/>}{c && <li/>}<p/><b/></ul>', 'i:has(+ li)', ['?1']],
		['jsx', '<ul>{a && <i n="1"/>}{c && <li/>}<p/><b/></ul>', 'i:has(+ li, ~ b:not(:scope + b))', ['1']],
		['svelte', '{#if a}<i n="1"/>{/if}{#if c}<li/>{/if}<b/>{#if d}<u/><p/>{/if}', 'i:has(+ li)', ['?1']],
		// What is rendered away is not between two others
		['jsx', '<ul><li n="1"/><Pass/><Pass id="a"/></ul>', 'li:has(+ Pass[id])', ['1']],
		// The component that an element is in is not after it, and the others after that one are
		['jsx', '<ul><Pass><li n="1"/></Pass><b/><Pass/></ul>', 'li:has(~ Pass ~ b)', []],
		['jsx', '<ul><Pass><li n="1"/></Pass><b/><Pass/><b/></ul>', 'li:has(~ Pass ~ b)', ['1']],
		['jsx', '<ul><Pass><Pass n="1"/></Pass><b/><Pass/><b/></ul>', 'Pass:has(~ Pass ~ b)', ['1']],
		['jsx', '<div n="1"><Box/></div>', 'div:has(> section > div)', ['1']],
		// The `template` that a declarative shadow root is made of is in no tree
		['html', '<div n="1"><template></template></div>', 'div:has(> template)', ['1']],
		['html', '<div n="1"><template shadowrootmode="open"></template></div>', 'div:has(> template)', []],
		// It has the siblings of its place in the markup
		['html', '<div><template n="1" shadowrootmode="open"></template><b></b></div>', ':has(~ b)', ['1']],
		[
			'html',
			'<div><template n="1" shadowrootmode="open"></template><x-pass></x-pass></div>',
			':has(~ x-pass)',
			['1'],
		],
	])('%s: %s: %s', async (language, code, selector, expected) => {
		expect(await select(language, code, selector)).toStrictEqual(expected);
	});
});

describe('the top of a scope', () => {
	test.each<readonly [Language, string, string, readonly string[]]>([
		['html', '<h1 n="1"></h1><p n="2"></p>', ':scope > h1 + p', ['2']],
		['html', '<h1 n="1"></h1><p n="2"></p>', ':scope > p', ['2']],
		['html', '<h1 n="1"></h1><div><p n="2"></p></div>', ':scope > p', []],
		['jsx', '<><h1 n="1"/><p n="2"/></>', ':scope > h1 + p', ['2']],
		['vue', '<template v-if="a"><p n="1"/></template>', ':scope > p', ['1']],
		['svelte', '{#if a}<p n="1"/>{/if}', ':scope > p', ['1']],
		['html', '<template><p n="1"></p></template>', ':scope > p', []],
	])('%s: %s: %s', async (language, code, selector, expected) => {
		const doc = await load(language, code);
		const selected = doc.nodeList.filter(
			node => node.is(node.ELEMENT_NODE) && node.raw.includes(' n="') && node.matches(selector, doc),
		);
		expect(selected.map(node => /n="(\d)"/.exec(node.raw)?.[1])).toStrictEqual(expected);
	});
});

describe('closest()', () => {
	test.each<readonly [Language, string, string, string | null]>([
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'template', '<template v-if="a">'],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'ul', '<ul>'],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', ':not(li)', '<ul>'],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'li', '<li n="1"/>'],
		['jsx', '<Card><li n="1"/></Card>', 'Card', '<Card>'],
		['jsx', '<Card><li n="1"/></Card>', 'section', '<Card>'],
		['jsx', '<ul><Pass><li n="1"/></Pass></ul>', 'Pass', '<Pass>'],
		['jsx', '<ul><Pass><li n="1"/></Pass></ul>', ':not(li)', '<ul>'],
		['html', '<section><template><li n="1"></li></template></section>', 'template', null],
	])('%s: %s: %s', async (language, code, selector, expected) => {
		const doc = await load(language, code);
		const li = doc.nodeList.find(node => node.is(node.ELEMENT_NODE) && node.raw.includes(' n="1"'));
		expect(li?.is(li.ELEMENT_NODE) && li.closest(selector)?.raw).toBe(expected ?? undefined);
	});
});

describe('what is found for one element is not taken for what is found for another', () => {
	test.each([
		// The `b` is after the first `li` only, and the second one is asked first
		['<ul><u/><li/><b/><li/><i/><a n="1"/></ul>', ['1']],
		['<ul><u/><li/><i/><b/><li/><a n="1"/></ul>', []],
	])('two elements that a `:has()` is about: %s', async (code, expected) => {
		expect(await select('jsx', code, 'u ~ li:has(~ b ~ i) ~ a')).toStrictEqual(expected);
	});

	test('two scoping roots', async () => {
		const { nodeList } = await load('jsx', '<div><p/><b/><u/><i/></div>');
		const [p, u, i] = ['p', 'u', 'i'].map(name =>
			nodeList.find(node => node.is(node.ELEMENT_NODE) && node.rawName === name),
		);
		const selector = new Selector(':scope ~ b ~ i', {});
		expect([p, u, p].map(scope => selector.match(i!, scope) !== false)).toStrictEqual([true, false, true]);
	});
});

describe('siblings that are all in conditions', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	/** How many times two nodes are asked whether they are rendered together, for all the elements of a list */
	async function countQuestions(length: number, selector: string, first = 'li') {
		const items = Array.from(
			{ length },
			(_, i) => `{#if a${i}}<${first}><b>a</b></${first}>{:else}<li><b>b</b></li>{/if}`,
		);
		const doc = await load('svelte', `<ul>${items.join('')}</ul>`);
		const asked = vi.spyOn(MLNode.prototype, 'isRenderedWith');
		for (const node of doc.nodeList) {
			if (node.is(node.ELEMENT_NODE)) {
				node.matches(selector);
			}
		}
		const count = asked.mock.calls.length;
		asked.mockRestore();
		return count;
	}

	test.each([
		'li + li + li',
		'li + li + li + li',
		'p + li + li',
		'li:has(u) + li + li',
		'li ~ li ~ li',
		'li:has(+ li)',
		'li:has(+ li + li)',
	])('%s asks of each two of them a number of times that does not grow with the list', async selector => {
		const [short, long] = [await countQuestions(10, selector), await countQuestions(20, selector)];
		// Twice the elements make four times the pairs
		expect(long / short).toBeLessThan(5);
	});

	// Nothing is kept while a component is read as it is written
	test.each([
		['Card', 'li:has(+ Card)'],
		['Card', 'Card:has(+ li)'],
		['Card', 'Card:has(+ Card)'],
		['Card', 'li:has(+ Card b)'],
		['Card', 'Card:has(+ li b)'],
		['Card', 'Card:has(+ li + li)'],
		['Pass', 'li:has(+ Pass)'],
		['Pass', 'Pass:has(+ li)'],
		['Pass', 'Pass:has(+ Pass)'],
	])(
		'in a list with the component %s, %s asks a number of times that does not grow with the list',
		async (first, selector) => {
			const [short, long] = [
				await countQuestions(10, selector, first),
				await countQuestions(20, selector, first),
			];
			expect(long / short).toBeLessThan(5);
		},
	);
});

test.each([
	['jsx', 'Pass:has(~ Pass ~ Pass)', '<Pass/>'],
	['jsx', 'Card:has(~ li ~ Card)', '<Card/><li/>'],
	['vue', 'Card:has(~ template ~ Card)', '<Card/><template v-if="a"/>'],
] as const)(
	'%s: %s reads as many as there are pairs, and not triples, in a component that may not render them: %s',
	async (language, selector, items) => {
		const count = async (length: number) => {
			const doc = await load(language, `<Drop>${items.repeat(length)}</Drop>`);
			const read = vi.spyOn(MLElement.prototype, 'isRenderedAway', 'get');
			const matched = doc.nodeList.filter(node => node.is(node.ELEMENT_NODE) && node.matches(selector));
			const { length: reads } = read.mock.calls;
			read.mockRestore();
			expect(matched.length).toBeGreaterThan(length - 3);
			return reads;
		};
		// `:has(~ …)` walks those beside each element, as it does in an element that renders them. So twice the elements
		// make four times the pairs, and it would be eight times to walk them again for each of the others
		expect((await count(20)) / (await count(10))).toBeLessThan(5);
	},
);

test('what is in a component is read once, while the component is read as it is written', async () => {
	const count = async (length: number) => {
		const doc = await load('jsx', `<Card>${'<b/><i/>'.repeat(length)}</Card>`);
		const read = vi.spyOn(MLElement.prototype, 'localName', 'get');
		const isMatched = doc.nodeList.some(node => node.is(node.ELEMENT_NODE) && node.matches('Card:has(b ~ i)'));
		const { length: reads } = read.mock.calls;
		read.mockRestore();
		expect(isMatched).toBe(true);
		return reads;
	};
	expect((await count(40)) / (await count(20))).toBeLessThan(3);
});

test.each([
	['li:has(+ Card)', '<li/><Card/>', '<ul>', '</ul>', 0],
	['Card:has(+ li)', '<li/><Card/>', '<ul>', '</ul>', 1],
	// The element next to the `li` is in the `Pass`, which is no element in the output
	['li:has(+ Pass)', '<li/><Pass><b/></Pass>', '<ul>', '</ul>', 0],
	['li:has(+ Pass)', '<li/><Pass><Pass><b/></Pass></Pass>', '<ul>', '</ul>', 0],
	['li:has(+ With)', '<li/><With/>', '<ul>', '</ul>', 0],
	// At the top of a file
	['li:has(+ Card)', '<li/><Card/>', '<>', '</>', 0],
	['li:has(+ Pass)', '<li/><Pass><b/></Pass>', '<>', '</>', 0],
])(
	'%s asks only what may be next to an element, in a list of %s where nothing is in a condition, in %s',
	async (selector, items, open, close, unmatched) => {
		const count = async (length: number) => {
			const doc = await load('jsx', `${open}${items.repeat(length)}${close}`);
			const asked = vi.spyOn(MLNode.prototype, 'isRenderedWith');
			const matched = doc.nodeList.filter(node => node.is(node.ELEMENT_NODE) && node.matches(selector));
			const { length: questions } = asked.mock.calls;
			asked.mockRestore();
			expect(matched).toHaveLength(length - unmatched);
			return questions;
		};
		// Twice the elements, where four times would be all the pairs
		expect((await count(20)) / (await count(10))).toBeLessThan(3);
	},
);

test.each([
	['jsx', 'li:has(~ Pass)', '<li/><Pass/>', 0],
	['jsx', 'Pass:has(~ Pass)', '<Pass/>', 1],
	['jsx', 'Pass:has(~ Pass)', '<Pass><li/></Pass><li/>', 1],
	['vue', 'li:has(~ template)', '<li/><template v-if="a"/>', 0],
	['vue', 'template:has(~ li)', '<template v-if="a"/><li/>', 0],
	['vue', '[v-if]:has(~ [v-else])', '<li v-if="a"/><li v-else/>', 0],
] as const)(
	'%s: %s asks no element of a list about each of the others for each of the others: %s',
	async (language, selector, items, unmatched) => {
		const count = async (length: number) => {
			const doc = await load(language, `<ul>${items.repeat(length)}</ul>`);
			const asked = (['isRenderedAway', 'localName'] as const).map(name =>
				vi.spyOn(MLElement.prototype, name, 'get'),
			);
			const matched = doc.nodeList.filter(node => node.is(node.ELEMENT_NODE) && node.matches(selector));
			const questions = asked.map(({ mock }) => mock.calls.length);
			vi.restoreAllMocks();
			expect(matched).toHaveLength(length - unmatched);
			return Math.max(...questions);
		};
		// Twice the elements make four times the pairs, and eight times the triples
		expect((await count(20)) / (await count(10))).toBeLessThan(5);
	},
);

test.each([
	['section:has(zz ~ b ~ i', ')'],
	['section:has(> zz ~ b ~ i', ')'],
	['section b:has(~ zz ~ b ~ i', ')'],
	['Card:has(zz ~ b ~ i', ')'],
	['Card:has(zz ~ Card ~ Card', ')'],
	['zz ~ Card ~ Card', ''],
	['Card:has(~ zz ~ Card ~ Card', ')'],
	['zz ~ Pass ~ Pass', ''],
	['zz:not(q) ~ b ~ i', ''],
	['b:not(b) ~ b ~ i', ''],
	[':role(list) ~ b ~ i', ''],
	[':scope ~ b ~ i', ''],
	[':has(zz) ~ b ~ i', ''],
])(
	'%s%s goes from no element to those before it again for each combinator that leads to it',
	async (selector, close) => {
		const [, left, right] = /(\w+) ~ (\w+)$/.exec(selector)!;
		const items = { b: '<b/><i/>', Card: '<Card/>', Pass: '<Pass><b/></Pass>' }[left!]!.repeat(16);
		const doc = await load('svelte', `<section>${items}</section><Card>${items}</Card>`);
		const count = (added: number) => {
			const asked = vi.spyOn(MLElement.prototype, 'localName', 'get');
			for (const node of doc.nodeList) {
				if (node.is(node.ELEMENT_NODE)) {
					expect(node.matches(`${selector}${` ~ ${left} ~ ${right}`.repeat(added)}${close}`)).toBe(false);
				}
			}
			const { length: questions } = asked.mock.calls;
			asked.mockRestore();
			return questions;
		};
		// Two more combinators, where there would be a hundred times as many ways to go
		expect(count(1) / count(0)).toBeLessThan(3);
	},
);

test('a regular expression selector goes from no element to those before it again for each combinator either', async () => {
	const doc = await load('svelte', `<section>${'<b/><i/>'.repeat(16)}</section>`);
	const count = (names: readonly string[]) => {
		let selector: RegexSelector = { nodeName: 'i' };
		for (const nodeName of names) {
			selector = { nodeName, combination: { combinator: '~', ...selector } };
		}
		const asked = vi.spyOn(MLElement.prototype, 'localName', 'get');
		for (const node of doc.nodeList) {
			if (node.is(node.ELEMENT_NODE)) {
				expect(node.matchMLSelector(selector).matched).toBe(false);
			}
		}
		const { length: questions } = asked.mock.calls;
		asked.mockRestore();
		return questions;
	};
	expect(count(['b', 'i', 'b', 'zz']) / count(['b', 'zz'])).toBeLessThan(3);
});

describe('`A ~ B` and `A:has(~ B)` are about the same two elements', () => {
	/** Each side of the combinator: `A ~ B` finds the `B`, and `A:has(~ B)` the `A` */
	const both = async (language: Language, code: string, first: string, combinator: '+' | '~', second: string) => [
		await select(language, code, `${first} ${combinator} ${second}`),
		await select(language, code, `${first}:has(${combinator} ${second})`),
	];

	/** Where neither the one nor the other is next to it, and where it is */
	const none = [[], []];
	const pair = [['2'], ['1']];

	test.each([
		// A component that renders only its contents, beside a condition
		['svelte', '<u><Pass n="1"/>{#if a}<b n="2"></b>{/if}</u>', 'Pass', 'b', pair, pair],
		['svelte', '<u>{#if a}<b n="1"></b>{/if}<Pass n="2"/></u>', 'b', 'Pass', pair, pair],
		['jsx', '<ul><Pass n="1"/><><li n="2"/></></ul>', 'Pass', 'li', pair, pair],
		// Beside its contents, it is around them
		['jsx', '<ul><Pass n="1"><li n="2"/></Pass></ul>', 'Pass', 'li', none, none],
		['jsx', '<ul><i n="1"/><Pass><li n="2"/></Pass></ul>', 'i', 'li', pair, pair],
		['jsx', '<ul><i n="1"/><Pass n="2"><li/></Pass></ul>', 'i', 'Pass', pair, pair],
		['jsx', '<ul><Pass n="1"><li/></Pass><b n="2"/></ul>', 'Pass', 'b', pair, pair],
		// An element that it renders is between the two
		['jsx', '<ul><b n="1"/><Lead n="2"/></ul>', 'b', 'Lead', pair, pair],
		['jsx', '<ul><b n="1"/><Lead><b n="2"/></Lead></ul>', 'b', 'b', pair, none],
		// Nothing but a name finds what the output does not have
		['jsx', '<ul><Pass n="1"/><Pass n="2"/></ul>', '*', '*', none, none],
		['jsx', '<ul><Pass n="1"/><Pass n="2"/></ul>', 'Pass', 'Pass', pair, pair],
		// What a component is given and does not render
		['jsx', '<Drop><i n="1"/><b n="2"/></Drop>', 'i', 'b', pair, pair],
		['jsx', '<ul><i n="1"/><Drop><b n="2"/></Drop></ul>', 'i', 'b', none, none],
		// The template that a shadow root is made of, and the outlet of a slot
		[
			'html',
			'<main><i n="1"></i><template n="2" shadowrootmode="open"></template></main>',
			'i',
			'template',
			pair,
			pair,
		],
		['vue', '<main><b n="1"/><slot n="2"/></main>', 'b', 'slot', pair, pair],
		['vue', '<main><slot n="1"/><i n="2"/></main>', 'slot', 'i', pair, pair],
		['vue', '<ul><template n="1" v-for="x in y"><b/></template><li n="2"/></ul>', 'template', 'li', pair, pair],
		['vue', '<ul><li n="1"/><template n="2" v-for="x in y"><b/></template></ul>', 'li', 'template', pair, pair],
		// It only tells the slot, and is written beside the others
		[
			'vue',
			'<Card><template #a n="1"><b/></template><template #b n="2"><b/></template></Card>',
			'template',
			'template',
			pair,
			pair,
		],
		// Whether the attribute is there is not told
		[
			'vue',
			'<Card><template #a n="1" v-bind="x"><b/></template><template #b n="2"><b/></template></Card>',
			'template[title=a]',
			'template',
			[['?2'], ['?1']],
			[['?2'], ['?1']],
		],
		// The HTML parser puts the `div` before the `table`
		['html', '<section><table n="2"><div n="1"></div></table></section>', 'div', 'table', pair, pair],
	] as const)('%s: %s: %s, %s', async (language, code, first, second, anywhere, next) => {
		expect(await both(language, code, first, '~', second)).toStrictEqual(anywhere);
		expect(await both(language, code, first, '+', second)).toStrictEqual(next);
	});
});

describe('`A B` and `A:has(B)` are about the same two elements', () => {
	test.each([
		// A component is around what it is given, though it is not known to render it
		['<main n="1"><Drop><p n="2"/></Drop></main>', 'main p', ['2']],
		['<main n="1"><Drop><p n="2"/></Drop></main>', 'main:has(p)', ['1']],
		['<main><Drop n="1"><p n="2"/></Drop></main>', 'div > p', ['2']],
		['<main><Drop n="1"><p n="2"/></Drop></main>', 'div:has(> p)', ['1']],
		// The content of a component that stands for a `template` is in it alone
		['<main n="1"><Tmpl><b n="2"/></Tmpl></main>', 'main Tmpl b', ['2']],
		['<main n="1"><Tmpl><b n="2"/></Tmpl></main>', 'main:has(Tmpl b)', ['1']],
		['<main n="1"><Tmpl><b n="2"/></Tmpl></main>', 'main:has(> Tmpl > b)', ['1']],
		['<main n="1"><Tmpl><b n="2"/></Tmpl></main>', 'main b', []],
		['<main n="1"><Tmpl><b n="2"/></Tmpl></main>', 'main:has(b)', []],
	])('%s: %s', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
	});

	test('each of two that the output does not have, side by side, is around what it holds alone', async () => {
		const code = '<ul n="1"><template v-for="x in y"><b/></template><template v-if="z"><i/></template></ul>';
		expect(await select('vue', code, 'ul:has(template > b)')).toStrictEqual(['1']);
		expect(await select('vue', code, 'ul:has(template > i)')).toStrictEqual(['1']);
		expect(await select('vue', code, 'ul:has(template ~ template > b)')).toStrictEqual([]);
	});

	test.each([
		// The slot that a snippet is for is not told, or the element that the component renders it in is not
		['svelte', '<Unknown>{#snippet a()}<i/>{/snippet}<b/></Unknown>', 'Unknown', ['<i/>', '<b/>']],
		['svelte', '<Box>{#snippet a()}<i/>{/snippet}<b/></Box>', 'Box', ['<div>', '#unknown']],
		['svelte', '<Drop>{#snippet a()}<i/>{/snippet}<b/></Drop>', 'Drop', ['<i/>', '<b/>']],
		['html', '<ul><x-none><b></b></x-none><u></u></ul>', 'ul', ['<x-none>', '<i>', '<b>', '<u>']],
		['html', '<ul><x-none><b></b></x-none><u></u></ul>', 'x-none', ['<b>']],
	] as const)('%s: %s: the elements that are met right in %s', async (language, code, name, expected) => {
		const { nodeList } = await load(language, code);
		const elements = nodeList.filter(node => node.is(node.ELEMENT_NODE));
		const { placeChildren } = elements.find(({ rawName }) => rawName === name)!;
		expect([...placeChildren].map(({ raw, localName }) => raw || localName)).toStrictEqual(expected);
	});

	test.each([
		['p:first-child', ['2']],
		['p + b', ['3']],
		['b + i', ['5']],
		// What the component is not told to render is a child of the element around all the same
		['b ~ u', ['4']],
		['main > u', ['4']],
	])(
		'the children of a custom element that renders them in a fragment in a fragment: %s',
		async (selector, expected) => {
			const code =
				'<main n="1"><x-nest><p n="2"></p><b n="3"></b><u n="4" slot="x"></u></x-nest><i n="5"></i></main>';
			const inOrder = selector === 'b + i' ? code.replace('<u n="4" slot="x"></u>', '') : code;
			expect(await select('html', inOrder, selector)).toStrictEqual(expected);
		},
	);

	test.each([
		['<ul><template n="1" v-if="a"><li/></template><p :class="c"/></ul>', 'template', '.x'],
		['<ul><slot n="1"><li/></slot><p :id="c"/></ul>', 'slot', '#x'],
	])('the order of the list of a `:has()` makes no difference: %s', async (code, name, other) => {
		expect(await select('vue', code, `${name}:has(+ p, + ${other})`)).toStrictEqual(['1']);
		expect(await select('vue', code, `${name}:has(+ ${other}, + p)`)).toStrictEqual(['1']);
	});

	test('what is given to two slots of a component is not side by side', async () => {
		const { nodeList } = await load('svelte', '<Unknown>{#snippet a()}<i/><u/>{/snippet}<b/></Unknown>');
		const elements = nodeList.filter(node => node.is(node.ELEMENT_NODE));
		const after = elements.map(el => [el.localName, [...el.getElementsBeside('after')].map(({ raw }) => raw)]);
		expect(after.slice(1)).toStrictEqual([
			['i', ['<u/>']],
			['u', []],
			['b', []],
		]);
	});
});

test.each([
	['jsx', '<ul><i n="1"/><><li n="2"/></><b n="3"/></ul>', '<>'],
	[
		'vue',
		'<ul><i n="1"/><template v-for="x in y"><li n="2"/></template><b n="3"/></ul>',
		'<template v-for="x in y">',
	],
] as const)(
	'%s: the siblings of what the output does not have are those that it is beside: %s',
	async (language, code, raw) => {
		const doc = await load(language, code);
		const el = doc.nodeList.find(node => node.raw === raw);
		if (!el?.is(el.ELEMENT_NODE)) {
			throw new Error(`No ${raw}`);
		}
		expect([el.previousElementSibling?.getAttribute('n'), el.nextElementSibling?.getAttribute('n')]).toStrictEqual([
			'1',
			'3',
		]);
	},
);

test('a condition of a specification does not find an attribute of what the output does not have', async () => {
	const doc = await load('vue', '<ul><li><slot tabindex="0"/></li></ul>');
	const li = doc.querySelector('li')!;
	expect([li.matchState(':has([tabindex])'), li.renderedMatchState(':has([tabindex])')]).toStrictEqual([
		'matched',
		'unmatched',
	]);
});
