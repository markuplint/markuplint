import { mkdir, readFile, realpath, writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { Pretender } from '@markuplint/ml-config';

import { test, expect, describe, beforeEach, afterEach, vi } from 'vitest';

import {
	createPretenderResolver,
	disambiguatePretendersForFile,
	hasResolvableCollision,
	invalidatePretenderResolutionCaches,
	resolvePretenders,
} from './resolve-pretenders.js';

const readFileForTest = (filePath: string) => readFile(filePath, 'utf8');

test('files — filePath is rebased to be absolute, relative to the pretenders JSON file itself', async () => {
	const reactDir = path.resolve(import.meta.dirname, '..', '..', '..', '@markuplint-test', 'react');
	const pretenders = await resolvePretenders({
		files: [path.resolve(reactDir, 'pretenders.json')],
	});
	expect(pretenders).toStrictEqual([
		{
			selector: 'Sample',
			as: 'div',
			filePath: `${path.resolve(reactDir, 'sample.jsx')}:1:16`,
		},
	]);
});

test('imports — falls back to pretenders.json when package.json has no pretenders field', async () => {
	// @markuplint-test/react has no "pretenders" field in package.json,
	// so the resolver falls back to reading pretenders.json
	const pretenders = await resolvePretenders({
		imports: ['@markuplint-test/react'],
	});
	expect(pretenders).toStrictEqual([
		{
			selector: 'Sample',
			as: 'div',
			filePath: 'sample.jsx:1:16',
		},
	]);
});

test('scan with file path', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const pretenders = await resolvePretenders({
		scan: [
			{
				files: path.resolve(fixtureDir, 'template', 'SimpleButton.vue'),
			},
		],
	});
	expect(pretenders).toStrictEqual([expect.objectContaining({ selector: 'SimpleButton' })]);
});

test('scan with ignoreComponentNames', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const pretenders = await resolvePretenders({
		scan: [
			{
				files: path.resolve(fixtureDir, 'template', 'SimpleButton.vue'),
				ignoreComponentNames: ['SimpleButton'],
			},
		],
	});
	expect(pretenders).toStrictEqual([]);
});

test('scan combined with inline data', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const pretenders = await resolvePretenders({
		data: [{ selector: 'InlineComp', as: 'span' }],
		scan: [
			{
				files: path.resolve(fixtureDir, 'template', 'SimpleButton.vue'),
			},
		],
	});
	const selectors = pretenders.map(p => p.selector);
	expect(selectors).toContain('InlineComp');
	expect(selectors).toContain('SimpleButton');
});

test('scan with empty glob match', async () => {
	const pretenders = await resolvePretenders({
		scan: [
			{
				files: '/nonexistent-path/**/*.vue',
			},
		],
	});
	expect(pretenders).toStrictEqual([]);
});

test('scan with files as string[] (array of patterns)', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const pretenders = await resolvePretenders({
		scan: [
			{
				files: [path.resolve(fixtureDir, 'template', 'SimpleButton.vue'), path.resolve(fixtureDir, '002.tsx')],
			},
		],
	});
	const selectors = pretenders.map(p => p.selector);
	expect(selectors).toContain('SimpleButton');
	expect(selectors).toContain('FooBar');
});

test('imports fallback: reads pretenders field from package.json', async () => {
	const pretenders = await resolvePretenders({
		imports: ['@markuplint-test/react-pkg-pretenders'],
	});
	expect(pretenders).toStrictEqual([
		{
			selector: 'PkgButton',
			as: 'button',
			filePath: 'pkg-button.jsx:1:10',
		},
	]);
});

test('scan — filePath is rebased to be absolute, relative to the scan cwd', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const target = path.resolve(fixtureDir, 'template', 'SimpleButton.vue');
	const pretenders = await resolvePretenders({
		scan: [{ files: target }],
	});
	expect(pretenders).toHaveLength(1);
	expect(pretenders[0]!.filePath?.startsWith(`${target}:`)).toBe(true);
});

