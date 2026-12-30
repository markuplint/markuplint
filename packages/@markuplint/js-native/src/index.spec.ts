/** What the native code does as a library that is loaded into the process, beside what it gives for a source. */
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

import { describe, expect, test } from 'vitest';

import {
	clearResolver,
	isPackageSpecifier,
	parseJsx,
	readCalled,
	readExpression,
	readInterpolation,
	readModule,
	readScript,
	readTaggedTemplates,
	resolveModule,
	scanComponents,
} from './index.js';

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

describe('the components of a source', () => {
	const read = (...given: Parameters<typeof scanComponents>) => {
		const { numbers, text } = scanComponents(...given);
		return { components: numbers[0], text };
	};

	test('are found, with the offsets in code units', () => {
		// One component with the name `A`, after 14 units, that renders the node 4 (after the four that each file has)
		expect(scanComponents('"\u{1F600}"; function A() { return <b/> }', true, false)).toStrictEqual({
			numbers: new Uint32Array([1, 1, 0, 1, 14, 5, 0, 0, 5, 0, 2, 3, 0, 3, 2, 2, 1, 7, 1, 2, 0, 0, 0, 0, 0]),
			text: 'Ab',
		});
	});

	test('are not those of a type assertion when the source cannot have JSX', () => {
		const source = 'const A = () => <b>c</b>;';
		expect(read(source, true, false)).toStrictEqual({ components: 1, text: 'Acb' });
		expect(read(source, false, false)).toStrictEqual({ components: 0, text: '' });
	});

	test('are the declarations with a call too when the calls are asked for', () => {
		expect(read('const A = f(B);', true, false).components).toBe(0);
		expect(read('const A = f(B);', true, true)).toStrictEqual({ components: 1, text: 'A' });
	});

	test('are none in a source that has nothing', () => {
		expect(read('', true, true)).toStrictEqual({ components: 0, text: '' });
	});

	test('are none in a source that is no code', () => {
		expect(read('const A = <', true, true)).toStrictEqual({ components: 0, text: '' });
	});

	test('are found in a source that is nested deeply', () => {
		const depth = 5000;
		const source = `const A = () => ${'<b>'.repeat(depth)}${'</b>'.repeat(depth)};`;
		expect(read(source, true, false).components).toBe(1);
	});

	test('have their numbers in memory of JavaScript, which can be transferred', () => {
		const { numbers } = scanComponents('const A = () => <b/>;', true, false) as {
			readonly numbers: Uint32Array<ArrayBuffer>;
		};
		const before = [...numbers];
		expect([...structuredClone(numbers, { transfer: [numbers.buffer] })]).toStrictEqual(before);
	});
});

describe('a module', () => {
	test('has what it imports, exports and registers', () => {
		const source = `import A, { b as B } from './a'; export * from './c'; export { d } from './d'; export default { components: { X: A } };`;
		expect(readModule(source, 'ts')).toStrictEqual({
			isBroken: false,
			bindings: [
				{ localName: 'A', importedName: 'default', source: './a', type: 'default' },
				{ localName: 'B', importedName: 'b', source: './a', type: 'named' },
			],
			exports: {
				byName: [
					['d', { kind: 're-export', source: './d', importedName: 'd' }],
					['default', { kind: 'local', localName: 'default' }],
				],
				starReExportSources: ['./c'],
			},
			registrations: [{ key: 'X', name: 'A' }],
			options: {
				names: [],
				components: [{ name: 'X', source: './a', importedName: 'default' }],
				hasMoreComponents: false,
			},
			declared: [],
			tags: [],
			globals: [],
			specifiers: ['./a', './c', './d'],
		});
	});

	test('is read as its language', () => {
		const assertion = "import a from './a'; <T>a;";
		expect(readModule(assertion, 'ts').isBroken).toBe(false);
		expect(readModule(assertion, 'tsx').isBroken).toBe(true);
		const required = "require('./a')";
		expect(readModule(required, 'js').specifiers).toStrictEqual(['./a']);
		expect(readModule(required, 'ts').specifiers).toStrictEqual([]);
	});

	test('has what the options of a component name', () => {
		const source = "export default { props: {}, components: { A: {}, ...more }, name: 'B' }";
		expect(readModule(source, 'ts').options).toStrictEqual({
			names: ['B'],
			components: [{ name: 'A' }],
			hasMoreComponents: true,
		});
	});

	test('has the names that it gives to something itself, and where that comes from', () => {
		const source = "import A from './a'; const B = A; const C = ({ B }) => <B />; type D = 1; let F = A;";
		const { declared, tags } = readModule(source, 'tsx');
		expect(declared).toStrictEqual([
			{ name: 'B', source: './a', importedName: 'default' },
			{ name: 'C' },
			{ name: 'F', source: './a', importedName: 'default', isWritable: true },
		]);
		expect(tags).toStrictEqual([{ name: 'B', isHidden: true }]);
	});

	test('has the components that it registers for all the templates', () => {
		const calls = "import A from './a'; app.component('Y', A).component('Z', a);";
		expect(readModule(calls, 'ts').globals).toStrictEqual([
			{ name: 'Y', source: './a', importedName: 'default' },
			{ name: 'Z' },
		]);
		const types = "interface GlobalComponents { Y: typeof import('./a')['b'] }";
		expect(readModule(types, 'ts').globals).toStrictEqual([{ name: 'Y', source: './a', importedName: 'b' }]);
	});

	test('can have half of a surrogate pair and quotes in its texts', () => {
		const [binding] = readModule(String.raw`import a from './\uD83D"\\'`, 'js').bindings;
		expect(binding?.source).toBe('./\uD83D"\\');
	});
});

