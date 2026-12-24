import fs from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { waitForNextTimeStamp } from '@markuplint/test-tools/disk-clock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { createPretenderStore } from './pretender-store.js';

type Config = NonNullable<Parameters<ReturnType<typeof createPretenderStore>['resolve']>[0]>;

let project = '';

const at = (...segments: string[]) => path.join(project, ...segments);

async function write(files: Readonly<Record<string, string>>) {
	for (const [name, content] of Object.entries(files)) {
		await mkdir(path.dirname(at(name)), { recursive: true });
		await writeFile(at(name), content);
	}
}

/**
 * Puts the clock of the process forward, so that what has been written is not recent. What is written next has another
 * time stamp, as it has after so long.
 */
async function wait() {
	await waitForNextTimeStamp();
	vi.setSystemTime(Date.now() + 10_000);
}

const component = (name: string, element: string) =>
	`export const ${name} = ({ children }) => <${element}>{children}</${element}>;`;

const page = (...names: string[]) =>
	`${names.map(name => `import { ${name} } from './ui/${name}';`).join('\n')} export const Page = () => <${names[0]} />;`;

/** What a file is given for each name, as `[selector, element]`. */
async function elementsOf(
	store: ReturnType<typeof createPretenderStore>,
	config: Config,
	name: string,
	sourceCode: string,
) {
	const pretenders = await store.resolve(config, { filePath: at(name), sourceCode });
	return pretenders.map(({ selector, as }) => [selector, typeof as === 'string' ? as : as?.element]);
}

/** How often a file was read since the spy was set. */
function readsOf(spy: { readonly mock: { readonly calls: readonly (readonly unknown[])[] } }, name: string) {
	const suffix = `/${name}`;
	return spy.mock.calls.filter(([file]) => String(file).replaceAll('\\', '/').endsWith(suffix)).length;
}

beforeEach(async () => {
	project = await realpath(await mkdtemp(path.join(os.tmpdir(), 'pretender-store-')));
	vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	await rm(project, { recursive: true, force: true });
});

test('a configuration without pretenders', async () => {
	const store = createPretenderStore();
	expect(await store.resolve(undefined, { filePath: at('page.tsx'), sourceCode: '' })).toStrictEqual([]);
});

describe('the components that several files have', () => {
	test('are read once by a scan', async () => {
		await write({ 'tsconfig.json': '{}', 'ui/A.tsx': component('A', 'p'), 'ui/deep/B.tsx': component('B', 'b') });
		await wait();
		const store = createPretenderStore();
		const read = vi.spyOn(fs, 'readFileSync');
		for (const name of ['1.tsx', '2.tsx', '3.tsx']) {
			expect(await elementsOf(store, { scan: [{ files: at('ui/**/*.tsx') }] }, name, page('A'))).toStrictEqual([
				['A', 'p'],
				['B', 'b'],
			]);
		}
		expect(['ui/A.tsx', 'ui/deep/B.tsx', 'tsconfig.json'].map(name => readsOf(read, name))).toStrictEqual([
			1, 1, 1,
		]);
	});

	test('are parsed once for the files that import them, and the project config is read once', async () => {
		await write({ 'tsconfig.json': '{}', 'ui/A.tsx': component('A', 'p'), 'ui/B.tsx': component('B', 'b') });
		await wait();
		const store = createPretenderStore();
		const read = vi.spyOn(fs, 'readFileSync');
		expect(await elementsOf(store, { auto: true }, '1.tsx', page('A'))).toContainEqual(['A', 'p']);
		expect(await elementsOf(store, { auto: true }, '2.tsx', page('B', 'A'))).toStrictEqual([
			['A', 'p'],
			['B', 'b'],
			['Page', 'b'],
		]);
		expect(readsOf(read, 'tsconfig.json')).toBe(1);
	});

	test('are read once for each configuration, whichever file has it', async () => {
		await write({ 'a/A.tsx': component('A', 'p'), 'b/A.tsx': component('A', 'b') });
		await wait();
		const store = createPretenderStore();
		const read = vi.spyOn(fs, 'readFileSync');
		const configs = ['a', 'b'].map(directory => ({ scan: [{ files: at(directory, '*.tsx') }] }));
		for (const name of ['1.html', '2.html']) {
			expect(await elementsOf(store, configs[0]!, name, '')).toStrictEqual([['A', 'p']]);
			expect(await elementsOf(store, configs[1]!, name, '')).toStrictEqual([['A', 'b']]);
		}
		expect([readsOf(read, 'a/A.tsx'), readsOf(read, 'b/A.tsx')]).toStrictEqual([1, 1]);
	});

	test('are those of the working directory, which a relative path is of', async () => {
		await write({ 'a/A.tsx': component('A', 'p'), 'b/A.tsx': component('A', 'b') });
		await wait();
		const store = createPretenderStore();
		const config = { scan: [{ files: './*.tsx' }] };
		// It is not mocked: `path.resolve()` of Bun does not call `process.cwd()`
		const initial = process.cwd();
		try {
			for (const [directory, element] of [
				['a', 'p'],
				['b', 'b'],
				['a', 'p'],
			] as const) {
				process.chdir(at(directory));
				expect(await elementsOf(store, config, 'page.html', '')).toStrictEqual([['A', element]]);
			}
		} finally {
			process.chdir(initial);
		}
	});

	test('are not held for more files than a limit', async () => {
		await write({ 'ui/A.tsx': component('A', 'p') });
		await wait();
		const store = createPretenderStore();
		const read = vi.spyOn(fs, 'readFileSync');
		const config = { scan: [{ files: at('ui', '*.tsx') }] };
		for (let i = 0; i < 100; i++) {
			await store.resolve(config, { filePath: at(`${i}.tsx`), sourceCode: '' });
		}
		expect(readsOf(read, 'ui/A.tsx')).toBe(1);
		await store.resolve(config, { filePath: at('100.tsx'), sourceCode: '' });
		expect(readsOf(read, 'ui/A.tsx')).toBe(2);
	});
});

