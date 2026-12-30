import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import module from 'node:module';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

import { ConfigProvider } from './config-provider.js';
import { getFile } from './ml-file/index.js';
import { findModule, findPackageDirectory, locateModule, locatePackage, nameOfModule } from './resolve-module.js';
import { resolveNameOrAbsPath } from './resolve-name-or-abs-path.js';
import { resolveParser } from './resolve-parser.js';
import { resolvePlugins } from './resolve-plugins.js';
import { resolvePretenders } from './resolve-pretenders.js';
import { resolveSpecs } from './resolve-specs.js';

/** A monorepo as pnpm and Yarn install one: a workspace has its packages, and nothing above it has them. */
let root: string;
let app: string;
let modules: string;

const FILES = {
	'only-import/package.json': { name: 'only-import', exports: { '.': { import: './entry.mjs' } } },
	'only-import/entry.mjs': 'export default {};',
	'only-import/data/hidden.json': { data: [{ selector: 'x-hidden', as: 'div' }] },
	'@s/config/package.json': { name: '@s/config', exports: './lib/index.mjs' },
	'@s/config/lib/index.mjs': `export default {
		extends: ['./base.json'],
		plugins: ['inner-plugin'],
		parser: { own: './parser.mjs' },
		excludeFiles: ['./dist/**'],
		overrides: { './a/**': { parser: { b: './parser.mjs' } } },
		pretenders: { data: [{ selector: 'x-own', as: 'div', filePath: './own.tsx' }] },
	};`,
	'@s/config/lib/base.json': { excludeFiles: ['./out/**'], specs: { x: './spec.json' } },
	'@s/config/node_modules/inner-plugin/package.json': { name: 'inner-plugin', exports: './index.mjs' },
	'@s/config/node_modules/inner-plugin/index.mjs': 'export default { name: "inner", create: () => ({}) };',
	'with-config/package.json': { name: 'with-config', exports: './index.mjs' },
	'with-config/index.mjs': `export default { name: 'with', create: () => ({ configs: {
		a: { parser: { x: './parser.mjs' }, excludeFiles: ['./dist/**'] },
	} }) };`,
	'x-pretenders/package.json': { name: 'x-pretenders', pretenders: { data: [{ selector: 'x-a', as: 'p' }] } },
} as const;

beforeAll(async () => {
	root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'markuplint-resolve-module-')));
	app = path.join(root, 'packages', 'app');
	modules = path.join(app, 'node_modules');
	for (const [name, content] of Object.entries(FILES)) {
		await write(path.join(modules, name), content);
	}
});

afterAll(async () => {
	await rm(root, { recursive: true });
});

async function write(file: string, content: unknown) {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
}

async function resolve(config: unknown, target = 'a.html') {
	const file = path.join(app, 'config.json');
	await write(file, config);
	return await new ConfigProvider().resolve(getFile(path.join(app, target)), [file], false);
}

