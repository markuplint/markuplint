import type { ParseOptions } from '@markuplint/parser-utils';

import { NativeCodeError } from '@markuplint/js-native';
import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, expect, test } from 'vitest';

import { MAX_LEVELS } from './nodes.js';
import { JSXParser, parser } from './parser.js';

const parse = (source: string, options?: ParseOptions) => parser.parse(source, options);

describe('the options of `parse`', () => {
	const SOURCE = '<a /* b\r\nc */ d="e">f{g}</a>';

	test('the place of the source in another one moves the positions', () => {
		const maps = (options?: ParseOptions) => nodeListToDebugMaps(parse(SOURCE, options).nodeList, true);
		expect(maps()).toMatchInlineSnapshot(`
			[
			  "[1:1]>[2:12](0,20)a: <a␣␣␣␣␣␣⏎␣␣␣␣␣d="e">",
			  "[2:6]>[2:11](14,19)d: d="e"",
			  "  [1:3]>[2:6](2,14)bN: ␣␣␣␣␣␣⏎␣␣␣␣␣",
			  "  [2:6]>[2:7](14,15)name: d",
			  "  [2:7]>[2:7](15,15)bE: ",
			  "  [2:7]>[2:8](15,16)equal: =",
			  "  [2:8]>[2:8](16,16)aE: ",
			  "  [2:8]>[2:9](16,17)sQ: "",
			  "  [2:9]>[2:10](17,18)value: e",
			  "  [2:10]>[2:11](18,19)eQ: "",
			  "  isDirective: false",
			  "  isDynamicValue: false",
			  "[1:4]>[2:5](3,13)#comment: /*␣b␣⏎c␣*/",
			  "[2:12]>[2:13](20,21)#text: f",
			  "[2:13]>[2:16](21,24)#ps:JSXExpressionContainer: {g}",
			  "[2:16]>[2:20](24,28)a: </a>",
			]
		`);
		expect(maps({ offsetOffset: 5, offsetLine: 3, offsetColumn: 4 })).toMatchInlineSnapshot(`
			[
			  "[3:4]>[4:12](5,25)a: <a␣␣␣␣␣␣⏎␣␣␣␣␣d="e">",
			  "[4:6]>[4:11](19,24)d: d="e"",
			  "  [3:6]>[4:6](7,19)bN: ␣␣␣␣␣␣⏎␣␣␣␣␣",
			  "  [4:6]>[4:7](19,20)name: d",
			  "  [4:7]>[4:7](20,20)bE: ",
			  "  [4:7]>[4:8](20,21)equal: =",
			  "  [4:8]>[4:8](21,21)aE: ",
			  "  [4:8]>[4:9](21,22)sQ: "",
			  "  [4:9]>[4:10](22,23)value: e",
			  "  [4:10]>[4:11](23,24)eQ: "",
			  "  isDirective: false",
			  "  isDynamicValue: false",
			  "[3:7]>[4:5](8,18)#comment: /*␣b␣⏎c␣*/",
			  "[4:12]>[4:13](25,26)#text: f",
			  "[4:13]>[4:16](26,29)#ps:JSXExpressionContainer: {g}",
			  "[4:16]>[4:20](29,33)a: </a>",
			]
		`);
	});

	test('the depth is that of the first nodes', () => {
		expect(parse(SOURCE, { depth: 2 }).nodeList.map(node => node.depth)).toStrictEqual([2, 2, 3, 3, 2]);
	});

	test('the front matter is left out', () => {
		const source = '---\nf: g\n---\n<a\n b/>';
		expect(nodeListToDebugMaps(parse(source, { ignoreFrontMatter: true }).nodeList)).toMatchInlineSnapshot(`
			[
			  "[1:1]>[4:1](0,13)#ps:front-matter: ---⏎f:␣g⏎---⏎",
			  "[4:1]>[5:5](13,20)a: <a⏎␣b/>",
			]
		`);
	});

	test('`authoredElementName` says which elements are components, by names or by a function', () => {
		const typesOf = (options: ParseOptions) =>
			parse('<a><Ab.c/><d-e/><f/></a>', options).nodeList.flatMap(node =>
				node.type === 'starttag' ? [`${node.nodeName}: ${node.elementType}`] : [],
			);
		expect(typesOf({ authoredElementName: ['a', /^d/] })).toMatchInlineSnapshot(`
			[
			  "a: authored",
			  "Ab.c: html",
			  "d-e: authored",
			  "f: html",
			]
		`);
		expect(typesOf({ authoredElementName: (name: string) => /^[^a-z]/.test(name) })).toMatchInlineSnapshot(`
			[
			  "a: html",
			  "Ab.c: authored",
			  "d-e: web-component",
			  "f: html",
			]
		`);
	});

	test('`authoredElementName` is asked for each name, and with nothing for a fragment', () => {
		const names = new Set<string>();
		parse('<><a/><B.c/><d-e/><></></>', {
			authoredElementName: (name: string) => {
				names.add(name);
				return false;
			},
		});
		expect([...names]).toMatchInlineSnapshot(`
			[
			  "",
			  "a",
			  "B.c",
			  "d-e",
			]
		`);
	});

	test.each([
		['a string', 'a', { line: 0, col: 0 }],
		['an error of a place', { message: 'b', line: 3, col: 4 }, { line: 3, col: 4 }],
		['an error', new RangeError('c'), { line: 0, col: 0 }],
		['nothing', null, { line: 0, col: 0 }],
	])('what `authoredElementName` throws is the error of the document: %s', (_, thrown, at) => {
		const read = () =>
			parse('<a/>', {
				authoredElementName: () => {
					throw thrown;
				},
			});
		expect(read).toThrow(expect.objectContaining({ name: 'ParserError', ...at }));
		expect(read).toThrow(thrown instanceof Object ? thrown.message : String(thrown));
	});
});