test('scan — on Windows, a pattern with backslashes as the path separator matches, as an absolute path is written there', async () => {
	const fixtureDir = path.resolve(
		import.meta.dirname,
		'..',
		'..',
		'..',
		'@markuplint',
		'pretenders',
		'test',
		'fixtures',
	);
	const target = path.resolve(fixtureDir, 'template', 'SimpleButton.vue');
	const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
	// `platform` is a data property on Node and an accessor on Deno, so the replacement is spelled out.
	Object.defineProperty(process, 'platform', {
		value: 'win32',
		writable: true,
		enumerable: platform.enumerable,
		configurable: true,
	});
	try {
		const pretenders = await resolvePretenders({
			scan: [{ files: target.split(path.sep).join('\\') }],
		});
		expect(pretenders.map(p => p.selector)).toStrictEqual(['SimpleButton']);
	} finally {
		Object.defineProperty(process, 'platform', platform);
	}
});

// Windows has no backslash escape in a glob: `\` is its path separator there.
test.runIf(process.platform !== 'win32')(
	'scan — elsewhere, a backslash in a pattern stays an escape, as in a directory named by brackets',
	async () => {
		const tmpDir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'resolve-pretenders-escape-')));
		try {
			await mkdir(path.join(tmpDir, '[id]'));
			await writeFile(path.join(tmpDir, '[id]', 'Item.tsx'), 'export const Item = () => <li>item</li>;');
			const pretenders = await resolvePretenders({
				scan: [{ files: `${tmpDir}/\\[id\\]/*.tsx` }],
			});
			expect(pretenders.map(p => p.selector)).toStrictEqual(['Item']);
		} finally {
			await rm(tmpDir, { recursive: true, force: true });
		}
	},
);

test('data — a relative filePath is rebased to be absolute, relative to the cwd, keeping its line and column', async () => {
	const pretenders = await resolvePretenders({
		data: [{ selector: 'Item', as: 'li', filePath: './Item.tsx:1:17' }],
	});
	expect(pretenders).toStrictEqual([{ selector: 'Item', as: 'li', filePath: `${path.resolve('Item.tsx')}:1:17` }]);
});

test('data — a relative filePath without a line and column is rebased as well', async () => {
	const pretenders = await resolvePretenders({
		data: [{ selector: 'Bare', as: 'li', filePath: './Bare.tsx' }],
	});
	expect(pretenders).toStrictEqual([{ selector: 'Bare', as: 'li', filePath: path.resolve('Bare.tsx') }]);
});

test('data — an absolute filePath is kept as it is', async () => {
	const filePath = `${path.resolve('/abs/Abs.tsx')}:2:3`;
	const pretenders = await resolvePretenders({ data: [{ selector: 'Abs', as: 'li', filePath }] });
	expect(pretenders).toStrictEqual([{ selector: 'Abs', as: 'li', filePath }]);
});

test('data — an entry without a filePath is kept as it is', async () => {
	const pretenders = await resolvePretenders({ data: [{ selector: 'NoPath', as: 'li' }] });
	expect(pretenders).toStrictEqual([{ selector: 'NoPath', as: 'li' }]);
});

const collisionDir = path.resolve(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'@markuplint',
	'pretenders',
	'test',
	'fixtures',
	'collision',
);

test('disambiguatePretendersForFile leaves an unambiguous list untouched (same reference — fast path)', async () => {
	const pretenders = [{ selector: 'Solo', as: 'div', filePath: `${path.resolve(collisionDir, 'a.tsx')}:1:1` }];
	const result = await disambiguatePretendersForFile(
		path.resolve(collisionDir, 'whatever.tsx'),
		'export {};',
		pretenders,
	);
	expect(result).toBe(pretenders);
});

test('hasResolvableCollision (deprecated, no longer a gate) keeps reporting a collision whatever the selector name shape', () => {
	// `disambiguatePretendersForFile` no longer gates on it, but it is public API: its
	// result stays as it was until it is removed in the next major version.
	const pretenders = [
		{ selector: '123-not-a-plain-identifier', as: 'div', filePath: '/a.tsx:1:1' },
		{ selector: '123-not-a-plain-identifier', as: 'span', filePath: '/b.tsx:1:1' },
	];
	expect(hasResolvableCollision(pretenders)).toBe(true);
});

