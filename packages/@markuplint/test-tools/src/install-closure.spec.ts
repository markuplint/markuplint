import { describe, test, expect } from 'vitest';

import { installedWith, readWorkspaceManifests } from './workspace-manifests.js';

/**
 * Guards what installing `markuplint` brings: the packages that it loads only when a configuration needs
 * them (`@markuplint/pretenders`, and the parsers and frameworks behind it) are the user's to install, so
 * they are not reached through `dependencies` or `optionalDependencies` — the latter are installed by
 * default by npm, Yarn and pnpm.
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
