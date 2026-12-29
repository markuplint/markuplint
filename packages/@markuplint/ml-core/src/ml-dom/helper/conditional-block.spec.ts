import type { MLDocument } from '../node/document.js';
import type { MLNode } from '../node/node.js';
import type { OriginalNode, PretenderContent } from '@markuplint/ml-config';
import type { RenderedWith } from '@markuplint/selector';

import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getChildNodesWithUnknownOutput } from './child-nodes.js';
import {
	areRenderedTogether,
	expandConditionalBlocks,
	isConditionalBlock,
	isRenderedWith,
	mayBeAbsentWith,
	mayBeLeftOut,
	mayBeRenderedTogether,
	mayBeRepeatedWith,
	mayRepeat,
} from './conditional-block.js';

async function svelte(code: string) {
	return createTestDocument(code, { parser: await import('@markuplint/svelte-parser') });
}

async function vue(code: string) {
	return createTestDocument(code, { parser: await import('@markuplint/vue-parser') });
}

function must<T>(value: T | null | undefined): T {
	expect(value).not.toBeNull();
	expect(value).not.toBeUndefined();
	return value as T;
}

function behaviorOf(node: MLNode<any, any>) {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)
		? node.blockBehavior?.type
		: undefined;
}

function legends(doc: MLDocument<any, any>) {
	return [...doc.querySelectorAll('legend')];
}

describe('isConditionalBlock and expandConditionalBlocks', () => {
	test('an if block with its else clause is conditional, an each block is not', async () => {
		const doc = await svelte('<div>{#if a}x{:else}y{/if}{#each xs as x}{x}{/each}</div>');
		const blocks = doc.nodeList.filter(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK));
		const conditional = blocks.filter(block => isConditionalBlock(block)).map(block => behaviorOf(block));
		expect(conditional).toStrictEqual(['if', 'if:else']);
	});

	test('a nested block is replaced by the nodes of its branches', async () => {
		const doc = await svelte('<div>{#if a}{#if b}<i></i>{:else}<u></u>{/if}<b></b>{/if}</div>');
		const names = expandConditionalBlocks(must(doc.querySelector('div')).childNodes)
			.filter(node => node.is(node.ELEMENT_NODE))
			.map(node => node.nodeName.toLowerCase());
		expect(names).toStrictEqual(['i', 'u', 'b']);
	});

	test('the clauses of if, await and each are expanded', async () => {
		const doc = await svelte(
			'<div>{#if a}<i></i>{:else if b}<u></u>{:else}<s></s>{/if}{#await p}<p></p>{:then v}<q></q>{:catch e}<r></r>{/await}{#each xs as x}<m></m>{:else}<n></n>{/each}</div>',
		);
		const names = expandConditionalBlocks(must(doc.querySelector('div')).childNodes)
			.filter(node => node.is(node.ELEMENT_NODE))
			.map(node => node.nodeName.toLowerCase());
		expect(names).toStrictEqual(['i', 'u', 's', 'p', 'q', 'r', 'm', 'n']);
	});
});

describe('a template that a framework renders away', () => {
	test('is replaced by its content, with or without the spec of the framework', async () => {
		const doc = await vue(
			'<template><div><template v-if="a"><b></b></template><template v-slot:x><i></i></template></div></template>',
		);
		const names = expandConditionalBlocks(must(doc.querySelector('div')).childNodes)
			.filter(node => node.is(node.ELEMENT_NODE))
			.map(node => node.nodeName.toLowerCase());
		expect(names).toStrictEqual(['b', 'i']);
	});

	test('gives the nodes that the reader finds in it, at every depth', async () => {
		const doc = await vue(
			'<template><div><template v-if="a"><template v-if="b"><slot></slot></template></template></div></template>',
		);
		const { childNodes } = must(doc.querySelector('div'));
		expect(expandConditionalBlocks(childNodes)).toStrictEqual([]);
		const names = expandConditionalBlocks(childNodes, getChildNodesWithUnknownOutput).map(node => node.nodeName);
		expect(names).toStrictEqual(['slot']);
	});
});

describe('mayBeLeftOut', () => {
	test('a block that has a behavior, an each block included, and an element that carries one', async () => {
		const doc = await svelte('<div>{#if a}<i></i>{/if}{#each xs as x}<u></u>{/each}<b></b></div>');
		const left = doc.nodeList.filter(node => mayBeLeftOut(node)).map(node => behaviorOf(node));
		expect(left).toStrictEqual(['if', 'each']);
		const vueDoc = await vue('<template><i v-if="a"></i><u v-for="x in xs"></u><b></b></template>');
		const elements = vueDoc.nodeList.filter(node => node.is(node.ELEMENT_NODE));
		expect(elements.map(node => mayBeLeftOut(node))).toStrictEqual([true, true, false]);
	});
});

