import { describe, expect, test, vi } from 'vitest';

import { answerForAnyName, hasNameOrAssumed, getAnswers, keepIfSettled, memoizeAnswer } from './answer-memo.js';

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

	test('keeps an answer without a cache until the outermost question is answered', () => {
		// n1 ⇒ n2 ⇒ … ⇒ n20, each asking for the next one twice: 2^20 computations if none is kept
		const computed = vi.fn();
		const ask = (i: number): string =>
			memoizeAnswer(null, chain[i]!, 'q', () => {
				computed();
				return i + 1 < chain.length ? `${ask(i + 1)}${ask(i + 1)}`.slice(0, 2) : 'x';
			});
		const chain = Array.from({ length: 20 }, () => ({}));
		expect(ask(0)).toBe('xx');
		expect(computed).toHaveBeenCalledTimes(20);
		expect(ask(0)).toBe('xx');
		expect(computed).toHaveBeenCalledTimes(40);
	});

	test('takes the question that has a cache for another one than that without it', () => {
		const a = createNode('a');
		const b = createNode('b');
		const { ask } = createAsk({ a: [b], b: [a] });
		const askNow = (node: Node, read: () => string): string =>
			memoizeAnswer(
				null,
				node,
				'q',
				() => `now ${node.name}(${read()})`,
				() => '? now',
			);
		expect(askNow(a, () => ask(a))).toBe('now a(a(b(?)))');
		// What was computed for `b` from the provisional answer of `a` is not the answer that is kept
		expect(askNow(a, () => `${askNow(b, () => askNow(a, () => ''))},${ask(b)}`)).toBe(
			'now a(now b(? now),b(a(b(?))))',
		);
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

	test('does not keep what was computed from such an answer either', () => {
		const [a, b, c] = [createNode('a'), createNode('b'), createNode('c')];
		const { ask } = createAsk({ a: [b], b: [c], c: [a] });
		expect(ask(a)).toBe('a(b(c(?)))');
		expect([b, c].map(node => node.cache.size)).toStrictEqual([0, 0]);
		expect(ask(b)).toBe('b(c(a(b(c(?)))))');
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

	test('drops a provisional answer that depends on two computations with the inner one', () => {
		const [outer, inner, b] = [createNode('outer'), createNode('inner'), createNode('b')];
		const { ask } = createAsk({ outer: [inner, b], inner: [b], b: [inner, outer] });
		expect(ask(outer)).toBe('outer(inner(b(?,?)),b(inner(b(?,?)),?))');
		expect([inner, b].map(node => node.cache.size)).toStrictEqual([0, 0]);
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

describe('answerForAnyName', () => {
	/** Elements of which each has a name or not, and the questions for them that were not answered by an assumption */
	function createNamed(names: Readonly<Record<string, boolean>>) {
		const elements = Object.fromEntries(Object.keys(names).map(key => [key, {}]));
		const read = vi.fn((key: string) => names[key]!);
		const isNamed = (key: string) => hasNameOrAssumed(elements[key]!, '1.3', () => read(key));
		return { isNamed, read };
	}

	test.each([true, false])('an answer that is the same for any name reads none (named: %j)', named => {
		const { isNamed, read } = createNamed({ a: named });
		expect(answerForAnyName(() => (isNamed('a') ? 'region' : 'none').length > 10)).toBe(false);
		expect(read).not.toHaveBeenCalled();
	});

	test.each([true, false])('an answer that depends on the name reads it (named: %j)', named => {
		const { isNamed, read } = createNamed({ a: named });
		expect(answerForAnyName(() => isNamed('a'))).toBe(named);
		expect(read.mock.calls).toStrictEqual([['a']]);
	});

	test.each([
		[true, true],
		[true, false],
		[false, true],
		[false, false],
	])('tells an answer that depends on two names together (%j, %j)', (a, b) => {
		const { isNamed } = createNamed({ a, b });
		// The same when both have a name and when neither has
		expect(answerForAnyName(() => isNamed('a') === isNamed('b'))).toBe(a === b);
		// Another one for one combination only
		expect(answerForAnyName(() => isNamed('a') && !isNamed('b'))).toBe(a && !b);
		expect(answerForAnyName(() => !isNamed('a') && isNamed('b'))).toBe(!a && b);
		expect(answerForAnyName(() => !isNamed('a') && !isNamed('b'))).toBe(!a && !b);
	});

	test('takes a name that is asked for twice to be the same', () => {
		const { isNamed, read } = createNamed({ a: true });
		expect(answerForAnyName(() => isNamed('a') === isNamed('a'))).toBe(true);
		expect(read).not.toHaveBeenCalled();
	});

	test('takes the names in two versions of ARIA for two', () => {
		const el = {};
		const ask = () => hasNameOrAssumed(el, '1.2', () => true) === hasNameOrAssumed(el, '1.3', () => false);
		expect(answerForAnyName(ask)).toBe(false);
	});

	test('an answer that reads the names one after another until there is one reads none (elements in each other)', () => {
		const keys = Array.from({ length: 40 }, (_, i) => `e${i}`);
		const { isNamed, read } = createNamed(Object.fromEntries(keys.map(key => [key, false])));
		expect(answerForAnyName(() => keys.findIndex(isNamed) >= -1)).toBe(true);
		expect(read).not.toHaveBeenCalled();
	});

	test('does not try the combinations of many names', () => {
		const keys = Array.from({ length: 30 }, (_, i) => `e${i}`);
		const { isNamed } = createNamed(Object.fromEntries(keys.map(key => [key, true])));
		const ask = vi.fn(() => keys.filter(isNamed).length >= 0);
		expect(answerForAnyName(ask)).toBe(true);
		expect(ask.mock.calls.length).toBeLessThan(100);
	});

	test('does not keep what was computed on an assumption', () => {
		const { isNamed } = createNamed({ a: false });
		const role = createNode('role');
		const askRole = () => memoizeAnswer(role.cache, role, 'role', () => (isNamed('a') ? 'region' : 'none'));
		expect(answerForAnyName(() => askRole() === 'button')).toBe(false);
		expect(role.cache.size).toBe(0);
		expect(askRole()).toBe('none');
		expect(role.cache.get('role')).toBe('none');
	});

	test('keeps what was computed without a name', () => {
		const { isNamed } = createNamed({ a: false });
		const role = createNode('role');
		const compute = vi.fn(() => 'button');
		const askRole = () => memoizeAnswer(role.cache, role, 'role', compute);
		expect(answerForAnyName(() => (isNamed('a') ? askRole() : askRole()) === 'button')).toBe(true);
		expect(role.cache.get('role')).toBe('button');
		expect(compute).toHaveBeenCalledOnce();
	});

	test('keeps nothing that has no cache after the question', () => {
		const compute = vi.fn(() => 'button');
		const subject = {};
		const ask = () => answerForAnyName(() => memoizeAnswer(null, subject, 'role', compute));
		expect([ask(), ask()]).toStrictEqual(['button', 'button']);
		expect(compute).toHaveBeenCalledTimes(2);
	});

	test('an answer around it is kept when no name was read', () => {
		const { isNamed } = createNamed({ a: false });
		const a = createNode('a');
		memoizeAnswer(a.cache, a, 'q', () => `${answerForAnyName(() => isNamed('a') === undefined)}`);
		expect(a.cache.get('q')).toBe('false');
	});

	test('an answer around it is not kept when it depends on a provisional one of another computation', () => {
		const a = createNode('a');
		const b = createNode('b');
		const askA = (): string =>
			memoizeAnswer(
				a.cache,
				a,
				'q',
				() => memoizeAnswer(b.cache, b, 'q', () => answerForAnyName(askA)),
				() => '?',
			);
		expect(askA()).toBe('?');
		expect(b.cache.size).toBe(0);
	});

	test('an assumption does not outlive an error', () => {
		const { isNamed } = createNamed({ a: false });
		expect(() =>
			answerForAnyName(() => {
				isNamed('a');
				throw new Error('failed');
			}),
		).toThrow('failed');
		expect(isNamed('a')).toBe(false);
	});
});

describe('an element that is not settled', () => {
	const settled = { isSettled: true } as unknown as Element;
	const unsettled = { isSettled: false } as unknown as Element;
	const ofDOM = {} as unknown as Element;

	test.each([
		['is settled', settled, ['1', '1']],
		['is of a DOM', ofDOM, ['1', '1']],
		['is not settled', unsettled, ['1', '2']],
	])('what is read of an element that %s', (_, el, expected) => {
		const kept = new WeakMap<object, string>();
		let count = 0;
		const read = () => keepIfSettled(kept, {}, el, () => `${++count}`);
		const key = {};
		const readTwice = () => [1, 2].map(() => keepIfSettled(kept, key, el, () => `${++count}`));
		expect(readTwice()).toStrictEqual(expected);
		expect(read()).toBe(`${Number(expected[1]) + 1}`);
	});

	test('what was kept is not given while it is not settled', () => {
		const kept = new WeakMap<object, string>();
		const key = {};
		expect(keepIfSettled(kept, key, settled, () => 'settled')).toBe('settled');
		expect(keepIfSettled(kept, key, unsettled, () => 'now')).toBe('now');
		expect(keepIfSettled(kept, key, settled, () => 'again')).toBe('settled');
	});

	test('its answers have no cache', () => {
		const kept = new WeakMap<object, Map<string, string>>();
		const key = {};
		const answers = getAnswers(kept, key, settled);
		expect(answers).toBeInstanceOf(Map);
		expect(getAnswers(kept, key, settled)).toBe(answers);
		expect(getAnswers(kept, {}, settled)).not.toBe(answers);
		expect(getAnswers(kept, key, unsettled)).toBeNull();
	});
});
