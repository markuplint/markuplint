import fs from 'node:fs';
import { writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

import { closeTsApi, peekTsApi } from '../ts-api.js';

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

	test('takes the `include` of a referenced project from the config it `extends`', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({
				files: [],
				references: [{ path: './tsconfig.node.json' }, { path: './tsconfig.app.json' }],
			}),
		);
		await writeFile(path.join(tmpDir, 'tsconfig.app.base.json'), JSON.stringify({ include: ['src/**/*'] }));
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({ extends: './tsconfig.app.base.json', compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.node.json'),
			JSON.stringify({ compilerOptions: { paths: { '@/*': ['./scripts/*'] } }, include: ['scripts/**/*'] }),
		);
		await mkdir(path.join(tmpDir, 'src', 'components'), { recursive: true });
		await writeFile(path.join(tmpDir, 'src', 'components', 'Card.vue'), '<template><div /></template>');
		const importer = path.join(tmpDir, 'src', 'pages', 'Page.vue');
		await mkdir(path.dirname(importer), { recursive: true });
		await writeFile(importer, '<template><Card /></template>');

		expect(resolveModuleFile(importer, '@/components/Card.vue')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'components', 'Card.vue')),
		);
	});

	test('does not take a template file for one of a referenced project that excludes it', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({
				compilerOptions: { paths: { 'widgets/*': ['./src/*'] } },
				include: ['src/**/*'],
				exclude: ['src/legacy'],
			}),
		);
		const included = path.join(tmpDir, 'src', 'Page.vue');
		const excluded = path.join(tmpDir, 'src', 'legacy', 'Page.vue');
		await mkdir(path.dirname(excluded), { recursive: true });
		await writeFile(included, '<template />');
		await writeFile(excluded, '<template />');
		await writeFile(path.join(tmpDir, 'src', 'Button.vue'), '<template><button /></template>');

		expect(resolveModuleFile(included, 'widgets/Button.vue')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'Button.vue')),
		);
		expect(resolveModuleFile(excluded, 'widgets/Button.vue')).toBeNull();
	});

	test('resolves a `paths` alias to a template file relative to the extended config that sets it', async () => {
		await mkdir(path.join(tmpDir, 'config'), { recursive: true });
		await writeFile(
			path.join(tmpDir, 'config', 'tsconfig.base.json'),
			JSON.stringify({ compilerOptions: { paths: { '@/*': ['../src/*'] } } }),
		);
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ extends: './config/tsconfig.base.json' }));
		await mkdir(path.join(tmpDir, 'src', 'components'), { recursive: true });
		await writeFile(path.join(tmpDir, 'src', 'components', 'Badge.svelte'), '<span />');
		const importer = path.join(tmpDir, 'src', 'App.tsx');
		await writeFile(importer, "import Badge from '@/components/Badge.svelte';");

		expect(resolveModuleFile(importer, '@/components/Badge.svelte')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'components', 'Badge.svelte')),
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

describe('a tsconfig with a `baseUrl`', () => {
	let tmpDir: string;
	let importer: string;

	const write = async (file: string, content: unknown) => {
		await mkdir(path.dirname(path.join(tmpDir, file)), { recursive: true });
		await writeFile(path.join(tmpDir, file), typeof content === 'string' ? content : JSON.stringify(content));
	};
	const abs = (file: string) => normalizePath(path.join(tmpDir, file));

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-baseurl-'));
		importer = path.join(tmpDir, 'src', 'Page.tsx');
		await write('src/Page.tsx', '');
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('resolves a bare specifier below the `baseUrl`', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: '.' } });
		await write('components/Button.tsx', '');
		expect(resolveModuleFile(importer, 'components/Button')).toBe(abs('components/Button.tsx'));
	});

	test('resolves from the directory the `baseUrl` names, relative to the config', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: 'src' } });
		await write('src/components/Button.tsx', '');
		expect(resolveModuleFile(importer, 'components/Button')).toBe(abs('src/components/Button.tsx'));
	});

	test('resolves with the `baseUrl` of an extended config, relative to the config that sets it', async () => {
		await write('config/base.json', { compilerOptions: { baseUrl: '../lib' } });
		await write('tsconfig.json', { extends: './config/base.json' });
		await write('lib/Button.tsx', '');
		expect(resolveModuleFile(importer, 'Button')).toBe(abs('lib/Button.tsx'));
	});

	test('does not resolve below a `baseUrl` that the config unsets with `null`', async () => {
		await write('config/base.json', { compilerOptions: { baseUrl: '../lib' } });
		await write('tsconfig.json', { extends: './config/base.json', compilerOptions: { baseUrl: null } });
		await write('lib/Button.tsx', '');
		expect(resolveModuleFile(importer, 'Button')).toBeNull();
	});

	test('prefers a file below the `baseUrl` to a package of the same name, as the compiler did', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: '.' } });
		await write('lib/index.tsx', '');
		await write('node_modules/lib/index.d.ts', 'export {};');
		await write('node_modules/lib/package.json', { name: 'lib', types: 'index.d.ts' });
		expect(resolveModuleFile(importer, 'lib')).toBe(abs('lib/index.tsx'));
	});

	test('still resolves a package when nothing below the `baseUrl` matches', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: '.' } });
		await write('node_modules/other/index.d.ts', 'export {};');
		await write('node_modules/other/package.json', { name: 'other', types: 'index.d.ts' });
		// A package is resolved to its real path, as the compiler does.
		expect(resolveModuleFile(importer, 'other')).toBe(
			normalizePath(fs.realpathSync.native(path.join(tmpDir, 'node_modules', 'other', 'index.d.ts'))),
		);
	});

	test('prefers a `paths` alias to the `baseUrl`', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } });
		await write('src/Button.tsx', '');
		await write('@/Button.tsx', '');
		expect(resolveModuleFile(importer, '@/Button')).toBe(abs('src/Button.tsx'));
	});

	test('does not try the `baseUrl` for a relative specifier', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: '.' } });
		await write('Button.tsx', '');
		expect(resolveModuleFile(importer, './Button')).toBeNull();
	});
});

