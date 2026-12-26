import { expect, test } from 'vitest';

import { parser } from './parser.js';

test.each(['<!doctype html>', '<!DOCTYPE html>'])('%s is a doctype', doctype => {
	const { nodeList } = parser.parse(`${doctype}\n<html lang="en"><body><p>a</p></body></html>`);
	expect(nodeList[0]).toMatchObject({ type: 'doctype', raw: doctype, line: 1, col: 1, name: 'html' });
	expect(nodeList.flatMap(node => (node.type === 'starttag' ? [node.nodeName] : []))).toStrictEqual([
		'html',
		'body',
		'p',
	]);
});

test('another declaration is a syntax error', () => {
	expect(() => parser.parse('<!a/>')).toThrow(expect.objectContaining({ name: 'ParserError', line: 1, col: 1 }));
});

test.each(['<div><!doctype html></div>', '{#if a}<!doctype html>{/if}', '<Foo><!doctype html></Foo>'])(
	'a doctype that is not at the top does not stop the rest from being read: %s',
	code => {
		const { nodeList } = parser.parse(`${code}<p>a</p>`);
		expect(nodeList.find(node => node.type === 'invalid')).toMatchObject({
			kind: 'doctype',
			raw: '<!doctype html>',
		});
		expect(nodeList.some(node => node.type === 'starttag' && node.nodeName === 'p')).toBe(true);
	},
);