describe('code that is nested too deeply is an error of the source', () => {
	const elements = (count: number) => '<a>'.repeat(count) + '</a>'.repeat(count);
	const tooDeep = (at: { readonly line: number; readonly col: number }) =>
		expect.objectContaining({
			name: 'ParserError',
			message: `The code is nested too deeply: markuplint reads ${MAX_LEVELS} levels`,
			...at,
		});

	test('at the place of the first node that is', () => {
		// The depth of the outermost is 0
		expect(parse(elements(MAX_LEVELS)).nodeList[MAX_LEVELS - 1]?.depth).toBe(MAX_LEVELS - 1);
		expect(() => parse(`\n${elements(MAX_LEVELS + 1)}`)).toThrow(tooDeep({ line: 2, col: MAX_LEVELS * 3 + 1 }));
	});

	test('with the expressions around it, and the depth that the first nodes are given', () => {
		const pairs = MAX_LEVELS / 2;
		const source = '<a>{'.repeat(pairs) + 'b' + '}</a>'.repeat(pairs);
		expect(parse(source).nodeList[MAX_LEVELS - 1]?.depth).toBe(MAX_LEVELS - 1);
		expect(() => parse(source, { depth: 1 })).toThrow(tooDeep({ line: 1, col: pairs * 4 }));
	});

	test('but not for what is no node', () => {
		const levels = MAX_LEVELS * 2;
		expect(parse(`${'('.repeat(levels)}<a/>${')'.repeat(levels)}`).nodeList).toHaveLength(1);
	});
});

test.each(['afterTraverse', 'flattenNodes', 'afterFlattenNodes'] as const)(
	'`%s` does not go through the nodes again',
	hook => {
		const { nodeList } = parse('<a><b/></a>');
		expect(parser[hook](nodeList)).toBe(nodeList);
	},
);

test('a fault of the installation is no error of the source', () => {
	const error = new NativeCodeError('a');
	const broken = new JSXParser(() => {
		throw error;
	});
	expect(() => broken.parse('<a/>')).toThrow(error);
});
