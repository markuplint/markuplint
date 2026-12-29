import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import {
	EXTENSION_PATHS,
	IMAGE_PATHS,
	matches,
	splitPaths,
	touchedGates,
	touchesExtension,
	touchesImage,
} from './changes.ts';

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

describe('touchesImage', () => {
	test.each([
		// The image itself: built before the queue too
		{ file: 'Dockerfile', beforeQueue: true, otherwise: true },
		{ file: '.dockerignore', beforeQueue: true, otherwise: true },
		{ file: '.gitattributes', beforeQueue: true, otherwise: true },
		{ file: 'packages/markuplint/bin/markuplint.mjs', beforeQueue: true, otherwise: true },
		{ file: 'scripts/docker-smoke.sh', beforeQueue: true, otherwise: true },
		{ file: '.github/workflows/test.yml', beforeQueue: true, otherwise: true },
		// What the other jobs of a pull request install and build as well
		{ file: 'package.json', beforeQueue: false, otherwise: true },
		{ file: 'yarn.lock', beforeQueue: false, otherwise: true },
		{ file: '.yarnrc.yml', beforeQueue: false, otherwise: true },
		{ file: 'scripts/js-native/index.ts', beforeQueue: false, otherwise: true },
		{ file: 'scripts/js-native/take.ts', beforeQueue: false, otherwise: true },
		{ file: '.cargo/config.toml', beforeQueue: false, otherwise: true },
		{ file: 'crates/.cargo/config.toml', beforeQueue: false, otherwise: true },
		{ file: 'crates/Cargo.lock', beforeQueue: false, otherwise: true },
		{ file: 'crates/markuplint-js-analysis/Cargo.toml', beforeQueue: false, otherwise: true },
		{ file: 'crates/vendor/a/b/build.rs', beforeQueue: false, otherwise: true },
		// Neither: other files, and names that only contain one of the above
		{ file: 'crates/markuplint-js-analysis/src/lib.rs', beforeQueue: false, otherwise: false },
		{ file: 'x/.cargo/config.toml', beforeQueue: false, otherwise: false },
		{ file: '.cargo/config.toml.bak', beforeQueue: false, otherwise: false },
		{ file: 'crates/a/rebuild.rs', beforeQueue: false, otherwise: false },
		{ file: 'crates/a/Cargo.toml.orig', beforeQueue: false, otherwise: false },
		{ file: 'website/yarn.lock', beforeQueue: false, otherwise: false },
		{ file: 'packages/markuplint/package.json', beforeQueue: false, otherwise: false },
		{ file: 'Dockerfile.bak', beforeQueue: false, otherwise: false },
		{ file: 'x/crates/Cargo.lock', beforeQueue: false, otherwise: false },
		{ file: '.github/workflows/nightly.yml', beforeQueue: false, otherwise: false },
	])('$file: $beforeQueue before the queue, $otherwise otherwise', ({ file, beforeQueue, otherwise }) => {
		expect(touchesImage([file], { beforeQueue: true })).toBe(beforeQueue);
		expect(touchesImage([file], { beforeQueue: false })).toBe(otherwise);
	});

	test('every path of the lists is one of the repository, so that a renamed file does not leave its list', () => {
		const files = splitPaths(
			execFileSync('git', ['ls-files', '-z'], { cwd: join(import.meta.dirname, '../..'), encoding: 'utf8' }),
		);
		const entries: readonly (string | RegExp)[] = [...IMAGE_PATHS.itself, ...IMAGE_PATHS.installed];
		expect(entries.filter(entry => !files.some(file => matches(file, entry)))).toStrictEqual([]);
	});

	test('one file is enough, and no file is none', () => {
		expect(touchesImage(['website/a.ts', 'yarn.lock', 'Dockerfile'], { beforeQueue: true })).toBe(true);
		expect(touchesImage(['website/a.ts', 'yarn.lock'], { beforeQueue: false })).toBe(true);
		expect(touchesImage([], { beforeQueue: false })).toBe(false);
	});
});

