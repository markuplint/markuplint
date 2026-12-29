import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { COMMITTED, FILE } from './committed.ts';
import { makePrograms, toText } from './programs.ts';

/** Another engine, or an older one, runs some programs in another way: see the module JSDoc of `programs.ts`. */
const isTheEngineOfTheCommitted =
	!('Bun' in globalThis) && !('Deno' in globalThis) && Number.parseInt(process.versions.node, 10) >= 26;

describe('programs.txt', () => {
	const committed = readFileSync(FILE, 'utf8');

	test.runIf(isTheEngineOfTheCommitted)('is what `yarn js-analysis-programs` writes', async () => {
		expect(toText(await makePrograms(COMMITTED.seed, COMMITTED.count))).toBe(committed);
	});

	// The faults that there were in the analysis are about these, and an example of each is in nearly every thousand programs
	test.each([
		['a list that can throw when a loop leaves it', /for \(const v\d+ of p\.list\(\)\) \{[^{}]* break;/],
		['a loop with `using`', /for \((?:await )?using /],
		['a block with `using`', /\{ (?:await )?using /],
		['`await`', /\bawait p\.later\(\)/],
		['a loop with `await`', /for await \(/],
		['`this` in a constructor', /constructor\([^{]*\{.*\bthis;/],
		['a generator that its caller can end', /p\.drive\(\(function\* \(\) \{.*\byield;/],
		['a write to a property', /\bp\.o(?:\.a)?\.[ab] = /],
		['the name of a function expression that is one of a variable', /= function v\d+\(\)/],
		['a type', / as any\b/],
		['a write to an object that another name has', /const o(\d+) = o\d+;.*\bo\1\.[ab] = /],
		['an object that code from elsewhere has', /p\.keep\(o\d+, /],
		['an object that a function is given', /\bf\d+\(o\d+, /],
		['a function that is not in the one that returns', / const g\d+ = /],
		['the rest of an object', /const \{ [ab]: v\d+, \.\.\.o\d+ \} = /],
		['an object that a function gives back', /\bf\d+\(o\d+\)\.[ab] = /],
		['a method that writes to its object', /\bmap\(\) \{ this\.[ab] = /],
		['a getter that writes to its object', /\bget c\(\) \{ this\.[ab] = /],
		['a function that writes to its `arguments`', /\barguments\[0\]\.[ab] = /],
		['a variable that is written after it is tested', /if \(v(\d+)\) \{ f\d+\(\); return v\1; \}/],
		['`push`', /\bl\d+\.push\(/],
		['`map`', /\bl\d+\.map\(/],
	])('has %s', (_, pattern) => {
		expect(committed.split('\n').some(line => pattern.test(line))).toBe(true);
	});
});

test('writes to nothing that has no name', async () => {
	const programs = await makePrograms(5, 300);
	expect(
		programs.filter(({ source }) => /\bundefined[.[]|\bkeep\((?:\[|\{ o: |\(\) => )?undefined\b/.test(source)),
	).toStrictEqual([]);
});

test('makes the same programs whatever the number of them, and others for another seed', async () => {
	const programs = await makePrograms(5, 40);
	expect(await makePrograms(5, 10)).toStrictEqual(programs.slice(0, 10));
	expect((await makePrograms(6, 10)).map(({ source }) => source)).not.toStrictEqual(
		programs.slice(0, 10).map(({ source }) => source),
	);
});

test('writes a program on a line, and what it returned on the next one', () => {
	expect(
		toText([
			{ source: 'function A(p) { return <e0/>; }', returned: ['<e0>'] },
			{ source: 'export const A = (p) => p.is();', returned: ['false', 'true'] },
		]),
	).toBe('function A(p) { return <e0/>; }\n<e0>\nexport const A = (p) => p.is();\nfalse true\n');
});
