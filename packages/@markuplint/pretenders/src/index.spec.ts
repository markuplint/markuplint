import { mkdir, writeFile, mkdtemp, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { waitForNextTimeStamp } from '@markuplint/test-tools/disk-clock';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

import {
	autoScan,
	clearPretenderCaches,
	disambiguatePretenders,
	notePretenderFileWritten,
	jsxScanner,
	scan,
} from './index.js';

describe('clearPretenderCaches (long-running processes)', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-clear-cache-'));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('picks up a renamed default export across a re-scan', async () => {
		const targetFile = path.join(tmpDir, 'target.tsx');
		const importerFile = path.join(tmpDir, 'importer.tsx');
		await writeFile(targetFile, 'export default function Item() { return <button>x</button>; }');
		await writeFile(importerFile, "import Item from './target';\nexport const E = () => <Item>x</Item>;");

		const before = await jsxScanner([targetFile, importerFile], { cwd: tmpDir });
		expect(before.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'button',
			slots: null,
			contents: [{ text: 'x' }],
		});

		// Rename the default-exported declaration. Without cache invalidation,
		// resolution keeps looking up the map key for the old local name
		// ("Item"), which no longer exists after the rename, leaving `E`
		// unresolved instead of picking up the new declaration.
		await writeFile(targetFile, 'export default function Widget() { return <span>x</span>; }');
		const stale = await jsxScanner([targetFile, importerFile], { cwd: tmpDir });
		expect(stale.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'Item',
			slots: null,
			contents: [{ text: 'x' }],
		});

		clearPretenderCaches();

		const fresh = await jsxScanner([targetFile, importerFile], { cwd: tmpDir });
		expect(fresh.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'span',
			slots: null,
			contents: [{ text: 'x' }],
		});
	});
});

