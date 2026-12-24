import { test as assertTxtAST } from '@textlint/ast-tester';
import { describe, expect, test } from 'vitest';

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
