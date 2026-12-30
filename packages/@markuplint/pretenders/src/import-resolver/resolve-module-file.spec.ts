import fs from 'node:fs';
import { writeFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

import {
	clearModuleResolutionCaches,
	isPackageSpecifier,
	normalizePath,
	resolveModuleFile,
} from './resolve-module-file.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', 'module-resolution');

describe('resolveModuleFile', () => {
	test('resolves a relative specifier to an absolute file path', () => {
		const importer = path.resolve(fixtureDir, 'relative', 'importer.tsx');
		const resolved = resolveModuleFile(importer, './a');
		expect(resolved).toBe(normalizePath(path.resolve(fixtureDir, 'relative', 'a.tsx')));
	});

	test('resolves a tsconfig `paths` alias', () => {
		const importer = path.resolve(fixtureDir, 'with-alias', 'src', 'pages', 'Page.tsx');
		const resolved = resolveModuleFile(importer, '@/components/Button');
		expect(resolved).toBe(normalizePath(path.resolve(fixtureDir, 'with-alias', 'src', 'components', 'Button.tsx')));
	});

	test.each([
		['.vue', 'Widget.vue'],
		['.astro', 'Widget.astro'],
		['.svelte', 'Widget.svelte'],
	] as const)(
		'resolves a tsconfig `paths` alias to a %s file that TypeScript module resolution cannot follow',
		(_ext, fileName) => {
			const importer = path.resolve(fixtureDir, 'with-alias', 'src', 'pages', 'Page.tsx');
			const resolved = resolveModuleFile(importer, `@/components/${fileName}`);
			expect(resolved).toBe(normalizePath(path.resolve(fixtureDir, 'with-alias', 'src', 'components', fileName)));
		},
	);

	test('resolves a tsconfig `paths` alias without an extension to a template file', () => {
		const importer = path.resolve(fixtureDir, 'with-alias', 'src', 'pages', 'Page.tsx');
		const resolved = resolveModuleFile(importer, '@/components/Widget');
		// TypeScript would not find .vue; the filesystem fallback must, in extension order.
		expect(resolved).toBe(normalizePath(path.resolve(fixtureDir, 'with-alias', 'src', 'components', 'Widget.vue')));
	});

	test('resolves a relative specifier pointing at a .vue file', () => {
		const importer = path.resolve(fixtureDir, 'vue-relative', 'importer.tsx');
		const resolved = resolveModuleFile(importer, './Button.vue');
		expect(resolved).toBe(normalizePath(path.resolve(fixtureDir, 'vue-relative', 'Button.vue')));
	});

	test('returns null for a non-relative specifier that cannot be resolved', () => {
		const importer = path.resolve(fixtureDir, 'relative', 'importer.tsx');
		const resolved = resolveModuleFile(importer, 'nonexistent-package-xyz');
		expect(resolved).toBeNull();
	});

	test('returns null for a relative specifier that does not resolve to any file', () => {
		const importer = path.resolve(fixtureDir, 'relative', 'importer.tsx');
		const resolved = resolveModuleFile(importer, './does-not-exist');
		expect(resolved).toBeNull();
	});
});