test('disambiguatePretendersForFile resolves a collision via the target file import', async () => {
	const cFile = path.resolve(collisionDir, 'c.tsx');
	const sourceCode = await readFileForTest(cFile);
	const pretenders: Pretender[] = [
		{
			selector: 'Item',
			as: { element: 'button', slots: true, inheritAttrs: true },
			filePath: `${path.resolve(collisionDir, 'a.tsx')}:2:14`,
		},
		{
			selector: 'Item',
			as: { element: 'li', slots: true, inheritAttrs: true },
			filePath: `${path.resolve(collisionDir, 'b.tsx')}:2:14`,
		},
	];
	const result = await disambiguatePretendersForFile(cFile, sourceCode, pretenders);
	expect(result).toHaveLength(1);
	expect(result[0]!.as).toStrictEqual({ element: 'button', slots: true, inheritAttrs: true });
});

test('disambiguatePretendersForFile follows a star re-export when the working directory sits under node_modules', async () => {
	const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'disambiguate-for-file-'));
	const root = path.join(tmpDir, 'node_modules', 'app');
	const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
	try {
		await mkdir(root, { recursive: true });
		await writeFile(path.join(root, 'a.tsx'), 'export const Item = () => <button />;');
		await writeFile(path.join(root, 'b.tsx'), 'export const Item = () => <li />;');
		await writeFile(path.join(root, 'barrel.ts'), "export * from './a';");
		const pretenders = [
			{ selector: 'Item', as: 'li', filePath: `${path.join(root, 'b.tsx')}:1:14` },
			{ selector: 'Item', as: 'button', filePath: `${path.join(root, 'a.tsx')}:1:14` },
		];

		const result = await disambiguatePretendersForFile(
			path.join(root, 'page.tsx'),
			"import { Item } from './barrel';\nexport const Page = () => <Item />;",
			pretenders,
		);

		expect(result.map(p => p.as)).toStrictEqual(['button']);
	} finally {
		cwd.mockRestore();
		await rm(tmpDir, { recursive: true, force: true });
	}
});

test('disambiguatePretendersForFile returns a list of hand-written entries as it is, as nothing in it is scanned', async () => {
	const pretenders = [{ selector: 'Button', as: 'button' }];

	const result = await disambiguatePretendersForFile(
		'/project/page.tsx',
		"import { Button } from 'ui-lib';\nexport const Page = () => <Button />;",
		pretenders,
	);

	expect(result).toBe(pretenders);
});

test('disambiguatePretendersForFile drops the only scanned component of a name that the file imports from a package', async () => {
	const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'disambiguate-for-file-package-'));
	const cwd = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
	try {
		await writeFile(path.join(tmpDir, 'Button.tsx'), 'export const Button = () => <a />;');
		const pretenders = [{ selector: 'Button', as: 'a', filePath: `${path.join(tmpDir, 'Button.tsx')}:1:14` }];

		const result = await disambiguatePretendersForFile(
			path.join(tmpDir, 'page.tsx'),
			"import { Button } from 'ui-lib';\nexport const Page = () => <Button />;",
			pretenders,
		);

		expect(result).toStrictEqual([]);
	} finally {
		cwd.mockRestore();
		await rm(tmpDir, { recursive: true, force: true });
	}
});