describe('findModule', () => {
	test('a package that only the project has is its file', () => {
		const file = path.join(modules, 'only-import', 'entry.mjs');
		expect(locateModule('only-import')).toBeNull();
		expect(findModule('only-import', app)).toBe(file);
		expect(findModule('only-import', path.join(app, 'src'))).toBe(file);
		expect(findModule('only-import', root)).toBeNull();
		expect(nameOfModule(file)).toBe('only-import');
	});

	test('a file of it that `exports` do not have', () => {
		expect(findModule('only-import/data/hidden.json', app)).toBe(
			path.join(modules, 'only-import', 'data', 'hidden.json'),
		);
		expect(findModule('only-import/nothing.json', app)).toBeNull();
	});

	test('one that is in reach by its name stays the name', () => {
		expect(locateModule('@markuplint/ml-config')).not.toBeNull();
		expect(findModule('@markuplint/ml-config', import.meta.dirname)).toBeNull();
	});

	test.each([
		'',
		'.',
		'./a',
		'../a',
		'/a',
		'node:path',
		'path',
		'a%2Fb',
		'@s',
		'https://example.com/a.js',
		'**/*.html',
	])('"%s" is no package', name => {
		expect(findModule(name, app)).toBeNull();
		expect(findPackageDirectory(name, app)).toBeNull();
	});

	test('the directory of a package, and of a path in it', () => {
		expect(findPackageDirectory('only-import', app)).toBe(path.join(modules, 'only-import'));
		expect(findPackageDirectory('@s/config/lib', app)).toBe(path.join(modules, '@s', 'config', 'lib'));
		expect(findPackageDirectory('nothing', app)).toBeNull();
	});

	test('a package without `exports` that does not have the file is not found, nor is a directory in it', async () => {
		await write(path.join(modules, 'shared', 'package.json'), { name: 'shared', main: './index.js' });
		await write(path.join(modules, 'shared', 'index.js'), '');
		await write(path.join(modules, 'shared', 'dir', 'a.js'), '');
		expect(findModule('shared', app)).toBe(path.join(modules, 'shared', 'index.js'));
		expect(findModule('shared/dir/a.js', app)).toBe(path.join(modules, 'shared', 'dir', 'a.js'));
		expect(findModule('shared/base.json', app)).toBeNull();
		expect(findModule('shared/dir', app)).toBeNull();
		// The directory of the project that has the same name
		expect(await resolveNameOrAbsPath(app, 'shared/base.json')).toBe(path.join(app, 'shared', 'base.json'));
	});

	test('a package of Markuplint of another major version is not taken', async () => {
		const { version } = JSON.parse(
			await readFile(path.join(import.meta.dirname, '..', 'package.json'), 'utf8'),
		) as { version: string };
		const major = Number(version.split('.')[0]);
		const find = async (dir: string, of: string) => {
			const at = path.join(root, 'versions', dir);
			const target = path.join(at, 'node_modules', '@markuplint', 'x-parser');
			await write(path.join(target, 'package.json'), { name: '@markuplint/x-parser', version: of });
			await write(path.join(target, 'index.js'), '');
			expect(findPackageDirectory('@markuplint/x-parser', at) === null).toBe(dir !== 'same');
			return findModule('@markuplint/x-parser', at) !== null;
		};
		expect(await find('same', `${major}.0.0`)).toBe(true);
		expect(await find('older', `${major - 1}.9.0`)).toBe(false);
		expect(await find('newer', `${major + 1}.0.0-alpha.0`)).toBe(false);
	});

	test('a `#name` of two projects is two plugins', async () => {
		for (const name of ['w1', 'w2']) {
			const dir = path.join(root, name);
			await write(path.join(dir, 'package.json'), { imports: { '#plugin': './p.mjs' } });
			await write(path.join(dir, 'p.mjs'), `export default { name: '${name}', create: () => ({}) };`);
		}
		await write(path.join(root, 'w1', 'c.json'), { plugins: ['#plugin'] });
		await write(path.join(root, 'w2', 'c.json'), { extends: ['../w1/c.json'], plugins: ['#plugin'] });
		const file = getFile(path.join(root, 'w2', 'a.html'));
		const { plugins } = await new ConfigProvider().resolve(file, [path.join(root, 'w2', 'c.json')]);
		expect(plugins.map(({ name }) => name)).toStrictEqual(['w1', 'w2']);
	});

	test('an error calls a module by its name', async () => {
		await write(path.join(modules, 'broken', 'package.json'), { name: 'broken', exports: './index.mjs' });
		await write(path.join(modules, 'broken', 'index.mjs'), 'throw new Error("broken")');
		const file = findModule('broken', app)!;
		const target = getFile(path.join(app, 'a.x'));
		await expect(resolveParser(target, { x: file })).rejects.toThrow('Parser module "broken" is not found.');
		await expect(resolveSpecs(target.path, { x: file })).rejects.toThrow('Spec "broken" is not found.');
		expect((await resolvePlugins([file])).errors.map(({ message }) => message)).toStrictEqual([
			'Plugin not found: broken',
		]);
	});

	test('a package whose entry is missing is not found', async () => {
		await write(path.join(modules, 'no-entry', 'package.json'), { name: 'no-entry', exports: './nothing.js' });
		expect(findModule('no-entry', app)).toBeNull();
		expect(findPackageDirectory('no-entry', app)).toBe(path.join(modules, 'no-entry'));
	});

	// The resolver of Bun takes a package from its global cache there
	test('nothing is found from a directory that is below no `node_modules`', () => {
		const parent = path.resolve('/project', 'index.js');
		expect(locatePackage('@markuplint/config-presets', parent)).toBeNull();
		expect(locateModule('@markuplint/config-presets/preset.recommended.json', parent)).toBeNull();
	});

	test('a name of `imports` of the project, and the project by its own name', async () => {
		const own = path.join(root, 'packages', 'own');
		await write(path.join(own, 'package.json'), {
			name: 'own-name',
			imports: { '#plugin': './plugin.mjs' },
			exports: { './plugin': './plugin.mjs' },
		});
		await write(path.join(own, 'plugin.mjs'), '');
		expect(findModule('#plugin', own)).toBe(path.join(own, 'plugin.mjs'));
		expect(findModule('own-name/plugin', own)).toBe(path.join(own, 'plugin.mjs'));
	});

	test("Plug'n'Play is asked where it runs", () => {
		const file = path.join(modules, 'only-import', 'entry.mjs');
		const resolveRequest = vi.fn((name: string) => {
			if (name === 'zipped') {
				return file;
			}
			throw Object.assign(new Error('Not found'), { code: 'MODULE_NOT_FOUND' });
		});
		const target = module as { findPnpApi?: unknown };
		const original = target.findPnpApi;
		target.findPnpApi = (parent: string) => (parent.startsWith(app) ? { resolveRequest } : null);
		try {
			expect(findModule('zipped', app)).toBe(file);
			expect(findModule('other', app)).toBeNull();
		} finally {
			target.findPnpApi = original;
		}
		expect(resolveRequest.mock.calls[0]).toStrictEqual([
			'zipped',
			path.join(app, 'index.js'),
			{ conditions: new Set(['node', 'import', 'default']) },
		]);
	});
});

