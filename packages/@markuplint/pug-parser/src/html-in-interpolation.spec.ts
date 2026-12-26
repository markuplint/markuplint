import { expect, test } from 'vitest';

import { parser } from './parser.js';

const read = (code: string) =>
	parser.parse(code).nodeList.map(node => `${node.type} ${node.raw} ${node.line}:${node.col}`);

test('elements of HTML in a tag interpolation', () => {
	expect(read('p a #[<b>c</b>] d')).toStrictEqual([
		'starttag p 1:1',
		'text a  1:3',
		'starttag <b> 1:7',
		'text c 1:10',
		'endtag </b> 1:11',
		'text  d 1:16',
	]);
});

test('an element of HTML that has no end tag', () => {
	expect(read('p #[<br>]')).toStrictEqual(['starttag p 1:1', 'starttag <br> 1:5']);
});

test('a comment of HTML', () => {
	expect(read('p a #[<!-- c -->]')).toStrictEqual(['starttag p 1:1', 'text a  1:3', 'comment <!-- c --> 1:7']);
});

test('on another line than the first', () => {
	expect(read('div\n  p #[<b>c</b>]')).toStrictEqual([
		'starttag div 1:1',
		'starttag p 2:3',
		'starttag <b> 2:7',
		'text c 2:10',
		'endtag </b> 2:11',
	]);
});

test('in a text block, with an attribute and CRLF', () => {
	expect(read('p.\r\n  a #[<b c="d">e</b>]')).toStrictEqual([
		'starttag p 1:1',
		'text a  2:3',
		'starttag <b c="d"> 2:7',
		'text e 2:16',
		'endtag </b> 2:17',
	]);
});