describe('touchesExtension', () => {
	test.each([
		// The extension itself: tested before the queue too
		{ file: 'vscode/src/extension.ts', beforeQueue: true, otherwise: true },
		{ file: 'vscode/package.json', beforeQueue: true, otherwise: true },
		{ file: 'packages/@markuplint/language-server/src/server.ts', beforeQueue: true, otherwise: true },
		{ file: '.github/workflows/test-vscode.yml', beforeQueue: true, otherwise: true },
		{ file: '.github/actions/setup-yarn/action.yml', beforeQueue: true, otherwise: true },
		// What the language server loads
		{ file: 'packages/markuplint/src/index.ts', beforeQueue: false, otherwise: true },
		{ file: 'packages/@markuplint/html-spec/index.json', beforeQueue: false, otherwise: true },
		{ file: 'packages/@markuplint/ml-core/package.json', beforeQueue: false, otherwise: true },
		// The tests that run in VS Code, unlike the specs of the packages
		{ file: 'vscode/test/extension.spec.ts', beforeQueue: true, otherwise: true },
		// Documents, and the specs of the packages
		{ file: 'packages/@markuplint/html-spec/CLAUDE.md', beforeQueue: false, otherwise: false },
		{ file: 'packages/@markuplint/rules/src/a/index.spec.ts', beforeQueue: false, otherwise: false },
		{ file: 'packages/@markuplint/html-spec/test/structure.spec.mjs', beforeQueue: false, otherwise: false },
		{ file: 'packages/@markuplint/language-server/src/server.spec.ts', beforeQueue: false, otherwise: false },
		{ file: 'vscode/README.md', beforeQueue: false, otherwise: false },
		// Neither: other files, and names that only contain one of the above
		{ file: 'x/vscode/src/extension.ts', beforeQueue: false, otherwise: false },
		{ file: '.vscode/settings.json', beforeQueue: false, otherwise: false },
		{ file: '.github/workflows/test.yml', beforeQueue: false, otherwise: false },
		{ file: 'website/a.ts', beforeQueue: false, otherwise: false },
	])('$file: $beforeQueue before the queue, $otherwise otherwise', ({ file, beforeQueue, otherwise }) => {
		expect(touchesExtension([file], { beforeQueue: true })).toBe(beforeQueue);
		expect(touchesExtension([file], { beforeQueue: false })).toBe(otherwise);
	});

	test('every path of the lists is one of the repository, so that a renamed file does not leave its list', () => {
		const files = splitPaths(
			execFileSync('git', ['ls-files', '-z'], { cwd: join(import.meta.dirname, '../..'), encoding: 'utf8' }),
		);
		const entries: readonly string[] = [...EXTENSION_PATHS.itself, ...EXTENSION_PATHS.loaded];
		expect(entries.filter(entry => !files.some(file => matches(file, entry)))).toStrictEqual([]);
	});

	test('one file is enough, and no file is none', () => {
		expect(touchesExtension(['packages/a/README.md', 'vscode/src/a.ts'], { beforeQueue: true })).toBe(true);
		expect(touchesExtension([], { beforeQueue: false })).toBe(false);
	});
});

describe('index.ts', () => {
	const run = (input: string, ...args: readonly string[]) =>
		execFileSync(
			process.execPath,
			['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, 'index.ts'), ...args],
			{ encoding: 'utf8', input },
		);

	test('prints a line for each workflow, for the image and for the extension, as `$GITHUB_OUTPUT` takes them', () => {
		expect(run('package.json\0crates/\u00E9.rs\0')).toBe(
			'rust=true\ncargo_deny=true\njs_native=true\ndocker=true\nvscode=false\n',
		);
		expect(run('website/a.ts\0deny.toml\0')).toBe(
			'rust=false\ncargo_deny=true\njs_native=false\ndocker=false\nvscode=false\n',
		);
		expect(run('packages/markuplint/src/index.ts\0')).toBe(
			'rust=false\ncargo_deny=false\njs_native=false\ndocker=false\nvscode=true\n',
		);
		expect(run('')).toBe('rust=false\ncargo_deny=false\njs_native=false\ndocker=false\nvscode=false\n');
	});

	test('leaves only the image and the extension to the queue, and not a Rust workflow', () => {
		expect(run('crates/Cargo.lock\0', '--before-queue')).toBe(
			'rust=true\ncargo_deny=true\njs_native=true\ndocker=false\nvscode=false\n',
		);
		expect(run('Dockerfile\0', '--before-queue')).toBe(
			'rust=false\ncargo_deny=false\njs_native=false\ndocker=true\nvscode=false\n',
		);
		expect(run('packages/markuplint/src/index.ts\0', '--before-queue')).toBe(
			'rust=false\ncargo_deny=false\njs_native=false\ndocker=false\nvscode=false\n',
		);
		expect(run('vscode/src/extension.ts\0', '--before-queue')).toBe(
			'rust=false\ncargo_deny=false\njs_native=false\ndocker=false\nvscode=true\n',
		);
	});
});
