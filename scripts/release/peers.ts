import type { WorkspaceManifest } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';

import semver from 'semver';

import { isInternal } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';

/**
 * Tells which published packages have a peer of this repository that is out of the range they name.
 *
 * `lerna version` does not rewrite a peer, and a peer may name the next minor before it is out
 * (`peer-dependencies.spec.ts`). It stays unmet when the release is of another version than that, or when Lerna gives
 * the package of the peer no version, as it does with one that has no change since the last release.
 *
 * A prerelease is in a range only when the range names one of the same version (`^6.0.0-rc.0`), as it is for npm.
 *
 * @param manifests - The manifests with the versions of the release
 * @returns One line for each such peer
 */
export function unmetPeers(manifests: readonly WorkspaceManifest[]): readonly string[] {
	const versions = new Map(manifests.map(({ name, version }) => [name, version]));
	return manifests
		.filter(pkg => pkg.private !== true)
		.flatMap(pkg =>
			Object.entries(pkg.peerDependencies ?? {})
				.filter(([dep]) => isInternal(dep))
				.map(([dep, range]) => ({ pkg: pkg.name, dep, range, version: versions.get(dep) })),
		)
		.filter(({ range, version }) => version === undefined || !semver.satisfies(version, range))
		.map(
			({ pkg, dep, range, version }) =>
				`${pkg} needs ${dep}@${range}, which is ${version === undefined ? 'not in this repository' : `at ${version}`}`,
		);
}