describe('the record that clearPretenderCaches gives (a host that cannot watch the files)', () => {
	let tmpDir: string;

	const write = async (files: Readonly<Record<string, string>>) => {
		for (const [name, content] of Object.entries(files)) {
			await mkdir(path.dirname(path.join(tmpDir, name)), { recursive: true });
			await writeFile(path.join(tmpDir, name), content);
		}
	};

	/** Writes the files of a project that is not touched while it is read, and starts the record. */
	const start = async (files: Readonly<Record<string, string>>) => {
		await write(files);
		await waitForNextTimeStamp();
		vi.setSystemTime(Date.now() + 10_000);
		return clearPretenderCaches();
	};

	const aliases = JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } });
	const viteAlias = "export default { resolve: { alias: { '@': '/src' } } };";
	const solution = {
		'tsconfig.json': JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
		'tsconfig.app.json': JSON.stringify({
			compilerOptions: { composite: true, paths: { '@/*': ['./src/*'] } },
			include: ['src'],
		}),
	};

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-disk-record-'));
		vi.useFakeTimers({ toFake: ['Date'] });
	});

	afterEach(async () => {
		vi.useRealTimers();
		await rm(tmpDir, { recursive: true, force: true });
	});

	const component = (name: string, element: string) =>
		`export const ${name} = ({ children }) => <${element}>{children}</${element}>;`;

	describe('a scan', () => {
		test.each([
			['a component changes', false, { 'ui/A.tsx': component('A', 'p') }],
			['a component of Vue changes', false, { 'ui/B.vue': '<template><p><slot /></p></template>' }],
			['a component that one imports changes', false, { 'parts/C.tsx': component('C', 'p') }],
			['the module that an import did not find is made', false, { 'later/D.tsx': component('D', 'p') }],
			['a module that comes before the imported one is made', false, { 'parts/C.ts': component('C', 'p') }],
			['the project config is made', false, { 'ui/tsconfig.json': aliases }],
			['the Vite config is made', false, { 'ui/vite.config.ts': viteAlias }],
			['another file is made next to the components', true, { 'ui/a.css': '', 'later/a.css': '' }],
		])('%s', async (_, isCurrent, change) => {
			const record = await start({
				'ui/A.tsx':
					'import { C } from "../parts/C"; import { D } from "../later/D"; export const A = () => <D />;',
				'ui/B.vue': '<template><button><slot /></button></template>',
				'parts/C.tsx': component('C', 'button'),
				'later/empty.txt': '',
			});
			await scan([path.join(tmpDir, 'ui/A.tsx'), path.join(tmpDir, 'ui/B.vue')]);
			expect(record.isCurrent()).toBe(true);
			await write(change);
			expect(record.isCurrent()).toBe(isCurrent);
		});
	});

	describe('a file with its imports', () => {
		const source = `
			import { A } from '@/ui';
			import { D } from './later/D';
			import B from '@/ui/B.vue';
			export const Page = () => <A><B /><D /></A>;
		`;

		test.each([
			['a component changes', false, { 'src/ui/A.tsx': component('A', 'p') }],
			['a component of Vue changes', false, { 'src/ui/B.vue': '<template><p><slot /></p></template>' }],
			['a file that exports it from another changes', false, { 'src/ui/index.ts': '' }],
			['the module that an import did not find is made', false, { 'src/later/D.tsx': component('D', 'p') }],
			['the project config changes', false, { 'tsconfig.json': '{}' }],
			['a nearer project config is made', false, { 'src/tsconfig.json': '{}' }],
			['a Vite config is made', false, { 'vite.config.js': viteAlias }],
			['the file itself is saved, whose text the caller has', true, { 'src/Page.tsx': source }],
		])('%s', async (_, isCurrent, change) => {
			const record = await start({
				'tsconfig.json': aliases,
				'src/Page.tsx': '',
				'src/ui/index.ts': 'export { A } from "./A";',
				'src/ui/A.tsx': component('A', 'button'),
				'src/ui/B.vue': '<template><button><slot /></button></template>',
				'src/later/empty.txt': '',
			});
			await autoScan(path.join(tmpDir, 'src/Page.tsx'), source);
			expect(record.isCurrent()).toBe(true);
			await write(change);
			expect(record.isCurrent()).toBe(isCurrent);
		});
	});

	test('a package of the workspace, which an import did not find, is linked', async () => {
		const record = await start({
			'packages/ui/package.json': '{ "name": "@org/ui", "exports": "./index.tsx" }',
			'packages/ui/index.tsx': component('A', 'p'),
			'app/Page.tsx': '',
		});
		const read = () =>
			autoScan(
				path.join(tmpDir, 'app/Page.tsx'),
				'import { A } from "@org/ui"; export const Page = () => <A />;',
			);
		expect(await read()).toStrictEqual([expect.objectContaining({ selector: 'Page' })]);
		expect(record.isCurrent()).toBe(true);
		await mkdir(path.join(tmpDir, 'node_modules/@org'), { recursive: true });
		// A junction needs no privilege on Windows, and is a symbolic link elsewhere
		await symlink(path.join(tmpDir, 'packages/ui'), path.join(tmpDir, 'node_modules/@org/ui'), 'junction');
		expect(record.isCurrent()).toBe(false);
		clearPretenderCaches();
		expect(await read()).toContainEqual(expect.objectContaining({ selector: 'A' }));
	});

	test.each([
		['the project config that it refers to', { 'tsconfig.app.json': '{}' }],
		['a file that exports the component from another', { 'src/ui/index.ts': '' }],
	])('the component that a name is: %s changes', async (_, change) => {
		const record = await start({ ...solution, 'src/ui/index.ts': 'export { A } from "./A";', 'src/Page.tsx': '' });
		const pretenders = ['A', 'B'].map(name => ({
			selector: 'A',
			as: 'p',
			filePath: path.join(tmpDir, 'src/ui', `${name}.tsx`),
		}));
		await disambiguatePretenders(pretenders, {
			filePath: path.join(tmpDir, 'src/Page.tsx'),
			sourceCode: 'import { A } from "@/ui"; export const Page = () => <A />;',
			cwd: tmpDir,
		});
		expect(record.isCurrent()).toBe(true);
		await write(change);
		expect(record.isCurrent()).toBe(false);
	});

	test.each([
		['tsconfig.json', '{}', aliases],
		['vite.config.cjs', 'module.exports = {};', viteAlias.replace('export default', 'module.exports =')],
		...['js', 'mjs', 'ts', 'mts', 'cts'].map(
			extension => [`vite.config.${extension}`, 'export default {};', viteAlias] as const,
		),
	] as const)('the host writes %s, which says where an import leads', async (name, before, after) => {
		await start({
			[name]: before,
			'src/Page.tsx': '',
			'src/A.tsx': component('A', 'button'),
		});
		const read = () =>
			autoScan(path.join(tmpDir, 'src/Page.tsx'), 'import { A } from "@/A"; export const Page = () => <A />;');
		expect(await read()).toStrictEqual([expect.objectContaining({ selector: 'Page' })]);
		await write({ [name]: after });
		expect(notePretenderFileWritten(path.join(tmpDir, name))).toBe(true);
		expect(await read()).toContainEqual(expect.objectContaining({ selector: 'A' }));
	});

	test('it ends with the next clear', () => {
		const record = clearPretenderCaches();
		expect(record.isCurrent()).toBe(true);
		clearPretenderCaches();
		expect(record.isCurrent()).toBe(false);
	});
});