describe('auto (on-demand import-graph resolution)', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'file-resolver-pretenders-auto-'));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('resolves via the entry file import graph when auto is on and context is given', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		const sourceCode = "import { Child } from './Child';\nexport const Entry = () => <Child />;";

		const pretenders = await resolvePretenders({ auto: true }, { filePath: entryPath, sourceCode });

		expect(pretenders.find(p => p.selector === 'Child')).toMatchObject({ as: { element: 'button', slots: null } });
	});

	test('`auto: { depth }` limits how far the import graph is walked', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		await writeFile(path.join(tmpDir, 'Inner.tsx'), 'export const Inner = () => <button>x</button>;');
		await writeFile(
			path.join(tmpDir, 'Outer.tsx'),
			"import { Inner } from './Inner';\nexport const Outer = () => <Inner />;",
		);
		const sourceCode = "import { Outer } from './Outer';\nexport const Entry = () => <Outer />;";

		const shallow = await resolvePretenders({ auto: { depth: 1 } }, { filePath: entryPath, sourceCode });
		const deep = await resolvePretenders({ auto: {} }, { filePath: entryPath, sourceCode });

		expect(shallow.some(p => p.selector === 'Outer')).toBe(true);
		expect(shallow.some(p => p.selector === 'Inner')).toBe(false);
		expect(deep.some(p => p.selector === 'Inner')).toBe(true);
	});

	test('is a no-op when context is not given, even if auto is on', async () => {
		const pretenders = await resolvePretenders({ auto: true });
		expect(pretenders).toStrictEqual([]);
	});

	test('is a no-op when auto is off, even if context is given', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		const sourceCode = "import { Child } from './Child';\nexport const Entry = () => <Child />;";

		const pretenders = await resolvePretenders({ auto: false }, { filePath: entryPath, sourceCode });

		expect(pretenders).toStrictEqual([]);
	});

	test('inline data for the same selector is kept, not replaced by the auto-scanned entry', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		const sourceCode = "import { Child } from './Child';\nexport const Entry = () => <Child />;";

		const pretenders = await resolvePretenders(
			{ auto: true, data: [{ selector: 'Child', as: 'span' }] },
			{ filePath: entryPath, sourceCode },
		);

		const childEntries = pretenders.filter(p => p.selector === 'Child');
		expect(childEntries[0]).toStrictEqual({ selector: 'Child', as: 'span' });
		expect(childEntries).toHaveLength(2);
	});

	test('dedupe does not collide across a differently-split (selector, filePath) pair that joins to the same string', async () => {
		// A filename containing a space gives the auto-resolved entry's joined
		// "selector filePath" string a second space to split on, besides the
		// one dedupe itself inserts. A plain-string-delimited key (the bug this
		// pins down: `${selector} ${filePath}`) would treat a `data` entry
		// split at that other space as the SAME key as the real Child entry
		// and silently drop Child — even though the two pairs are genuinely
		// different. `JSON.stringify([selector, filePath])` can't collide this
		// way because the delimiter is never a literal character either side
		// could contain.
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'My Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		const sourceCode = "import { Child } from './My Child';\nexport const Entry = () => <Child />;";

		const autoOnly = await resolvePretenders({ auto: true }, { filePath: entryPath, sourceCode });
		const childEntry = autoOnly.find(p => p.selector === 'Child')!;
		const joined = `Child ${childEntry.filePath}`; // 'Child <tmpDir>/My Child.tsx:1:13'
		const secondSpaceIndex = joined.indexOf(' ', joined.indexOf(' ') + 1);
		const altSelector = joined.slice(0, secondSpaceIndex); // 'Child <tmpDir>/My'
		const altFilePath = joined.slice(secondSpaceIndex + 1); // 'Child.tsx:1:13'

		const pretenders = await resolvePretenders(
			{ auto: true, data: [{ selector: altSelector, as: 'span', filePath: altFilePath }] },
			{ filePath: entryPath, sourceCode },
		);

		expect(pretenders.filter(p => p.selector === 'Child')).toHaveLength(1);
		expect(pretenders.filter(p => p.selector === altSelector)).toHaveLength(1);
	});

	test('does not duplicate an entry that scan and auto both discover for the same file', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		const sourceCode = "import { Child } from './Child';\nexport const Entry = () => <Child />;";

		const pretenders = await resolvePretenders(
			{ auto: true, scan: [{ files: childPath }] },
			{ filePath: entryPath, sourceCode },
		);

		expect(pretenders.filter(p => p.selector === 'Child')).toHaveLength(1);
	});
});