describe('resolveModuleFile: jsconfig.json and project references', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-config-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('resolves a `paths` alias from jsconfig.json when no tsconfig.json is present', async () => {
		await writeFile(
			path.join(tmpDir, 'jsconfig.json'),
			JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
		);
		await mkdir(path.join(tmpDir, 'src', 'components'), { recursive: true });
		await writeFile(path.join(tmpDir, 'src', 'components', 'Button.vue'), '<template><button /></template>');
		const importer = path.join(tmpDir, 'src', 'pages', 'Page.jsx');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "import Button from '@/components/Button.vue';");

		expect(resolveModuleFile(importer, '@/components/Button.vue')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'components', 'Button.vue')),
		);
	});

	test('uses the referenced project that includes the importer for `paths`', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({
				files: [],
				references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.node.json' }],
			}),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({
				compilerOptions: { composite: true, baseUrl: '.', paths: { '@/*': ['src/*'] } },
				include: ['src/**/*'],
			}),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.node.json'),
			JSON.stringify({
				compilerOptions: { composite: true, baseUrl: '.', paths: { '@node/*': ['scripts/*'] } },
				include: ['scripts/**/*'],
			}),
		);
		await mkdir(path.join(tmpDir, 'src', 'components'), { recursive: true });
		await writeFile(path.join(tmpDir, 'src', 'components', 'Card.vue'), '<template><div /></template>');
		const importer = path.join(tmpDir, 'src', 'pages', 'index.astro');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "---\nimport Card from '@/components/Card.vue';\n---\n");

		expect(resolveModuleFile(importer, '@/components/Card.vue')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'components', 'Card.vue')),
		);
	});

	test("resolves a directory-form project reference to that directory's tsconfig.json", async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ files: [], references: [{ path: './app' }] }),
		);
		await mkdir(path.join(tmpDir, 'app', 'src', 'components'), { recursive: true });
		await writeFile(
			path.join(tmpDir, 'app', 'tsconfig.json'),
			JSON.stringify({
				compilerOptions: { composite: true, baseUrl: '.', paths: { '@/*': ['src/*'] } },
				include: ['src/**/*'],
			}),
		);
		await writeFile(path.join(tmpDir, 'app', 'src', 'components', 'Tile.vue'), '<template><div /></template>');
		const importer = path.join(tmpDir, 'app', 'src', 'pages', 'index.astro');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "---\nimport Tile from '@/components/Tile.vue';\n---\n");

		expect(resolveModuleFile(importer, '@/components/Tile.vue')).toBe(
			normalizePath(path.join(tmpDir, 'app', 'src', 'components', 'Tile.vue')),
		);
	});

	test('prefers a nearer jsconfig.json over a distant tsconfig.json', async () => {
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ compilerOptions: {} }));
		const nested = path.join(tmpDir, 'web');
		await mkdir(path.join(nested, 'src', 'components'), { recursive: true });
		await writeFile(
			path.join(nested, 'jsconfig.json'),
			JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
		);
		await writeFile(path.join(nested, 'src', 'components', 'Chip.vue'), '<template><span /></template>');
		const importer = path.join(nested, 'src', 'pages', 'Page.jsx');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "import Chip from '@/components/Chip.vue';");

		expect(resolveModuleFile(importer, '@/components/Chip.vue')).toBe(
			normalizePath(path.join(nested, 'src', 'components', 'Chip.vue')),
		);
	});

	test('resolves a bare specifier under `baseUrl` to a template file', async () => {
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { baseUrl: '.' } }));
		await mkdir(path.join(tmpDir, 'ui'), { recursive: true });
		await writeFile(path.join(tmpDir, 'ui', 'Icon.svelte'), '<span />');
		const importer = path.join(tmpDir, 'src', 'App.tsx');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "import Icon from 'ui/Icon.svelte';");

		expect(resolveModuleFile(importer, 'ui/Icon.svelte')).toBe(
			normalizePath(path.join(tmpDir, 'ui', 'Icon.svelte')),
		);
	});
});