describe('a configuration names packages that only its project has', () => {
	test('a parser, a specification, a plugin and the data of pretenders, in an override too', async () => {
		const entry = path.join(modules, 'only-import', 'entry.mjs');
		const names = {
			parser: { x: 'only-import' },
			specs: { x: 'only-import' },
			plugins: ['with-config'],
			pretenders: { files: ['only-import/data/hidden.json'], imports: ['x-pretenders'] },
		};
		const base = await resolve(names);
		const override = await resolve({ overrides: { './a.html': names } });
		for (const { config, plugins, errs } of [base, override]) {
			expect(errs).toStrictEqual([]);
			expect(config.parser).toStrictEqual({ x: entry });
			expect(config.specs).toStrictEqual({ x: entry });
			expect(plugins.map(({ name }) => name)).toStrictEqual(['with']);
			const pretenders = await resolvePretenders(config.pretenders, { filePath: 'a.html' } as never);
			expect(pretenders.map(({ selector }) => selector)).toStrictEqual(['x-hidden', 'x-a']);
		}
	});

	test('a pattern is no package, even if there is one of that name', async () => {
		const names = ['only-import', '@markuplint/ml-config'];
		const { config } = await resolve({ excludeFiles: names, overrides: { 'only-import': {} } });
		expect(config.excludeFiles).toStrictEqual(names.map(name => path.join(app, name)));
		expect(Object.keys(config.overrides!)).toStrictEqual([path.join(app, 'only-import')]);
	});

	test('the data of a package of `imports` that is in reach by its name stays the name', async () => {
		const file = path.join(import.meta.dirname, 'config.json');
		const imports = ['@markuplint/ml-config'];
		const provider = new ConfigProvider();
		const key = provider.set({ pretenders: { imports } });
		expect((await provider.resolve(getFile(file), [key])).config.pretenders?.imports).toStrictEqual(imports);
	});

	test('what is found nowhere is a path, as before', async () => {
		const { config } = await resolve({ parser: { x: 'nothing' } });
		expect(config.parser).toStrictEqual({ x: path.join(app, 'nothing') });
	});

	test('the configuration of a package has its modules in the package, and its patterns are about the project', async () => {
		const { config, plugins, errs, files } = await resolve({ extends: ['@s/config'] });
		const lib = path.join(modules, '@s', 'config', 'lib');
		const cwd = process.cwd();
		expect(errs).toStrictEqual([]);
		expect([...files]).toContain(path.join(lib, 'index.mjs'));
		expect(config.parser).toStrictEqual({ own: path.join(lib, 'parser.mjs') });
		expect(config.specs).toStrictEqual({ x: path.join(lib, 'spec.json') });
		expect(plugins.map(({ name }) => name)).toStrictEqual(['inner']);
		expect(config.pretenders?.data?.[0]?.filePath).toBe(path.join(lib, 'own.tsx'));
		const isExcluded = (file: string) => getFile(path.resolve(file)).ignored(config.excludeFiles ?? []);
		expect(isExcluded('dist/a.html')).toBe(true);
		expect(isExcluded('out/a.html')).toBe(true);
		expect(isExcluded('src/a.html')).toBe(false);
		const [[glob, value]] = Object.entries(config.overrides!) as [[string, typeof config]];
		expect(getFile(path.join(cwd, 'a', 'a.html')).matches(glob)).toBe(true);
		expect(value.parser).toStrictEqual({ b: path.join(lib, 'parser.mjs') });
	});

	test.each([[['by-name', 'by-path', 'both/index']], [['both/index', 'by-path', 'by-name']]])(
		'one file by its name and by its path is two configurations, in any order: %s',
		async order => {
			const both = path.join(modules, 'both');
			await write(path.join(both, 'package.json'), { name: 'both', exports: './index.json' });
			await write(path.join(both, 'index.json'), { excludeFiles: ['./dist/**'] });
			await write(path.join(app, 'by-name.json'), { extends: ['both'] });
			await write(path.join(app, 'by-path.json'), { extends: ['./node_modules/both/index.json'] });
			const provider = new ConfigProvider();
			const excluded: Record<string, readonly boolean[]> = {};
			for (const name of order) {
				const dir = name === 'both/index' ? modules : app;
				const file = getFile(path.join(app, 'a.html'));
				const { config, files } = await provider.resolve(file, [path.join(dir, `${name}.json`)]);
				expect([...files]).toContain(path.join(both, 'index.json'));
				excluded[name] = [path.resolve('dist', 'a.html'), path.join(both, 'dist', 'a.html')].map(target =>
					getFile(target).ignored(config.excludeFiles ?? []),
				);
			}
			expect(excluded).toStrictEqual({
				'by-name': [true, false],
				'by-path': [false, true],
				'both/index': [false, true],
			});
		},
	);

	test('a file by its path is read as one after a package led to it: YAML, and what has changed', async () => {
		const dir = path.join(modules, 'yaml');
		await write(path.join(dir, 'package.json'), { name: 'yaml', main: './index.yaml' });
		await write(path.join(dir, 'index.yaml'), 'rules:\n  a: true\n');
		await write(path.join(app, 'by-name.json'), { extends: ['yaml'] });
		await write(path.join(app, 'by-path.json'), { extends: ['./node_modules/yaml/index.yaml'] });
		const provider = new ConfigProvider();
		const file = getFile(path.join(app, 'a.html'));
		const rulesOf = async (name: string) =>
			(await provider.resolve(file, [path.join(app, name)], false)).config.rules;
		await rulesOf('by-name.json');
		expect(await rulesOf('by-path.json')).toStrictEqual({ a: true });
		await write(path.join(dir, 'index.yaml'), 'rules:\n  b: true\n');
		provider.invalidate();
		expect(await rulesOf('by-path.json')).toStrictEqual({ b: true });
	});

	test('the configuration of a plugin has its modules in the plugin, and its patterns are about the project', async () => {
		const { config, errs } = await resolve({ plugins: ['with-config'], extends: ['plugin:with/a'] });
		expect(errs).toStrictEqual([]);
		expect(config.parser).toStrictEqual({ x: path.join(modules, 'with-config', 'parser.mjs') });
		expect(getFile(path.resolve('dist', 'a.html')).ignored(config.excludeFiles ?? [])).toBe(true);
	});

	test('two versions of a plugin are the one of the configuration that extends the other', async () => {
		const plugin = (version: string) =>
			`export default { name: 'twice', create: settings => ({ rules: { ['v${version}' + (settings?.a ?? '')]: {} } }) };`;
		for (const [dir, version] of [
			[path.join(root, 'node_modules'), '1'],
			[modules, '2'],
		] as const) {
			await write(path.join(dir, 'twice', 'package.json'), { name: 'twice', exports: './index.mjs' });
			await write(path.join(dir, 'twice', 'index.mjs'), plugin(version));
		}
		await write(path.join(root, 'base.json'), { plugins: ['twice'] });
		const rulesOf = async (config: unknown) =>
			(await resolve(config)).plugins.map(({ rules }) => Object.keys(rules ?? {}));

		expect(await rulesOf({ extends: ['../../base.json'], plugins: ['twice'] })).toStrictEqual([['v2']]);
		expect(await rulesOf({ extends: ['../../base.json'] })).toStrictEqual([['v1']]);
		// The settings of the one that it extends, as with one copy
		const settings = { a: 'x' };
		await write(path.join(root, 'base.json'), { plugins: [{ name: 'twice', settings }] });
		expect(await rulesOf({ extends: ['../../base.json'], plugins: ['twice'] })).toStrictEqual([['v2x']]);
		// Another setting makes another plugin
		expect(await rulesOf({ plugins: [{ name: 'twice', settings: { a: 'x' } }] })).toStrictEqual([['v2x']]);
	});
});

