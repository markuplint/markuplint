/**
 * Says whether `@markuplint/js-native` works where it is installed: `node smoke.mjs <directory> [--wasm]`, for the
 * directory that has it in its `node_modules`. With `--wasm`, that has to be the module of WebAssembly.
 *
 * The specs of the package say what it does. This is for the platforms that they do not run on, so it is one file that
 * needs nothing but Node.js.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';

const [directory = '.', option] = process.argv.slice(2);
const isWasm = option === '--wasm';
const entry = createRequire(path.resolve(directory, 'package.json')).resolve('@markuplint/js-native');
const { clearResolver, parseJsx, readExpression, readModule, resolveModule, scanComponents } = createRequire(
	import.meta.url,
)(entry);

/** The same source and the same numbers as in `crates/markuplint-js-bindings/src/wire.rs`. */
const SOURCE = '<A b c="d" e={f} g=<h/> {...i}/* j */>&lt;k{l.map(m => <n:o/>)}{...p}{`q\\n${r}`}</A>/**/';
const NUMBERS = [
	[1, 30, 37],
	[0, 0, 38, 0, 0, 0, 1, 2, 0, 1, 0, 9, 1, 5],
	[1, 3, 4, 3, 4],
	[2, 5, 10, 5, 6, 7, 10],
	[3, 11, 16, 11, 12, 13, 16],
	[4, 17, 23, 17, 18, 19, 23],
	[0, 24, 30],
	[0, 19, 23, 0, 0, 1, 2, 0, 0, 2, 0, 0, 0, 0],
	[3, 30, 37, 0, 0],
	[2, 38, 43, 1, 1, 1, 38, 42, 60],
	[4, 43, 63, 1, 1, 1, 0, 2, 0],
	[0, 55, 61, 5, 2, 2, 5, 0, 0, 2, 0, 0, 0, 0],
	[5, 63, 69, 1, 1],
	[4, 69, 80, 1, 1, 0, 0, 0, 1, 3, 1, 71, 72, 2, 72, 74, 5, 6, 0],
	[1, 80, 84, 0, 0, 1],
	[3, 84, 88, 0, 0],
];

const read = (source, elementTypeOf = () => 0) => parseJsx(source, elementTypeOf);

/** The memories of the instances of the module of WebAssembly, of which there are none for the native code. */
const memories = [];
const { Instance } = WebAssembly;
WebAssembly.Instance = class extends Instance {
	constructor(...given) {
		super(...given);
		memories.push(this.exports.memory);
	}
};

/** How many threads the process has. Linux alone tells it without another program. */
const countThreads = () => (process.platform === 'linux' ? readdirSync('/proc/self/task').length : 0);

/** Waits, as Linux still counts a thread for a moment after it has ended. */
const assertNoMoreThreads = async before => {
	for (let tries = 0; countThreads() > before; tries++) {
		assert.ok(tries < 500, `There were ${before} threads, and now there are ${countThreads()}`);
		await setTimeout(10);
	}
};

const component = name => (name === 'A' ? 2 : 0);
assert.deepEqual(read(SOURCE, component), { numbers: new Uint32Array(NUMBERS.flat()), text: 'Ahn:o\n' });

const isLoaded = file => Object.keys(createRequire(import.meta.url).cache).some(key => key.endsWith(file));
assert.equal(isLoaded('.node'), !isWasm);

// The same as in `packages/@markuplint/js-native/src/index.spec.ts`
assert.deepEqual(scanComponents('"\u{1F600}"; function A() { return <b/> }', true, false), {
	numbers: new Uint32Array([1, 1, 0, 1, 14, 5, 0, 0, 5, 0, 2, 3, 0, 3, 2, 2, 1, 7, 1, 2, 0, 0, 0, 0, 0]),
	text: 'Ab',
});
assert.equal(scanComponents('const A = f(<b>c);', false, true).numbers[0], 1);

assert.deepEqual(readModule("import { a as b } from './\u{1F600}'", 'ts').bindings, [
	{ localName: 'b', importedName: 'a', source: './\u{1F600}', type: 'named' },
]);
assert.deepEqual(readExpression(['a && ', '']).rendered, [[0, false]]);

const files = {
	isCaseSensitive: true,
	isFile: file => file === '/a/b.tsx',
	isDirectory: file => file === '/a',
	readFile: () => null,
	realPath: file => file,
	findPackage: () => {},
};
assert.equal(resolveModule('/a/c.tsx', './b', files).file, '/a/b.tsx');
clearResolver();

// The config is read there, and its regular expression runs here
const withAlias = {
	...files,
	isFile: file => files.isFile(file) || file === '/a/vite.config.ts',
	readFile: () => String.raw`export default { resolve: { alias: [{ find: /^~(?=\/)/, replacement: '/a' }] } }`,
};
assert.equal(resolveModule('/a/c.tsx', '~/b', withAlias).file, '/a/b.tsx');
clearResolver();

const { message, offset } = read('"\u{1F600}"; <a');
assert.equal(typeof message, 'string');
assert.equal(offset, 8);

assert.deepEqual(read(''), { numbers: new Uint32Array([0]), text: '' });

// Half of a surrogate pair, and texts that take more than one piece to read
assert.equal(read('<script>\uD83D</script>').text, 'script\uD83D');
const long = `<a>${'\u{1F600}'.repeat(10_000)}</a>`;
assert.equal(read(long).numbers.length, read('<a>b</a>').numbers.length);
const script = `<script>${'\u{1F600}'.repeat(10_000)}</script>`;
assert.equal(read(script).text, `script${'\u{1F600}'.repeat(10_000)}`);