describe('mayBeAbsentWith', () => {
	test('a candidate in a branch is absent with one in another branch', async () => {
		const [first, second] = legends(
			await svelte('<fieldset>{#if a}<legend></legend>{:else}<legend></legend>{/if}</fieldset>'),
		);
		expect(mayBeAbsentWith(must(first), must(second))).toBe(true);
		expect(mayBeAbsentWith(must(second), must(first))).toBe(true);
	});

	test('a candidate that is not in a block is always rendered', async () => {
		const [first, second] = legends(
			await svelte('<fieldset><legend></legend>{#if a}<legend></legend>{/if}</fieldset>'),
		);
		expect(mayBeAbsentWith(must(first), must(second))).toBe(false);
		expect(mayBeAbsentWith(must(second), must(first))).toBe(true);
	});

	test('two candidates in the same branch are rendered together', async () => {
		const [first, second] = legends(
			await svelte('<fieldset>{#if a}<legend></legend><legend></legend>{/if}</fieldset>'),
		);
		expect(mayBeAbsentWith(must(first), must(second))).toBe(false);
	});

	test('the inner block of a nested one leaves the candidate out of the outer one', async () => {
		const [first, second] = legends(
			await svelte('<fieldset>{#if a}{#if b}<legend></legend>{/if}<legend></legend>{/if}</fieldset>'),
		);
		expect(mayBeAbsentWith(must(first), must(second))).toBe(true);
		expect(mayBeAbsentWith(must(second), must(first))).toBe(false);
	});

	test('an else if clause is a branch', async () => {
		const [first, second, third] = legends(
			await svelte(
				'<fieldset>{#if a}<legend></legend>{:else if b}<legend></legend>{:else}<legend></legend>{/if}</fieldset>',
			),
		);
		expect(mayBeAbsentWith(must(first), must(third))).toBe(true);
		expect(mayBeAbsentWith(must(second), must(third))).toBe(true);
	});

	test('a loop may render nothing, so what is in it is left out when its empty clause renders', async () => {
		const [first, second] = legends(
			await svelte('<fieldset>{#each xs as x}<legend></legend>{:else}<legend></legend>{/each}</fieldset>'),
		);
		expect(mayBeAbsentWith(must(first), must(second))).toBe(true);
	});

	test('an element that has v-if, v-else-if, v-else or v-for may be left out', async () => {
		const [a, b, c, d] = legends(
			await vue(
				'<template><fieldset><legend v-if="a"></legend><legend v-else-if="b"></legend><legend v-else></legend><legend v-for="x in xs"></legend></fieldset></template>',
			),
		);
		expect(mayBeAbsentWith(must(a), must(b))).toBe(true);
		expect(mayBeAbsentWith(must(b), must(c))).toBe(true);
		expect(mayBeAbsentWith(must(c), must(d))).toBe(true);
	});

	test('an element without a directive is always rendered', async () => {
		const [a, b] = legends(
			await vue('<template><fieldset><legend></legend><legend></legend></fieldset></template>'),
		);
		expect(mayBeAbsentWith(must(a), must(b))).toBe(false);
	});

	test('an element is not absent with itself, nor with what it holds', async () => {
		const doc = await vue('<template><p v-if="a"><i></i></p></template>');
		const [p, i] = [must(doc.querySelector('p')), must(doc.querySelector('i'))];
		expect([mayBeAbsentWith(p, p), mayBeAbsentWith(p, i), mayBeAbsentWith(i, p)]).toStrictEqual([
			false,
			false,
			false,
		]);
	});
});