describe('globalComponents (the components that are registered for a whole app of Vue)', () => {
	let tmpDir: string;

	const write = (name: string, content: string) => writeFile(path.join(tmpDir, name), content);
	const page = (template: string, script = '') => ({
		filePath: path.join(tmpDir, 'Page.vue'),
		sourceCode: `<template>${template}</template><script setup>${script}</script>`,
	});
	const found = async (config: Parameters<typeof resolvePretenders>[0], context?: ReturnType<typeof page>) => {
		const pretenders = await resolvePretenders(config, context);
		return pretenders.flatMap(({ selector, as }) =>
			selector === 'Page' ? [] : [[selector, typeof as === 'object' && 'element' in as ? as.element : as]],
		);
	};

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'file-resolver-pretenders-global-'));
		await mkdir(path.join(tmpDir, 'other'));
		await write('Item.vue', '<template><li><slot /></li></template>');
		await write('other/Item.vue', '<template><p><slot /></p></template>');
		await write('main.ts', "import Item from './Item.vue'; app.component('Item', Item);");
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('gives those that the file has, with auto, with scan and with neither', async () => {
		const globalComponents = path.join(tmpDir, 'main.ts');
		const scan = [{ files: path.join(tmpDir, '**/*.vue') }];
		const context = page('<Item/>');
		expect(await found({ globalComponents }, context)).toStrictEqual([['Item', 'li']]);
		expect(await found({ globalComponents, auto: true }, context)).toStrictEqual([['Item', 'li']]);
		expect(await found({ globalComponents, scan }, context)).toStrictEqual([['Item', 'li']]);
		expect(await found({ globalComponents, scan, auto: true }, context)).toStrictEqual([['Item', 'li']]);
	});

	test('takes a pattern and a list, and nothing when no file is there', async () => {
		await write('more.d.ts', "interface GlobalComponents { More: typeof import('./other/Item.vue')['default'] }");
		const context = page('<Item/><More/>');
		const all = [
			['Item', 'li'],
			['More', 'p'],
		];
		expect(await found({ globalComponents: path.join(tmpDir, '*.ts') }, context)).toStrictEqual(all);
		const list = [path.join(tmpDir, 'main.ts'), path.join(tmpDir, 'more.d.ts')];
		expect(await found({ globalComponents: list }, context)).toStrictEqual(all);
		expect(await found({ globalComponents: path.join(tmpDir, 'none.ts') }, context)).toStrictEqual([]);
		expect(await found({ globalComponents: [] }, context)).toStrictEqual([]);
	});

	test('gives nothing without a file, and nothing that the file imports by itself', async () => {
		const globalComponents = path.join(tmpDir, 'main.ts');
		expect(await found({ globalComponents })).toStrictEqual([]);
		const importing = page('<Item/>', "import Item from './other/Item.vue'");
		expect(await found({ globalComponents }, importing)).toStrictEqual([]);
		expect(await found({ globalComponents, auto: true }, importing)).toStrictEqual([['Item', 'p']]);
	});

	test('comes after what is written by hand', async () => {
		const globalComponents = path.join(tmpDir, 'main.ts');
		const pretenders = await found({ globalComponents, data: [{ selector: 'Item', as: 'td' }] }, page('<Item/>'));
		expect(pretenders[0]).toStrictEqual(['Item', 'td']);
	});

	test('reports the file that registers them and the files of the components', async () => {
		const dependencies = new Set<string>();
		const globalComponents = path.join(tmpDir, 'main.ts');
		await resolvePretenders({ globalComponents }, page('<Item/>'), { dependencies });
		const names = [...dependencies].map(file => file.split('/').at(-1));
		expect(names.toSorted()).toStrictEqual(['Item.vue', 'main.ts']);
	});
});

describe('invalidatePretenderResolutionCaches (long-running processes)', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'file-resolver-pretenders-cache-'));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('picks up a renamed default export across a re-resolve of config.scan', async () => {
		const targetFile = path.join(tmpDir, 'target.tsx');
		const importerFile = path.join(tmpDir, 'importer.tsx');
		await writeFile(targetFile, 'export default function Item() { return <button>x</button>; }');
		await writeFile(importerFile, "import Item from './target';\nexport const E = () => <Item>x</Item>;");

		const before = await resolvePretenders({ scan: [{ files: [targetFile, importerFile] }] });
		expect(before.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'button',
			slots: null,
			contents: [{ text: 'x' }],
		});

		// Rename the default-exported declaration without invalidating caches: the
		// stale export table still says the default export's local name is "Item",
		// which no longer exists after the rename, leaving `E` unresolved.
		await writeFile(targetFile, 'export default function Widget() { return <span>x</span>; }');
		const stale = await resolvePretenders({ scan: [{ files: [targetFile, importerFile] }] });
		expect(stale.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'Item',
			slots: null,
			contents: [{ text: 'x' }],
		});

		await invalidatePretenderResolutionCaches();

		const fresh = await resolvePretenders({ scan: [{ files: [targetFile, importerFile] }] });
		expect(fresh.find(p => p.selector === 'E')?.as).toStrictEqual({
			element: 'span',
			slots: null,
			contents: [{ text: 'x' }],
		});
	});
});