describe('resolveModuleFile: the files of a project', () => {
	let tmpDir: string;
	const write = async (relPath: string, content: object | string) => {
		const filePath = path.join(tmpDir, relPath);
		await mkdir(path.dirname(filePath), { recursive: true });
		await writeFile(filePath, typeof content === 'string' ? content : JSON.stringify(content));
		return filePath;
	};
	const resolved = (relPath: string) => normalizePath(path.join(tmpDir, relPath));
	const aliased = { compilerOptions: { composite: true, baseUrl: '.', paths: { '@/*': ['src/*'] } } };

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-listing-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('does not walk the directories of a project whose config has no references', async () => {
		await write('tsconfig.json', { ...aliased, include: ['src'] });
		await write('src/Button.vue', '<template><button /></template>');
		const importer = await write('src/Page.tsx', '');
		for (let i = 0; i < 20; i++) {
			await write(`src/other/${i}.tsx`, '');
		}
		const stat = vi.spyOn(fs, 'statSync');

		expect(resolveModuleFile(importer, '@/Button')).toBe(resolved('src/Button.vue'));
		expect(stat.mock.calls.filter(([file]) => String(file).includes('other'))).toStrictEqual([]);
	});

	test('does not walk a referenced project either', async () => {
		await write('tsconfig.json', { references: [{ path: './tsconfig.app.json' }] });
		await write('tsconfig.app.json', { ...aliased, include: ['src'] });
		await write('src/Button.vue', '<template><button /></template>');
		const importers = [await write('src/A.tsx', ''), await write('src/B.tsx', '')];
		for (let i = 0; i < 20; i++) {
			await write(`src/other/${i}.tsx`, '');
		}
		const stat = vi.spyOn(fs, 'statSync');

		for (const importer of importers) {
			expect(resolveModuleFile(importer, '@/Button')).toBe(resolved('src/Button.vue'));
		}
		expect(stat.mock.calls.filter(([file]) => String(file).includes('other'))).toStrictEqual([]);
	});

	test('knows the files of a project that was the nearest config of an importer before', async () => {
		await write('tsconfig.json', { files: [], references: [{ path: './app' }] });
		await write('app/tsconfig.json', { ...aliased, include: ['src', '../shared'] });
		await write('app/src/Button.vue', '<template><button /></template>');
		const nearest = await write('app/src/Page.tsx', '');
		const outside = await write('shared/Page.tsx', '');

		expect(resolveModuleFile(nearest, '@/Button')).toBe(resolved('app/src/Button.vue'));
		expect(resolveModuleFile(outside, '@/Button')).toBe(resolved('app/src/Button.vue'));
	});

	test('takes `paths` from the directory of the config that has them, for a template file too', async () => {
		// As the config that Nuxt writes
		await write('tsconfig.json', { extends: './.nuxt/tsconfig.json' });
		await write('.nuxt/tsconfig.json', { compilerOptions: { paths: { '~/*': ['../*'] } } });
		await write('components/Button.vue', '<template><button /></template>');
		await write('components/use.ts', 'export {};');
		const importer = await write('pages/index.vue', '');

		expect(resolveModuleFile(importer, '~/components/Button.vue')).toBe(resolved('components/Button.vue'));
		expect(resolveModuleFile(importer, '~/components/use')).toBe(resolved('components/use.ts'));
	});

	test('attributes an importer to a project whose `include` comes from the config it extends', async () => {
		await write('tsconfig.json', { files: [], references: [{ path: './tsconfig.app.json' }] });
		await write('config/base.json', { include: ['../src'] });
		await write('tsconfig.app.json', { ...aliased, extends: './config/base.json' });
		await write('src/Button.vue', '<template><button /></template>');
		const importer = await write('src/Page.vue', '');

		expect(resolveModuleFile(importer, '@/Button')).toBe(resolved('src/Button.vue'));
	});

	test('knows a file that was added after the caches were cleared', async () => {
		await write('tsconfig.json', { files: [], references: [{ path: './tsconfig.app.json' }] });
		await write('tsconfig.app.json', { ...aliased, include: ['src'] });
		await write('src/Button.vue', '<template><button /></template>');
		expect(resolveModuleFile(await write('src/A.tsx', ''), '@/Button')).toBe(resolved('src/Button.vue'));

		const added = await write('src/B.tsx', '');
		clearModuleResolutionCaches();
		expect(resolveModuleFile(added, '@/Button')).toBe(resolved('src/Button.vue'));
	});
});