const languages = {
	alpine: () => import('@markuplint/alpine-parser'),
	astro: () => import('@markuplint/astro-parser'),
	ejs: () => import('@markuplint/ejs-parser'),
	erb: () => import('@markuplint/erb-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	liquid: () => import('@markuplint/liquid-parser'),
	mustache: () => import('@markuplint/mustache-parser'),
	nunjucks: () => import('@markuplint/nunjucks-parser'),
	php: () => import('@markuplint/php-parser'),
	pug: () => import('@markuplint/pug-parser'),
	smarty: () => import('@markuplint/smarty-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	ttl: () => import('@markuplint/tagged-template-literal-parser'),
	vue: () => import('@markuplint/vue-parser'),
};

describe('isRenderedWith', () => {
	/** `[language, code, whether <i> is rendered with <b>, whether <b> is rendered with <i>]` */
	type Case = readonly [keyof typeof languages, string, iWithB: RenderedWith, bWithI: RenderedWith];

	async function check([language, code, iWithB, bWithI]: Case) {
		const doc = createTestDocument(code, { parser: await languages[language]() });
		const [i, b] = [must(doc.querySelector('i')), must(doc.querySelector('b'))];
		expect([isRenderedWith(i, b), isRenderedWith(b, i)]).toStrictEqual([iWithB, bWithI]);
	}

	describe('two branches of one chain are never rendered together', () => {
		test.each<Case>([
			['svelte', '<p>{#if a}<i></i>{:else}<b></b>{/if}</p>', 'never', 'never'],
			['svelte', '<p>{#if a}<i></i>{:else if b}<u></u>{:else}<b></b>{/if}</p>', 'never', 'never'],
			['svelte', '<p>{#if a}{#if b}<i></i>{/if}{:else}<s><b></b></s>{/if}</p>', 'never', 'never'],
			['svelte', '<p>{#await a}<i></i>{:then b}<b></b>{/await}</p>', 'never', 'never'],
			['svelte', '<p>{#await a}{:then b}<i></i>{:catch c}<b></b>{/await}</p>', 'never', 'never'],
			['svelte', '<p>{#each a as b}<i></i>{:else}<b></b>{/each}</p>', 'never', 'never'],
			['svelte', '{#if a}<i></i>{:else}<b></b>{/if}', 'never', 'never'],
			['vue', '<template><p><i v-if="a"></i>\n<!-- c --><b v-else></b></p></template>', 'never', 'never'],
			[
				'vue',
				'<template><p><i v-if="a"></i><u v-else-if="b"></u><b v-else></b></p></template>',
				'never',
				'never',
			],
			[
				'vue',
				'<template><p><template v-if="a"><i></i></template><b v-else></b></p></template>',
				'never',
				'never',
			],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('of what a variable gives, the parser says which are rendered', () => {
		test.each<Case>([
			['jsx', 'const f = a => { const c = a ? <i/> : <b/>; return <p>{c}</p>; };', 'never', 'never'],
			['jsx', 'const f = () => { const c = <><i/><b/></>; return <p>{c}</p>; };', 'always', 'always'],
			['jsx', 'const f = () => { const c = [<i/>, <b/>]; return <p>{c}</p>; };', 'always', 'always'],
			['jsx', 'const f = a => { const c = a && <i/>; return <p>{c}<b/></p>; };', 'maybe', 'always'],
			['jsx', '<p>{createPortal(a ? <i/> : <b/>, d)}</p>', 'never', 'never'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('of two that are not in one chain, a condition around one of them may leave it out', () => {
		test.each<Case>([
			['svelte', '<p>{#if a}<i></i>{/if}<b></b></p>', 'maybe', 'always'],
			['svelte', '<p>{#if a}<i></i>{/if}{#if b}<b></b>{/if}</p>', 'maybe', 'maybe'],
			['svelte', '<p>{#if a}<i></i><b></b>{/if}</p>', 'always', 'always'],
			['svelte', '<p>{#each xs as x}<i></i><b></b>{/each}</p>', 'always', 'always'],
			['vue', '<template><p><i v-if="a"></i><b v-if="b"></b></p></template>', 'maybe', 'maybe'],
			['vue', '<template><p><i v-if="a"></i><u></u><b v-for="x in xs"></b></p></template>', 'maybe', 'maybe'],
			['alpine', '<p><template x-if="a"><i></i></template><b></b></p>', 'maybe', 'always'],
			[
				'alpine',
				'<p><template x-if="a"><i></i></template><template x-if="b"><b></b></template></p>',
				'maybe',
				'maybe',
			],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('an expression may render one of the elements in it, or none', () => {
		test.each<Case>([
			['jsx', '<p>{a ? <i /> : <b />}</p>', 'never', 'never'],
			['jsx', '<p>{a && <i />}<b /></p>', 'maybe', 'always'],
			['jsx', '<p><i />{a && <b />}</p>', 'always', 'maybe'],
			['jsx', '<p>{a && <i />}{b && <b />}</p>', 'maybe', 'maybe'],
			['jsx', '<p>{a && <><i /><b /></>}</p>', 'always', 'always'],
			['jsx', '<p>{a && <s><i /><b /></s>}</p>', 'always', 'always'],
			['jsx', '<p>{xs.map(x => <i />)}<b /></p>', 'maybe', 'always'],
			['jsx', '<p>{xs.map(x => (x ? <i /> : <b />))}</p>', 'never', 'never'],
			['jsx', '<p>{xs.map(x => <><i /><b /></>)}</p>', 'always', 'always'],
			['astro', '<p>{a ? <i /> : <b />}</p>', 'never', 'never'],
			['pug', 'p\n  if a\n    i\n  else\n    b', 'never', 'never'],
			// It holds neither of them
			['jsx', '<p>{a}<i />{a}<b />{a}</p>', 'always', 'always'],
			['svelte', '<p>{a}<i></i>{a}<b></b>{a}</p>', 'always', 'always'],
			['vue', '<template><p>{{ a }}<i></i>{{ a }}<b></b>{{ a }}</p></template>', 'always', 'always'],
			['astro', '<p>{a}<i />{a}<b />{a}</p>', 'always', 'always'],
			['astro', '<p>{a && <s />}<i />{a && <s />}<b />{a && <s />}</p>', 'always', 'always'],
			['pug', 'p\n  if a\n    s\n  i\n  if a\n    s\n  b\n  if a\n    s', 'always', 'always'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('a block that is no condition renders all of the nodes in it', () => {
		test.each<Case>([
			['svelte', '{#key a}<i></i><b></b>{/key}', 'always', 'always'],
			['svelte', '{#key a}<i></i>{/key}<b></b>', 'always', 'always'],
			['svelte', '{#key a}<i></i>{/key}{#key a}<b></b>{/key}', 'always', 'always'],
			['svelte', '<svelte:boundary><i></i></svelte:boundary><b></b>', 'always', 'always'],
			['svelte', '<svelte:element this={a}><i></i></svelte:element><b></b>', 'always', 'always'],
			['svelte', '<svelte:component this={A}><i></i></svelte:component><b></b>', 'always', 'always'],
			['svelte', '<svelte:head><title>a</title><i></i></svelte:head><b></b>', 'always', 'always'],
			['svelte', '{#key a}{#if b}<i></i>{/if}{/key}<b></b>', 'maybe', 'always'],
			['svelte', '{#key a}{#if b}<i></i>{:else}<b></b>{/if}{/key}', 'never', 'never'],
			['pug', '+a\n  i\n+a\n  b', 'always', 'always'],
			['pug', 'block a\n  i\nb', 'always', 'always'],
			['pug', '#{a}\n  i\nb', 'always', 'always'],
			['jsx', '<p>{<i />}{<b />}</p>', 'always', 'always'],
			['jsx', '<p>{[<i key="a" />, [<b key="b" />], a]}</p>', 'always', 'always'],
			['jsx', '<p>{(<i /> as A)}<b /></p>', 'always', 'always'],
			['jsx', '<p>{xs.map(x => [<i key="a" />, <b key="b" />])}</p>', 'always', 'always'],
			['astro', '<p>{<i />}{[<b />]}</p>', 'always', 'always'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('code that renders two nodes together may leave out both', () => {
		test.each<Case>([
			// Whether, where and how many times a snippet is rendered is told by the code that renders it
			['svelte', '{#snippet a()}<i></i><b></b>{/snippet}', 'always', 'always'],
			['svelte', '{#snippet a()}<i></i>{/snippet}<b></b>', 'maybe', 'always'],
			['svelte', '{#snippet a()}<i></i>{/snippet}{#snippet b()}<b></b>{/snippet}', 'maybe', 'maybe'],
			['pug', 'mixin a\n  i\n  b', 'always', 'always'],
			['pug', 'mixin a\n  i\nb', 'maybe', 'always'],
			['pug', 'p\n  if a\n    i\n    b', 'always', 'always'],
			['pug', 'p\n  case a\n    when 1\n      i\n      b', 'always', 'always'],
			['pug', 'p\n  case a\n    when 1\n      i\n    when 2\n      b', 'never', 'never'],
			['pug', 'p\n  if a\n    i\n  b', 'maybe', 'always'],
			['jsx', '<p>{a && [<i key="a" />, <b key="b" />]}</p>', 'always', 'always'],
			['jsx', '<p>{a && [<i key="a" />]}<b /></p>', 'maybe', 'always'],
			['jsx', '<p>{a ? [<i key="a" />, <b key="b" />] : null}</p>', 'always', 'always'],
			['jsx', '<p>{[a && <i key="a" />, <b key="b" />]}</p>', 'maybe', 'maybe'],
			// Nodes that follow each other are one template
			['astro', '<p>{a && <i /><b />}</p>', 'always', 'always'],
			['astro', '<p>{a ? <u /> : <i /> <b />}</p>', 'always', 'always'],
			['astro', '<p>{a ? <u /> : <i /><s /> <b />}</p>', 'always', 'always'],
			['astro', '<p>{a ? <i /> <!-- c --> <b /> : <u />}</p>', 'always', 'always'],
			['astro', '<p>{xs.map(x => <i /><b />)}</p>', 'always', 'always'],
			['astro', '<p>{a ? <i /><u /> : <b />}</p>', 'never', 'never'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('whether a render has two pieces of the markup of a code is not known', () => {
		test.each<Case>([
			['jsx', 'const A = () => <i />; const B = () => <b />;', 'maybe', 'maybe'],
			['jsx', 'const A = () => <p><i /></p>; const B = () => <s><b /></s>;', 'maybe', 'maybe'],
			['jsx', 'const A = () => { if (a) return <i />; return <b />; };', 'maybe', 'maybe'],
			['jsx', 'const a = b ? <i /> : <b />;', 'maybe', 'maybe'],
			['jsx', 'const a = <X icon={<i />}><b /></X>;', 'maybe', 'maybe'],
			['jsx', 'const a = <><i /><b /></>;', 'always', 'always'],
			['ttl', 'const a = html`<i></i>`, b = html`<b></b>`;', 'maybe', 'maybe'],
			['ttl', 'const a = html`<p>${html`<i></i>`}<b></b></p>`;', 'maybe', 'maybe'],
			['ttl', 'const a = html`<i></i><b></b>`;', 'always', 'always'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('a condition whose tags are beside its content', () => {
		test.each<Case>([
			['erb', '<p><% if a %><i></i><% else %><b></b><% end %></p>', 'never', 'never'],
			['erb', '<p><% if a %><i></i><% end %><b></b></p>', 'maybe', 'always'],
			['erb', '<p><i></i><% if a %><b></b><% end %></p>', 'always', 'maybe'],
			['erb', '<p><% if a %><i></i><b></b><% end %></p>', 'always', 'always'],
			['erb', '<p><% if a %><i></i><% end %><% if b %><b></b><% end %></p>', 'maybe', 'maybe'],
			['erb', '<p><% if a %><s><i></i></s><% end %><b></b></p>', 'maybe', 'always'],
			['erb', '<p><s><% if a %><i></i><% end %></s><b></b></p>', 'maybe', 'always'],
			['erb', '<% if a %><i></i><% else %><b></b><% end %>', 'never', 'never'],
			['ejs', '<p><% if (a) { %><i></i><% } else { %><b></b><% } %></p>', 'never', 'never'],
			['liquid', '<p>{% if a %}<i></i>{% else %}<b></b>{% endif %}</p>', 'never', 'never'],
			['mustache', '<p>{{#a}}<i></i>{{/a}}{{^a}}<b></b>{{/a}}</p>', 'never', 'never'],
			['nunjucks', '<p>{% if a %}<i></i>{% else %}<b></b>{% endif %}</p>', 'never', 'never'],
			['php', '<p><?php if ($a): ?><i></i><?php else: ?><b></b><?php endif; ?></p>', 'never', 'never'],
			['smarty', '<p>{if $a}<i></i>{else}<b></b>{/if}</p>', 'never', 'never'],
			// What an element of a branch has in it may not be in the branch
			['erb', '<% if a %><i><% end %><b></b><% if a %></i><% end %>', 'maybe', 'always'],
			// Pug nests its blocks, except those that an element of HTML starts or ends in a branch of
			['pug', 'if a\n  | <i>\nelse\n  | <b></b><i>\n| </i>', 'never', 'never'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('code that is not understood may be a condition around what is between two pieces of it', () => {
		test.each<Case>([
			['erb', '<p><%= form_with do |f| %><i></i><% end %><b></b><% if a %></p>', 'always', 'maybe'],
			['erb', '<p><% if a %><i></i><% b do %><b></b><% else %></p>', 'maybe', 'maybe'],
			['erb', '<p><% if a %><i></i><% else %><b></b></p>', 'maybe', 'always'],
			['ejs', '<p><% if (a) { %><i></i><% } else { %><b></b></p>', 'maybe', 'always'],
			['liquid', '<p>{% section "a" %}<i></i>{% unknown %}<b></b>{% endunknown %}</p>', 'always', 'maybe'],
			['mustache', '<p>{{#a}}<i></i>{{/b}}<b></b></p>', 'maybe', 'always'],
			['nunjucks', '<p>{% call a() %}<i></i>{% endcall %}<b></b></p>', 'maybe', 'always'],
			['php', '<p><?php if ($a): ?><i></i><?php else: ?><b></b><?php } ?></p>', 'maybe', 'maybe'],
			['smarty', '<p>{unknown}<i></i>{/unknown}<b></b></p>', 'maybe', 'always'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});

	describe('an output and a comment of a template engine are no condition', () => {
		test.each<Case>([
			['erb', '<p><%= a %><i></i><%= a %><b></b><%= a %></p>', 'always', 'always'],
			['erb', '<p><%# a %><i></i><%# a %><b></b><%# a %></p>', 'always', 'always'],
			['ejs', '<p><%= a %><i></i><%- a %><b></b><%# a %></p>', 'always', 'always'],
			['liquid', '<p>{{ a }}<i></i>{{ a }}<b></b>{{ a }}</p>', 'always', 'always'],
			['mustache', '<p>{{{ a }}}<i></i>{{! a }}<b></b>{{{ a }}}</p>', 'always', 'always'],
			['nunjucks', '<p>{{ a }}<i></i>{# a #}<b></b>{{ a }}</p>', 'always', 'always'],
			['php', '<p><?= $a ?><i></i><?= $a ?><b></b><?= $a ?></p>', 'always', 'always'],
			['smarty', '<p>{* a *}<i></i>{literal}a{/literal}<b></b>{* a *}</p>', 'always', 'always'],
		])('%s: %s', async (...args) => {
			await check(args);
		});
	});
});

describe('isRenderedWith, for what a component renders', () => {
	const i = { element: 'i', contents: [] };
	const slot = { slot: true } as const;
	const maybe = (contents: readonly PretenderContent[], element = 'u'): PretenderContent => ({
		element,
		optional: true,
		contents,
	});

	/** `[what X stands for, code, whether <i> is rendered with <b>, whether <b> is rendered with <i>]` */
	type Case = readonly [Partial<OriginalNode>, string, iWithB: RenderedWith, bWithI: RenderedWith];

	test.each<Case>([
		// Whether the component renders <i> at all is not told where it is used
		[{ contents: [maybe([], 'i')] }, '<p><X /><b /></p>', 'maybe', 'maybe'],
		[{ contents: [maybe([{ element: 's', contents: [i] }])] }, '<p><b /><X /></p>', 'maybe', 'maybe'],
		[{ contents: [maybe([], 'i'), slot] }, '<X><b /></X>', 'maybe', 'maybe'],
		// It does render it when it renders <b>, which is in the same condition
		[{ contents: [maybe([i, { element: 'b' }])] }, '<X />', 'always', 'always'],
		[{ contents: [maybe([i, slot])] }, '<X><b /></X>', 'always', 'always'],
		[{ contents: [maybe([slot], 'i')] }, '<X><b /></X>', 'always', 'always'],
		[{ contents: [maybe([{ element: 'i', contents: [slot] }])] }, '<X><s><b /></s></X>', 'always', 'always'],
		// Only one of the two may be rendered
		[{ contents: [maybe([slot], 'i'), slot] }, '<X><b /></X>', 'maybe', 'maybe'],
		[{ contents: [maybe([slot], 'i'), maybe([slot], 'b')] }, '<X>a</X>', 'maybe', 'maybe'],
		// What is given to the component is taken as rendered
		[{ contents: [maybe([slot])] }, '<p><X><i /></X><b /></p>', 'always', 'always'],
		[{ contents: [maybe([slot])] }, '<p><X>{a && <i />}</X><b /></p>', 'maybe', 'always'],
		[{ contents: [maybe([slot])] }, '<p><X><X><i /></X></X><b /></p>', 'always', 'always'],
		[{ contents: [i] }, '<p><X /><b /></p>', 'always', 'always'],
		// Which of several wrappers is rendered is not told by their names alone
		[{ slots: [{ element: 'i' }, { element: 'u' }] }, '<p><X>a</X><b /></p>', 'maybe', 'maybe'],
		[{ slots: [{ element: 'i' }, { element: 'u' }] }, '<X><b /></X>', 'maybe', 'maybe'],
		[{ slots: [{ element: 'i' }] }, '<p><X>a</X><b /></p>', 'always', 'always'],
		[{ slots: [{ element: 'i' }] }, '<X><b /></X>', 'always', 'always'],
	])('%j: %s', async (as, code, iWithB, bWithI) => {
		const doc = createTestDocument(code, {
			parser: await import('@markuplint/jsx-parser'),
			pretenders: [{ selector: 'X', as: { element: 'div', ...as } }],
		});
		const elements = doc.elementsInTreeOrder();
		const [first, second] = ['i', 'b'].map(name => must(elements.find(el => el.localName === name)));
		expect([isRenderedWith(first!, second!), isRenderedWith(second!, first!)]).toStrictEqual([iWithB, bWithI]);
	});

	test('an element that a component renders on a condition is always rendered with what holds it, and not the other way round', async () => {
		const doc = createTestDocument('<p><X /></p>', {
			parser: await import('@markuplint/jsx-parser'),
			pretenders: [{ selector: 'X', as: { element: 'div', contents: [maybe([], 'i')] } }],
		});
		const [p, x, declared] = doc.elementsInTreeOrder();
		expect([p, x].map(el => isRenderedWith(must(el), must(declared)))).toStrictEqual(['always', 'always']);
		expect([p, x].map(el => isRenderedWith(must(declared), must(el)))).toStrictEqual(['maybe', 'maybe']);
	});
});

describe('mayBeRepeatedWith', () => {
	/** `[language, code, whether <i> may be repeated with <b>, whether <b> may be repeated with <i>]` */
	type Case = readonly [keyof typeof languages, string, iWithB: boolean, bWithI: boolean];

	test.each<Case>([
		// A loop that holds one of them
		['svelte', '<p>{#each xs as x}<i></i>{/each}<b></b></p>', true, false],
		['svelte', '<p>{#each xs as x}<s><i></i></s>{/each}<b></b></p>', true, false],
		['svelte', '<p>{#each xs as x}{#each ys as y}<i></i>{/each}<b></b>{/each}</p>', true, false],
		['svelte', '<p>{#each xs as x}{#if x}<i></i>{/if}{/each}<b></b></p>', true, false],
		['vue', '<template><p><i v-for="x in xs"></i><b></b></p></template>', true, false],
		['vue', '<template><p><template v-for="x in xs"><i></i></template><b></b></p></template>', true, false],
		['jsx', '<p>{xs.map(x => <i />)}<b /></p>', true, false],
		// One that holds both, or none of them
		['svelte', '<p>{#each xs as x}<i></i><b></b>{/each}</p>', false, false],
		['svelte', '<p>{#each xs as x}{#if x}<i></i>{/if}<b></b>{/each}</p>', false, false],
		['svelte', '<p>{#each xs as x}<u></u>{/each}<i></i><b></b></p>', false, false],
		['jsx', '<p>{xs.map(x => <><i /><b /></>)}</p>', false, false],
		// The clause of a loop for an empty list
		['svelte', '<p>{#each xs as x}<i></i>{:else}<b></b>{/each}</p>', true, false],
		// A condition
		['svelte', '<p>{#if a}<i></i>{:else}<b></b>{/if}</p>', false, false],
		['vue', '<template><p><i v-if="a"></i><b></b></p></template>', false, false],
		// Code that may be a loop
		['jsx', '<p>{xs.flatMap(x => <i />)}<b /></p>', true, false],
		['jsx', '<p>{xs.map(x => (x ? <i /> : <b />))}</p>', true, true],
		['jsx', '<p>{Array(3).fill(<i />)}<b /></p>', true, false],
		['astro', '<p>{xs.flatMap(x => (x ? <i /><b /> : <u />))}</p>', false, false],
		['pug', 'p\n  each x in xs\n    i\n  b', true, false],
		['erb', '<p><% xs.each do |x| %><i></i><% end %><b></b></p>', true, false],
		['liquid', '<p>{% for x in xs %}<i></i>{% endfor %}<b></b></p>', true, false],
		['erb', '<p><% xs.each do |x| %><i></i><b></b><% end %></p>', false, false],
		['erb', '<p><% if a %><i></i><% end %><b></b></p>', false, false],
		['erb', '<p><% a do %><i></i><% end %><b></b></p>', true, false],
		['erb', '<p><%= a %><i></i><%= a %><b></b><%= a %></p>', false, false],
		['astro', '<p>{xs.flatMap(x => <i /><b />)}</p>', false, false],
		['pug', 'mixin a\n  i\n  b', false, false],
		['pug', 'mixin a\n  i\nb', true, false],
		['svelte', '{#snippet a()}<i></i>{/snippet}<b></b>', true, false],
		// A block that is no loop
		['svelte', '{#key a}<i></i>{/key}<b></b>', false, false],
		['pug', '+a\n  i\nb', false, false],
		['jsx', '<p>{[<i key="a" />]}<b /></p>', false, false],
		// An expression that calls nothing with the element
		['jsx', '<p>{a && <i />}<b /></p>', false, false],
		['jsx', '<p>{a ? <i /> : (<b />)}</p>', false, false],
		['jsx', '<p>{xs.some(x => f(x)) && <i />}<b /></p>', false, false],
		// A component may be used any number of times
		['jsx', 'const A = () => <i />; const B = () => <b />;', true, true],
	])('%s: %s', async (language, code, iWithB, bWithI) => {
		const doc = createTestDocument(code, { parser: await languages[language]() });
		const [i, b] = [must(doc.querySelector('i')), must(doc.querySelector('b'))];
		expect([mayBeRepeatedWith(i, b), mayBeRepeatedWith(b, i)]).toStrictEqual([iWithB, bWithI]);
	});

	test('a loop does not repeat an element for what the element holds, or for the loop itself', async () => {
		const doc = await vue('<template><p><i v-for="x in xs"><b></b></i></p></template>');
		const [i, b] = [must(doc.querySelector('i')), must(doc.querySelector('b'))];
		expect([mayBeRepeatedWith(i, b), mayBeRepeatedWith(b, i), mayBeRepeatedWith(i, i)]).toStrictEqual([
			false,
			false,
			false,
		]);
	});
});

describe('mayBeRenderedTogether', () => {
	const parsers = {
		svelte: () => import('@markuplint/svelte-parser'),
		vue: () => import('@markuplint/vue-parser'),
		jsx: () => import('@markuplint/jsx-parser'),
		astro: () => import('@markuplint/astro-parser'),
	};

	test.each<[keyof typeof parsers, string, boolean]>([
		['svelte', '<i></i><u></u>', true],
		['svelte', '{#if a}<i></i>{:else}<u></u>{/if}', false],
		['svelte', '{#if a}<i></i>{:else if b}<b></b>{:else}<u></u>{/if}', false],
		['svelte', '{#if a}<i></i>{:else if b}<u></u>{/if}', false],
		['svelte', '{#if a}<b><i></i></b>{:else}<b><u></u></b>{/if}', false],
		['svelte', '{#if a}{#if b}<i></i>{/if}{:else}<u></u>{/if}', false],
		['svelte', '{#if a}<i></i><u></u>{/if}', true],
		['svelte', '{#if a}<i></i>{/if}<u></u>', true],
		['svelte', '<i></i>{#if a}<u></u>{/if}', true],
		['svelte', '{#if a}<i></i>{/if}{#if b}<u></u>{/if}', true],
		['svelte', '{#if a}<i></i>{:else}<b></b>{/if}{#if b}<b></b>{:else}<u></u>{/if}', true],
		['svelte', '{#if a}<i></i>{#if b}<u></u>{/if}{/if}', true],
		['svelte', '{#each xs as x}<i></i><u></u>{/each}', true],
		['svelte', '{#each xs as x}<i></i>{:else}<u></u>{/each}', false],
		['svelte', '{#await p}<i></i>{:then v}<u></u>{/await}', false],
		['svelte', '{#await p then v}<i></i>{/await}{#await q then w}<u></u>{/await}', true],
		['svelte', '{#key k}<i></i><u></u>{/key}', true],
		['vue', '<i v-if="a"></i><u v-else></u>', false],
		['vue', '<i v-if="a"></i> <!-- c --> <u v-else></u>', false],
		['vue', '<i v-if="a"></i><b v-else-if="b"></b><u v-else></u>', false],
		['vue', '<i v-if="a"></i><u v-if="b"></u>', true],
		['vue', '<i v-if="a"></i><u></u>', true],
		['vue', '<template v-if="a"><i></i></template><template v-else><u></u></template>', false],
		['vue', '<template v-if="a"><i></i><u></u></template>', true],
		['jsx', '{a ? <i></i> : <u></u>}', false],
		['jsx', '{a ? <i></i> : b ? <b></b> : <u></u>}', false],
		['jsx', '{a ? <><i></i><u></u></> : null}', true],
		['jsx', '{a ? <><i></i></> : <><u></u></>}', false],
		['jsx', '{[<i></i>, <u></u>]}', true],
		['jsx', '{[<i></i>, /* c */ <u></u>]}', true],
		['jsx', '{[\n<i></i>, // c, or "d"\n<u></u>,\n]}', true],
		['jsx', '{[(<i></i>), (<u></u>)]}', true],
		['jsx', '{[<i></i>, <b></b>, <u></u>]}', true],
		['jsx', '{[<i></i>, a && <u></u>]}', true],
		['jsx', '{[<i></i>, ...(a ? [<u></u>] : [])]}', true],
		['jsx', '{[a ? <i></i> : <b></b>, <u></u>]}', true],
		['jsx', '{f(<i></i>, { b: <u></u> })}', true],
		['jsx', '{[xs.map(x => <i></i>), <u></u>]}', true],
		['jsx', '{a ? (<i></i>) : (<u></u>)}', false],
		['jsx', '{a /* , */ ? <i></i> /* , */ : <u></u>}', false],
		['jsx', '{a ? [<i></i>, <b></b>] : [<u></u>]}', false],
		['jsx', '{a ? [<i></i>] : [<b></b>, <u></u>]}', false],
		['jsx', '{a ? f(<i></i>, 1) : <u></u>}', false],
		['jsx', '{a ? <i></i> : b === "," ? null : <u></u>}', false],
		['jsx', '{a ? <i></i> : b === "it\\"s, " ? null : <u></u>}', false],
		['astro', '{xs.map(a => { if (a) { return <i></i>; } const b = 1, c = 2; return <u></u>; })}', false],
		['astro', '{xs.map(a => { if (a) return <i></i>\nreturn (0, <u></u>) })}', false],
		['astro', '{xs.map(a => { switch (a) { case 1: return <i></i>\ncase f(1, 2): return <u></u> } })}', false],
		['jsx', '{a && <i></i>}{b && <u></u>}', true],
		['jsx', '{xs.map(x => <><i></i><u></u></>)}', true],
		['astro', '{a ? <i></i> : <u></u>}', false],
		['astro', '{xs.map(x => (x.a ? <i></i> : <u></u>))}', false],
		// A property and a string are no statement and no comment
		['jsx', '{{ header: <i />, default: <u /> }}', true],
		['jsx', '{{ header: <i />, return: <u /> }}', true],
		['jsx', '{[<i />, theme.default, <u />]}', true],
		['jsx', '{[<i />, theme.return, <u />]}', true],
		['jsx', '{[a ? <i /> : "https://example.com/", <u />]}', true],
		['jsx', '{[<i /> /* " */, <u />]}', true],
		['jsx', '{[<i />, // "\n<u />]}', true],
		['jsx', '{a ? <i /> : b ? "/*" : <u />}', false],
		['astro', '{xs.map(x => [<i></i>, <u></u>])}', true],
	])('%s: %s', async (name, code, expected) => {
		const content = `<div>${code}</div>`;
		const doc = createTestDocument(name === 'vue' ? `<template>${content}</template>` : content, {
			parser: await parsers[name](),
		});
		const i = must(doc.querySelector('i'));
		const u = must(doc.querySelector('u'));
		expect(mayBeRenderedTogether(i, u)).toBe(expected);
		expect(mayBeRenderedTogether(u, i)).toBe(expected);
	});

	test('a node with itself, and with one that holds it', async () => {
		const doc = await svelte('{#if a}<div><i></i></div>{/if}');
		const div = must(doc.querySelector('div'));
		const i = must(doc.querySelector('i'));
		expect(mayBeRenderedTogether(i, i)).toBe(true);
		expect(mayBeRenderedTogether(div, i)).toBe(true);
		expect(mayBeRenderedTogether(i, div)).toBe(true);
	});
});

describe('areRenderedTogether', () => {
	const parsers = {
		svelte: () => import('@markuplint/svelte-parser'),
		vue: () => import('@markuplint/vue-parser'),
		jsx: () => import('@markuplint/jsx-parser'),
		ejs: () => import('@markuplint/ejs-parser'),
	};

	test.each<[keyof typeof parsers, string, boolean]>([
		['svelte', '<i></i><b></b>', true],
		['svelte', '<i></i>{#if a}<b></b>{/if}', true],
		['svelte', '{#if a}<i></i>{:else}<b></b>{/if}', false],
		['svelte', '{#if a}<i></i>{/if}{#if b}<b></b>{/if}', true],
		['svelte', '{#each xs as x}<i></i>{/each}{#if b}<b></b>{/if}', true],
		['svelte', '{#if a}{#if b}<i></i>{/if}{#if c}<b></b>{/if}{/if}', true],
		['vue', '<i v-if="a"></i><b v-if="b"></b>', true],
		['vue', '<i v-if="a"></i><b v-else></b>', false],
		['jsx', '{a && <i></i>}<b></b>', true],
		['jsx', '{a && <i></i>}{!a && <b></b>}', false],
		['jsx', '{a ? <i></i> : <b></b>}', false],
		['jsx', '{a && <><i></i><b></b></>}', true],
		['ejs', '<% if (a) { %><i></i><% } %><b></b>', true],
		['ejs', '<% if (a) { %><i></i><% } else { %><b></b><% } %>', false],
		['ejs', '<% if (a) { %><i></i><% } %><% if (b) { %><b></b><% } %>', true],
		// The code is not understood
		['ejs', '<% a(() => { %><i></i><% } b(() => { %><b></b><% }) %>', false],
	])('%s: %s', async (name, code, expected) => {
		const content = `<div>${code}</div>`;
		const doc = createTestDocument(name === 'vue' ? `<template>${content}</template>` : content, {
			parser: await parsers[name](),
		});
		const i = must(doc.querySelector('i'));
		const b = must(doc.querySelector('b'));
		expect(areRenderedTogether(i, b)).toBe(expected);
		expect(areRenderedTogether(b, i)).toBe(expected);
	});

	test('what a component renders on a condition and what is given to it are not known to be', () => {
		const doc = createTestDocument('<x-a><b></b></x-a>', {
			pretenders: [
				{
					selector: 'x-a',
					as: { element: 'div', contents: [{ element: 'i', optional: true }, { slot: true }] },
				},
			],
		});
		const given = must(doc.querySelector('b'));
		const declared = must(
			must(doc.querySelector('x-a'))
				.elementsInTreeOrder()
				.find(el => el.localName === 'i'),
		);
		expect(areRenderedTogether(declared, given)).toBe(false);
		expect(areRenderedTogether(given, declared)).toBe(false);
	});
});

describe('mayRepeat', () => {
	const parsers = {
		svelte: () => import('@markuplint/svelte-parser'),
		vue: () => import('@markuplint/vue-parser'),
		jsx: () => import('@markuplint/jsx-parser'),
		astro: () => import('@markuplint/astro-parser'),
	};

	test.each<[keyof typeof parsers, string, boolean]>([
		['svelte', '{#each xs as x}<i></i>{/each}', true],
		['svelte', '{#if xs.some(x => x)}<i></i>{/if}', false],
		['svelte', '<b><i></i></b>', false],
		['vue', '<template v-for="x in xs"><i></i></template>', true],
		['vue', '<template v-if="x"><i></i></template>', false],
		['jsx', '{xs.map(x => <i></i>)}', true],
		['jsx', '{a ? <b></b> : xs.map(x => <i></i>)}', true],
		['jsx', '{a ? <i></i> : <u></u>}', false],
		['jsx', '{a && <i title="=>" onClick={() => b}><u></u></i>}', false],
		['jsx', '{a === "=>" /* function */ ? <i></i> : null}', false],
		['jsx', '{xs.some(x => x) ? <i></i> : null}', false],
		['jsx', '{functions[0] ? <i></i> : null}', false],
		['jsx', '<><i></i></>', false],
		['astro', '{xs.map(x => <i></i>)}', true],
		['astro', '{Array.from(xs, x => <i></i>)}', true],
		['astro', '{f(xs, function (x) { return <i></i> })}', true],
		['astro', '{a ? <i></i> : <u></u>}', false],
	])('%s: %s', async (name, code, expected) => {
		const content = `<div>${code}</div>`;
		const doc = createTestDocument(name === 'vue' ? `<template>${content}</template>` : content, {
			parser: await parsers[name](),
		});
		const node = must(doc.querySelector('div')).getPureChildNodes()[0];
		expect(mayRepeat(must(node))).toBe(expected);
	});
});