describe('configurations of plugins', () => {
	const plugin = (name: string, parser: string, extra = '') =>
		`${extra}export default { name: '${name}', create: settings => ({ configs: {
			c: { extends: ['./more.json'], parser: { x: '${parser}' }, rules: { of: settings?.of ?? '${parser}' } },
		} }) };`;

	test('two workspaces with two versions of one plugin have their own, one after the other and at the same time', async () => {
		const files = await Promise.all(
			['a', 'b'].map(async name => {
				const dir = path.join(root, 'ws', name);
				const lib = path.join(dir, 'node_modules', 'pl');
				await write(path.join(lib, 'package.json'), { name: 'pl', exports: './index.mjs' });
				await write(path.join(lib, 'index.mjs'), plugin('pl', `./${name}.mjs`));
				await write(path.join(lib, 'more.json'), { excludeFiles: ['./dist/**'] });
				await write(path.join(dir, 'config.json'), { plugins: ['pl'], extends: ['plugin:pl/c'] });
				return dir;
			}),
		);
		const expected = files.map((dir, i) => path.join(dir, 'node_modules', 'pl', `${'ab'[i]}.mjs`));
		const resolveIn = async (provider: ConfigProvider, dir: string) => {
			const { config } = await provider.resolve(getFile(path.join(dir, 'a.html')), [
				path.join(dir, 'config.json'),
			]);
			expect(getFile(path.resolve('dist', 'a.html')).ignored(config.excludeFiles ?? [])).toBe(true);
			return config.parser?.['x'];
		};
		const provider = new ConfigProvider();
		expect([await resolveIn(provider, files[0]!), await resolveIn(provider, files[1]!)]).toStrictEqual(expected);
		const another = new ConfigProvider();
		expect(await Promise.all(files.map(dir => resolveIn(another, dir)))).toStrictEqual(expected);
	});

	test('other settings of the plugin make another configuration', async () => {
		const provider = new ConfigProvider();
		const file = path.join(root, 'ws', 'a', 'a.html');
		await write(path.join(root, 'ws', 'a', 'node_modules', 'pl', 'more.json'), {});
		const of = async (settings: object) => {
			const config = path.join(root, 'ws', 'a', `${Object.values(settings).join('')}.json`);
			await write(config, { plugins: [{ name: 'pl', settings }], extends: ['plugin:pl/c'] });
			return (await provider.resolve(getFile(file), [config])).config.rules?.['of'];
		};
		expect([await of({ of: 'one' }), await of({ of: 'two' })]).toStrictEqual(['one', 'two']);
	});

	test('one extends another one, of a plugin that only it names too', async () => {
		await write(
			path.join(app, 'chain.mjs'),
			`export default { name: 'chain', create: () => ({ configs: {
				a: { extends: ['plugin:chain/b', 'plugin:other/c'], plugins: ['./other.mjs'], rules: { a: 'a' } },
				b: { rules: { a: 'b', b: 'b' } },
				loop: { extends: ['plugin:chain/loop'], rules: { a: 'loop' } },
			} }) };`,
		);
		await write(
			path.join(app, 'other.mjs'),
			"export default { name: 'other', create: () => ({ configs: { c: { rules: { b: 'c', c: 'c' } } } }) };",
		);
		const { config, plugins, errs, files } = await resolve({
			plugins: ['./chain.mjs'],
			extends: ['plugin:chain/a'],
			rules: { d: 'd' },
		});
		expect(errs).toStrictEqual([]);
		expect(config.rules).toStrictEqual({ a: 'a', b: 'c', c: 'c', d: 'd' });
		expect(plugins.map(({ name }) => name)).toStrictEqual(['other', 'chain']);
		expect([...files].slice(0, 3)).toStrictEqual(['plugin:chain/b', 'plugin:other/c', 'plugin:chain/a']);

		const loop = await resolve({ plugins: ['./chain.mjs'], extends: ['plugin:chain/loop', 'plugin:none/a'] });
		expect(loop.errs.map(({ message }) => message)).toStrictEqual([
			'Circular reference detected: plugin:chain/loop',
		]);
		expect(loop.config.rules).toStrictEqual({ a: 'loop' });
	});

	test('of two plugins that call themselves the same, the first has its own directory, however late it is loaded', async () => {
		await write(path.join(app, 'more.json'), {});
		await write(
			path.join(app, 'one.mjs'),
			plugin('dup', './one-parser.mjs', 'await new Promise(resolve => setTimeout(resolve, 50));'),
		);
		await write(path.join(app, 'deep', 'two.mjs'), plugin('dup', './two-parser.mjs'));
		const { config } = await resolve({ plugins: ['./one.mjs', './deep/two.mjs'], extends: ['plugin:dup/c'] });
		expect(config.parser).toStrictEqual({ x: path.join(app, 'one-parser.mjs') });
	});

	test('a plugin that does not say its name has the one that the configuration has', async () => {
		await write(path.join(modules, 'nameless', 'package.json'), { name: 'nameless', exports: './index.mjs' });
		await write(path.join(modules, 'nameless', 'index.mjs'), 'export default { create: () => ({}) };');
		expect((await resolve({ plugins: ['nameless'] })).plugins.map(({ name }) => name)).toStrictEqual(['nameless']);
	});
});