describe('the `extends` chain of a tsconfig', () => {
	let tmpDir: string;
	let importer: string;

	const write = (file: string, content: unknown) =>
		writeFile(path.join(tmpDir, file), typeof content === 'string' ? content : JSON.stringify(content));
	const dependenciesOf = () => {
		const dependencies = new Set<string>();
		isPackageSpecifier(importer, 'ui-lib', dependencies);
		return [...dependencies].toSorted();
	};
	const abs = (...files: string[]) => files.map(file => normalizePath(path.join(tmpDir, file))).toSorted();

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-chain-'));
		importer = path.join(tmpDir, 'src', 'Page.tsx');
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('records every config of an `extends` array, and the configs they extend', async () => {
		await write('a.json', { extends: './c.json' });
		await write('b.json', {});
		await write('c.json', {});
		await write('tsconfig.json', { extends: ['./a.json', './b.json'] });
		expect(dependenciesOf()).toStrictEqual(abs('a.json', 'b.json', 'c.json', 'tsconfig.json'));
	});

	test('finds a relative `extends` that has no `.json`', async () => {
		await write('base.json', { compilerOptions: { baseUrl: '.' } });
		await write('tsconfig.json', { extends: './base' });
		expect(dependenciesOf()).toStrictEqual(abs('base.json', 'tsconfig.json'));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('ends a cycle of `extends`', async () => {
		await write('a.json', { extends: './tsconfig.json' });
		await write('tsconfig.json', { extends: './a.json' });
		expect(dependenciesOf()).toStrictEqual(abs('a.json', 'tsconfig.json'));
	});

	test('goes on without a target that does not exist', async () => {
		await write('tsconfig.json', { extends: './missing.json' });
		expect(dependenciesOf()).toStrictEqual(abs('tsconfig.json'));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test('records an extended config that cannot be parsed, and goes on', async () => {
		await write('base.json', '{ not json');
		await write('tsconfig.json', { extends: './base.json' });
		expect(dependenciesOf()).toStrictEqual(abs('base.json', 'tsconfig.json'));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test('takes a `baseUrl` of a config that is extended through another', async () => {
		await write('root.json', { compilerOptions: { baseUrl: '.' } });
		await write('mid.json', { extends: './root.json' });
		await write('tsconfig.json', { extends: './mid.json' });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('does not take `"baseUrl": null` for a `baseUrl`', async () => {
		await write('tsconfig.json', { compilerOptions: { baseUrl: null } });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test('lets the config unset the `baseUrl` that it extends with `null`', async () => {
		await write('base.json', { compilerOptions: { baseUrl: '.' } });
		await write('tsconfig.json', { extends: './base.json', compilerOptions: { baseUrl: null } });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);
	});

	test('lets a later `extends` override an earlier one, and keeps a `baseUrl` that the later one is silent on', async () => {
		await write('with.json', { compilerOptions: { baseUrl: '.' } });
		await write('without.json', { compilerOptions: { baseUrl: null } });
		await write('silent.json', {});
		await write('tsconfig.json', { extends: ['./with.json', './without.json'] });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(true);

		clearModuleResolutionCaches();
		await write('tsconfig.json', { extends: ['./with.json', './silent.json'] });
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});
});

describe('a tsconfig that extends a package', () => {
	let tmpDir: string;
	let importer: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-extends-'));
		importer = path.join(tmpDir, 'src', 'Page.tsx');
		await mkdir(path.join(tmpDir, 'node_modules', '@scope', 'base'), { recursive: true });
		await writeFile(
			path.join(tmpDir, 'node_modules', '@scope', 'base', 'tsconfig.json'),
			JSON.stringify({ compilerOptions: { baseUrl: '.' } }),
		);
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ extends: '@scope/base/tsconfig.json' }));
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('does not take a bare specifier for a package when the extended package config has a `baseUrl`', () => {
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('does not take a bare specifier for a package when the package config is named by its directory', async () => {
		await writeFile(path.join(tmpDir, 'tsconfig.json'), JSON.stringify({ extends: '@scope/base' }));
		expect(isPackageSpecifier(importer, 'ui-lib')).toBe(false);
	});

	test('does not record the extended package config as a dependency', () => {
		const dependencies = new Set<string>();
		isPackageSpecifier(importer, 'ui-lib', dependencies);
		expect([...dependencies]).toStrictEqual([normalizePath(path.join(tmpDir, 'tsconfig.json'))]);
	});
});

describe('module resolution after the TypeScript API was closed', () => {
	test('resolves again with a resolver of the new API', () => {
		const importer = path.resolve(fixtureDir, 'relative', 'importer.tsx');
		const expected = normalizePath(path.resolve(fixtureDir, 'relative', 'a.tsx'));
		expect(resolveModuleFile(importer, './a')).toBe(expected);

		closeTsApi();

		expect(resolveModuleFile(importer, './a')).toBe(expected);
	});

	test('clears the caches without starting an API', () => {
		closeTsApi();
		clearModuleResolutionCaches();
		expect(peekTsApi()).toBeNull();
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

describe('resolveModuleFile: the settings read from the config files', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-settings-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	const write = async (relative: string, content: string) => {
		await mkdir(path.dirname(path.join(tmpDir, relative)), { recursive: true });
		await writeFile(path.join(tmpDir, relative), content);
	};
	const at = (relative: string) => normalizePath(path.join(tmpDir, relative));

	test('takes `${configDir}` of a `baseUrl` in an extended config for the directory of the config that extends it', async () => {
		await write('base/tsconfig.json', JSON.stringify({ compilerOptions: { baseUrl: '${configDir}/src' } }));
		await write('app/tsconfig.json', JSON.stringify({ extends: '../base/tsconfig.json' }));
		await write('app/src/ui/Card.tsx', 'export const Card = () => null;');
		await write('app/main.tsx', "import { Card } from 'ui/Card';");

		expect(resolveModuleFile(path.join(tmpDir, 'app', 'main.tsx'), 'ui/Card')).toBe(at('app/src/ui/Card.tsx'));
	});

	test('takes the targets of `paths` below `baseUrl`, as TypeScript 6 did', async () => {
		await write(
			'tsconfig.json',
			JSON.stringify({ compilerOptions: { baseUrl: './src', paths: { '@/*': ['./ui/*'] } } }),
		);
		await write('src/ui/Card.tsx', 'export const Card = () => null;');
		await write('ui/Card.tsx', 'export const Card = () => null;');
		await write('src/main.tsx', "import { Card } from '@/Card';");

		expect(resolveModuleFile(path.join(tmpDir, 'src', 'main.tsx'), '@/Card')).toBe(at('src/ui/Card.tsx'));
	});

	test('keeps what a `paths` pattern resolved into node_modules over a file below `baseUrl`', async () => {
		await write(
			'tsconfig.json',
			JSON.stringify({
				compilerOptions: { baseUrl: './src', paths: { ui: ['../node_modules/ui-lib/index.tsx'] } },
			}),
		);
		await write('node_modules/ui-lib/index.tsx', 'export const Card = () => null;');
		await write('src/ui.tsx', 'export const Card = () => null;');
		await write('src/main.tsx', "import { Card } from 'ui';");

		// A file under node_modules is reported by its real path, as the compiler resolves it.
		expect(resolveModuleFile(path.join(tmpDir, 'src', 'main.tsx'), 'ui')).toBe(
			normalizePath(fs.realpathSync.native(path.join(tmpDir, 'node_modules', 'ui-lib', 'index.tsx'))),
		);
	});

	test.each([
		['a file named as written, without `.json`', './tsconfig.base'],
		['a path written with backslashes', '.\\tsconfig.base.json'],
	])('reads the `baseUrl` of a config that `extends` %s', async (_, specifier) => {
		const base = specifier.endsWith('.json') ? 'tsconfig.base.json' : 'tsconfig.base';
		await write(base, JSON.stringify({ compilerOptions: { baseUrl: './lib' } }));
		await write('tsconfig.json', JSON.stringify({ extends: specifier }));
		await write('lib/ui/Card.tsx', 'export const Card = () => null;');
		const dependencies = new Set<string>();

		expect(resolveModuleFile(path.join(tmpDir, 'main.tsx'), 'ui/Card', dependencies)).toBe(at('lib/ui/Card.tsx'));
		expect(dependencies).toContain(at(base));
	});

	test('applies a config two of the `extends` share through each, so the later one wins', async () => {
		await write('x.json', JSON.stringify({ compilerOptions: { baseUrl: './x' } }));
		await write('a.json', JSON.stringify({ extends: './x.json', compilerOptions: { baseUrl: './a' } }));
		await write('b.json', JSON.stringify({ extends: './x.json' }));
		await write('tsconfig.json', JSON.stringify({ extends: ['./a.json', './b.json'] }));
		await write('x/ui/Card.tsx', 'export const Card = () => null;');
		await write('a/ui/Card.tsx', 'export const Card = () => null;');

		expect(resolveModuleFile(path.join(tmpDir, 'main.tsx'), 'ui/Card')).toBe(at('x/ui/Card.tsx'));
	});

	test.each([
		['the `outDir` the config itself sets excludes', { compilerOptions: { outDir: './src/dist' } }, null],
		['an `outDir` an extended config sets does not exclude', { extends: './tsconfig.out.json' }, 'src/Button.vue'],
		[
			'`${configDir}` of an `include` stands for the config that is parsed',
			{ include: ['${configDir}/src/**/*'] },
			'src/Button.vue',
		],
		['a template file listed in `files` belongs', { files: ['./src/dist/Page.vue'] }, 'src/Button.vue'],
	])('a referenced project: %s', async (_, project, expected) => {
		await write('tsconfig.json', JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }));
		await write('tsconfig.out.json', JSON.stringify({ compilerOptions: { outDir: './src/dist' } }));
		await write(
			'tsconfig.app.json',
			JSON.stringify({
				...project,
				compilerOptions: {
					...(project as { compilerOptions?: object }).compilerOptions,
					paths: { 'widgets/*': ['./src/*'] },
				},
			}),
		);
		await write('src/Button.vue', '<template><button /></template>');
		await write('src/dist/Page.vue', '<template />');

		expect(resolveModuleFile(path.join(tmpDir, 'src', 'dist', 'Page.vue'), 'widgets/Button.vue')).toBe(
			expected === null ? null : at(expected),
		);
	});
});

describe('resolveModuleFile: a `paths` pattern none of whose targets is a file', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-paths-miss-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('leaves the specifier to `baseUrl` before a package of the name, as TypeScript 6 did', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '*': ['types/*'] } } }),
		);
		await writeFile(path.join(tmpDir, 'Button.tsx'), 'export const Button = () => null;');
		await mkdir(path.join(tmpDir, 'node_modules', 'Button'), { recursive: true });
		await writeFile(path.join(tmpDir, 'node_modules', 'Button', 'index.tsx'), 'export const Button = () => null;');

		expect(resolveModuleFile(path.join(tmpDir, 'main.tsx'), 'Button')).toBe(
			normalizePath(path.join(tmpDir, 'Button.tsx')),
		);
	});
});

describe('resolveModuleFile: the working directory', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resolve-module-file-cwd-'));
		clearModuleResolutionCaches();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await rm(tmpDir, { recursive: true, force: true });
		clearModuleResolutionCaches();
	});

	test('is not read to tell whether the project belongs to a referenced config, so it may be gone', async () => {
		await writeFile(
			path.join(tmpDir, 'tsconfig.json'),
			JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
		);
		await writeFile(
			path.join(tmpDir, 'tsconfig.app.json'),
			JSON.stringify({ include: ['src'], compilerOptions: { paths: { 'widgets/*': ['./src/*'] } } }),
		);
		await mkdir(path.join(tmpDir, 'src'));
		await writeFile(path.join(tmpDir, 'src', 'Button.vue'), '<template><button /></template>');
		await writeFile(path.join(tmpDir, 'src', 'Page.vue'), '<template />');
		vi.spyOn(process, 'cwd').mockImplementation(() => {
			throw new Error('ENOENT: process.cwd failed with error no such file or directory, uv_cwd');
		});

		expect(resolveModuleFile(path.join(tmpDir, 'src', 'Page.vue'), 'widgets/Button.vue')).toBe(
			normalizePath(path.join(tmpDir, 'src', 'Button.vue')),
		);
	});
});
