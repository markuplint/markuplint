import { describe, expect, test, vi } from 'vitest';

import { memoizeAnswer } from './answer-memo.js';

/**
 * An element of a graph whose answers are computed from those of other elements.
 */
function createNode(name: string) {
	return { name, cache: new Map<string, string>() };
}

type Node = ReturnType<typeof createNode>;

/**
 * Asks for the answer of a node: its name with the answers of the nodes it reads, `?` for a provisional one.
 */
function createAsk(edges: Readonly<Record<string, readonly Node[]>>) {
	const computed = vi.fn();
	const ask = (node: Node): string =>
		memoizeAnswer(
			node.cache,
			node,
			'q',
			() => {
				computed(node.name);
				return `${node.name}(${(edges[node.name] ?? []).map(ask).join(',')})`;
			},
			() => '?',
		);
	return { ask, computed };
}

describe('memoizeAnswer', () => {
	test('computes an answer once', () => {
		const a = createNode('a');
		const b = createNode('b');
		const { ask, computed } = createAsk({ a: [b, b] });
		expect(ask(a)).toBe('a(b(),b())');
		expect(ask(a)).toBe('a(b(),b())');
		expect(computed.mock.calls).toStrictEqual([['a'], ['b']]);
	});

	test.each([undefined, null, '', 0, false])('keeps the answer %j', answer => {
		const compute = vi.fn(() => answer);
		const cache = new Map<string, typeof answer>();
		const subject = {};
		expect(memoizeAnswer(cache, subject, 'q', compute)).toBe(answer);
		expect(memoizeAnswer(cache, subject, 'q', compute)).toBe(answer);
		expect(compute).toHaveBeenCalledOnce();
	});

	test('keeps nothing without a cache', () => {
		const compute = vi.fn(() => 'x');
		const subject = {};
		memoizeAnswer(null, subject, 'q', compute);
		memoizeAnswer(null, subject, 'q', compute);
		expect(compute).toHaveBeenCalledTimes(2);
	});

	test('ends for an answer that asks for itself, and keeps it', () => {
		const a = createNode('a');
		const { ask, computed } = createAsk({ a: [a] });
		expect(ask(a)).toBe('a(?)');
		expect(a.cache.get('q')).toBe('a(?)');
		expect(ask(a)).toBe('a(?)');
		expect(computed).toHaveBeenCalledOnce();
	});

	test('does not keep what was computed from a provisional answer of another computation', () => {
		const a = createNode('a');
		const b = createNode('b');
		const { ask } = createAsk({ a: [b], b: [a] });
		expect(ask(a)).toBe('a(b(?))');
		expect(a.cache.get('q')).toBe('a(b(?))');
		expect(b.cache.size).toBe(0);
		expect(ask(b)).toBe('b(a(b(?)))');
		expect(b.cache.get('q')).toBe('b(a(b(?)))');
	});

	test('does not keep it either when it passes through an answer that has no provisional one', () => {
		const a = createNode('a');
		const role = createNode('role');
		const askRole = (): string => memoizeAnswer(role.cache, role, 'role', () => `role(${askName()})`);
		const askName = (): string =>
			memoizeAnswer(
				a.cache,
				a,
				'name',
				() => `name(${askRole()})`,
				() => '?',
			);
		expect(askName()).toBe('name(role(?))');
		expect(role.cache.size).toBe(0);
		expect(askRole()).toBe('role(name(role(?)))');
		expect(role.cache.get('role')).toBe('role(name(role(?)))');
	});

	test('keeps an answer that does not depend on the computation around it', () => {
		const a = createNode('a');
		const b = createNode('b');
		const c = createNode('c');
		const { ask } = createAsk({ a: [a, b], b: [c] });
		expect(ask(a)).toBe('a(?,b(c()))');
		expect(b.cache.get('q')).toBe('b(c())');
		expect(c.cache.get('q')).toBe('c()');
	});

	test('computes a provisional answer once within the computation it depends on', () => {
		// a → n1 ⇒ n2 ⇒ … ⇒ n20 → a, each asking for the next one twice: 2^20 computations if none is kept
		const a = createNode('a');
		const chain = Array.from({ length: 20 }, (_, i) => createNode(`n${i}`));
		const edges: Record<string, Node[]> = { a: [chain[0]!] };
		for (const [i, node] of chain.entries()) {
			const next = chain[i + 1] ?? a;
			edges[node.name] = [next, next];
		}
		const { ask, computed } = createAsk(edges);
		ask(a);
		expect(computed).toHaveBeenCalledTimes(21);
		expect(chain.every(node => node.cache.size === 0)).toBe(true);
	});

	test('drops a provisional answer with the computation it depends on, not with an outer one', () => {
		// b depends on `inner`, which ends while `outer` is still in progress
		const outer = createNode('outer');
		const inner = createNode('inner');
		const b = createNode('b');
		const { ask, computed } = createAsk({ outer: [inner, b], inner: [b], b: [inner] });
		expect(ask(outer)).toBe('outer(inner(b(?)),b(inner(b(?))))');
		expect(b.cache.get('q')).toBe('b(inner(b(?)))');
		expect(computed.mock.calls.flat()).toStrictEqual(['outer', 'inner', 'b', 'b']);
	});

	test('is not left in progress by an error', () => {
		const a = createNode('a');
		let fails = true;
		const ask = (): string =>
			memoizeAnswer(
				a.cache,
				a,
				'q',
				() => {
					if (fails) {
						throw new Error('failed');
					}
					return 'answer';
				},
				() => '?',
			);
		expect(ask).toThrow('failed');
		fails = false;
		expect(ask()).toBe('answer');
		expect(a.cache.get('q')).toBe('answer');
	});

	test('is not left in progress by a stack overflow', () => {
		const deep = (depth: number): string =>
			memoizeAnswer(
				null,
				{ depth },
				'q',
				() => deep(depth + 1),
				() => '?',
			);
		expect(() => deep(0)).toThrow(RangeError);
		const a = createNode('a');
		const { ask } = createAsk({ a: [a] });
		expect(ask(a)).toBe('a(?)');
		expect(a.cache.get('q')).toBe('a(?)');
	});
});
