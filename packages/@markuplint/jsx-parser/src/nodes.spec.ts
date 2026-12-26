import type { ParseJsx } from '@markuplint/js-native';

import { NativeCodeError } from '@markuplint/js-native';
import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, expect, test } from 'vitest';

import { JSXParser } from './parser.js';

const SOURCE = '<A b c="d" e={f} g=<h/> {...i}/* j */>&lt;k{l.map(m => <n:o/>)}{...p}{`q\\n${r}`}</A>/**/';

/** What the native code gives for the source: the test of `crates/markuplint-js-bindings/src/wire.rs` has the same numbers. */
const NUMBERS: readonly (readonly number[])[] = [
	// the comment in the start tag
	[1, 30, 37],
	// `<A>`, which has 5 attributes and ends at the node 9
	[0, 0, 38, 0, 0, 0, 1, 2, 0, 0, 9, 1, 5],
	// `b`
	[1, 3, 4, 3, 4],
	// `c="d"`
	[2, 5, 10, 5, 6, 7, 10],
	// `e={f}`
	[3, 11, 16, 11, 12, 13, 16],
	// `g=<h/>`
	[4, 17, 23, 17, 18, 19, 23],
	// `{...i}`
	[0, 24, 30],
	// `<h/>`, which is the root of a tree of its own
	[0, 19, 23, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0],
	// `/* j */`
	[3, 30, 37, 0, 0],
	// `&lt;k`
	[2, 38, 43, 1, 1, 1, 38, 42, 60],
	// `{l.map()}`, which renders all of its child nodes in each turn, or none
	[4, 43, 63, 1, 1, 1, 0, 2, 0],
	// `<n:o/>`, which is in the node 5
	[0, 55, 61, 5, 2, 2, 5, 0, 0, 0, 0, 0, 0],
	// `{...p}`
	[5, 63, 69, 1, 1],
	// `{`q\n${r}`}`, which renders `q`, a line break and something else
	[4, 69, 80, 1, 1, 0, 0, 0, 1, 3, 1, 71, 72, 2, 72, 74, 5, 6, 0],
	// `</A>`, of the node 1
	[1, 80, 84, 0, 0, 1],
	// `/**/`
	[3, 84, 88, 0, 0],
];
const TEXT = 'Ahn:o\n';

const parserOf = (parseJsx: ParseJsx) => new JSXParser(parseJsx);
const parse = (options?: Parameters<JSXParser['parse']>[1]) =>
	parserOf((_, elementTypeOf) => {
		elementTypeOf('A');
		return { numbers: new Uint32Array(NUMBERS.flat()), text: TEXT };
	}).parse(SOURCE, options);