describe('the code of a component', () => {
	test('has the props that a script declares', () => {
		expect(readScript("const { a: b = 'c' } = defineProps(['a'])", 'vue', false)).toMatchObject({
			names: [
				['a', { prop: 'a', hasDefault: false }],
				['b', { prop: 'a', hasDefault: true }],
			],
			declared: ['a'],
		});
		expect(readScript('let { a: b, ...c } = $props()', 'svelte', false)).toMatchObject({
			names: [['b', { prop: 'a', hasDefault: false }]],
			rests: ['$$restProps', '$$props', 'c'],
		});
	});

	test('renders the markup in an expression', () => {
		expect(readExpression(['\u{1F600} => 1, a ? ', ' : ', ''])).toMatchObject({ rendered: [] });
		expect(readExpression(['a ? ', ' : ', ''])).toStrictEqual({
			nodes: [
				{ type: 'markup', markup: 0 },
				{ type: 'markup', markup: 1 },
				{ type: 'one-of', nodes: [0, 1] },
			],
			rendered: [
				[0, false],
				[1, false],
			],
			declared: [],
		});
	});

	test('is a text or not known', () => {
		expect(readInterpolation("'\u{1F600}'", 'vue')).toStrictEqual([{ type: 'text', text: '\u{1F600}' }]);
		expect(readInterpolation('a', 'vue')).toStrictEqual([{ type: 'unknown', markups: [] }]);
	});

	test('calls a name, a member of one, or something else', () => {
		expect(readCalled('a()')).toStrictEqual([['a']]);
		expect(readCalled('a.b?.()')).toStrictEqual([['a', 'b']]);
		expect(readCalled('a()()')).toStrictEqual([null]);
	});
});

describe('the tagged template literals of a source', () => {
	test('are found, with the offsets in code units', () => {
		expect(readTaggedTemplates("'\u{1F600}'; <T>a.html`b${c}`; `d`")).toStrictEqual([
			{ name: 'html', content: [16, 21], expressions: [[17, 21]] },
		]);
		expect(readTaggedTemplates('')).toStrictEqual([]);
	});

	test('are none in a source with a syntax error, which is given in their place', () => {
		expect(readTaggedTemplates("'\u{1F600}'; a.;")).toStrictEqual({ message: expect.any(String), offset: 8 });
	});
});