describe('module resolution cache invalidation (long-running processes)', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-cache-'));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	test('clearModuleResolutionCaches() picks up a newly added tsconfig `paths` alias', async () => {
		const tsconfigPath = path.join(tmpDir, 'tsconfig.json');
		await writeFile(tsconfigPath, JSON.stringify({ compilerOptions: {} }));
		await mkdir(path.join(tmpDir, 'src', 'components'), { recursive: true });
		await writeFile(path.join(tmpDir, 'src', 'components', 'Button.tsx'), 'export const Button = () => null;');
		const importer = path.join(tmpDir, 'src', 'pages', 'Page.tsx');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, "import { Button } from '@/components/Button';");

		// No alias defined yet — resolution fails.
		expect(resolveModuleFile(importer, '@/components/Button')).toBeNull();

		// Add the alias and re-resolve WITHOUT clearing the cache: the parsed
		// tsconfig from before the edit is still used, so it keeps failing.
		await writeFile(
			tsconfigPath,
			JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
		);
		expect(resolveModuleFile(importer, '@/components/Button')).toBeNull();

		clearModuleResolutionCaches();

		expect(resolveModuleFile(importer, '@/components/Button')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'components', 'Button.tsx')),
		);
	});
});

describe('a project that has been listed (long-running processes)', () => {
	let tmpDir: string;

	const write = async (relPath: string, content: string) => {
		const filePath = path.join(tmpDir, relPath);
		await mkdir(path.dirname(filePath), { recursive: true });
		await writeFile(filePath, content);
		return filePath;
	};

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-listing-'));
		clearModuleResolutionCaches();
		await write('tsconfig.json', JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }));
		await write(
			'tsconfig.app.json',
			JSON.stringify({
				compilerOptions: { composite: true, paths: { '@/*': ['./src/*'] } },
				include: ['src'],
			}),
		);
		await write('src/Button.tsx', 'export const Button = () => null;');
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	const button = () => normalizePath(path.join(tmpDir, 'src', 'Button.tsx'));

	test('has the files that are made later', async () => {
		expect(resolveModuleFile(await write('src/Page.tsx', ''), '@/Button')).toBe(button());
		expect(resolveModuleFile(await write('src/pages/Later.tsx', ''), '@/Button')).toBe(button());
	});

	test('has the files of a directory that is moved there later', async () => {
		await write('outside/deep/a.tsx', '');
		expect(resolveModuleFile(await write('src/Page.tsx', ''), '@/Button')).toBe(button());
		await rename(path.join(tmpDir, 'outside'), path.join(tmpDir, 'src', 'inside'));
		// What is moved keeps its time stamps, which are of long ago
		const statSync = fs.statSync.bind(fs);
		vi.spyOn(fs, 'statSync').mockImplementation(((...args: Parameters<typeof fs.statSync>) => {
			const stats = statSync(...args);
			return stats && String(args[0]).includes('inside') ? Object.assign(stats, { ctimeMs: 0 }) : stats;
		}) as typeof fs.statSync);
		expect(resolveModuleFile(path.join(tmpDir, 'src', 'inside', 'deep', 'a.tsx'), '@/Button')).toBe(button());
	});

	test('is not listed again for a file that was there and is not in it', async () => {
		const page = await write('src/Page.tsx', '');
		const outside = [await write('test/a.tsx', ''), await write('test/b.tsx', '')];
		const now = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(now + 10_000);
		expect(resolveModuleFile(page, '@/Button')).toBe(button());
		for (let i = 0; i < 20; i++) {
			await write(`src/other/${i}.tsx`, '');
		}
		const stat = vi.spyOn(fs, 'statSync');
		for (const filePath of outside) {
			expect(resolveModuleFile(filePath, '@/Button')).toBeNull();
		}
		expect(stat.mock.calls.filter(([file]) => String(file).includes('other'))).toStrictEqual([]);
	});
});

describe('Tier 1 (fatal) errors during the relative fallback file search', () => {
	test('rethrows instead of swallowing a fatal error as "file not found"', () => {
		const importer = path.resolve(fixtureDir, 'vue-relative', 'importer.tsx');
		const spy = vi.spyOn(fs, 'statSync').mockImplementation(() => {
			throw new TypeError('boom: implementation bug, not a missing file');
		});
		try {
			expect(() => resolveModuleFile(importer, './Button.vue')).toThrow(TypeError);
		} finally {
			spy.mockRestore();
		}
	});
});

