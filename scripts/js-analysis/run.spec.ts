import { describe, expect, test } from 'vitest';

import { mulberry32 } from '../spec-baseline/stats.ts';

import { maybeUnknown } from './marks.ts';
import { run } from './run.ts';

const returned = (program: string) => run(program, mulberry32(1));

describe('run', () => {
	test.each([
		['function A(p) { return p.is() ? <e0/> : <e1/>; }', ['<e0>', '<e1>']],
		['async function A(p) { await p.later(); return <e0/>; }', ['<e0>']],
		['class A extends Object { constructor(p) { return p.is() ? <e0/> : <e1/>; } }', ['<e0>', '<e1>']],
		[`export const A = (p) => ${maybeUnknown('<e0/>')};`, ['~<e0>']],
		['function A(p) { return p.box(p.o.a).v; }', ['param0.o.a']],
		['function A(p) { p.o.a = null; return p.o.a; }', ['null']],
		['function A(p) { return [null, undefined, true, "a"][p.index()]; }', ["'a'", 'null', 'true', 'undefined']],
		['function A(p) { return ["a b", 1, {}, []][p.index()]; }', ['other']],
		['function A(p) { const o = {}; p.keep(o, <e0/>); while (p.goesOn()); return o.a; }', ['undefined', '~<e0>']],
		['function A(p) { return g(); } const g = () => q.o.a;', ['param0.o.a']],
	])('says what %s returns', async (program, expected) => {
		expect(await returned(program)).toStrictEqual(expected);
	});

	test('runs a program in strict mode when it has an `export`', async () => {
		const program = 'function A(p) { return (function () { return this === undefined; })(); }';
		expect(await returned(program)).toStrictEqual(['false']);
		expect(await returned(`export ${program}`)).toStrictEqual(['true']);
	});

	test('has nothing for a program that throws each time', async () => {
		expect(await returned('function A(p) { throw 0; }')).toStrictEqual([]);
	});

	test('stops at a fault of what wrote the program, also when the program catches it', async () => {
		await expect(returned('function A(p) { try { p.nothing(); } catch {} return null; }')).rejects.toThrow(
			'The input does not have nothing: function A(p)',
		);
		await expect(returned('function A(p) { return <e0/> <e1/>; }')).rejects.toThrow(SyntaxError);
	});
});
