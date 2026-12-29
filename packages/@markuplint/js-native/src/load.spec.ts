import type { Host } from './load.js';

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

import { lazy, loadBinding, NativeCodeError } from './load.js';

const WASM = '@markuplint/js-native-wasm32';

const directory = mkdtempSync(path.join(tmpdir(), 'js-native-'));

/** A module of WebAssembly that has nothing in it. */
const EMPTY_WASM = path.join(directory, 'empty.wasm');

beforeAll(() => {
	writeFileSync(EMPTY_WASM, Buffer.from('\0asm\u{1}\0\0\0'));
});

afterAll(() => {
	rmSync(directory, { recursive: true, force: true });
});

/** A host that has some packages installed, all of the version of this one unless it is said. */
function hostWith(
	packages: Readonly<Record<string, unknown>>,
	{ versions = {}, ...given }: Partial<Host> & { readonly versions?: Readonly<Record<string, string>> } = {},
) {
	const asked: string[] = [];
	const get = (name: string, id = name) => {
		if (!(name in packages)) {
			throw new Error(`Cannot find module '${id}'\nRequire stack:\n- /a.js`);
		}
		return packages[name];
	};
	const host: Host = {
		platform: 'linux',
		arch: 'x64',
		version: '1.2.3',
		isWebContainer: false,
		isMusl: () => false,
		require: Object.assign(
			(id: string) => {
				const name = id.replace(/\/package\.json$/, '');
				if (name !== id) {
					get(name, id);
					return { version: versions[name] ?? '1.2.3' };
				}
				asked.push(id);
				const code = get(id);
				if (code instanceof Error) {
					throw code;
				}
				return code;
			},
			{ resolve: (id: string) => get(id) as string },
		),
		downloadWasm: () => {
			throw new Error('It is not to be downloaded');
		},
		...given,
	};
	return { host, asked };
}

const messageOf = (host: Host) => {
	try {
		loadBinding(host);
	} catch (error) {
		expect(error).toBeInstanceOf(NativeCodeError);
		return (error as Error).message;
	}
	throw new Error('It was loaded');
};

describe('the package of the platform', () => {
	test.each([
		['darwin', 'arm64', false, 'darwin-arm64'],
		['darwin', 'x64', false, 'darwin-x64'],
		['win32', 'arm64', false, 'win32-arm64-msvc'],
		['win32', 'x64', false, 'win32-x64-msvc'],
		['linux', 'arm64', false, 'linux-arm64-gnu'],
		['linux', 'x64', false, 'linux-x64-gnu'],
		['linux', 'arm64', true, 'linux-arm64-musl'],
		['linux', 'x64', true, 'linux-x64-musl'],
	])('of %s on %s (musl: %s) is %s', (platform, arch, musl, name) => {
		const code = {};
		const { host, asked } = hostWith(
			{ [`@markuplint/js-native-${name}`]: code },
			{ platform, arch, isMusl: () => musl },
		);
		expect(loadBinding(host)).toBe(code);
		expect(asked).toStrictEqual([`@markuplint/js-native-${name}`]);
	});

	test.each([
		['win32', 'ia32'],
		['linux', 'ppc64'],
		['freebsd', 'x64'],
	])('is not looked for on %s on %s, which has none', (platform, arch) => {
		const { host } = hostWith({}, { platform, arch });
		expect(messageOf(host)).toContain(`markuplint has no native code for ${platform} on ${arch}.\n- ${WASM}: `);
	});

	test('is found when the runtime does not tell which C library there is, as Deno without a permission', () => {
		const code = {};
		const isMusl = () => {
			throw new Error('Requires sys access to "cpus", run again with the --allow-sys flag');
		};
		const { host } = hostWith({ '@markuplint/js-native-linux-x64-musl': code }, { isMusl });
		expect(loadBinding(host)).toBe(code);
	});

	test.each<[name: string, isMusl: () => boolean, first: string]>([
		['musl', () => true, 'musl'],
		['glibc', () => false, 'gnu'],
		[
			'not told',
			() => {
				throw new Error('a');
			},
			'gnu',
		],
	])('is that of the C library alone when both are installed: %s', (_, isMusl, first) => {
		const packages = Object.fromEntries(['gnu', 'musl'].map(abi => [`@markuplint/js-native-linux-x64-${abi}`, {}]));
		const { host, asked } = hostWith(packages, { isMusl });
		expect(loadBinding(host)).toBe(packages[`@markuplint/js-native-linux-x64-${first}`]);
		expect(asked).toStrictEqual([`@markuplint/js-native-linux-x64-${first}`]);
	});

	test('is the other one of Linux when the first cannot be loaded', () => {
		const code = {};
		const { host, asked } = hostWith({
			'@markuplint/js-native-linux-x64-gnu': new TypeError('dlopen failed'),
			'@markuplint/js-native-linux-x64-musl': code,
		});
		expect(loadBinding(host)).toBe(code);
		expect(asked).toStrictEqual(['@markuplint/js-native-linux-x64-gnu', '@markuplint/js-native-linux-x64-musl']);
	});

	test('is not asked for the C library where there is one only', () => {
		const code = {};
		const isMusl = () => {
			throw new Error('It is not to be asked');
		};
		const { host } = hostWith(
			{ '@markuplint/js-native-darwin-arm64': code },
			{ platform: 'darwin', arch: 'arm64', isMusl },
		);
		expect(loadBinding(host)).toBe(code);
	});
});

