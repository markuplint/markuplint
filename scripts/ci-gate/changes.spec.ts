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
		{ files: ['crates/markuplint-js-analysis/src/lib.rs'], rust: true, cargo_deny: true },
		{ files: ['crates/Cargo.lock'], rust: true, cargo_deny: true },
		// The policy of the licence check, wherever the file lives (it is `crates/deny.toml` now).
		{ files: ['deny.toml'], rust: false, cargo_deny: true },
		{ files: ['.github/workflows/rust.yml'], rust: true, cargo_deny: false },
		{ files: ['.github/workflows/cargo-deny.yml'], rust: false, cargo_deny: true },
		// The check of `crates/vendor` against upstream, which that workflow runs
		{ files: ['scripts/vendored-crates/vendored.ts'], rust: false, cargo_deny: true },
		{ files: ['packages/@markuplint/rules/src/a.ts', 'package.json'], rust: false, cargo_deny: false },
		{ files: ['package.json', 'crates/a.rs'], rust: true, cargo_deny: true },
		// The directory is `crates/`, not a prefix of the name.
		{ files: ['crates-extra/a.rs', 'x/crates/a.rs'], rust: false, cargo_deny: false },
		// The files are the workflows themselves, not the others of the directory.
		{ files: ['.github/workflows/rust.yml.bak', '.github/workflows/test.yml'], rust: false, cargo_deny: false },
		// What a test of a crate reads
		{ files: ['scripts/jsx-baseline/fixtures/expected/jsx.parse.ndjson'], rust: true, cargo_deny: false },
		{ files: ['scripts/jsx-baseline/record.ts'], rust: false, cargo_deny: false },
		{ files: [], rust: false, cargo_deny: false },
	])('$files gives rust=$rust cargo_deny=$cargo_deny', ({ files, rust, cargo_deny }) => {
		expect(touchedGates(files)).toStrictEqual({ rust, cargo_deny });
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
		expect(run('package.json\0crates/\u00E9.rs\0')).toBe('rust=true\ncargo_deny=true\n');
		expect(run('package.json\0deny.toml\0')).toBe('rust=false\ncargo_deny=true\n');
		expect(run('')).toBe('rust=false\ncargo_deny=false\n');
	});
});