describe('a change between two files', () => {
	const files = {
		'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./ui/*'] } } }),
		'ui/A.tsx': 'import { C } from "../later/C"; export const A = () => <C />;',
		'ui/x/index.ts': 'export { X } from "./X1";',
		'ui/x/X1.tsx': component('X', 'p'),
		'ui/x/X2.tsx': component('X', 'b'),
		'later/readme.txt': '',
	};

	test.each<[string, Readonly<Record<string, string>>, readonly (readonly string[])[]]>([
		[
			'of a component',
			{ 'ui/A.tsx': component('A', 'i') },
			[
				['A', 'i'],
				['X', 'p'],
			],
		],
		[
			'of the file that exports one from another',
			{ 'ui/x/index.ts': 'export { X } from "./X2";' },
			[
				['A', 'C'],
				['X', 'b'],
			],
		],
		[
			'by a component where the files are looked for',
			{ 'ui/y/Y.tsx': component('Y', 'u') },
			[
				['A', 'C'],
				['X', 'p'],
				['Y', 'u'],
			],
		],
		[
			'by the module that an import did not find',
			{ 'later/C.tsx': component('C', 's') },
			[
				['A', 's'],
				['C', 's'],
				['X', 'p'],
			],
		],
	])('%s', async (_, change, after) => {
		await write(files);
		await wait();
		const store = createPretenderStore();
		const config = { scan: [{ files: at('ui/**/*.tsx') }] };
		const source = 'import { X } from "@/x"; export const Page = () => <X />;';
		const before = [
			['A', 'C'],
			['X', 'p'],
		];
		expect(await elementsOf(store, config, 'page.tsx', source)).toStrictEqual(before);
		expect(await elementsOf(store, config, 'page.tsx', source)).toStrictEqual(before);
		await write(change);
		expect(await elementsOf(store, config, 'page.tsx', source)).toStrictEqual(after);
	});

	test('that removes a component', async () => {
		await write(files);
		await wait();
		const store = createPretenderStore();
		const config = { scan: [{ files: at('ui/x/*.tsx') }] };
		expect(await elementsOf(store, config, 'a.html', '')).toStrictEqual([
			['X', 'p'],
			['X', 'b'],
		]);
		await rm(at('ui/x/X1.tsx'));
		expect(await elementsOf(store, config, 'a.html', '')).toStrictEqual([['X', 'b']]);
	});

	test.each([
		['a file', 'later/D.tsx'],
		['a pattern in a directory', 'none/deep/*.tsx'],
		['a pattern in several directories', '{none,later}/**/D.tsx'],
	])('that makes %s which the configuration names', async (_, pattern) => {
		await write(files);
		await wait();
		const store = createPretenderStore();
		const config = { scan: [{ files: at(pattern) }] };
		expect(await elementsOf(store, config, 'a.html', '')).toStrictEqual([]);
		await write({ 'later/D.tsx': component('D', 'p'), 'none/deep/D.tsx': component('D', 'p') });
		expect(await elementsOf(store, config, 'a.html', '')).toContainEqual(['D', 'p']);
	});

	test('of the configuration', async () => {
		await write(files);
		await wait();
		const store = createPretenderStore();
		const scan = [{ files: at('ui/x/X1.tsx') }];
		expect(await elementsOf(store, { scan }, 'a.html', '')).toStrictEqual([['X', 'p']]);
		expect(await elementsOf(store, { scan, data: [{ selector: 'Y', as: 'b' }] }, 'a.html', '')).toStrictEqual([
			['Y', 'b'],
			['X', 'p'],
		]);
	});
});

test('files that are resolved at the same time are given their own', async () => {
	await write({
		'ui/A.tsx': component('T', 'p'),
		'ui/B.tsx': component('T', 'b'),
		'1.tsx': '',
	});
	await wait();
	const store = createPretenderStore();
	const config = { scan: [{ files: at('ui/*.tsx') }] };
	const source = (name: string) => `import { T } from "./ui/${name}"; export const Page = () => <T />;`;
	const results = await Promise.all(
		['A', 'B', 'A', 'B'].map((name, i) => elementsOf(store, config, `${i}.tsx`, source(name))),
	);
	expect(results).toStrictEqual([[['T', 'p']], [['T', 'b']], [['T', 'p']], [['T', 'b']]]);
});