describe('a configuration without a file has its paths from the working directory', () => {
	const resolveInline = async (config: object, target: string) => {
		const provider = new ConfigProvider();
		const file = getFile(path.resolve(target));
		const { config: resolved, errs } = await provider.resolve(file, [provider.set(config)]);
		return { config: resolved, errs, isExcluded: file.ignored(resolved.excludeFiles ?? []) };
	};

	test('one that is replaced while it is resolved is the later one', async () => {
		const provider = new ConfigProvider();
		const file = getFile(path.resolve('a.html'));
		provider.set({ rules: { a: true } }, 'key');
		const first = provider.resolve(file, ['key'], false);
		provider.set({ rules: { b: true } }, 'key');
		await first;
		expect((await provider.resolve(file, ['key'], false)).config.rules).toStrictEqual({ b: true });
	});

	test('one that is replaced has its paths resolved in what was under way too', async () => {
		const provider = new ConfigProvider();
		provider.set({ rules: { a: true } }, 'key');
		const first = provider.resolve(getFile(path.resolve('a.html')), ['key']);
		provider.set({ parser: { x: './parser.mjs' } }, 'key');
		expect((await first).config.parser ?? { x: path.resolve('parser.mjs') }).toStrictEqual({
			x: path.resolve('parser.mjs'),
		});
	});

	test('it can extend another one by the key', async () => {
		const provider = new ConfigProvider();
		provider.set({ rules: { a: true } }, 'base');
		provider.set({ extends: ['base'] }, 'main');
		const { config, errs } = await provider.resolve(getFile(path.resolve('a.html')), ['main']);
		expect(errs).toStrictEqual([]);
		expect(config.rules).toStrictEqual({ a: true });
	});

	test('modules', async () => {
		const { config } = await resolveInline(
			{ parser: { x: './parser.mjs' }, specs: { x: './spec.json' } },
			'a.html',
		);
		expect(config.parser).toStrictEqual({ x: path.resolve('parser.mjs') });
		expect(config.specs).toStrictEqual({ x: path.resolve('spec.json') });
	});

	test('a file that it extends', async () => {
		await write(path.join(app, 'extended.json'), { rules: { a: true } });
		const relative = path.relative(process.cwd(), path.join(app, 'extended.json'));
		const { config, errs } = await resolveInline({ extends: [relative] }, 'a.html');
		expect(errs).toStrictEqual([]);
		expect(config.rules).toStrictEqual({ a: true });
	});

	test('patterns: one that is no path is about any directory, as before', async () => {
		expect((await resolveInline({ excludeFiles: ['./dist/**'] }, 'dist/a.html')).isExcluded).toBe(true);
		expect((await resolveInline({ excludeFiles: ['./dist/**'] }, 'a/dist/a.html')).isExcluded).toBe(false);
		expect((await resolveInline({ excludeFiles: ['dist/**'] }, 'dist/a.html')).isExcluded).toBe(true);
		expect((await resolveInline({ excludeFiles: ['dist/**'] }, 'a/dist/a.html')).isExcluded).toBe(false);
		expect((await resolveInline({ excludeFiles: ['dist'] }, 'a/dist/a.html')).isExcluded).toBe(true);
		expect((await resolveInline({ excludeFiles: ['dist/'] }, 'a/dist/a.html')).isExcluded).toBe(true);
		expect((await resolveInline({ excludeFiles: ['**/dist/**'] }, 'a/dist/a.html')).isExcluded).toBe(true);
		expect((await resolveInline({ excludeFiles: ['dist', '!./dist'] }, 'dist')).isExcluded).toBe(false);

		const rules = { a: true };
		const override = async (glob: string, target: string) =>
			(await resolveInline({ overrides: { [glob]: { rules } } }, target)).config.rules;
		expect(await override('./dist/**', 'dist/a.html')).toStrictEqual(rules);
		expect(await override('dist/**', 'dist/a.html')).toStrictEqual(rules);
		expect(await override('dist/**', 'a/dist/a.html')).toBeUndefined();
		const outside = path.resolve('/outside', 'a.vue');
		expect(await override('**/*.vue', outside)).toStrictEqual(rules);
		expect(await override('{**/*.vue,**/*.svelte}', outside)).toStrictEqual(rules);
		expect(await override('{**/*.vue,dist/**}', outside)).toStrictEqual(rules);
		expect(await override('{**/*.vue,dist/**}', 'dist/a.html')).toStrictEqual(rules);
		expect(await override('{**/*.vue,dist/**}', 'a/dist/a.html')).toBeUndefined();
		expect(await override('**', outside)).toStrictEqual(rules);
		expect(await override('!{**/*.vue,**/*.svelte}', outside)).toBeUndefined();
		expect(await override('!{**/*.vue,dist/**}', 'dist/a.html')).toBeUndefined();
		expect(await override('!{**/*.vue,dist/**}', 'src/a.html')).toStrictEqual(rules);
	});

	test.each(['a,b', '[site]', '{a}', 'a (b)'])('an override in a working directory that is called %s', async name => {
		const cwd = vi.spyOn(process, 'cwd').mockReturnValue(path.join(root, name));
		const rules = { a: true };
		const override = async (glob: string, target: string) =>
			(await resolveInline({ overrides: { [glob]: { rules } } }, path.join(root, name, target))).config.rules;
		try {
			for (const glob of ['dist/**', './dist/**', '{**/*.vue,dist/**}', '{**/*.vue,./dist/**}']) {
				expect(await override(glob, 'dist/a.html')).toStrictEqual(rules);
				expect(await override(glob, 'src/a.html')).toBeUndefined();
			}
		} finally {
			cwd.mockRestore();
		}
	});
});
