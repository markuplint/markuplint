import type { Binding } from './types.js';

import { readFileSync } from 'node:fs';

import { instantiateWasm } from './wasm.js';

/** What decides which code is loaded. */
export interface Host {
	readonly platform: string;
	readonly arch: string;
	/** The version of this package, which that of the code has to be. */
	readonly version: string;
	readonly isWebContainer: boolean;
	/** Whether the C library of Linux is musl. */
	readonly isMusl: () => boolean;
	readonly require: { (id: string): unknown; resolve(id: string): string };
	/** Gets the package of the module of WebAssembly, and gives its path. */
	readonly downloadWasm: (name: string) => string;
}

/**
 * Thrown when there is no code to run, or when the code is of another release than the package that reads what it gives.
 * The installation is at fault, and not the source that is linted.
 */
export class NativeCodeError extends Error {
	name = 'NativeCodeError';
}

const WASM_PACKAGE = '@markuplint/js-native-wasm32';

const HELP = 'https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code';

/**
 * The packages of native code to try for a platform, the likeliest first.
 *
 * For Linux these are both, that for glibc and that for musl: what `isMusl` says can be wrong, and then the one that is
 * installed is the other. A package manager that does not know the field `libc` of a `package.json` installs both.
 */
function nativePackages(host: Host): readonly string[] {
	const { platform, arch } = host;
	if (arch !== 'x64' && arch !== 'arm64') {
		return [];
	}
	const name = `@markuplint/js-native-${platform}-${arch}`;
	switch (platform) {
		case 'darwin': {
			return [name];
		}
		case 'win32': {
			return [`${name}-msvc`];
		}
		case 'linux': {
			const packages = [`${name}-gnu`, `${name}-musl`];
			return isKnownToBeMusl(host) ? packages.toReversed() : packages;
		}
		default: {
			return [];
		}
	}
}

function isKnownToBeMusl({ isMusl }: Host): boolean {
	try {
		return isMusl();
	} catch {
		// Deno does not tell without a permission (`--allow-sys`). It is no loss, as both are tried
		return false;
	}
}

/**
 * Makes a function that loads the code at its first call.
 *
 * @param load - Loads it
 * @returns What gives the code at each call, or throws what `load` has thrown: the next file would fail alike, after
 *   another download on WebContainer
 */
export function lazy(load: () => Binding): () => Binding {
	let get = (): Binding => {
		try {
			const binding = load();
			get = () => binding;
		} catch (error) {
			get = () => {
				throw error;
			};
		}
		return get();
	};
	return () => get();
}

/**
 * Loads the code: that of the platform, or else the module of WebAssembly if the user has installed it.
 *
 * @param host - Where the process runs
 * @returns The functions
 * @throws {NativeCodeError} When there is none, with what was tried and what to do
 */
export function loadBinding(host: Host): Binding {
	const checkVersion = (id: string) => {
		const { version } = host.require(`${id}/package.json`) as { readonly version: string };
		if (version !== host.version) {
			throw new Error(`Its version is ${version}, and that of @markuplint/js-native is ${host.version}`);
		}
	};
	const loadNative = (id: string) => {
		checkVersion(id);
		return host.require(id) as Binding;
	};
	const loadWasm = (id: string) => {
		checkVersion(id);
		return instantiateWasm(readFileSync(host.require.resolve(id)));
	};

	const native = host.isWebContainer ? [] : nativePackages(host);
	const candidates: (readonly [name: string, load: () => Binding])[] = [
		...native.map(name => [name, () => loadNative(name)] as const),
		[WASM_PACKAGE, () => loadWasm(WASM_PACKAGE)],
	];
	if (host.isWebContainer) {
		candidates.push([`${WASM_PACKAGE} (downloaded)`, () => loadWasm(host.downloadWasm(WASM_PACKAGE))]);
	}

	const failures: string[] = [];
	for (const [name, load] of candidates) {
		try {
			return load();
		} catch (error) {
			// Without `isFatalError()`: for a library that it cannot load, a runtime can throw a `TypeError` as well. No failure
			// is lost, as each is in the message below
			failures.push(`- ${name}: ${reasonOf(error, name)}`);
		}
	}
	throw new NativeCodeError([...explain(host, native.length > 0, failures)].join('\n'));
}

function reasonOf(error: unknown, name: string): string {
	// Node.js names the files that asked for the module in the lines after the first
	const [reason = ''] = (error instanceof Error ? error.message : String(error)).split('\n', 1);
	// In words of our own: those of the runtime name a `package.json`, which does not say that the package is missing
	return reason.startsWith(`Cannot find module '${name}/`) ? 'It is not installed' : reason;
}

function explain(
	{ platform, arch, version, isWebContainer }: Host,
	hasNative: boolean,
	failures: readonly string[],
): readonly string[] {
	if (isWebContainer) {
		return ['markuplint cannot load its code for WebContainer.', ...failures, `See ${HELP}`];
	}
	const wasm = `${WASM_PACKAGE}@${version}, which runs on any platform and is slower.`;
	return hasNative
		? [
				`markuplint cannot load its native code for ${platform} on ${arch}, which is in an optional dependency.`,
				...failures,
				'Install the dependencies again on this machine, with the optional ones. If it is still not there, the lock file can be one that npm before 11.3.0 wrote on another platform: remove it and `node_modules` first.',
				`Or install ${wasm}`,
				`See ${HELP}`,
			]
		: [`markuplint has no native code for ${platform} on ${arch}.`, ...failures, `Install ${wasm}`, `See ${HELP}`];
}
