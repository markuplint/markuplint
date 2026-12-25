import { nativePackages } from '../js-native/targets.ts';

/**
 * The arguments of Lerna for a stable release.
 *
 * Lerna gives a new version to the packages whose directory has a change since the last tag, and to those that depend on
 * them. The code of `@markuplint/js-native` is made from `crates/`, which is in none of those directories: a release of a
 * fix there alone would leave the old code published. So the packages of the code always take part.
 *
 * A release that ends a series of prereleases is another case: Lerna takes `--conventional-graduate` instead of
 * `--force-publish` and not beside it, and gives the version to every package that has one of a prerelease. The
 * packages of the code have one, as `yarn release:rc` and its like are for all packages.
 *
 * Lerna does not read the commits of `crates/` for the kind of the version either: a `feat` that changes nothing but them
 * makes a patch, unless the kind is given (`yarn release minor`).
 *
 * @param version - The version in `lerna.json`
 * @param given - What the command was given
 * @returns The arguments
 */
export function releaseArgs(version: string, given: readonly string[]): readonly string[] {
	return [
		'version',
		'--exact',
		'--conventional-commits',
		version.includes('-') ? '--conventional-graduate' : `--force-publish=${nativePackages().join(',')}`,
		'--no-push',
		...given,
	];
}
