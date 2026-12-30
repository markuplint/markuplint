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

	test('are reported as what the result depends on, for each file', async () => {
		await write({ 'tsconfig.json': '{}', 'ui/A.tsx': component('A', 'p') });
		await wait();
		const store = createPretenderStore();
		const config = { scan: [{ files: at('ui/*.tsx') }] };
		for (const name of ['1.tsx', '2.tsx']) {
			const dependencies = new Set<string>();
			await store.resolve(config, { filePath: at(name), sourceCode: page('A') }, { dependencies });
			expect(dependencies).toStrictEqual(
				new Set(['ui/A.tsx', 'tsconfig.json'].map(file => at(file).replaceAll('\\', '/'))),
			);
		}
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

	test('are held however many files there are', async () => {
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
		expect(readsOf(read, 'ui/A.tsx')).toBe(1);
	});
});

describe('one run', () => {
	const config = { auto: true };

	test('asks the disk as seldom for the last of many files as for the first', async () => {
		const names = Array.from({ length: 60 }, (_, i) => `C${i}`);
		await write(Object.fromEntries(names.map(name => [`ui/${name}.tsx`, component(name, 'p')])));
		await wait();
		const store = createPretenderStore({ isOneRun: true });
		const stat = vi.spyOn(fs, 'statSync');
		const callsFor = async (some: readonly string[]) => {
			stat.mockClear();
			for (const name of some) {
				await elementsOf(store, config, `${name}.page.tsx`, page(name));
			}
			return stat.mock.calls.length;
		};
		await callsFor(names.slice(0, 20));
		expect(await callsFor(names.slice(40))).toBeLessThanOrEqual(await callsFor(names.slice(20, 40)));
	});

	test('sees what it has written itself', async () => {
		await write({ 'ui/A.tsx': component('A', 'p'), 'ui/index.ts': 'export { A } from "./A";' });
		await wait();
		const source = 'import { A } from "./ui"; export const Page = () => <A />;';
		for (const each of [config, { scan: [{ files: at('ui', '*.tsx') }] }]) {
			await write({ 'ui/A.tsx': component('A', 'p') });
			const store = createPretenderStore({ isOneRun: true });
			expect(await elementsOf(store, each, '1.tsx', source)).toContainEqual(['A', 'p']);
			await write({ 'ui/A.tsx': component('A', 'b') });
			store.noteWritten(at('ui/A.tsx'));
			expect(await elementsOf(store, each, '2.tsx', source)).toContainEqual(['A', 'b']);
		}
	});

	test('keeps the components when it has written a file that is none of them', async () => {
		await write({ 'ui/A.tsx': component('A', 'p'), '1.tsx': '' });
		await wait();
		const store = createPretenderStore({ isOneRun: true });
		const scan = { scan: [{ files: at('ui', '*.tsx') }] };
		const read = vi.spyOn(fs, 'readFileSync');
		await elementsOf(store, scan, '1.tsx', page('A'));
		await write({ '1.tsx': page('A') });
		store.noteWritten(at('1.tsx'));
		await elementsOf(store, scan, '2.tsx', page('A'));
		expect(readsOf(read, 'ui/A.tsx')).toBe(1);
	});

	test.each([
		['tsconfig.json', (dir: string) => JSON.stringify({ compilerOptions: { paths: { '@/*': [`./${dir}/*`] } } })],
		['vite.config.ts', (dir: string) => `export default { resolve: { alias: { '@': '/${dir}' } } };`],
	])('sees a project config that it has written: %s', async (name, configOf) => {
		await write({
			[name]: configOf('ui'),
			'ui/A.tsx': component('A', 'p'),
			'other/A.tsx': component('A', 'b'),
		});
		await wait();
		const store = createPretenderStore({ isOneRun: true });
		const source = 'import { A } from "@/A"; export const Page = () => <A />;';
		expect(await elementsOf(store, config, '1.tsx', source)).toContainEqual(['A', 'p']);
		await write({ [name]: configOf('other') });
		store.noteWritten(at(name));
		expect(await elementsOf(store, config, '2.tsx', source)).toContainEqual(['A', 'b']);
	});

	test('reads each file once with another run at the same time', async () => {
		await write({ 'tsconfig.json': '{}', 'ui/A.tsx': component('A', 'p') });
		await wait();
		const read = vi.spyOn(fs, 'readFileSync');
		const stores = [createPretenderStore({ isOneRun: true }), createPretenderStore({ isOneRun: true })];
		const results = await Promise.all(
			[1, 2, 3].flatMap(i => stores.map(store => elementsOf(store, config, `${i}.tsx`, page('A')))),
		);
		expect(new Set(results.map(result => JSON.stringify(result)))).toStrictEqual(
			new Set([
				JSON.stringify([
					['A', 'p'],
					['Page', 'p'],
				]),
			]),
		);
		expect(readsOf(read, 'tsconfig.json')).toBe(1);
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

describe('the components that are registered for a whole app', () => {
	const pageOfVue = '<template><Item /></template>';
	const row = (element: string) => `<template><${element}><slot /></${element}></template>`;

	beforeEach(async () => {
		await write({
			'main.ts': "import Item from './A.vue'; app.component('Item', Item);",
			'A.vue': row('li'),
			'B.vue': row('p'),
		});
		await wait();
	});

	test('are read again when the file that registers them or that of one has changed', async () => {
		const store = createPretenderStore();
		const config = { globalComponents: at('main.ts') };
		expect(await elementsOf(store, config, 'Page.vue', pageOfVue)).toStrictEqual([['Item', 'li']]);
		await write({ 'A.vue': row('dd') });
		await wait();
		expect(await elementsOf(store, config, 'Page.vue', pageOfVue)).toStrictEqual([['Item', 'dd']]);
		await write({ 'main.ts': "import Item from './B.vue'; app.component('Item', Item);" });
		await wait();
		expect(await elementsOf(store, config, 'Page.vue', pageOfVue)).toStrictEqual([['Item', 'p']]);
	});

	test('are read again when a file comes that a pattern stands for', async () => {
		const store = createPretenderStore();
		const config = { globalComponents: at('*.ts') };
		expect(await elementsOf(store, config, 'Page.vue', '<template><More /></template>')).toStrictEqual([]);
		await write({ 'more.ts': "app.component('More', () => import('./B.vue'));" });
		await wait();
		expect(await elementsOf(store, config, 'Page.vue', '<template><More /></template>')).toStrictEqual([
			['More', 'p'],
		]);
	});
});