describe('the resolution of a module', () => {
	const filesOf = (texts: Readonly<Record<string, string>>, isCaseSensitive = true) => {
		const asked: string[] = [];
		const nameOf = (path: string) => (isCaseSensitive ? path : path.toLowerCase());
		return {
			asked,
			isCaseSensitive,
			isFile: (path: string) => {
				asked.push(path);
				return nameOf(path) in texts;
			},
			isDirectory: (path: string) => Object.keys(texts).some(file => file.startsWith(`${nameOf(path)}/`)),
			readFile: (path: string) => texts[nameOf(path)] ?? null,
			realPath: (path: string) => path,
			findPackage: (): string | null | undefined => undefined,
		};
	};
	const project = {
		'/a/tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./b/*"] } } }',
		'/a/b/c.tsx': '',
		'/a/p.tsx': '',
	};

	test('gives the file, and the config that says where it is', () => {
		clearResolver();
		const files = filesOf(project);
		expect(resolveModule('/a/p.tsx', '@/c', files)).toStrictEqual({
			file: '/a/b/c.tsx',
			configs: ['/a/tsconfig.json'],
		});
		expect(resolveModule('/a/p.tsx', './none', files)).toMatchObject({ file: null });
		expect(isPackageSpecifier('/a/p.tsx', 'react', files)).toStrictEqual({
			isPackage: true,
			configs: ['/a/tsconfig.json'],
		});
		expect(isPackageSpecifier('/a/p.tsx', '@/c', files)).toMatchObject({ isPackage: false });
	});

	test.each([
		[String.raw`/^@\//`, '/a/b/', '@/c'],
		['/^~/', '/a/b/', '~c'],
		['/~([^/])/', '/a/b/$1', '~c'],
		[String.raw`/^#(?<dir>\w+)\/(.*)$/`, '/a/$<dir>/$2', '#b/c'],
		['/^UI$/i', '/a/b/c', 'ui'],
		[String.raw`/^@(?=\/)/`, '/a/b', '@/c'],
		['/x$/', 'c', './b/x'],
		['/^@$/', '$$', '@', '/a/node_modules/$/index.ts'],
	])('runs the regular expression of an alias of Vite: %s', (find, replacement, specifier, file = '/a/b/c.tsx') => {
		clearResolver();
		const alias = `[{ find: ${find}, replacement: '${replacement}' }]`;
		const files = filesOf({
			'/a/vite.config.ts': `export default { resolve: { alias: ${alias} } }`,
			'/a/b/c.tsx': '',
			'/a/node_modules/$/index.ts': '',
			'/a/p.tsx': '',
		});
		expect(resolveModule('/a/p.tsx', specifier, files)).toStrictEqual({
			file,
			configs: ['/a/vite.config.ts'],
		});
	});

	test('passes over an alias whose regular expression is not valid', () => {
		clearResolver();
		const alias = "[{ find: /^@(/, replacement: '/a/x' }, { find: '@', replacement: '/a/b' }]";
		const files = filesOf({
			'/a/vite.config.ts': `export default { resolve: { alias: ${alias} } }`,
			'/a/b/c.tsx': '',
		});
		expect(resolveModule('/a/p.tsx', '@/c', files)).toStrictEqual({
			file: '/a/b/c.tsx',
			configs: ['/a/vite.config.ts'],
		});
	});

	test.each([
		[true, null],
		[false, '/a/b/C.tsx'],
	])('compares the names of files as the file system does, which is case-sensitive: %s', (isCaseSensitive, file) => {
		clearResolver();
		expect(resolveModule('/a/p.tsx', './b/C', filesOf(project, isCaseSensitive))).toMatchObject({ file });
	});

	test('asks for a file again only after it is told to forget', () => {
		clearResolver();
		const files = filesOf(project);
		resolveModule('/a/p.tsx', './b/c', files);
		const { length } = files.asked;
		expect(length).toBeGreaterThan(0);
		resolveModule('/a/p.tsx', './b/c', files);
		expect(files.asked).toHaveLength(length);
		clearResolver();
		resolveModule('/a/p.tsx', './b/c', files);
		expect(files.asked).toHaveLength(length * 2);
	});

	test('asks where Yarn has a package', () => {
		clearResolver();
		const asked: (readonly string[])[] = [];
		const files = {
			...filesOf({ ...project, '/q/index.ts': '' }),
			findPackage: (...given: readonly string[]) => {
				asked.push(given);
				return '/q/';
			},
		};
		expect(resolveModule('/a/p.tsx', 'q', files)).toMatchObject({ file: '/q/index.ts' });
		expect(asked[0]).toStrictEqual(['q', '/a']);
	});

	test('throws what the file system throws, and can be asked again', () => {
		clearResolver();
		const thrown = new RangeError('a');
		const files = filesOf(project);
		const broken = {
			...files,
			isFile: () => {
				throw thrown;
			},
		};
		expect(() => resolveModule('/a/p.tsx', './b/c', broken)).toThrow(thrown);
		expect(resolveModule('/a/p.tsx', './b/c', files)).toMatchObject({ file: '/a/b/c.tsx' });
	});
});
