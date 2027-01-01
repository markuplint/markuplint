import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { installedWith, isInternal, readWorkspaceManifests } from './workspace-manifests.js';

/**
 * Guards what installing `markuplint` brings: the packages that it loads only when a configuration needs
 * them (`@markuplint/pretenders`, and the parsers and frameworks behind it) are the user's to install, so
 * they are not reached through `dependencies` or `optionalDependencies` — the latter are installed by
 * default by npm, Yarn and pnpm.
 *
 * Of the packages that a user installs, only {@link WITH_TYPESCRIPT} brings the compiler of TypeScript, not even by
 * a package of others: the native code reads TypeScript, and a project has the version that it wants.
 *
 * `@markuplint/textlint-plugin-markup` is the other way round: it depends on the packages of `markuplint`, and
 * none of them brings it, or textlint.
 */

const manifests = new Map(readWorkspaceManifests().map(manifest => [manifest.name, manifest]));

const closure = installedWith('markuplint', manifests);

const OPTIONAL = [
	'@markuplint/pretenders',
	'@markuplint/astro-parser',
	'@markuplint/jsx-parser',
	'@markuplint/mdx-parser',
	'@markuplint/svelte-parser',
	'@markuplint/vue-parser',
	'@markuplint/textlint-plugin-markup',
];

/** What the packages above depend on: a package of this repository that lists one directly brings it in by itself. */
const FRAMEWORK_LIBRARIES = ['vue-eslint-parser', 'svelte', 'astro-eslint-parser', 'textlint', '@textlint/types'];

/** It runs the compiler, to compile the rule that it creates. */
const WITH_TYPESCRIPT = ['@markuplint/create-rule'];

/** What each package of others that is in `yarn.lock` depends on, by its name and range. */
const locked = new Map<string, readonly string[]>(
	readFileSync(path.resolve(import.meta.dirname, '../../../../yarn.lock'), 'utf8')
		.split('\n\n')
		.flatMap(block => {
			const [key = '', ...lines] = block.trim().split('\n');
			const start = lines.indexOf('  dependencies:') + 1;
			const rest = start === 0 ? [] : lines.slice(start);
			const end = rest.findIndex(line => !line.startsWith('    '));
			const dependencies = (end === -1 ? rest : rest.slice(0, end)).map(line =>
				line.trim().replaceAll('"', '').replace(': ', '@'),
			);
			return key
				.replace(/:$/, '')
				.replaceAll('"', '')
				.split(', ')
				.map(descriptor => [descriptor, dependencies] as const);
		}),
);

/** Every package that installing one brings, those that the packages of others depend on included. */
function allInstalledWith(name: string): ReadonlySet<string> {
	const names = new Set(installedWith(name, manifests));
	const queue = [...names].flatMap(internal => {
		const manifest = manifests.get(internal);
		return Object.entries({ ...manifest?.dependencies, ...manifest?.optionalDependencies })
			.filter(([dependency]) => !isInternal(dependency))
			.map(([dependency, range]) => `${dependency}@npm:${range}`);
	});
	const seen = new Set<string>();
	for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
		if (seen.has(current)) {
			continue;
		}
		seen.add(current);
		names.add(current.slice(0, current.indexOf('@', 1)));
		const dependencies = locked.get(current);
		if (!dependencies) {
			throw new Error(`yarn.lock has no ${current}`);
		}
		queue.push(...dependencies);
	}
	return names;
}

/**
 * The names that the compiler of TypeScript is installed under, and a package of others that needs it.
 *
 * This repository has two compilers. `tsc` is TypeScript 7 (`@typescript/native`, an alias of `typescript`), and
 * the `typescript` that code imports is `@typescript/typescript6`, which re-exports the compiler API of TypeScript 6
 * from `@typescript/old`: TypeScript 7 has another API, and typescript-estree imports the old one by the name
 * `typescript`, as the specs and the scripts of this repository do. `create-rule`, which is published, depends on `typescript` 7 by its name.
 */
const COMPILERS = ['typescript', '@typescript/typescript6', '@typescript/old', '@typescript-eslint/typescript-estree'];

describe('the compiler of TypeScript', () => {
	const published = [...manifests.values()].filter(manifest => !manifest.private).map(manifest => manifest.name);

	test('comes with the package that runs it, and with no other', () => {
		const names = published.filter(name => {
			const all = allInstalledWith(name);
			return COMPILERS.some(compiler => all.has(compiler));
		});
		expect(names.toSorted()).toStrictEqual(WITH_TYPESCRIPT);
	});

	test('the packages of others are followed', () => {
		// `svelte` depends on it, and no package of this repository does
		expect(allInstalledWith('@markuplint/svelte-parser')).toContain('esrap');
	});
});

describe('what installing markuplint installs', () => {
	test('reaches the core packages', () => {
		expect(closure).toContain('@markuplint/file-resolver');
		expect(closure).toContain('@markuplint/rules');
	});

	test.each(OPTIONAL)('%s is a package of this repository that is not installed with it', name => {
		expect(manifests.has(name)).toBe(true);
		expect(closure).not.toContain(name);
	});

	test.each(FRAMEWORK_LIBRARIES)('%s is not installed with it', name => {
		expect(closure).not.toContain(name);
	});
});
