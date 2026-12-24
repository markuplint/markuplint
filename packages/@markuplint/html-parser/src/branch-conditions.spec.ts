import type { Facts } from './branch-conditions.js';
import type { MLASTFlatBranch, MLASTFlatStatement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { BranchConditions } from './branch-conditions.js';

type Branch = readonly [type: MLASTFlatBranch['type'], expression: string];

/** A statement whose branches are ten characters each, one after the other */
function statement(startOffset: number, ...branches: readonly Branch[]): MLASTFlatStatement {
	return {
		branches: branches.map(([type, expression], index) => ({
			type,
			expression,
			startOffset: startOffset + index * 10,
			endOffset: startOffset + index * 10 + 9,
		})),
	};
}

/** What holds in each branch of a statement, and where none of them is rendered if it has no `else` */
function factsOf(...branches: readonly Branch[]) {
	const read = statement(0, ...branches);
	const conditions = new BranchConditions([read]);
	const count = branches.length + (conditions.hasElse(read.branches) ? 0 : 1);
	return Array.from({ length: count }, (_, index) =>
		Object.fromEntries(conditions.add(new Map(), read.branches, index)),
	);
}

describe('what holds where a branch is rendered', () => {
	test('`if`', () => {
		expect(factsOf(['if', 'a'])).toStrictEqual([{ a: true }, { a: false }]);
		expect(factsOf(['if', 'a'], ['if:else', ''])).toStrictEqual([{ a: true }, { a: false }]);
		expect(factsOf(['if', 'a'], ['if:elseif', 'b'], ['if:else', ''])).toStrictEqual([
			{ a: true },
			{ a: false, b: true },
			{ a: false, b: false },
		]);
		expect(factsOf(['if', 'a'], ['if:elseif', 'b'])).toStrictEqual([
			{ a: true },
			{ a: false, b: true },
			{ a: false, b: false },
		]);
	});

	test('a loop, which has what it has for nothing before or after it', () => {
		expect(factsOf(['each', 'a'])).toStrictEqual([{ a: true }, { a: false }]);
		expect(factsOf(['each', 'a'], ['each:empty', ''])).toStrictEqual([{ a: true }, { a: false }]);
		expect(factsOf(['each:empty', ''], ['each', 'a'])).toStrictEqual([{ a: false }, { a: true }]);
	});

	test('`switch`', () => {
		const read = statement(0, ['switch:case', '1'], ['switch:case', '2'], ['switch:default', '']);
		const conditions = new BranchConditions([read]);
		const facts = [0, 1, 2].map(index => [...conditions.add(new Map(), read.branches, index)]);
		expect(facts.map(([fact]) => fact![1])).toStrictEqual([0, 1, 2]);
		expect(new Set(facts.map(([fact]) => fact![0])).size).toBe(1);
	});
});

describe('the negations of a condition', () => {
	test.each([
		['a', { a: true }],
		['!a', { a: false }],
		['! a', { a: false }],
		['!!a', { a: true }],
		['!(a)', { a: false }],
		['(a)', { a: true }],
		['(!a)', { a: false }],
		['!(!a)', { a: true }],
		['not a', { a: false }],
		['not(a)', { a: false }],
		['^a', { a: false }],
		['!(a && b)', { 'a && b': false }],
		['!a.b(c)[d]', { 'a.b(c)[d]': false }],
		['!a?.b', { 'a?.b': false }],
		['!a?', { 'a?': false }],
		['not a.b?(c)', { 'a.b?(c)': false }],
		['!a.b!', { 'a.b!': false }],
		['!$a->b', { '$a->b': false }],
		['!A::b()', { 'A::b()': false }],
	])('%s', (expression, facts) => {
		expect(factsOf(['if', expression])[0]).toStrictEqual(facts);
	});

	test.each(['!a && b', '!(a) && (b)', '(a) || (b)', '!a.b == c', '!a?(b):c', '!= a', 'nota', 'not_a', '!(a'])(
		'not of the whole of it, or none: %s',
		expression => {
			expect(factsOf(['if', expression])[0]).toStrictEqual({ [expression]: true });
		},
	);
});

describe('two statements', () => {
	const first = statement(0, ['if', 'a'], ['if:elseif', 'b'], ['if:else', '']);
	const second = statement(100, ['if', '!a']);
	const third = statement(200, ['if', 'c']);
	const conditions = new BranchConditions([first, second, third]);

	test('a branch that depends on a condition of another one', () => {
		expect([0, 1, 2].map(index => conditions.isRepeated(first.branches, index))).toStrictEqual([true, true, true]);
		expect([0, 1].map(index => conditions.isRepeated(second.branches, index))).toStrictEqual([true, true]);
		expect([0, 1].map(index => conditions.isRepeated(third.branches, index))).toStrictEqual([false, false]);
	});

	test('what is known without the conditions of one', () => {
		const known = new Map([
			['a', true],
			['b', false],
			['c', true],
		]);
		expect([...conditions.remove(known, first.branches)]).toStrictEqual([['c', true]]);
		expect([...conditions.remove(known, third.branches)]).toStrictEqual([
			['a', true],
			['b', false],
		]);
	});

	test('a branch that is not rendered with the others of a page', () => {
		const known = conditions.add(new Map(), first.branches, 0);
		expect([0, 1].map(index => conditions.mayBeRendered(second.branches, index, known))).toStrictEqual([
			false,
			true,
		]);
		expect([0, 1].map(index => conditions.mayBeRendered(third.branches, index, known))).toStrictEqual([true, true]);
	});
});

describe('the pages that the source tells', () => {
	const outer = statement(0, ['if', 'a'], ['if:else', '']);
	const inner = statement(12, ['if', 'b']);
	const inFirst = [statement(1, ['if', 'f']), statement(3, ['if', 'g'])].map(({ branches: [branch] }, index) => ({
		branches: [{ ...branch!, endOffset: branch!.startOffset + 1 - index }],
	}));
	const later = statement(100, ['if', 'c'], ['if:elseif', 'd']);
	const conditions = new BranchConditions([outer, inner, later, ...inFirst]);

	test.each<readonly [Record<string, boolean>, boolean]>([
		[{}, true],
		[{ a: true }, true],
		[{ x: true }, true],
		[{ a: false, b: true }, true],
		[{ a: false, b: false }, true],
		// The statement on `b` is in the other branch
		[{ a: true, b: true }, false],
		[{ c: false, d: true }, true],
		[{ c: true, d: true }, false],
		// Two statements in a branch, one after the other
		[{ a: true, f: true }, true],
		[{ a: true, g: true }, true],
		[{ f: true, g: true }, false],
		// The two may depend on each other
		[{ a: true, c: true }, false],
		[{ b: true, c: true }, false],
	])('%j: %s', (facts, isTold) => {
		expect(conditions.canHold(new Map(Object.entries(facts)))).toBe(isTold);
	});
});

describe('pages that need not be told apart', () => {
	const choice = statement(100, ['switch:case', '1'], ['switch:case', '2'], ['switch:default', '']);
	const conditions = new BranchConditions([statement(0, ['if', 'a']), statement(50, ['if', 'b']), choice]);
	const merge = (...pages: readonly Record<string, boolean>[]) =>
		conditions
			.merge(pages.map(page => new Map(Object.entries(page))))
			.map(({ known, indexes }) => [Object.fromEntries(known), indexes]);

	test('a condition that is met in one and not in the other', () => {
		expect(merge({ a: true, b: true }, { a: true, b: false })).toStrictEqual([[{ a: true }, [0, 1]]]);
		expect(
			merge({ a: true, b: true }, { a: true, b: false }, { a: false, b: true }, { a: false, b: false }),
		).toStrictEqual([[{}, [0, 2, 1, 3]]]);
		expect(merge({ a: true, b: true }, { a: false, b: false })).toStrictEqual([
			[{ a: true, b: true }, [0]],
			[{ a: false, b: false }, [1]],
		]);
	});

	test('one that is not known for a page', () => {
		expect(merge({ a: true, b: true }, { a: true })).toStrictEqual([[{ a: true }, [0, 1]]]);
	});

	test('the same page twice', () => {
		expect(merge({ a: true }, { a: true })).toStrictEqual([[{ a: true }, [0, 1]]]);
	});

	test('a `switch` has as many values as branches', () => {
		const pages: readonly Facts[] = [0, 1, 2].map(index => conditions.add(new Map(), choice.branches, index));
		expect(conditions.merge(pages)).toStrictEqual([{ known: new Map(), indexes: [0, 1, 2] }]);
		expect(conditions.merge([pages[0]!, new Map()])).toStrictEqual([{ known: new Map(), indexes: [0, 1] }]);
		expect(conditions.merge(pages.slice(0, 2))).toStrictEqual([
			{ known: pages[0], indexes: [0] },
			{ known: pages[1], indexes: [1] },
		]);
	});
});
