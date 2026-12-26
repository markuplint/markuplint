import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { splitPaths, touchedGates } from './changes.ts';

describe('splitPaths', () => {
	test('reads the paths of `git diff -z`, which are as they are in the tree', () => {
		// Without `-z`, git prints the second as `"crates/\303\251.rs"`, with the quotes
		const paths = ['package.json', 'crates/\u00E9.rs', 'crates/a\nb.rs'];
		expect(splitPaths(paths.map(path => `${path}\0`).join(''))).toStrictEqual(paths);
		expect(splitPaths('')).toStrictEqual([]);
	});
});

describe('touchedGates', () => {
	test.each([
		{ files: ['crates/markuplint-js-analysis/src/lib.rs'], gates: ['rust', 'cargo_deny', 'js_native'] },
		{ files: ['crates/Cargo.lock'], gates: ['rust', 'cargo_deny', 'js_native'] },
		// Cargo reads the configuration of every directory above the one it runs in
		{ files: ['.cargo/config.toml'], gates: ['rust', 'cargo_deny', 'js_native'] },
		// The policy of the licence check, wherever the file lives (it is `crates/deny.toml` now).
		{ files: ['deny.toml'], gates: ['cargo_deny'] },
		{ files: ['.github/workflows/rust.yml'], gates: ['rust'] },
		{ files: ['.github/workflows/cargo-deny.yml'], gates: ['cargo_deny'] },
		{ files: ['.github/workflows/js-native.yml'], gates: ['js_native'] },
		// The check of `crates/vendor` against upstream, which that workflow runs
		{ files: ['scripts/vendored-crates/vendored.ts'], gates: ['cargo_deny'] },
		// The loader, and the package of a platform
		{ files: ['packages/@markuplint/js-native/src/load.ts'], gates: ['js_native'] },
		{ files: ['packages/@markuplint/js-native-linux-x64-gnu/package.json'], gates: ['js_native'] },
		{ files: ['packages/@markuplint/jsx-parser/src/parser.ts', 'package.json'], gates: [] },
		{ files: ['scripts/js-native/smoke.mjs'], gates: ['js_native'] },
		{ files: ['website/a.ts'], gates: [] },
		{ files: ['website/a.ts', 'crates/a.rs'], gates: ['rust', 'cargo_deny', 'js_native'] },
		// The directory is `crates/`, not a prefix of the name.
		{ files: ['crates-extra/a.rs', 'x/crates/a.rs'], gates: [] },
		// The files are the workflows themselves, not the others of the directory.
		{ files: ['.github/workflows/rust.yml.bak', '.github/workflows/test.yml'], gates: [] },
		// What a test of a crate reads
		{ files: ['scripts/jsx-baseline/fixtures/expected/jsx.parse.ndjson'], gates: ['rust'] },
		{ files: ['scripts/jsx-baseline/record.ts'], gates: [] },
		{ files: [], gates: [] },
	])('$files gives $gates', ({ files, gates }) => {
		expect(touchedGates(files)).toStrictEqual({
			rust: gates.includes('rust'),
			cargo_deny: gates.includes('cargo_deny'),
			js_native: gates.includes('js_native'),
		});
	});
});

describe('index.ts', () => {
	const run = (input: string) =>
		execFileSync(
			process.execPath,
			['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, 'index.ts')],
			{ encoding: 'utf8', input },
		);

	test('prints a line for each workflow, as `$GITHUB_OUTPUT` takes them', () => {
		expect(run('package.json\0crates/\u00E9.rs\0')).toBe('rust=true\ncargo_deny=true\njs_native=true\n');
		expect(run('website/a.ts\0deny.toml\0')).toBe('rust=false\ncargo_deny=true\njs_native=false\n');
		expect(run('')).toBe('rust=false\ncargo_deny=false\njs_native=false\n');
	});
});
