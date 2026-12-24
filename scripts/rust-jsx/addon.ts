/**
 * The parser of JSX on the Rust parser, for what holds it to the one that `@markuplint/jsx-parser` exports.
 *
 * It is not published, so this takes the library that cargo builds:
 * `cargo build --release --locked -p markuplint-js-bindings` in `crates/`.
 *
 * @module
 */
import type { ParseJsx } from '../../packages/@markuplint/jsx-parser/lib/native-parser.js';

import { fileURLToPath } from 'node:url';

const LIBRARIES: Partial<Record<NodeJS.Platform, string>> = {
	darwin: 'libmarkuplint_js_bindings.dylib',
	win32: 'markuplint_js_bindings.dll',
};

/** The path of the library. */
export const ADDON = fileURLToPath(
	new URL(
		`../../crates/target/release/${LIBRARIES[process.platform] ?? 'libmarkuplint_js_bindings.so'}`,
		import.meta.url,
	),
);

/**
 * Loads the library.
 *
 * @returns The Rust parser
 */
export function loadParseJsx(): ParseJsx {
	const module = { exports: {} as { readonly parseJsx: ParseJsx } };
	process.dlopen(module, ADDON);
	return module.exports.parseJsx;
}