const thrown = new RangeError('a');
assert.throws(
	() =>
		read('<a/>', () => {
			throw thrown;
		}),
	error => error === thrown,
);
assert.throws(
	() =>
		resolveModule('/a/c.tsx', './b', {
			...files,
			isFile: () => {
				throw thrown;
			},
		}),
	error => error === thrown,
);
assert.equal(resolveModule('/a/c.tsx', './b', files).file, '/a/b.tsx');

// While one source is parsed, another
const inner = [];
const outer = read('<a><b/></a>', name => {
	inner.push(read(`<${name}/>`));
	return 0;
});
assert.deepEqual(outer, read('<a><b/></a>'));
assert.deepEqual(inner, [read('<a/>'), read('<b/>')]);

// Whatever a call has made for itself, the next one uses again. The first calls are not measured, as the memory still grows
// a little until its free parts fit
const repeated = `<script>${'a'.repeat(100_000)}</script>`;
const measure = calls => {
	for (let count = 0; count < calls; count++) {
		read(repeated);
	}
	return memories.reduce((sum, { buffer }) => sum + buffer.byteLength, 0);
};
const memory = measure(100);
assert.equal(memory > 0, isWasm);
const threads = countThreads();
assert.equal(measure(100), memory);
await assertNoMoreThreads(threads);
// Each has more than 64 MB, and what follows makes a hundred of them: they are not to stay
WebAssembly.Instance = Instance;
memories.length = 0;

// The native code reads it in a thread with a stack of its own. That of WebAssembly is the one of JavaScript.
const nested = depth => '<a>'.repeat(depth) + '</a>'.repeat(depth);
if (isWasm) {
	assert.ok('numbers' in read(nested(200)));
	// By its message, as an instance that gets no memory is a `RangeError` too
	const overflow = /^RangeError: Maximum call stack size exceeded/;
	// Many times: if an instance were used again after it threw, each time would leave it less of its stack
	const tooDeep = nested(100_000);
	for (let count = 0; count < 100; count++) {
		assert.throws(() => read(tooDeep), overflow);
	}
	// The module has a second stack, in its memory, which is not to end before that of JavaScript (`build.rs`)
	for (const [open, close] of [
		['<a>{() => { return ', '; }}</a>'],
		['f(', ')'],
		['[', ']'],
		['a ? b : ', ''],
	]) {
		assert.throws(() => read(`${open.repeat(100_000)}<a/>${close.repeat(100_000)}`), overflow);
	}
	assert.deepEqual(read(SOURCE, component), { numbers: new Uint32Array(NUMBERS.flat()), text: 'Ahn:o\n' });
} else {
	assert.ok('numbers' in read(nested(20_000)));
}

const WORKER = `
	const { parentPort, workerData: { entry, end } } = require('node:worker_threads');
	const { parseJsx } = require(entry);
	parentPort.postMessage(parseJsx('<a><b/></a>', () => 0).numbers.length);
	if (end === 'exit') process.exit(0);
	if (end === 'callback') parseJsx('<a/>', () => process.exit(0));
	if (end === 'call') parseJsx('1;'.repeat(300_000), () => 0);
	if (end === 'terminate' || end === 'call') setInterval(() => {}, 1000);
`;
for (const end of ['its code', 'exit', 'callback', 'terminate', 'call']) {
	const isTerminated = end === 'terminate' || end === 'call';
	const workers = Array.from({ length: 4 }, () => new Worker(WORKER, { eval: true, workerData: { entry, end } }));
	const codes = await Promise.all(
		workers.map(async worker => {
			const exit = once(worker, 'exit');
			const [length] = await once(worker, 'message');
			assert.equal(length, outer.numbers.length);
			if (isTerminated) {
				await worker.terminate();
			}
			const [code] = await exit;
			return code;
		}),
	);
	assert.deepEqual(codes, workers.fill(isTerminated ? 1 : 0));
	// Nothing that a worker has started is left
	await assertNoMoreThreads(threads);
}

// Each of these processes ends while a thread of V8 frees its results. The semi-space holds all of them, so that the only
// garbage collection is the one at the end. If they were in memory of the native code, one process in seven to one in four
// would abort on Windows, so this would miss that in one run of ten at most. `crates/markuplint-js-bindings/src/addon.rs`
// says why, and what corrects it in Node.js: with that, this finds nothing. Four at a time, as the thread needs a processor
if (!isWasm) {
	const PROCESS = `
		const { parseJsx } = require(process.argv[1]);
		for (let count = 0; count < 20_000; count++) parseJsx('<a/>', () => 0);
		process.on('exit', () => {
			gc({ type: 'minor' });
			// The thread takes a moment to start. The first use of performance.now() can take longer than this
			const end = process.hrtime.bigint() + 1_000_000n;
			while (process.hrtime.bigint() < end);
		});
	`;
	const flags = ['--expose-gc', '--min-semi-space-size=32', '--eval', PROCESS, entry];
	for (let lot = 0; lot < 4; lot++) {
		await Promise.all(
			Array.from({ length: 4 }, async () => {
				const child = spawn(process.execPath, flags, { stdio: 'inherit', timeout: 60_000 });
				assert.deepEqual(await once(child, 'exit'), [0, null]);
			}),
		);
	}
}

process.stdout.write(
	`${process.platform} ${process.arch}, Node.js ${process.versions.node}: ${isWasm ? 'WebAssembly' : 'native code'} works\n`,
);
