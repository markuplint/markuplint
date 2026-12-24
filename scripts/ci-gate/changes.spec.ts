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
		{ files: ['crates/markuplint-js-analysis/src/lib.rs'], gates: ['rust', 'cargo_deny', 'rust_jsx'] },
		{ files: ['crates/Cargo.lock'], gates: ['rust', 'cargo_deny', 'rust_jsx'] },
		// The policy of the licence check, wherever the file lives (it is `crates/deny.toml` now).
		{ files: ['deny.toml'], gates: ['cargo_deny'] },
		{ files: ['.github/workflows/rust.yml'], gates: ['rust'] },
		{ files: ['.github/workflows/cargo-deny.yml'], gates: ['cargo_deny'] },
		{ files: ['.github/workflows/rust-jsx.yml'], gates: ['rust_jsx'] },
		// The check of `crates/vendor` against upstream, which that workflow runs
		{ files: ['scripts/vendored-crates/vendored.ts'], gates: ['cargo_deny'] },
		// The specs of the packages run with the Rust parser too
		{ files: ['packages/@markuplint/rules/src/a.ts', 'website/a.ts'], gates: ['rust_jsx'] },
		{ files: ['vitest.rust-jsx.config.ts'], gates: ['rust_jsx'] },
		{ files: ['website/a.ts'], gates: [] },
		{ files: ['website/a.ts', 'crates/a.rs'], gates: ['rust', 'cargo_deny', 'rust_jsx'] },
		// The directory is `crates/`, not a prefix of the name.
		{ files: ['crates-extra/a.rs', 'x/crates/a.rs'], gates: [] },
		// The files are the workflows themselves, not the others of the directory.
		{ files: ['.github/workflows/rust.yml.bak', '.github/workflows/test.yml'], gates: [] },
		// What a test of a crate reads
		{ files: ['scripts/jsx-baseline/fixtures/expected/jsx.parse.ndjson'], gates: ['rust', 'rust_jsx'] },
		{ files: ['scripts/jsx-baseline/record.ts'], gates: ['rust_jsx'] },
		{ files: [], gates: [] },
	])('$files gives $gates', ({ files, gates }) => {
		expect(touchedGates(files)).toStrictEqual({
			rust: gates.includes('rust'),
			cargo_deny: gates.includes('cargo_deny'),
			rust_jsx: gates.includes('rust_jsx'),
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
		expect(run('package.json\0crates/\u00E9.rs\0')).toBe('rust=true\ncargo_deny=true\nrust_jsx=true\n');
		expect(run('website/a.ts\0deny.toml\0')).toBe('rust=false\ncargo_deny=true\nrust_jsx=false\n');
		expect(run('')).toBe('rust=false\ncargo_deny=false\nrust_jsx=false\n');
	});
});
