/** What the addon does as a library that is loaded into Node.js, which the specs of the parser do not show. */
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

import { describe, expect, test } from 'vitest';

import { ADDON, loadParseJsx } from './addon.ts';

const parseJsx = loadParseJsx();
const isHTML = () => 0;

/** Loads the addon in a thread of its own, parses, says how many nodes there are, and does what `end` says. */
const WORKER = `
	const { parentPort, workerData: { addon, end } } = require('node:worker_threads');
	const module_ = { exports: {} };
	process.dlopen(module_, addon);
	parentPort.postMessage(module_.exports.parseJsx('<a><b/></a>', () => 0).numbers.length);
	if (end === 'exit') process.exit(0);
	if (end === 'callback') module_.exports.parseJsx('<a/>', () => process.exit(0));
	if (end === 'terminate') setInterval(() => {}, 1000);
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
			() => new Worker(WORKER, { eval: true, workerData: { addon: ADDON, end } }),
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

test('a source of nothing has no nodes', () => {
	expect(parseJsx('', isHTML)).toStrictEqual({ numbers: new Uint32Array([0]), text: '' });
});
