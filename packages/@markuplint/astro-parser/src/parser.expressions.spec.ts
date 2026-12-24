import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const map = (code: string) => nodeListToDebugMaps(parser.parse(code).nodeList);

/**
 * Characterizes how an expression that contains elements is split. An expression that ends
 * with an element has that element's markup in its closing `MustacheTag` (`<b></b>}`), the same
 * layout the `#739` spec in `parser.spec.ts` pins down for `<input type={type} />}`.
 */
describe('expressions that contain elements', () => {
	test('an expression that is only an element is a single MustacheTag around it', () => {
		expect(map('<p>{<b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {<b></b>}',
			'[1:5]>[1:8](4,7)b: <b>',
			'[1:8]>[1:12](7,11)b: </b>',
			'[1:13]>[1:17](12,16)p: </p>',
		]);
	});

	test('a conditional expression with two elements', () => {
		expect(map('<p>{cond ? <a></a> : <b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:12](3,11)#ps:MustacheTag: {cond␣?␣',
			'[1:12]>[1:15](11,14)a: <a>',
			'[1:15]>[1:19](14,18)a: </a>',
			'[1:22]>[1:25](21,24)b: <b>',
			'[1:22]>[1:30](21,29)#ps:MustacheTag: <b></b>}',
			'[1:25]>[1:29](24,28)b: </b>',
			'[1:30]>[1:34](29,33)p: </p>',
		]);
	});

	test('a logical expression with an element', () => {
		expect(map('<p>{cond && <b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:16](12,15)b: <b>',
			'[1:13]>[1:21](12,20)#ps:MustacheTag: <b></b>}',
			'[1:16]>[1:20](15,19)b: </b>',
			'[1:21]>[1:25](20,24)p: </p>',
		]);
	});

	test('elements next to each other are in one fragment, which has no tag in the source', () => {
		const { nodeList } = parser.parse('<p>{cond && <a></a> <b></b>}</p>');
		expect(nodeListToDebugMaps(nodeList, false)).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:13](12,12)#jsx-fragment(👻): ',
			'[1:13]>[1:16](12,15)a: <a>',
			'[1:13]>[1:29](12,28)#ps:MustacheTag: <a></a>␣<b></b>}',
			'[1:16]>[1:20](15,19)a: </a>',
			'[1:20]>[1:21](19,20)#text: ␣',
			'[1:21]>[1:24](20,23)b: <b>',
			'[1:24]>[1:28](23,27)b: </b>',
			'[1:29]>[1:33](28,32)p: </p>',
		]);
		const fragment = nodeList.find(node => node.nodeName === '#jsx-fragment');
		expect(fragment).toMatchObject({ isFragment: true, isGhost: true, pairNodeUuid: null });
	});

	test.each([
		['{<a></a>}', 'always'],
		['{<a></a><b></b>}', 'always'],
		['{[<a></a>, <b></b>]}', 'always'],
		['{cond && <a></a><b></b>}', 'together'],
		['{items.map(item => [<a></a>, <b></b>])}', 'together'],
		['{cond ? <a></a> : <b></b>}', undefined],
		['{name}', undefined],
	])('%s tells which of its elements are rendered', (code, rendersChildNodes) => {
		const [block] = parser.parse(code).nodeList;
		expect(block?.type === 'psblock' && [block.rendersChildNodes]).toStrictEqual([rendersChildNodes]);
	});

	test('the closing MustacheTag may render a text', () => {
		const blocks = parser
			.parse('<p>{cond ? <a></a> : name}</p>')
			.nodeList.filter(node => node.type === 'psblock')
			.map(block => [block.raw, block.renderedText]);
		expect(blocks).toStrictEqual([
			['{cond ? ', undefined],
			[' : name}', [null]],
		]);
	});

	test('fragment shorthand is a nameless fragment element', () => {
		expect(map('<><b></b></>')).toEqual([
			'[1:1]>[1:3](0,2)#jsx-fragment: <>',
			'[1:3]>[1:6](2,5)b: <b>',
			'[1:6]>[1:10](5,9)b: </b>',
			'[1:10]>[1:13](9,12)#jsx-fragment: </>',
		]);
	});

	test('the Fragment component is an element named Fragment', () => {
		expect(map('<Fragment><b></b></Fragment>')).toEqual([
			'[1:1]>[1:11](0,10)Fragment: <Fragment>',
			'[1:11]>[1:14](10,13)b: <b>',
			'[1:14]>[1:18](13,17)b: </b>',
			'[1:18]>[1:29](17,28)Fragment: </Fragment>',
		]);
	});

	test('a self-closing script produces no text node', () => {
		expect(map('<script />')).toEqual(['[1:1]>[1:11](0,10)script: <script␣/>']);
	});
});