describe('createPretenderResolver (one lint target across edits)', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'file-resolver-pretenders-resolver-'));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('re-runs auto against each resolve()’s source, but reads the target-independent sources once', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		const childPath = path.join(tmpDir, 'Child.tsx');
		const scannedPath = path.join(tmpDir, 'Scanned.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');
		await writeFile(scannedPath, 'export const Scanned = () => <button>x</button>;');

		const resolver = createPretenderResolver({ scan: [{ files: [scannedPath] }], auto: true });

		const withImport = await resolver.resolve({
			filePath: entryPath,
			sourceCode: "import { Child } from './Child';\nexport const Entry = () => <Child />;",
		});
		expect(withImport.find(p => p.selector === 'Child')).toMatchObject({ as: { element: 'button', slots: null } });
		expect(withImport.find(p => p.selector === 'Scanned')).toMatchObject({
			as: { element: 'button', slots: null },
		});

		// The scanned file changes on disk, and the entry drops its import. The
		// resolver follows the entry (auto) but not the disk (scan): what the
		// `scan` section yields is a function of the config and the filesystem,
		// not of the target's source, so it is read when the resolver is
		// created and nowhere else.
		await writeFile(scannedPath, 'export const Scanned = () => <span>x</span>;');
		const withoutImport = await resolver.resolve({
			filePath: entryPath,
			sourceCode: 'export const Entry = () => <div />;',
		});
		expect(withoutImport.find(p => p.selector === 'Child')).toBeUndefined();
		expect(withoutImport.find(p => p.selector === 'Scanned')).toMatchObject({
			as: { element: 'button', slots: null },
		});

		// A new resolver (what a host creates on every config resolution) does
		// read the disk again.
		const fresh = await createPretenderResolver({ scan: [{ files: [scannedPath] }], auto: true }).resolve({
			filePath: entryPath,
			sourceCode: 'export const Entry = () => <div />;',
		});
		expect(fresh.find(p => p.selector === 'Scanned')).toMatchObject({ as: { element: 'span', slots: null } });
	});

	test('yields the files section on every resolve(), the same as resolvePretenders() does', async () => {
		const reactDir = path.resolve(import.meta.dirname, '..', '..', '..', '@markuplint-test', 'react');
		const resolver = createPretenderResolver({ files: [path.resolve(reactDir, 'pretenders.json')] });
		const expected = [
			{
				selector: 'Sample',
				as: 'div',
				filePath: `${path.resolve(reactDir, 'sample.jsx')}:1:16`,
			},
		];

		expect(await resolver.resolve()).toStrictEqual(expected);
		expect(await resolver.resolve()).toStrictEqual(expected);
	});

	test('returns a fresh array on every resolve(), so a caller cannot mutate the retained sources', async () => {
		const resolver = createPretenderResolver({ data: [{ selector: 'Foo', as: 'div' }] });
		const entryPath = path.join(tmpDir, 'entry.tsx');

		const first = await resolver.resolve({ filePath: entryPath, sourceCode: '' });
		first.push({ selector: 'Injected', as: 'span' });

		const second = await resolver.resolve({ filePath: entryPath, sourceCode: '' });
		expect(second).toStrictEqual([{ selector: 'Foo', as: 'div' }]);
	});

	test('skips auto when resolve() is called without a context, like resolvePretenders()', async () => {
		const childPath = path.join(tmpDir, 'Child.tsx');
		await writeFile(childPath, 'export const Child = () => <button>x</button>;');

		const resolver = createPretenderResolver({ data: [{ selector: 'Foo', as: 'div' }], auto: true });

		expect(await resolver.resolve()).toStrictEqual([{ selector: 'Foo', as: 'div' }]);
	});

	test('resolves to nothing when the pretenders section is absent', async () => {
		// @ts-expect-error the options argument is intentionally omitted
		const resolver = createPretenderResolver();

		expect(await resolver.resolve({ filePath: path.join(tmpDir, 'entry.tsx'), sourceCode: '' })).toStrictEqual([]);
	});
});

