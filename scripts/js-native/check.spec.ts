import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import manifest from '../../package.json' with { type: 'json' };

import { check } from './check.ts';
import { builtFiles } from './targets.ts';

let root: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'markuplint-check-'));
	for (const file of builtFiles()) {
		mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
		writeFileSync(path.join(root, file), '');
	}
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

test('each package has its code and its licences', () => {
	expect(builtFiles()).toMatchInlineSnapshot(`
		[
		  "packages/@markuplint/js-native-darwin-arm64/markuplint.node",
		  "packages/@markuplint/js-native-darwin-arm64/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-darwin-x64/markuplint.node",
		  "packages/@markuplint/js-native-darwin-x64/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-linux-arm64-gnu/markuplint.node",
		  "packages/@markuplint/js-native-linux-arm64-gnu/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-linux-arm64-musl/markuplint.node",
		  "packages/@markuplint/js-native-linux-arm64-musl/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-linux-x64-gnu/markuplint.node",
		  "packages/@markuplint/js-native-linux-x64-gnu/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-linux-x64-musl/markuplint.node",
		  "packages/@markuplint/js-native-linux-x64-musl/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-win32-arm64-msvc/markuplint.node",
		  "packages/@markuplint/js-native-win32-arm64-msvc/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-win32-x64-msvc/markuplint.node",
		  "packages/@markuplint/js-native-win32-x64-msvc/THIRD-PARTY-NOTICES",
		  "packages/@markuplint/js-native-wasm32/markuplint.wasm",
		  "packages/@markuplint/js-native-wasm32/THIRD-PARTY-NOTICES",
		]
	`);
});

test('the packages can be published when all of them are there', () => {
	expect(() => check(root)).not.toThrow();
});

test.each(builtFiles())('nothing can be published without %s', file => {
	rmSync(path.join(root, file));
	expect(() => check(root)).toThrow(new Error(`Not built:\n${file}`));
});

test('all that is missing is named', () => {
	rmSync(path.join(root, 'packages'), { recursive: true });
	expect(() => check(root)).toThrow(new Error(`Not built:\n${builtFiles().join('\n')}`));
});

test('it runs before anything is published', () => {
	expect(manifest.scripts.prepublishOnly).toBe('yarn build:js-native --check');
	expect(manifest.scripts['build:js-native']).toMatch(/scripts\/js-native\/index\.ts$/);
});
