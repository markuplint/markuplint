import { describe, expect, test } from 'vitest';

import { readPublishedManifests } from './workspace-manifests.js';

/**
 * Guards that no package is published without a provenance attestation.
 *
 * Lerna turns provenance on by itself only after it has asked the registry whether the package is public. When that
 * request fails, it says so at the `verbose` level alone and publishes the package without one (`oidc.ts` of Lerna;
 * `@markuplint/svelte-spec@5.12.0` went out that way). A published version cannot be changed, and pnpm with
 * `trustPolicy: no-downgrade` does not install a version with weaker evidence of its origin than an earlier one.
 *
 * `publishConfig.provenance` is how npm has a publishing tool other than its own ask for the attestation
 * (https://docs.npmjs.com/generating-provenance-statements#using-third-party-package-publishing-tools), and it does not
 * depend on that request: `libnpmpublish` fails the package that it cannot make one for. With `access: "public"`,
 * `libnpmpublish` does not ask the registry for the visibility either.
 *
 * npm takes an attestation only when the `repository` of the package is the one that built it, so a package with
 * another one would stop a release halfway.
 */

const manifests = readPublishedManifests().map(({ name, publishConfig, repository }) => ({
	name,
	publishConfig,
	repositoryUrl: typeof repository === 'string' ? repository : repository?.url,
}));

const THIS_REPOSITORY = /^(?:git\+)?(?:https:\/\/|ssh:\/\/git@|git@)github\.com[/:]markuplint\/markuplint(?:\.git)?$/;

describe('every published package', () => {
	test('is found, the ones outside packages/@markuplint included', () => {
		expect(manifests.map(({ name }) => name)).toEqual(
			expect.arrayContaining(['markuplint', '@markuplint/rules', '@markuplint-dev/tsconfig']),
		);
	});

	test.each(manifests)('$name is published with provenance', ({ publishConfig }) => {
		expect(publishConfig).toMatchObject({ access: 'public', provenance: true });
	});

	test.each(manifests)('$name names this repository', ({ repositoryUrl }) => {
		expect(repositoryUrl).toMatch(THIS_REPOSITORY);
	});
});