describe('the nodes that are made of the numbers', () => {
	test('are those of the source', () => {
		expect(nodeListToDebugMaps(parse().nodeList, true)).toMatchInlineSnapshot(`
			[
			  "[1:1]>[1:39](0,38)A: <A␣b␣c="d"␣e={f}␣g=<h/>␣{...i}␣␣␣␣␣␣␣>",
			  "[1:4]>[1:5](3,4)b: b",
			  "  [1:3]>[1:4](2,3)bN: ␣",
			  "  [1:4]>[1:5](3,4)name: b",
			  "  [1:5]>[1:5](4,4)bE: ",
			  "  [1:5]>[1:5](4,4)equal: ",
			  "  [1:5]>[1:5](4,4)aE: ",
			  "  [1:5]>[1:5](4,4)sQ: ",
			  "  [1:5]>[1:5](4,4)value: ",
			  "  [1:5]>[1:5](4,4)eQ: ",
			  "  isDirective: false",
			  "  isDynamicValue: false",
			  "[1:6]>[1:11](5,10)c: c="d"",
			  "  [1:5]>[1:6](4,5)bN: ␣",
			  "  [1:6]>[1:7](5,6)name: c",
			  "  [1:7]>[1:7](6,6)bE: ",
			  "  [1:7]>[1:8](6,7)equal: =",
			  "  [1:8]>[1:8](7,7)aE: ",
			  "  [1:8]>[1:9](7,8)sQ: "",
			  "  [1:9]>[1:10](8,9)value: d",
			  "  [1:10]>[1:11](9,10)eQ: "",
			  "  isDirective: false",
			  "  isDynamicValue: false",
			  "[1:12]>[1:17](11,16)e: e={f}",
			  "  [1:11]>[1:12](10,11)bN: ␣",
			  "  [1:12]>[1:13](11,12)name: e",
			  "  [1:13]>[1:13](12,12)bE: ",
			  "  [1:13]>[1:14](12,13)equal: =",
			  "  [1:14]>[1:14](13,13)aE: ",
			  "  [1:14]>[1:15](13,14)sQ: {",
			  "  [1:15]>[1:16](14,15)value: f",
			  "  [1:16]>[1:17](15,16)eQ: }",
			  "  isDirective: false",
			  "  isDynamicValue: true",
			  "[1:18]>[1:24](17,23)g: g=<h/>",
			  "  [1:17]>[1:18](16,17)bN: ␣",
			  "  [1:18]>[1:19](17,18)name: g",
			  "  [1:19]>[1:19](18,18)bE: ",
			  "  [1:19]>[1:20](18,19)equal: =",
			  "  [1:20]>[1:20](19,19)aE: ",
			  "  [1:20]>[1:20](19,19)sQ: ",
			  "  [1:20]>[1:24](19,23)value: <h/>",
			  "  [1:24]>[1:24](23,23)eQ: ",
			  "  isDirective: false",
			  "  isDynamicValue: true",
			  "[1:25]>[1:31](24,30)#spread: {...i}",
			  "  #spread: {...i}",
			  "[1:20]>[1:24](19,23)h: <h/>",
			  "[1:31]>[1:38](30,37)#comment: /*␣j␣*/",
			  "[1:39]>[1:44](38,43)#text: &lt;k",
			  "[1:44]>[1:64](43,63)#ps:JSXExpressionContainer (each): {l.map(m␣=>␣<n:o/>)}",
			  "[1:56]>[1:62](55,61)n:o: <n:o/>",
			  "[1:64]>[1:70](63,69)#ps:JSXSpreadChild: {...p}",
			  "[1:70]>[1:81](69,80)#ps:JSXExpressionContainer: {\`q\\n\${r}\`}",
			  "[1:81]>[1:85](80,84)A: </A>",
			  "[1:85]>[1:89](84,88)#comment: /**/",
			]
		`);
	});

	test('know each other', () => {
		const { nodeList } = parse();
		const placeOf = (uuid: string | null) => nodeList.findIndex(node => node.uuid === uuid);
		expect(nodeList.map(node => [node.type, node.depth, placeOf(node.parentNodeUuid)])).toStrictEqual([
			['starttag', 0, -1],
			['starttag', 0, -1],
			['comment', 0, -1],
			['text', 1, 0],
			['psblock', 1, 0],
			['starttag', 2, 4],
			['psblock', 1, 0],
			['psblock', 1, 0],
			['endtag', 0, -1],
			['comment', 0, -1],
		]);
		const startTag = nodeList.at(0);
		const endTag = nodeList.at(8);
		expect(startTag).toHaveProperty('pairNodeUuid', endTag!.uuid);
		expect(endTag).toHaveProperty('pairNodeUuid', startTag!.uuid);
	});

	test('say what an expression renders', () => {
		const said = parse().nodeList.flatMap(node =>
			node.type === 'psblock'
				? [[node.rendersUnknownElement, node.rendersChildNodes, node.renderedText, node.blockBehavior?.type]]
				: [],
		);
		expect(said).toStrictEqual([
			[false, 'together', undefined, 'each'],
			[true, undefined, undefined, undefined],
			[false, undefined, [{ text: 'q', start: 2, end: 3 }, { text: '\n', start: 3, end: 5 }, null], undefined],
		]);
	});

	test('are as deep as the source is', () => {
		expect(parse({ depth: 2 }).nodeList.map(node => node.depth)).toStrictEqual([2, 2, 2, 3, 3, 4, 3, 3, 2, 2]);
	});

	test('are not made of native code of another release, which is no error of the source', () => {
		const parser = parserOf(() => ({ numbers: new Uint32Array([0, 6, 0, 1, 0, 0]), text: '' }));
		expect(() => parser.parse('a')).toThrow(
			new NativeCodeError(
				'The native code gave a node of the kind 6: it is of another release than @markuplint/jsx-parser',
			),
		);
	});
});

