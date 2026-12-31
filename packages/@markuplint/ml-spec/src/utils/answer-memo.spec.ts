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

	test('drops a provisional answer that depends on two computations with the outer one', () => {
		const [outer, inner, b] = [createNode('outer'), createNode('inner'), createNode('b')];
		const { ask } = createAsk({ outer: [inner, b], inner: [b], b: [inner, outer] });
		expect(ask(outer)).toBe('outer(inner(b(?,?)),b(?,?))');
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

describe('memoizeAnswer, with a way to compare two answers', () => {
	/**
	 * Nodes of which each has a number, computed from those of others. The provisional number is 0.
	 */
	function createNumbers(formulas: Readonly<Record<string, (ask: (name: string) => number) => number>>) {
		const caches = Object.fromEntries(Object.keys(formulas).map(name => [name, new Map<string, number>()]));
		const computed = vi.fn();
		const ask = (name: string): number =>
			memoizeAnswer(
				caches[name]!,
				caches[name]!,
				'q',
				() => {
					computed(name);
					return formulas[name]!(ask);
				},
				() => 0,
				(a, b) => a === b,
			);
		return { ask, computed, kept: (name: string) => caches[name]!.get('q') };
	}

	/** `a` is 5 or more whatever `b` is, and `b` takes something from `a` only when that is 5 or more */
	const cycle = {
		a: (ask: (name: string) => number) => 5 + ask('b'),
		b: (ask: (name: string) => number) => (ask('a') >= 5 ? 2 : 1),
	};

	test.each([
		['a', 'b'],
		['b', 'a'],
	])('the answers of a cycle agree with each other, whichever is asked first (%s, %s)', (first, second) => {
		const { ask } = createNumbers(cycle);
		ask(first);
		ask(second);
		expect([ask('a'), ask('b')]).toStrictEqual([7, 2]);
	});

	test('keeps every answer of a cycle that has settled', () => {
		const { ask, computed, kept } = createNumbers(cycle);
		ask('a');
		expect([kept('a'), kept('b')]).toStrictEqual([7, 2]);
		computed.mockClear();
		expect(ask('b')).toBe(2);
		expect(computed).not.toHaveBeenCalled();
	});

	test('computes once a cycle whose provisional answers were right', () => {
		const { ask, computed, kept } = createNumbers({ a: ask => ask('b'), b: ask => ask('a') });
		expect(ask('a')).toBe(0);
		expect(kept('b')).toBe(0);
		expect(computed).toHaveBeenCalledTimes(2);
	});

	test('the time does not double with each answer of a cycle that all of them are in', () => {
		const names = Array.from({ length: 24 }, (_, i) => `n${i}`);
		const readAll = (ask: (name: string) => number) => Math.min(1, ...names.map(name => ask(name) + 1));
		const { ask, computed } = createNumbers(Object.fromEntries(names.map(name => [name, readAll])));
		computed.mockImplementation(() => {
			// Nothing else ends the test when each set of the names is computed: it is synchronous
			if (computed.mock.calls.length > names.length * 3) {
				throw new Error('too many computations');
			}
		});
		expect(names.map(ask)).toStrictEqual(names.map(() => 1));
	});

	test('ends for a cycle that never settles, with the answer of the first pass', () => {
		const { ask, computed, kept } = createNumbers({
			a: ask => ask('b'),
			b: ask => (ask('a') === 0 ? 1 : 0),
		});
		expect(ask('a')).toBe(1);
		expect(kept('a')).toBe(1);
		expect(kept('b')).toBeUndefined();
		// The first pass, one after the first correction, and one after each of the 8 times that it is an earlier answer
		expect(computed).toHaveBeenCalledTimes(20);
	});

	test('a cycle inside of another one does not decide whether that one has settled', () => {
		// `c` and `d` never settle, and do not depend on `a` and `b`
		const { ask, kept } = createNumbers({
			...cycle,
			a: ask => 5 + ask('b') + ask('c') * 0,
			c: ask => ask('d'),
			d: ask => (ask('c') === 0 ? 1 : 0),
		});
		expect(ask('a')).toBe(7);
		expect(kept('b')).toBe(2);
		expect(kept('d')).toBeUndefined();
	});

	test('keeps no other answer of a cycle in which an answer cannot be compared', () => {
		const other = createNode('other');
		const { ask, computed, kept } = createNumbers({
			a: ask => ask('b'),
			b: ask =>
				ask('a') +
				memoizeAnswer(
					other.cache,
					other,
					'other',
					() =>
						`${other.cache.size}${memoizeAnswer(
							other.cache,
							other,
							'other',
							() => '',
							() => '?',
						)}${ask('a')}`,
					() => '?',
				).length,
		});
		expect(ask('a')).toBe(3);
		expect(kept('b')).toBeUndefined();
		expect(other.cache.size).toBe(0);
		expect(computed).toHaveBeenCalledTimes(2);
	});

	test.each([8, 9, 30])('settles however long the cycle is (%i answers in a chain)', length => {
		// What is right goes one answer further in each pass
		const last = length - 1;
		const chain = Object.fromEntries(
			Array.from({ length }, (_, i) => [
				`n${i}`,
				(ask: (name: string) => number) =>
					i === 0
						? ask('n1') >= 5
							? 7
							: 5
						: Math.max(i < last ? ask(`n${i + 1}`) : 0, Math.min(5, ask(`n${i - 1}`))),
			]),
		);
		const read = (names: readonly string[]) => {
			const { ask } = createNumbers(chain);
			for (const name of names) {
				ask(name);
			}
			return Object.keys(chain).map(ask);
		};
		const names = Object.keys(chain);
		expect(read(names)).toStrictEqual([7, ...Array.from({ length: last }, () => 5)]);
		expect(read(names.toReversed())).toStrictEqual(read(names));
	});

	test('an answer that rests on a wrong guess is not kept by a computation that does not use it', () => {
		const el = {};
		const { ask, kept } = createNumbers({
			o: ask => ask('e') + ask('i') * 0,
			// Drops the trial that reads `i`, and does not read `i` with the name as it is
			e: ask => answerForAnyName(() => (hasNameOrAssumed(el, '1.3', () => false) ? ask('i') + 100 : 1)),
			i: ask => 5 + ask('j') + ask('o') * 0,
			j: ask => (ask('i') >= 5 ? 2 : 1),
		});
		expect(ask('o')).toBe(1);
		expect([ask('i'), ask('j')]).toStrictEqual([7, 2]);
		expect([kept('i'), kept('j')]).toStrictEqual([7, 2]);
	});

	test('an answer that rests on a wrong guess is not kept when the computation that holds it is right', () => {
		const el = {};
		const { ask, kept } = createNumbers({
			o: ask => ask('e'),
			e: ask => answerForAnyName(() => (hasNameOrAssumed(el, '1.3', () => false) ? ask('i') + 100 : 0)),
			i: ask => 5 + ask('j') + ask('o'),
			j: ask => (ask('i') >= 5 ? 2 : 1),
		});
		expect(ask('o')).toBe(0);
		expect(kept('i')).toBeUndefined();
		expect([ask('i'), ask('j')]).toStrictEqual([7, 2]);
	});

	test('a computation that uses an answer finds out that the guess which it rests on was wrong', () => {
		const el = {};
		const { ask } = createNumbers({
			// Uses `j` alone, whose guess of `i` was given while `e` tried it
			o: ask => ask('e') + ask('j') - 2,
			e: ask => answerForAnyName(() => (hasNameOrAssumed(el, '1.3', () => false) ? ask('i') + 100 : 1)),
			i: ask => 5 + ask('j'),
			j: ask => (ask('i') >= 5 ? 2 : 1) + ask('o') * 0,
		});
		expect(ask('o')).toBe(1);
	});

	test('the answer of a cycle that never settles is the same each time it is asked', () => {
		const answers = { a: {}, b: {} };
		let fails = false;
		const ask = (name: 'a' | 'b'): number =>
			memoizeAnswer(
				null,
				answers[name],
				'q',
				() => {
					if (name === 'a') {
						return ask('b') + 1;
					}
					const a = ask('a');
					if (fails && a > 2) {
						throw new Error('failed');
					}
					return a;
				},
				() => 0,
				(a, b) => a === b,
			);
		// The first pass, not the last one
		expect([ask('a'), ask('a')]).toStrictEqual([1, 1]);
		fails = true;
		expect(() => ask('a')).toThrow('failed');
		fails = false;
		expect(ask('a')).toBe(1);
	});

	test.each([
		['a', 'b', 'c'],
		['b', 'a', 'c'],
		['c', 'b', 'a'],
	])('what an inner computation of a cycle kept is not computed again after it (%s, %s, %s)', (...names) => {
		const { ask } = createNumbers({
			a: ask => (ask('b') === 0 ? 1 : 0),
			b: ask => ask('a') * 0 + ask('c'),
			c: ask => (ask('c') === ask('b') ? 1 : 0),
		});
		for (const name of names) {
			ask(name);
		}
		// The only answers that agree
		expect([ask('a'), ask('b'), ask('c')]).toStrictEqual([0, 1, 1]);
	});

	test('an answer on the way is not kept when the answer that it leads to rests on a guess that never settles', () => {
		const { ask, kept } = createNumbers({
			around: ask => 1 - ask('around') + ask('inner') * 0,
			inner: ask => ask('onTheWay') * 0 + ask('around') * 0 + 5,
			onTheWay: ask => ask('inner'),
		});
		ask('around');
		expect([kept('inner'), kept('onTheWay')]).toStrictEqual([undefined, undefined]);

		const { ask: askOther, kept: keptOther } = createNumbers({
			around: ask => ask('inner') * 0,
			inner: ask => ask('onTheWay') * 0 + ask('neverSettles') * 0 + 5,
			onTheWay: ask => ask('inner'),
			neverSettles: ask => 1 - ask('neverSettles') + ask('around') * 0,
		});
		askOther('around');
		expect([keptOther('inner'), keptOther('onTheWay')]).toStrictEqual([undefined, undefined]);
	});

	test('an answer that gets another part in each pass settles', () => {
		const length = 40;
		const members = Array.from({ length }, (_, i) => `n${i}`);
		const formulas = {
			hub: (ask: (name: string) => number) => members.reduce((sum, name) => sum + ask(name), 0),
			...Object.fromEntries(
				members.map((name, i) => [
					name,
					(ask: (name: string) => number) => {
						ask('hub');
						ask(`n${Math.min(i + 1, length - 1)}`);
						return i === 0 ? 1 : ask(`n${i - 1}`);
					},
				]),
			),
		};
		expect(createNumbers(formulas).ask('hub')).toBe(length);
		const { ask } = createNumbers(formulas);
		expect(members.toReversed().map(ask)).toStrictEqual(members.map(() => 1));
		expect(ask('hub')).toBe(length);
	});

	test('a cycle whose answers only grow ends', () => {
		const { ask } = createNumbers({ a: ask => ask('b') + 1, b: ask => ask('a') });
		// The first pass
		expect(ask('a')).toBe(1);
	});

	test('an error that is handled in a cycle does not hide that a guess was wrong', () => {
		const { ask } = createNumbers({
			a: ask => {
				try {
					return ask('b');
				} catch {
					return 5;
				}
			},
			b: ask => {
				if (ask('a') === 0) {
					throw new Error('failed');
				}
				return 5;
			},
			c: ask => ask('a') + ask('d'),
			d: ask => {
				try {
					return ask('e');
				} catch {
					return 1;
				}
			},
			e: ask => {
				if (ask('c') === 0) {
					throw new Error('failed');
				}
				return 2;
			},
		});
		expect(ask('a')).toBe(5);
		expect(ask('c')).toBe(7);
		expect(ask('d')).toBe(2);
	});

	test('an error that is handled before another one does not hide it either', () => {
		const { ask } = createNumbers({
			a: ask => 5 + ask('handles'),
			handles: ask => {
				let answer = 1;
				for (const name of ['b', 'fails']) {
					try {
						answer = ask(name);
					} catch {
						// The answer stays as it is
					}
				}
				return answer;
			},
			b: ask => {
				if (ask('a') === 0) {
					throw new Error('failed');
				}
				return 2;
			},
			fails: () => {
				throw new Error('failed');
			},
		});
		expect(ask('a')).toBe(7);
		expect(ask('handles')).toBe(2);
	});

	test('an error in a cycle leaves nothing behind', () => {
		let fails = true;
		const { ask, kept } = createNumbers({
			...cycle,
			b: ask => {
				const b = cycle.b(ask);
				if (fails) {
					throw new Error('failed');
				}
				return b;
			},
		});
		expect(() => ask('a')).toThrow('failed');
		expect([kept('a'), kept('b')]).toStrictEqual([undefined, undefined]);
		fails = false;
		expect([ask('a'), ask('b')]).toStrictEqual([7, 2]);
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

	describe('with a cycle in it', () => {
		/** Numbers that can be compared, of which the provisional one is 0 */
		const createCycle = (formulas: Readonly<Record<string, (ask: (name: string) => number) => number>>) => {
			const caches = Object.fromEntries(Object.keys(formulas).map(name => [name, new Map<string, number>()]));
			const ask = (name: string): number =>
				memoizeAnswer(
					caches[name]!,
					caches[name]!,
					'q',
					() => formulas[name]!(ask),
					() => 0,
					(a, b) => a === b,
				);
			return ask;
		};

		test.each([
			['the question first', false],
			['the cycle first', true],
		])('a trial does not answer from a wrong guess (%s)', (_, cycleFirst) => {
			const { isNamed } = createNamed({ x: true });
			const ask = createCycle({
				a: ask => (isNamed('x') ? 5 : 4) + ask('b'),
				b: ask => (ask('a') >= 5 ? 2 : 1),
			});
			if (cycleFirst) {
				ask('a');
			}
			expect(answerForAnyName(() => (ask('a') === 7 ? 'Y' : 'X'))).toBe('Y');
		});

		test('a cycle in a trial is repeated without the answers of the pass before', () => {
			const { isNamed } = createNamed({ x: true });
			const ask = createCycle({
				a: ask => (ask('b') >= 1 ? 2 : 0),
				b: ask => Math.max(1, ask('a')),
				c: ask => answerForAnyName(() => (isNamed('x') ? ask('b') : 1)),
			});
			expect(ask('c')).toBe(2);
			expect([ask('a'), ask('b')]).toStrictEqual([2, 2]);
		});

		test('a wrong guess of a trial that is given up is made again', () => {
			const { isNamed } = createNamed({ x: true });
			const ask = createCycle({
				a: ask => answerForAnyName(() => (isNamed('x') ? ask('c') : 2)) + 1,
				b: ask => Math.max(ask('c'), ask('a'), ask('b')),
				c: ask => (ask('b') >= 1 ? 1 : 0),
			});
			expect([ask('a'), ask('b'), ask('c')]).toStrictEqual([2, 2, 1]);
		});

		test('an answer is not taken for right when the guess that it rests on came out wrong after it', () => {
			const { isNamed } = createNamed({ x: false, y: false });
			const ask = createCycle({
				a: ask => Math.max(ask('a'), ask('g'), ask('e')),
				b: ask => (answerForAnyName(() => ask('f') >= 3 || isNamed('x')) ? 3 : ask('f')),
				c: ask => Math.max(2, ask('e'), ask('g')),
				d: ask => ask('c'),
				e: ask => Math.max(ask('c'), ask('b')),
				f: ask => answerForAnyName(() => (isNamed('y') ? ask('e') : 2)) + (ask('d') >= 2 ? 1 : 0),
				g: ask => answerForAnyName(() => (isNamed('x') ? ask('f') : 2)) + (ask('d') >= 3 ? 1 : 0),
			});
			expect([...'abcdefg'].map(ask)).toStrictEqual([3, 3, 3, 3, 3, 3, 3]);
		});

		test('an answer that rests on a guess which cannot be compared is not kept', () => {
			const { isNamed } = createNamed({ x: true });
			const kept = new Map<string, number>();
			const unknown = {};
			const ask = createCycle({
				a: ask => answerForAnyName(() => (isNamed('x') ? b(ask) : 1)) * 0,
			});
			const c = (ask: (name: string) => number): number =>
				memoizeAnswer(
					null,
					unknown,
					'q',
					() => b(ask) + 1,
					() => 0,
				);
			const b = (ask: (name: string) => number): number =>
				memoizeAnswer(kept, kept, 'q', () => c(ask) + ask('a') * 0);
			expect(ask('a')).toBe(0);
			expect(kept.size).toBe(0);
		});

		test('every answer agrees with the others in a cycle that always settles, whichever is asked first (generated)', () => {
			let seed = 1;
			const random = (max: number) => {
				seed = (Math.imul(seed, 48_271) >>> 0) % 2_147_483_647;
				return seed % max;
			};
			type Formula = (ask: (name: string) => number, isNamed: (name: string) => boolean, any: Any) => number;
			type Any = <T extends boolean | number>(question: () => T) => T;
			const createFormula = (length: number): Formula => {
				const [first, second] = [`n${random(length)}`, `n${random(length)}`];
				const [least, limit, name] = [random(3), random(4), `x${random(3)}`];
				// None gets smaller when an answer that it uses gets larger, so a cycle of them always settles
				const formulas: readonly Formula[] = [
					ask => Math.min(3, Math.max(least, ask(first), ask(second))),
					(ask, isNamed, any) =>
						Math.min(3, any(() => (isNamed(name) ? ask(first) : least)) + (ask(second) >= limit ? 1 : 0)),
					(ask, isNamed, any) => (any(() => ask(first) >= limit || isNamed(name)) ? 3 : ask(second)),
					ask => (ask(first) >= limit ? Math.max(least, 1) : 0),
				];
				return formulas[random(formulas.length)]!;
			};
			const disagreements: unknown[] = [];
			for (let i = 0; i < 3000; i++) {
				const names = Array.from({ length: 2 + random(5) }, (_, n) => `n${n}`);
				const formulas = names.map(() => createFormula(names.length));
				const nameOf: Record<string, boolean> = {
					x0: random(2) === 0,
					x1: random(2) === 0,
					x2: random(2) === 0,
				};
				const read = (order: readonly string[]) => {
					const { isNamed } = createNamed(nameOf);
					const ask: (name: string) => number = createCycle(
						Object.fromEntries(
							names.map((name, n) => [name, () => formulas[n]!(ask, isNamed, answerForAnyName)]),
						),
					);
					for (const name of order) {
						ask(name);
					}
					return names.map(ask);
				};
				const answers = read(names);
				const computedAgain = formulas.map(formula =>
					formula(
						name => answers[names.indexOf(name)]!,
						name => nameOf[name]!,
						question => question(),
					),
				);
				if (`${answers}` !== `${read(names.toReversed())}` || `${answers}` !== `${computedAgain}`) {
					disagreements.push({ i, answers, computedAgain });
				}
			}
			expect(disagreements).toStrictEqual([]);
		});

		test('a trial that is given up does not decide whether the cycle around it has settled', () => {
			const { isNamed } = createNamed({ x: true });
			const formulas = {
				a: (ask: (name: string) => number) =>
					answerForAnyName(() => (isNamed('x') ? 1 : ask('c') + 2)) + 5 + ask('b'),
				b: (ask: (name: string) => number) => (ask('a') >= 5 ? 2 : 1),
				// Never settle
				c: (ask: (name: string) => number) => ask('d') + (isNamed('x') ? 0 : 0),
				d: (ask: (name: string) => number) => (ask('c') === 0 ? 1 : 0),
			};
			expect(createCycle(formulas)('a')).toBe(8);
			const ask = createCycle(formulas);
			expect(ask('b')).toBe(2);
			expect(ask('a')).toBe(8);
		});

		test('what a trial guessed is not a guess for the next one', () => {
			const { isNamed } = createNamed({ x: false });
			const ask = createCycle({
				// Without the name, a guess of 3 would be its own reason
				a: ask => (isNamed('x') ? 3 + ask('b') * 0 : ask('b')),
				b: ask => ask('a'),
			});
			expect(answerForAnyName(() => ask('a') === 3)).toBe(false);
		});

		test('what depends on a trial and on a computation around it does not outlive the trial', () => {
			const { isNamed } = createNamed({ x: false });
			const ask = createCycle({
				a: ask => (answerForAnyName(() => ask('b') === 3) ? 1 : 2),
				b: ask => (isNamed('x') ? 3 : 4) + ask('a') * 0,
			});
			expect(ask('a')).toBe(2);
		});
	});

	test('an error that only an assumption raises is not one of the question', () => {
		const { isNamed } = createNamed({ x: false });
		expect(
			answerForAnyName(() => {
				if (isNamed('x')) {
					throw new Error('failed');
				}
				return 7;
			}),
		).toBe(7);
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