describe('dependencies (the files a resolution depends on, for watch mode — #4065)', () => {
	let tmpDir: string;

	// The sink holds `/`-delimited real paths (see `PretenderScanOptions#dependencies`).
	const abs = (...segments: string[]) =>
		path
			.join(tmpDir, ...segments)
			.split('\\')
			.join('/');

	beforeEach(async () => {
		tmpDir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'file-resolver-pretenders-deps-')));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('the scanned files are reported by every resolve(), including those served from the retained target-independent entries', async () => {
		const scannedPath = path.join(tmpDir, 'Scanned.tsx');
		await writeFile(scannedPath, 'export const Scanned = () => <button>x</button>;');
		const resolver = createPretenderResolver({ scan: [{ files: [scannedPath] }] });
		const first = new Set<string>();
		const second = new Set<string>();

		await resolver.resolve(undefined, { dependencies: first });
		await resolver.resolve(undefined, { dependencies: second });

		expect([...first]).toStrictEqual([abs('Scanned.tsx')]);
		expect([...second]).toStrictEqual([abs('Scanned.tsx')]);
	});

	test('overlapping first resolve() calls both receive the scanned files', async () => {
		const scannedPath = path.join(tmpDir, 'Scanned.tsx');
		await writeFile(scannedPath, 'export const Scanned = () => <button>x</button>;');
		const resolver = createPretenderResolver({ scan: [{ files: [scannedPath] }] });
		const first = new Set<string>();
		const second = new Set<string>();

		await Promise.all([
			resolver.resolve(undefined, { dependencies: first }),
			resolver.resolve(undefined, { dependencies: second }),
		]);

		expect([...first]).toStrictEqual([abs('Scanned.tsx')]);
		expect([...second]).toStrictEqual([abs('Scanned.tsx')]);
	});

	test('the files auto reached follow the source of each resolve()', async () => {
		const entryPath = path.join(tmpDir, 'entry.tsx');
		await writeFile(path.join(tmpDir, 'Child.tsx'), 'export const Child = () => <button>x</button>;');
		const resolver = createPretenderResolver({ auto: true });
		const withImport = new Set<string>();
		const withoutImport = new Set<string>();

		await resolver.resolve(
			{
				filePath: entryPath,
				sourceCode: "import { Child } from './Child';\nexport const Entry = () => <Child />;",
			},
			{ dependencies: withImport },
		);
		await resolver.resolve(
			{ filePath: entryPath, sourceCode: 'export const Entry = () => <div />;' },
			{ dependencies: withoutImport },
		);

		expect(withImport).toContain(abs('Child.tsx'));
		expect(withoutImport).not.toContain(abs('Child.tsx'));
	});

	test('resolvePretenders() reports them as well', async () => {
		const scannedPath = path.join(tmpDir, 'Scanned.tsx');
		await writeFile(scannedPath, 'export const Scanned = () => <button>x</button>;');
		const dependencies = new Set<string>();

		await resolvePretenders({ scan: [{ files: [scannedPath] }] }, undefined, { dependencies });

		expect([...dependencies]).toStrictEqual([abs('Scanned.tsx')]);
	});

	test.each([
		['tsconfig.json', '{}'],
		['vite.config.ts', 'export default {};'],
	])('disambiguatePretendersForFile() reports the %s it resolved the target imports with', async (name, text) => {
		const targetPath = path.join(tmpDir, 'Page.tsx');
		await writeFile(path.join(tmpDir, name), text);
		await mkdir(path.join(tmpDir, 'a'));
		await mkdir(path.join(tmpDir, 'b'));
		await writeFile(path.join(tmpDir, 'a', 'Item.tsx'), 'export const Item = () => <button />;');
		await writeFile(path.join(tmpDir, 'b', 'Item.tsx'), 'export const Item = () => <span />;');
		const dependencies = new Set<string>();

		await disambiguatePretendersForFile(
			targetPath,
			"import { Item } from './a/Item';\nexport const Page = () => <Item />;",
			[
				{ selector: 'Item', as: 'button', filePath: abs('a', 'Item.tsx') },
				{ selector: 'Item', as: 'span', filePath: abs('b', 'Item.tsx') },
			],
			{ dependencies },
		);

		expect([...dependencies]).toStrictEqual([abs(name)]);
	});
});
