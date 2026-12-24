import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const map = (code: string) => nodeListToDebugMaps(parser.parse(code).nodeList);

/**
 * Characterizes how an expression that contains elements is split: the code before the first element and the code after
 * the last one are a `MustacheTag` each, which may be a brace alone.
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
			'[1:25]>[1:29](24,28)b: </b>',
			'[1:29]>[1:30](28,29)#ps:MustacheTag: }',
			'[1:30]>[1:34](29,33)p: </p>',
		]);
	});

	test('a logical expression with an element', () => {
		expect(map('<p>{cond && <b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:16](12,15)b: <b>',
			'[1:16]>[1:20](15,19)b: </b>',
			'[1:20]>[1:21](19,20)#ps:MustacheTag: }',
			'[1:21]>[1:25](20,24)p: </p>',
		]);
	});

	test('a comment and the white space between elements next to each other are nodes of the page', () => {
		const { nodeList } = parser.parse('<p>{cond && <a></a> <b></b><!-- c -->}</p>');
		expect(nodeListToDebugMaps(nodeList, false)).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:16](12,15)a: <a>',
			'[1:16]>[1:20](15,19)a: </a>',
			'[1:20]>[1:21](19,20)#text: ␣',
			'[1:21]>[1:24](20,23)b: <b>',
			'[1:24]>[1:28](23,27)b: </b>',
			'[1:28]>[1:38](27,37)#comment: <!--␣c␣-->',
			'[1:38]>[1:39](37,38)#ps:MustacheTag: }',
			'[1:39]>[1:43](38,42)p: </p>',
		]);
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

	test.each([
		['{a && (<b />)}'],
		['{a ? <b /> : <i />}'],
		['{a ? <b /> : null}'],
		["{a ? <b /> : ''}"],
		['{a ? <b /> : c ? <i /> : undefined}'],
		['{[<b />, <i />,]}'],
		['{a.map(c => (<b />))}'],
		['{a.map(c => c && <b />)}'],
		['{a.map(c => { return <b />; })}'],
		['{a.map(function (c) { if (c) { return <b />; } return; })}'],
		['{(() => <b />)()}'],
	])('the closing MustacheTag of %s renders nothing', code => {
		const closing = parser.parse(`<p>${code}</p>`).nodeList.findLast(node => node.type === 'psblock');
		expect(closing?.renderedText).toStrictEqual([]);
	});

	test.each([
		['{a ? <b /> : 0}'],
		['{a ? <b /> : true}'],
		["{a ? <b /> : 'c'}"],
		['{a ? <b /> : c ? name : <i />}'],
		['{[<b />, name]}'],
		['{a.map(c => (c ? <b /> : c.name))}'],
		['{a.map(c => { if (c) { return <b />; } return name; })}'],
		['{a.map(async c => (<b />))}'],
		['{render(<b />)}'],
		['{a.filter(c => (<b />))}'],
	])('the closing MustacheTag of %s may render something', code => {
		const closing = parser.parse(`<p>${code}</p>`).nodeList.findLast(node => node.type === 'psblock');
		expect(closing?.renderedText).toStrictEqual([null]);
	});

	test.each([
		['<p>{a && (<b></b><i></i>)}</p>', ['p', '{a && (', 'b', '/b', 'i', '/i', ')}', '/p']],
		['<p>{\n<b></b>\n<i></i>\n}</p>', ['p', '{\n', 'b', '/b', '\n', 'i', '/i', '\n}', '/p']],
		['<p>{ <b></b> }</p>', ['p', '{ ', 'b', '/b', ' }', '/p']],
		['<p>{ <b></b> /* c */ }</p>', ['p', '{ ', 'b', '/b', ' /* c */ }', '/p']],
		['<p>{<b></b>/* c */}</p>', ['p', '{', 'b', '/b', '/* c */}', '/p']],
		['<p>{a ? (<b></b><i></i>) : <u></u>}</p>', ['p', '{a ? (', 'b', '/b', 'i', '/i', 'u', '/u', '}', '/p']],
	])(
		'nodes side by side, and a node with a comment, are not in a fragment that the source does not have: %j',
		(code, expected) => {
			const { nodeList } = parser.parse(code);
			expect(
				nodeList.map(node =>
					node.type === 'starttag' ? node.nodeName : node.type === 'endtag' ? `/${node.nodeName}` : node.raw,
				),
			).toStrictEqual(expected);
			// No part of the source is in two nodes
			const ranges = nodeList.map(node => [node.offset, node.offset + node.raw.length]);
			expect(ranges.toSorted(([a = 0], [b = 0]) => a - b).flat()).toStrictEqual(
				ranges.flat().toSorted((a, b) => a - b),
			);
		},
	);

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