describe('the parser', () => {
	test('gives the syntax error of the native code at its place', () => {
		const parser = parserOf(() => ({ message: 'a', offset: 4 }));
		expect(() => parser.parse('b\r\nc<')).toThrow(
			expect.objectContaining({ name: 'ParserError', message: 'a', line: 2, col: 2 }),
		);
	});

	test('says what an element is, and asks for a fragment with an empty name', () => {
		const names: string[] = [];
		const types: number[] = [];
		const parser = parserOf((_, elementTypeOf) => {
			types.push(...['', 'a', 'b-c', 'D', 'e'].map(name => elementTypeOf(name)));
			return { numbers: new Uint32Array([0]), text: '' };
		});
		parser.parse('', {
			authoredElementName: (name: string) => {
				names.push(name);
				return name === 'e';
			},
		});
		expect(types).toStrictEqual([0, 0, 1, 0, 2]);
		expect(names).toStrictEqual(['', 'a', 'b-c', 'D', 'e']);
	});

	test('gives what `authoredElementName` throws, though the native code does not', () => {
		const parser = parserOf((_, elementTypeOf) => {
			try {
				elementTypeOf('a');
			} catch {
				throw new Error('what the native code says');
			}
			return { numbers: new Uint32Array([0]), text: '' };
		});
		const authoredElementName = () => {
			throw 'b';
		};
		expect(() => parser.parse('', { authoredElementName })).toThrow(expect.objectContaining({ message: 'b' }));
	});

	test('resolves SVG-only root elements and follows foreignObject-only integration points', () => {
		const startTag = (
			start: number,
			end: number,
			parent: number,
			depth: number,
			nameStart: number,
			nameEnd: number,
			isFragment = 0,
			namespace = 0,
		) => [0, start, end, parent, depth, nameStart, nameEnd, 0, namespace, isFragment, 0, 0, 0];

		const run = (source: string, text: string, rows: readonly (readonly number[])[]) =>
			parserOf(() => ({ numbers: new Uint32Array([0, ...rows.flat()]), text }))
				.parse(source)
				.nodeList.filter(node => node.type === 'starttag')
				.map(node => [node.nodeName, node.namespace.split('/').at(-1)]);

		// <><g><foreignObject><div /></foreignObject><desc><p /></desc></g></>
		expect(
			run('<><g><foreignObject><div /></foreignObject><desc><p /></desc></g></>', 'gforeignObjectdivdescp', [
				startTag(0, 2, 0, 0, 0, 0, 1),
				startTag(2, 5, 1, 1, 0, 1),
				startTag(5, 20, 2, 2, 1, 14),
				startTag(20, 27, 3, 3, 14, 17),
				startTag(43, 49, 2, 2, 17, 21),
				startTag(49, 54, 5, 3, 21, 22),
			]),
		).toStrictEqual([
			['#jsx-fragment', 'svg'],
			['g', 'svg'],
			['foreignObject', 'svg'],
			['div', 'xhtml'],
			['desc', 'svg'],
			['p', 'svg'],
		]);

		// <g /><div /> stays HTML
		expect(run('<g /><div />', 'gdiv', [startTag(0, 5, 0, 0, 0, 1), startTag(5, 12, 0, 0, 1, 4)])).toStrictEqual([
			['g', 'xhtml'],
			['div', 'xhtml'],
		]);

		// <a /> stays HTML
		expect(run('<a />', 'a', [startTag(0, 5, 0, 0, 0, 1)])).toStrictEqual([['a', 'xhtml']]);

		// <svg><b /></svg> with separate root <b> prop stays HTML on root <b> and SVG on <svg>
		expect(
			run('<svg /><b />', 'svgb', [startTag(0, 7, 0, 0, 0, 3, 0, 1), startTag(7, 12, 0, 0, 3, 4)]),
		).toStrictEqual([
			['svg', 'svg'],
			['b', 'xhtml'],
		]);
	});
});