describe('WebAssembly', () => {
	test.each([
		['freebsd', 'x64'],
		['linux', 'riscv64'],
		['darwin', 'arm64'],
	])('is what is loaded on %s on %s without native code, if it is installed', (platform, arch) => {
		const { host } = hostWith({ [WASM]: EMPTY_WASM }, { platform, arch });
		expect(loadBinding(host)).toHaveProperty('parseJsx');
	});

	test('is not looked for when the native code is there', () => {
		const code = {};
		const { host } = hostWith({ [WASM]: EMPTY_WASM, '@markuplint/js-native-linux-x64-gnu': code });
		expect(loadBinding(host)).toBe(code);
	});

	test('is all that is loaded on WebContainer, which says that it is Linux on x64', () => {
		const { host, asked } = hostWith(
			{ [WASM]: EMPTY_WASM, '@markuplint/js-native-linux-x64-gnu': {} },
			{ isWebContainer: true },
		);
		expect(loadBinding(host)).toHaveProperty('parseJsx');
		expect(asked).toStrictEqual([]);
	});

	test('is downloaded on WebContainer when it is not installed', () => {
		const names: string[] = [];
		const { host } = hostWith(
			{ '/tmp/wasm': EMPTY_WASM },
			{
				isWebContainer: true,
				downloadWasm: name => {
					names.push(name);
					return '/tmp/wasm';
				},
			},
		);
		expect(loadBinding(host)).toHaveProperty('parseJsx');
		expect(names).toStrictEqual([WASM]);
	});
});

describe('the error when there is no code', () => {
	test('says what was tried, and what to do', () => {
		const { host } = hostWith({ '@markuplint/js-native-linux-x64-gnu': new Error('dlopen failed') });
		expect(messageOf(host)).toMatchInlineSnapshot(`
			"markuplint cannot load its native code for linux on x64, which is in an optional dependency.
			- @markuplint/js-native-linux-x64-gnu: dlopen failed
			- @markuplint/js-native-linux-x64-musl: It is not installed
			- @markuplint/js-native-wasm32: It is not installed
			Install the dependencies again on this machine, with the optional ones. If it is still not there, the lock file can be one that npm before 11.3.0 wrote on another platform: remove it and \`node_modules\` first.
			Or install @markuplint/js-native-wasm32@1.2.3, which runs on any platform and is slower.
			See https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code"
		`);
	});

	test('says that the platform has none', () => {
		const { host } = hostWith({}, { platform: 'freebsd' });
		expect(messageOf(host)).toMatchInlineSnapshot(`
			"markuplint has no native code for freebsd on x64.
			- @markuplint/js-native-wasm32: It is not installed
			Install @markuplint/js-native-wasm32@1.2.3, which runs on any platform and is slower.
			See https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code"
		`);
	});

	test('says why the download failed', () => {
		const { host } = hostWith({}, { isWebContainer: true });
		expect(messageOf(host)).toMatchInlineSnapshot(`
			"markuplint cannot load its code for WebContainer.
			- @markuplint/js-native-wasm32: It is not installed
			- @markuplint/js-native-wasm32 (downloaded): It is not to be downloaded
			See https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code"
		`);
	});

	test('does not give the words of the runtime for a package that is not there', () => {
		const { host } = hostWith({});
		expect(messageOf(host)).not.toMatch(/cannot find/i);
	});

	test('gives the words of a package manager that says more', () => {
		const require = Object.assign(
			(id: string) => {
				throw new Error(`Your application tried to access ${id}, but it is not declared\nRequired by: a`);
			},
			{ resolve: String },
		);
		const { host } = hostWith({}, { platform: 'darwin', arch: 'arm64', require });
		const message = messageOf(host);
		expect(message).toContain(
			'- @markuplint/js-native-darwin-arm64: Your application tried to access @markuplint/js-native-darwin-arm64/package.json, but it is not declared\n',
		);
		expect(message).not.toContain('Required by');
	});

	test('gives what is thrown when it is no `Error`', () => {
		const require = Object.assign(
			() => {
				// eslint-disable-next-line @typescript-eslint/only-throw-error -- as a runtime could
				throw 'a\nb';
			},
			{ resolve: String },
		);
		const { host } = hostWith({}, { platform: 'darwin', arch: 'arm64', require });
		expect(messageOf(host)).toContain('- @markuplint/js-native-darwin-arm64: a\n- ');
	});

	test.each(['@markuplint/js-native-linux-x64-gnu', WASM])('names a package of another version: %s', name => {
		const { host, asked } = hostWith({ [name]: EMPTY_WASM }, { versions: { [name]: '1.2.2' } });
		expect(messageOf(host)).toContain(
			`- ${name}: Its version is 1.2.2, and that of @markuplint/js-native is 1.2.3`,
		);
		expect(asked).not.toContain(name);
	});
});

describe('lazy', () => {
	test('loads at the first call, and once', () => {
		const nodes = { numbers: new Uint32Array(), text: '' };
		const binding = {
			parseJsx: () => nodes,
			scanComponents: () => nodes,
			readCode: () => '',
			resolve: () => '',
			clearResolver: () => {},
		};
		const load = vi.fn(() => binding);
		const get = lazy(load);
		expect(load).not.toHaveBeenCalled();
		expect([get(), get()]).toStrictEqual([binding, binding]);
		expect(load).toHaveBeenCalledTimes(1);
	});

	test('does not try again after it has failed, and throws the same', () => {
		const error = new NativeCodeError('a');
		const load = vi.fn(() => {
			throw error;
		});
		const get = lazy(load);
		expect(get).toThrow(error);
		expect(get).toThrow(error);
		expect(load).toHaveBeenCalledTimes(1);
	});
});
