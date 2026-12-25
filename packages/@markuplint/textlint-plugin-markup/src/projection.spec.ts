import type { Layer } from './layer.js';
import type { ProseBlock } from './paragraph-writer.js';
import type { Container } from './structure.js';

import { test as assertTxtAST } from '@textlint/ast-tester';
import { describe, expect, test } from 'vitest';

import { treeOf } from '../test/tree.js';
import { putIn } from './layer.js';
import { project } from './projection.js';

/**
 * ```html
 * <div>ウ<span>エブ</span>。</div>
 * <p>a&amp;b{c}</p>
 * ```
 */
const { text, ast, map } = project([
	{
		chunks: [
			{ start: 5, raw: 'ウ', text: 'ウ' },
			{ start: 12, raw: 'エブ', text: 'エブ' },
			{ start: 21, raw: '。', text: '。' },
		],
		isPartial: false,
	},
	{ chunks: [{ start: 32, raw: 'a&amp;b', text: 'a&b' }], isPartial: true },
]);

test('the text has the chunks of a block as one, and an empty line between two blocks', () => {
	expect(text).toBe('ウエブ。\n\na&b');
});

test('the AST has a paragraph for each block, with the places of the text', () => {
	const first = {
		raw: 'ウエブ。',
		range: [0, 4],
		loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 4 } },
	};
	const second = {
		raw: 'a&b',
		range: [6, 9],
		loc: { start: { line: 3, column: 0 }, end: { line: 3, column: 3 } },
	};
	expect(ast).toStrictEqual({
		type: 'Document',
		raw: text,
		range: [0, 9],
		loc: { start: { line: 1, column: 0 }, end: { line: 3, column: 3 } },
		children: [
			{ type: 'Paragraph', ...first, children: [{ type: 'Str', value: 'ウエブ。', ...first }] },
			{ type: 'Paragraph', ...second, children: [{ type: 'Str', value: 'a&b', ...second }] },
		],
	});
	assertTxtAST({ ...ast });
});

describe('the map', () => {
	test('gives back the characters that the source has', () => {
		expect(map.originOf([0, 1])).toStrictEqual({ range: [5, 6], blocks: [{ isPartial: false }] });
		expect(map.originOf([1, 3])).toStrictEqual({ range: [12, 14], blocks: [{ isPartial: false }] });
	});

	test('gives the whole of a chunk that the source writes with other characters', () => {
		expect(map.originOf([7, 8])).toStrictEqual({ range: [32, 39], blocks: [{ isPartial: true }] });
	});

	test('gives nothing for what is between two blocks', () => {
		expect(map.originOf([5, 6])).toBeNull();
	});
});

test('a text that the source does not have is in the text, and in the map as one of the block', () => {
	const quoted = project([
		{ chunks: [{ text: '「' }, { start: 6, raw: 'はい', text: 'はい' }, { text: '」' }], isPartial: false },
	]);
	expect(quoted.text).toBe('「はい」');
	expect(quoted.map.originOf([0, 4])).toStrictEqual({ range: [6, 8], blocks: [{ isPartial: false }] });
	expect(quoted.map.originOf([0, 1])).toBeNull();
});

describe('what the map has of a block', () => {
	const chunks = [{ start: 0, raw: 'a', text: 'a' }];

	test('the words of a label are partial, as a rule for a sentence cannot judge them', () => {
		const label = project([{ chunks, isPartial: false, isLabel: true }]);
		expect(label.map.originOf([0, 1])?.blocks).toStrictEqual([{ isPartial: true }]);
	});

	test('the fragment is that of the block', () => {
		const fragments = project([
			{ chunks, isPartial: false, fragment: 1 },
			{ chunks, isPartial: false },
		]);
		expect(fragments.map.originOf([0, 4])?.blocks).toStrictEqual([
			{ isPartial: false, fragment: 1 },
			{ isPartial: false },
		]);
	});
});

test('a byte order mark is not at the start of the text, as textlint would leave it out and count without it', () => {
	const { text, ast, map } = project([
		{ chunks: [{ start: 6, raw: '\uFEFF一', text: '\uFEFF一' }], isPartial: false },
	]);
	expect(text).toBe('\n\n\uFEFF一');
	expect(ast.children[0]).toMatchObject({ type: 'Paragraph', raw: '\uFEFF一', range: [2, 4] });
	assertTxtAST({ ...ast });
	expect(map.originOf([3, 4])?.range).toStrictEqual([7, 8]);
	expect(map.originOf([0, 1])?.range).toStrictEqual([6, 7]);
});

test('two blocks alike are two', () => {
	const chunks = [{ start: 0, raw: 'a', text: 'a' }];
	const same = project([
		{ chunks, isPartial: false },
		{ chunks, isPartial: false },
	]);
	expect(same.map.originOf([0, 4])?.blocks).toHaveLength(2);
});

test('no block gives an empty document', () => {
	const place = { raw: '', range: [0, 0], loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } } };
	const empty = project([]);
	expect(empty.text).toBe('');
	expect(empty.ast).toStrictEqual({ type: 'Document', ...place, children: [] });
});

