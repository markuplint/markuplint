import { defineConfig } from 'vitest/config';

import { replaceJSXParser } from './scripts/rust-jsx/replace-parser.ts';
import { nodeBareSpecifierResolution } from './scripts/vitest-node-resolution.ts';
import base from './vitest.config.ts';

/**
 * The specs of the packages, and those of `scripts/rust-jsx`, with the JSX parser on the Rust parser in place of the one
 * that `@markuplint/jsx-parser` exports. Build the addon (`scripts/rust-jsx/addon.ts` says how) and the packages first.
 *
 * What a spec starts as a process of its own still has the parser that is exported.
 */
export default defineConfig({
	plugins: [replaceJSXParser(), nodeBareSpecifierResolution()],
	test: {
		...base.test,
		include: ['./packages/**/*.spec.{js,mjs,ts}', './scripts/rust-jsx/*.rust.ts'],
		// Leaves out, by their names, whatever the file:
		// - the tests that expect the words of TypeScript for a syntax error: Oxc has its own
		// - those that count how often the parser on TypeScript ESTree calls its own methods
		testNamePattern: /^(?!parse > parse error$|\[require-end-tag-006\] |a code of many nodes > )/,
	},
});
