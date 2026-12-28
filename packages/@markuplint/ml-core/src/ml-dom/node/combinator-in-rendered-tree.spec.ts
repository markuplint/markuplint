import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';
import type { RegexSelector, RegexSelectorCombinator } from '@markuplint/selector';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createTestDocument } from '../../test/index.js';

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

const slot = { slot: true } as const;

const pretenders: readonly Pretender[] = [
	{ selector: 'Pass', as: { element: '#fragment', contents: [slot] } },
	{ selector: 'Lead', as: { element: '#fragment', contents: [{ element: 'i' }, slot] } },
	{ selector: 'Card', as: { element: 'section', contents: [slot] } },
	{ selector: 'Box', as: { element: 'section', contents: [{ element: 'div', contents: [slot] }] } },
];

async function load(language: Language, code: string) {
	const parser = await parsers[language]();
	if (language !== 'vue') {
		return createTestDocument(code, { parser, pretenders });
	}
	const vueSpec = (await import('@markuplint/vue-spec')).default as ExtendedSpec;
	const specs = schemaToSpec([htmlSpec as unknown as MLMLSpec, vueSpec]);
	return createTestDocument(`<template>${code}</template>`, { parser, pretenders, specs });
}

/**
 * The elements that a selector matches, by the `n` that each has in the source, with a `?` before the ones that the
 * markup does not decide.
 */
async function select(language: Language, code: string, selector: string | RegexSelector) {
	const doc = await load(language, code);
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
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', regex('template', '>', 'li'), ['1']],
		['vue', '<ul><template v-if="a"/><li n="1"/></ul>', regex('template', '+', 'li'), ['1']],
		['jsx', '<ul><Pass><li n="1"/></Pass></ul>', regex('#fragment', '>', 'li'), ['1']],
		// A compound that names nothing is asked of the output
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', ':not(ul) > li', []],
		['jsx', '<ul><><li n="1"/></></ul>', ':not(ul) > li', []],
		['vue', '<div><template v-if="a"><li n="1"/></template></div>', '* > :not(div) > li', []],
		['vue', '<ul><template v-if="a"><li n="1"/></template></ul>', 'li:closest(:not(ul))', []],
		['vue', '<ul n="1"><template v-if="a"><li/></template></ul>', 'ul:has(:not(li))', []],
		['vue', '<ul><b/><template v-if="a"/><li n="1"/></ul>', ':not(b) + li', []],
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
		// A regular expression selector
		['<Card><p n="1"/></Card>', regex('Card', '>', 'p'), ['1']],
		['<Card><p n="1"/></Card>', regex('/^[A-Z]/', ' ', 'p'), ['1']],
		['<div><Card/><p n="1"/></div>', regex('Card', '+', 'p'), ['1']],
		// A compound that names nothing is asked of the element that it stands for
		['<Card><p n="1"/></Card>', ':not(section) > p', []],
		['<Card><p n="1"/></Card>', 'p:closest(:not(section))', []],
		['<Card><p n="1"/></Card>', regex('/^(?!section$).+$/', '>', 'p'), []],
	])('%s: %j', async (code, selector, expected) => {
		expect(await select('jsx', code, selector)).toStrictEqual(expected);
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
		// What is in a condition is taken as rendered
		['svelte', '<section n="1">{#if a}<b></b>{/if}</section>', 'section:has(b)', ['1']],
		['svelte', '<section n="1">{#if a}<b></b>{/if}</section>', 'section:has(> b)', ['1']],
		['jsx', '<section n="1"><>{a && <b/>}</></section>', 'section:has(> b)', ['1']],
		['jsx', '<div n="1"><Box/></div>', 'div:has(> section > div)', ['1']],
		// The `template` that a declarative shadow root is made of is in no tree
		['html', '<div n="1"><template></template></div>', 'div:has(> template)', ['1']],
		['html', '<div n="1"><template shadowrootmode="open"></template></div>', 'div:has(> template)', []],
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

describe('siblings that are all in conditions', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	/** How many times two nodes are asked whether they are rendered together, for all the elements of a list */
	async function countQuestions(length: number, selector: string) {
		const items = Array.from({ length }, (_, i) => `{#if a${i}}<li>a</li>{:else}<li>b</li>{/if}`);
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
		'li ~ li ~ li',
		'li:has(+ li)',
		'li:has(+ li + li)',
	])('%s asks of each two of them a number of times that does not grow with the list', async selector => {
		const [short, long] = [await countQuestions(10, selector), await countQuestions(20, selector)];
		// Twice the elements make four times the pairs
		expect(long / short).toBeLessThan(5);
	});
});