describe('the comments', () => {
	const block = (start: number, text: string, container?: Layer<Container>): ProseBlock => ({
		chunks: [{ start, raw: text, text }],
		isPartial: false,
		...(container ? { container } : {}),
	});
	const list = putIn<Container>({ type: 'list', isOrdered: false }, null);
	const items = [putIn<Container>({ type: 'item' }, list), putIn<Container>({ type: 'item' }, list)] as const;

	/** The nodes of the document, with the comments given by their offsets in the source: `10` is the comment `10`. */
	const nodesWith = (blocks: readonly ProseBlock[], ...offsets: readonly number[]) => {
		const { text, ast } = project(
			blocks,
			offsets.map(start => ({ start, value: `${start}` })),
		);
		assertTxtAST({ ...ast });
		expect(ast.raw).toBe(text);
		return ast.children.map(child => treeOf(child));
	};

	test('are between the blocks, where they are in the source, as they are in Markdown', () => {
		const { text, ast, map } = project(
			[block(10, '一'), block(30, '二')],
			[
				{ start: 0, value: ' a ' },
				{ start: 20, value: '\nb\n' },
				{ start: 25, value: '' },
				{ start: 40, value: 'c' },
			],
		);
		expect(text).toBe('\n\n<!-- a -->\n\n一\n\n<!--\nb\n-->\n\n<!---->\n\n二\n\n<!--c-->\n\n');
		expect(ast.children.map(child => treeOf(child))).toStrictEqual([
			['Html', '<!-- a -->'],
			['Paragraph', '一'],
			['Html', '<!--\nb\n-->'],
			['Html', '<!---->'],
			['Paragraph', '二'],
			['Html', '<!--c-->'],
		]);
		expect(ast.children[2]).toStrictEqual({
			type: 'Html',
			value: '<!--\nb\n-->',
			raw: '<!--\nb\n-->',
			range: [17, 27],
			loc: { start: { line: 7, column: 0 }, end: { line: 9, column: 3 } },
		});
		assertTxtAST({ ...ast });
		expect(map.betweenComments([2, 17])).toStrictEqual([0, 20]);
		expect(map.betweenComments([17, text.length])).toStrictEqual([20, Number.POSITIVE_INFINITY]);
	});

	test('one in a block is after it', () => {
		expect(nodesWith([block(10, '一二三'), block(30, '四')], 11)).toStrictEqual([
			['Paragraph', '一二三'],
			['Html', '<!--11-->'],
			['Paragraph', '四'],
		]);
		expect(nodesWith([block(10, '一二三')], 11)).toStrictEqual([
			['Paragraph', '一二三'],
			['Html', '<!--11-->'],
		]);
	});

	test('one in a list is after it, as it would divide the list', () => {
		const blocks = [block(10, '一', items[0]), block(20, '二', items[1]), block(30, '三')];
		expect(nodesWith(blocks, 0, 15, 25)).toStrictEqual([
			['Html', '<!--0-->'],
			['List', { ordered: false }, ['ListItem', ['Paragraph', '一']], ['ListItem', ['Paragraph', '二']]],
			['Html', '<!--15-->'],
			['Html', '<!--25-->'],
			['Paragraph', '三'],
		]);
	});

	test('one in a list in another one is after the outermost', () => {
		const inner = putIn<Container>(
			{ type: 'item' },
			putIn<Container>({ type: 'list', isOrdered: false }, items[0]),
		);
		const blocks = [block(10, '一', items[0]), block(20, '二', inner), block(30, '三', items[1])];
		expect(nodesWith(blocks, 25)).toStrictEqual([
			[
				'List',
				{ ordered: false },
				['ListItem', ['Paragraph', '一'], ['List', { ordered: false }, ['ListItem', ['Paragraph', '二']]]],
				['ListItem', ['Paragraph', '三']],
			],
			['Html', '<!--25-->'],
		]);
	});

	test('their order is that of the source, when that of the blocks is another one', () => {
		// HTML moves a text out of a table that is written after the first cell
		expect(nodesWith([block(30, '二'), block(10, '一')], 0, 20, 40)).toStrictEqual([
			['Html', '<!--0-->'],
			['Html', '<!--20-->'],
			['Paragraph', '二'],
			['Paragraph', '一'],
			['Html', '<!--40-->'],
		]);
	});

	test('a text that the source does not have, at the start of a block, is not before a comment', () => {
		const chunks = [{ text: '「' }, { start: 20, raw: '一', text: '一' }];
		expect(nodesWith([{ chunks, isPartial: false }], 10)).toStrictEqual([
			['Html', '<!--10-->'],
			['Paragraph', '「一'],
		]);
	});

	test('a text without a block has none', () => {
		const { text, ast } = project([], [{ start: 0, value: 'a' }]);
		expect(text).toBe('');
		expect(ast.children).toStrictEqual([]);
	});
});
