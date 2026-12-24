import type { MLDocument } from '../node/document.js';
import type { MLNode } from '../node/node.js';

import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import {
	expandConditionalBlocks,
	isConditionalBlock,
	mayBeAbsentWith,
	mayBeLeftOut,
	mayBeRenderedTogether,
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
