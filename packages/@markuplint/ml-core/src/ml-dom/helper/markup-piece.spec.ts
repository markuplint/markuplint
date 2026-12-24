import type { MLParser } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getMarkupPiece } from './markup-piece.js';

const parsers = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	ttl: () => import('@markuplint/tagged-template-literal-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

async function read(language: keyof typeof parsers, code: string) {
	return createTestDocument(code, { parser: await parsers[language]() });
}

/** @returns For each element in the order of the source, the start tag of the first node of its piece */
async function piecesOf(language: keyof typeof parsers, code: string) {
	const document = await read(language, code);
	return document.nodeList.filter(node => node.is(node.ELEMENT_NODE)).map(el => getMarkupPiece(el).raw);
}

describe('each JSX that no other JSX holds is a piece', () => {
	test.each<readonly [string, readonly string[]]>([
		['const a = <p><i /></p>; const b = <b />;', ['<p>', '<p>', '<b />']],
		['const A = () => { if (a) return <p />; return <i />; };', ['<p />', '<i />']],
		['const a = b ? <p /> : <i />;', ['<p />', '<i />']],
		// The value of an attribute, and what is written after it
		['const a = <X icon={<i />}><b /></X>;', ['<X icon={<i />}>', '<i />', '<X icon={<i />}>']],
		['const a = <X icon={<i />} />; const b = <b />;', ['<X icon={<i />} />', '<i />', '<b />']],
		['const a = <>{b && <p />}{c.map(d => <i />)}</>;', ['<>', '<>', '<>']],
	])('%s', async (code, expected) => {
		expect(await piecesOf('jsx', code)).toStrictEqual(expected);
	});
});

describe('each tagged template literal is a piece', () => {
	test.each<readonly [string, readonly string[]]>([
		['const a = html`<p><i></i></p><b></b>`;', ['<p>', '<p>', '<p>']],
		['const a = html`<p></p>text<!-- c --></s><b></b>`;', ['<p>', '<p>']],
		['const a = html`<li>1<li>2`;', ['<li>', '<li>']],
		['const a = html`<p></p>`, b = html`<i></i><b></b>`;', ['<p>', '<i>', '<i>']],
		['const a = html`<p>${html`<i></i>`}</p>`;', ['<p>', '<i>']],
		['const a = html`<p>${html`<i></i><b></b>`}</p>`;', ['<p>', '<i>', '<i>']],
	])('%s', async (code, expected) => {
		expect(await piecesOf('ttl', code)).toStrictEqual(expected);
	});
});

test('two pieces that begin with the same source are not one', async () => {
	const document = await read('ttl', 'const a = html`<li>1<li>2`, b = html`<li>3`;');
	const [a, a2, b] = document.querySelectorAll('li');
	expect(getMarkupPiece(a2!)).toBe(a);
	expect(getMarkupPiece(b!)).toBe(b);
});

test('a file that is the markup itself is one piece, whose root is the document', async () => {
	const document = await read('html', '<p></p><i></i>');
	expect([...document.querySelectorAll('*')].map(el => getMarkupPiece(el) === document)).toStrictEqual([true, true]);
	const svelte = await read('svelte', '{#if a}<p></p>{:else}<i></i>{/if}');
	expect([...svelte.querySelectorAll('*')].map(el => getMarkupPiece(el) === svelte)).toStrictEqual([true, true]);
});

test('the content of a template element is a tree of its own in any language', async () => {
	for (const [language, code] of [
		['html', '<template><p></p></template>'],
		['ttl', 'const a = html`<template><p></p></template>`;'],
	] as const) {
		const document = await read(language, code);
		const template = document.querySelector('template')!;
		const p = template.content!.querySelector('p')!;
		expect(getMarkupPiece(p)).toBe(template.content);
	}
});
