/**
 * What `crates/markuplint-js-bindings` is built for, by the name that Rust has for it, and the end of the name of the
 * package that takes it: `@markuplint/js-native-<name>`.
 *
 * They are the platforms that Node.js has binaries for, and Linux with musl, which the `alpine` images of Node.js have.
 * AIX, and Linux on ppc64le and s390x, are left out, as no runner of GitHub can test them. Whoever uses another platform
 * installs the package of WebAssembly.
 *
 * `packages.spec.ts` holds the packages, the workflow and `crates/deny.toml` to this list. It does not see what users read:
 * the support policy, the FAQ and `beyond-html` of the website (en and ja), and the READMEs of `jsx-parser`,
 * `tagged-template-literal-parser` and `js-native`.
 */
export const TARGETS = {
	'aarch64-apple-darwin': 'darwin-arm64',
	'x86_64-apple-darwin': 'darwin-x64',
	'aarch64-unknown-linux-gnu': 'linux-arm64-gnu',
	'aarch64-unknown-linux-musl': 'linux-arm64-musl',
	'x86_64-unknown-linux-gnu': 'linux-x64-gnu',
	'x86_64-unknown-linux-musl': 'linux-x64-musl',
	'aarch64-pc-windows-msvc': 'win32-arm64-msvc',
	'x86_64-pc-windows-msvc': 'win32-x64-msvc',
	'wasm32-unknown-unknown': 'wasm32',
} as const;

/** A target of Rust that there is a package for. */
export type Target = keyof typeof TARGETS;

/** What each package has beside its `package.json`. */
export const NOTICES = 'THIRD-PARTY-NOTICES';

/**
 * @param value - The name of a target
 * @returns Whether there is a package for it
 */
export function isTarget(value: string): value is Target {
	return Object.hasOwn(TARGETS, value);
}

/**
 * @param target - The target
 * @returns The name of the file in the package that has the code
 */
export function codeOf(target: Target): string {
	return target === 'wasm32-unknown-unknown' ? 'markuplint.wasm' : 'markuplint.node';
}

/**
 * @param target - The target
 * @returns The directory of the package, relative to the root of the repository
 */
export function packageOf(target: Target): string {
	return `packages/@markuplint/js-native-${TARGETS[target]}`;
}

/**
 * @returns What each package has that is built, and that git ignores, relative to the root of the repository
 */
export function builtFiles(): readonly string[] {
	return Object.keys(TARGETS)
		.filter(target => isTarget(target))
		.flatMap(target => [codeOf(target), NOTICES].map(file => `${packageOf(target)}/${file}`));
}

/**
 * @returns The names of the packages that have the code
 */
export function nativePackages(): readonly string[] {
	return Object.values(TARGETS).map(name => `@markuplint/js-native-${name}`);
}