describe('the aliases of a Vite config', () => {
	let tmpDir: string;

	const write = async (relPath: string, content: string) => {
		const filePath = path.join(tmpDir, relPath);
		await mkdir(path.dirname(filePath), { recursive: true });
		await writeFile(filePath, content);
		return filePath;
	};
	const resolved = (relPath: string) => normalizePath(path.join(tmpDir, relPath));

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-vite-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	const configOf = (alias: string) => `
		import path from 'node:path';
		import { fileURLToPath, URL } from 'node:url';
		import { defineConfig } from 'vite';
		export default defineConfig({ resolve: { alias: ${alias} } });
	`;

	test.each([
		"{ '@': fileURLToPath(new URL('./src', import.meta.url)) }",
		"{ '@': path.resolve(__dirname, 'src') }",
		"{ '@': '/src' }",
		String.raw`[{ find: /^@\/(.*)$/, replacement: path.join(import.meta.dirname, 'src/$1') }]`,
	])('lead to a component: %s', async alias => {
		await write('vite.config.ts', configOf(alias));
		await write('src/Button.vue', '<template><button /></template>');
		const importer = await write('src/pages/Page.vue', '');

		const dependencies = new Set<string>();
		expect(resolveModuleFile(importer, '@/Button.vue', dependencies)).toBe(resolved('src/Button.vue'));
		expect([...dependencies]).toStrictEqual([resolved('vite.config.ts')]);
	});

	test('are read again after the caches were cleared', async () => {
		await write('vite.config.ts', configOf('{}'));
		await write('src/Button.vue', '<template><button /></template>');
		const importer = await write('src/Page.vue', '');
		expect(resolveModuleFile(importer, 'ui/Button.vue')).toBeNull();
		expect(isPackageSpecifier(importer, 'ui/Button.vue')).toBe(true);

		await write('vite.config.ts', configOf("{ ui: path.resolve('src') }"));
		clearModuleResolutionCaches();
		expect(resolveModuleFile(importer, 'ui/Button.vue')).toBe(resolved('src/Button.vue'));
		expect(isPackageSpecifier(importer, 'ui/Button.vue')).toBe(false);
	});

	test('do not run the config', async () => {
		const marker = path.join(tmpDir, 'marker');
		await write(
			'vite.config.ts',
			`import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(marker)}, '');\n${configOf("{ '@': '/src' }")}`,
		);
		await write('src/Button.vue', '');
		const importer = await write('src/Page.vue', '');
		expect(resolveModuleFile(importer, '@/Button.vue')).toBe(resolved('src/Button.vue'));
		expect(fs.existsSync(marker)).toBe(false);
	});
});

