/** What the native code does as a library that is loaded into the process, beside what it gives for a source. */
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

import { describe, expect, test } from 'vitest';

import { parseJsx } from './index.js';

const isHTML = () => 0;

/** The build, as a worker does not take TypeScript that has this package's imports in it. */
const BUILD = fileURLToPath(new URL('../lib/index.js', import.meta.url));

/** Loads it in a thread of its own, parses, says how many nodes there are, and does what `end` says. */
const WORKER = `
	const { parentPort, workerData: { build, end } } = require('node:worker_threads');
	const { parseJsx } = require(build);
	parentPort.postMessage(parseJsx('<a><b/></a>', () => 0).numbers.length);
	if (end === 'exit') process.exit(0);
	if (end === 'callback') parseJsx('<a/>', () => process.exit(0));
	if (end === 'call') parseJsx('1;'.repeat(1_000_000), () => 0);
	if (end === 'terminate' || end === 'call') setInterval(() => {}, 1000);
`;

describe('a worker that has loaded it', () => {
	const { numbers } = parseJsx('<a><b/></a>', isHTML) as { readonly numbers: Uint32Array };

	test.each([
		['its code', 0],
		['exit', 0],
		['callback', 0],
		['terminate', 1],
	])('ends by %s', async (end, code) => {
		const workers = Array.from(
			{ length: 4 },
			() => new Worker(WORKER, { eval: true, workerData: { build: BUILD, end } }),
		);
		const results = await Promise.all(
			workers.map(async worker => {
				const exit = once(worker, 'exit');
				const [length] = await once(worker, 'message');
				if (end === 'terminate') {
					await worker.terminate();
				}
				const [exitCode] = await exit;
				return { length, exitCode };
			}),
		);
		expect(results).toStrictEqual(workers.map(() => ({ length: numbers.length, exitCode: code })));
	});

	// The native code is reading then, and gets no array for the numbers when it has read
	test('ends when it is terminated in a call', async () => {
		const worker = new Worker(WORKER, { eval: true, workerData: { build: BUILD, end: 'call' } });
		const exit = once(worker, 'exit');
		await once(worker, 'message');
		await worker.terminate();
		expect(await exit).toStrictEqual([1]);
	});
});

describe('the function that says what an element is', () => {
	test('is called once for each name, and with nothing for a fragment', () => {
		const names: string[] = [];
		parseJsx('<><A/><b/><A.B/><b></b><c:d/></>', name => names.push(name) && 0);
		expect(names).toStrictEqual(['', 'A', 'b', 'A.B', 'c:d']);
	});

	test('can parse another source', () => {
		const inner: unknown[] = [];
		const outer = parseJsx('<a><b/></a>', name => {
			inner.push(name, parseJsx(`<${name}/>`, isHTML));
			return 0;
		});
		expect(outer).toStrictEqual(parseJsx('<a><b/></a>', isHTML));
		expect(inner).toStrictEqual(['a', parseJsx('<a/>', isHTML), 'b', parseJsx('<b/>', isHTML)]);
	});

	test('stops the parser with what it throws', () => {
		const thrown = new RangeError('a');
		const names: string[] = [];
		expect(() =>
			parseJsx('<a><b/></a>', name => {
				names.push(name);
				throw thrown;
			}),
		).toThrow(thrown);
		expect(names).toStrictEqual(['a']);
		expect(parseJsx('<a/>', isHTML)).toHaveProperty('numbers');
	});
});

test('a source that is nested deeply is read', () => {
	const depth = 20_000;
	expect(parseJsx('<a>'.repeat(depth) + '</a>'.repeat(depth), isHTML)).toHaveProperty('numbers');
});

// A second at most. It would be minutes if each node looked at all of the others: nothing stops a call that is synchronous,
// but the test fails at its end, as it is over the time limit
test.each([
	['the elements in expressions', '<p>{a && <b/>}</p>'],
	['the comments in tags', '{/* c */}<p /* d */>a</p>'],
])('a source of very many nodes is read: %s', (_, element) => {
	const count = 200_000;
	const { numbers } = parseJsx(`<div>${element.repeat(count)}</div>`, isHTML) as { readonly numbers: Uint32Array };
	expect(numbers.length).toBeGreaterThan(count * 20);
});

test('the numbers of a large source are given to the last', () => {
	const count = 100_000;
	const { numbers } = parseJsx(`<div>${'<b/>'.repeat(count)}</div>`, isHTML) as { readonly numbers: Uint32Array };
	// The end tag of the `div`
	expect(numbers.slice(-6)).toStrictEqual(new Uint32Array([1, 4 * count + 5, 4 * count + 11, 0, 0, 1]));
});

// Node.js does not transfer an array in memory of the native code. `crates/markuplint-js-bindings/src/addon.rs` says why
// the numbers are not in it
test('the numbers are in memory of JavaScript, which can be transferred', () => {
	const { numbers } = parseJsx('<a><b/></a>', isHTML) as { readonly numbers: Uint32Array<ArrayBuffer> };
	const before = [...numbers];
	expect([...structuredClone(numbers, { transfer: [numbers.buffer] })]).toStrictEqual(before);
});

test('a source of nothing has no nodes', () => {
	expect(parseJsx('', isHTML)).toStrictEqual({ numbers: new Uint32Array([0]), text: '' });
});

test('a syntax error is at a code unit', () => {
	expect(parseJsx('"\u{1F600}"; <a', isHTML)).toStrictEqual({ message: expect.any(String), offset: 8 });
});
