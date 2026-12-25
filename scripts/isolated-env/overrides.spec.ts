import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { pnpmOverrides } from './overrides.ts';

const sandboxesDir = path.resolve(import.meta.dirname, '../../test/isolated-env');

const sandboxes = readdirSync(sandboxesDir, { withFileTypes: true })
	.filter(entry => entry.isDirectory() && existsSync(path.join(sandboxesDir, entry.name, 'package.json')))
	.map(entry => entry.name)
	.toSorted();

describe('pnpmOverrides', () => {
	test('writes a quoted entry for each package of this repository, and none for the others', () => {
		expect(
			pnpmOverrides({
				markuplint: 'file:../markuplint',
				'@markuplint/rules': 'file:../rules',
				tsx: 'latest',
				'markuplint-rule-x': 'latest',
			}),
		).toBe("\noverrides:\n  'markuplint': 'file:../markuplint'\n  '@markuplint/rules': 'file:../rules'\n");
	});

	test('starts with a line break, so that it follows a last line that has none', () => {
		expect(pnpmOverrides({ markuplint: 'file:../markuplint' })).toMatch(/^\noverrides:\n/);
	});

	test('doubles a single quote inside a value', () => {
		expect(pnpmOverrides({ markuplint: "file:../it's" })).toContain("'markuplint': 'file:../it''s'");
	});

	test('throws when no dependency is a package of this repository', () => {
		expect(() => pnpmOverrides({ tsx: 'latest' })).toThrow('no package of this repository');
	});

	test('there are sandboxes to check', () => {
		expect(sandboxes.length).toBeGreaterThan(0);
	});

	test.each(sandboxes)('%s: one entry per local dependency, each with the value of its dependency', sandbox => {
		const manifest = JSON.parse(readFileSync(path.join(sandboxesDir, sandbox, 'package.json'), 'utf8')) as {
			readonly dependencies: Readonly<Record<string, string>>;
			readonly optionalDependencies: Readonly<Record<string, string>>;
		};
		const dependencies = { ...manifest.dependencies, ...manifest.optionalDependencies };
		const local = Object.entries(dependencies).filter(
			([name]) => name === 'markuplint' || name.startsWith('@markuplint/'),
		);
		const entries = pnpmOverrides(dependencies)
			.split('\n')
			.filter(line => line.startsWith('  '));
		expect(entries).toStrictEqual(local.map(([name, value]) => `  '${name}': '${value}'`));
	});
});