describe('isPackageSpecifier', () => {
	let tmpDir: string;
	let importer: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-package-'));
		importer = path.join(tmpDir, 'src', 'Page.tsx');
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	const writeConfig = (compilerOptions: object) =>
		writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ compilerOptions }));

	test.each(['ui-lib', 'ui-lib/button', '@org/ui', '@org/ui/button', 'components/Card.vue'])(
		'takes %s for a package when nothing in the tsconfig could stand for it',
		async specifier => {
			await writeConfig({});
			expect(isPackageSpecifier(importer, specifier)).toBe(true);
		},
	);

	test('takes a specifier for a package when there is no tsconfig.json at all', () => {
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test.each([
		'./a',
		'../a',
		'/abs/a',
		'@/ui/button',
		'~/ui/button',
		'#internal',
		'node:fs',
		'virtual:icons',
		'Upper/Case',
	])('does not take %s for a package, as its form is not a package name', async specifier => {
		await writeConfig({});
		expect(isPackageSpecifier(importer, specifier)).toBe(false);
	});

	test('does not take a specifier for a package when a `paths` pattern matches it', async () => {
		await writeConfig({ paths: { 'widgets/*': ['./ui/*'], shared: ['./shared'] } });
		expect(isPackageSpecifier(importer, 'widgets/Button.vue')).toBe(false);
		expect(isPackageSpecifier(importer, 'shared')).toBe(false);
	});

	test('matches a `paths` pattern by its prefix and suffix around the `*`', async () => {
		await writeConfig({ paths: { 'lib-*/dist': ['./x'] } });
		expect(isPackageSpecifier(importer, 'lib-core/dist')).toBe(false);
		expect(isPackageSpecifier(importer, 'lib-core/src')).toBe(true);
		expect(isPackageSpecifier(importer, 'lib-/dist')).toBe(false);
	});

	test('a `paths` pattern of a lone `*` matches every specifier', async () => {
		await writeConfig({ paths: { '*': ['./types/*'] } });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('takes a specifier for a package when no `paths` pattern matches it', async () => {
		await writeConfig({ paths: { 'widgets/*': ['./ui/*'], shared: ['./shared'] } });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
		expect(isPackageSpecifier(importer, 'shared/extra')).toBe(true);
	});

	test('does not take a bare specifier for a package when the tsconfig has a `baseUrl`', async () => {
		await writeConfig({ baseUrl: '.' });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('does not take a bare specifier for a package when an extended tsconfig has a `baseUrl`', async () => {
		await writeFile(path.join(tmpDir, 'tsconfig.base.json'), JSON.stringify({ compilerOptions: { baseUrl: '.' } }));
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ extends: './tsconfig.base.json' }));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test("does not take a bare specifier for a package when a referenced project's `paths` match it", async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({
				compilerOptions: { composite: true, paths: { 'components/*': ['./src/*'] } },
				include: ['src/**/*'],
			}),
		);
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, 'export {};');
		expect(isPackageSpecifier(importer, 'components/Button.vue')).toBe(false);
	});

	test('takes a package name when no referenced project includes the importer and none aliases it', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({
				compilerOptions: { composite: true, paths: { 'components/*': ['./src/*'] } },
				include: ['src/**/*'],
			}),
		);
		const outside = path.join(tmpDir, 'e2e', 'spec.tsx');
		await mkdir(path.dirname(outside), { recursive: true });
		await writeFile(outside, 'export {};');
		expect(isPackageSpecifier(outside, 'ui-lib')).toBe(true);
		expect(isPackageSpecifier(outside, 'components/Button.vue')).toBe(false);
	});

	test('takes a bare specifier for a package when a jsconfig.json has no `paths` or `baseUrl`', async () => {
		await writeFile(path.join(tmpDir, 'jsconfig.json'), JSON.stringify({ compilerOptions: {} }));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test('does not take a specifier for a package when a jsconfig.json `paths` pattern matches it', async () => {
		await writeFile(
			path.join(tmpDir, 'jsconfig.json'),
			JSON.stringify({ compilerOptions: { paths: { 'widgets/*': ['./ui/*'] } } }),
		);
		expect(isPackageSpecifier(importer, 'widgets/Button.vue')).toBe(false);
	});

	test('does not take a specifier for a package when it has a `..` segment', async () => {
		await writeConfig({});
		expect(isPackageSpecifier(importer, 'ui-lib/../../x')).toBe(false);
	});

	test('records the tsconfig the decision was made with', async () => {
		await writeConfig({});
		const dependencies = new Set<string>();
		isPackageSpecifier(importer, 'ui-lib', dependencies);
		expect([...dependencies]).toStrictEqual([normalizePath(path.join(tmpDir, 'tsconfig.json'))]);
	});
});

describe('normalizePath', () => {
	test('converts backslashes to forward slashes', () => {
		expect(normalizePath('foo\\bar\\baz.tsx')).toBe('foo/bar/baz.tsx');
	});

	test('leaves forward-slash paths untouched', () => {
		expect(normalizePath('foo/bar/baz.tsx')).toBe('foo/bar/baz.tsx');
	});
});
