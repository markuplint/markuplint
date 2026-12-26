import type { VText } from './vue-parser/index.js';

import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';
import { vueParse } from './vue-parser/index.js';

const read = (code: string) =>
	parser.parse(code).nodeList.map(node => `${node.type} ${node.raw} ${node.line}:${node.col}`);

const P = ['starttag <p> 1:11', 'text a 1:14', 'endtag </p> 1:15'];

describe('a file that ends in an end tag', () => {
	test.each([
		'<script>a',
		'<script>a</',
		'<script>a</s',
		'<script>a</script',
		'<style>a</style',
		'<i18n>{}</i18',
		'<script>a</scr\n',
	])('of %j after the template', rest => {
		expect(read(`<template><p>a</p></template>\n${rest}`)).toStrictEqual(P);
	});

	test.each(['<template><p>a</p', '<template><p>a</p></template'])('%j', code => {
		expect(read(code).slice(0, 2)).toStrictEqual(P.slice(0, 2));
	});

	test('what looks like the start of an end tag is text, without a line break that is not written', () => {
		expect(read('<template><iframe>a</ifr')).toStrictEqual(['starttag <iframe> 1:11', 'text a</ifr 1:19']);
	});

	test.each(['<template><textarea>a\r\n</tex', '<template><textarea>a\n</tex'])('after a line break: %j', code => {
		expect(read(code).at(-1)).toBe(`text ${code.slice('<template><textarea>'.length)} 1:21`);
	});

	test('the end of each node is that of the source', () => {
		const source = '<template>\n<div><style>a</sty';
		const { templateBody } = vueParse(source);
		const ends: unknown[] = [];
		for (let node: unknown = templateBody; node; node = (node as { children?: unknown[] }).children?.at(-1)) {
			const { range, loc } = node as VText;
			ends.push([range[1], loc.end.line, loc.end.column]);
		}
		expect(ends).toHaveLength(4);
		expect(new Set(ends.map(String))).toStrictEqual(new Set([`${source.length},2,18`]));
	});
});
