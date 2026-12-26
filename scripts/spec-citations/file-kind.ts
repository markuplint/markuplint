/**
 * Tells a file that holds citations by its path. It is apart from `discover.ts`, which reads them, because
 * `scripts/affected-tests/shards.ts` needs it in a job that has installed no dependency: this module must import none.
 *
 * @module
 */

/** How a file that holds citations is read. */
export type FileKind = 'readme' | 'source' | 'data' | 'doc';

/**
 * The hand-written spec data of `@markuplint/html-spec` (`src/*.jsonc`): it cites the passages behind the content
 * models and the attributes that `permitted-contents` and `invalid-attr` rely on, and, on the first line of the file
 * of an element, the section that defines the element (`definitionCitations`). Only the `.jsonc` files directly in
 * the directory are spec data.
 */
export const SPEC_DATA = 'packages/@markuplint/html-spec/src';

/**
 * Which files hold citations, and how they are read.
 *
 * `*.spec.ts` is left out: a test's title is part of the contract that
 * `.claude/rules/spec-files.md` forbids renaming, so a section number in one
 * cannot be fixed even when the check says it is stale.
 *
 * @param path - The path of the file, relative to the root of the repository
 * @returns `null` for a file that is not read
 */
export function classify(path: string): FileKind | null {
	if (/^packages\/@markuplint\/rules\/src\/[^/]+\/README(?:\.ja)?\.md$/.test(path)) {
		return 'readme';
	}
	if (/^packages\/@markuplint\/rules\/src\/[^/]+\/schema\.json$/.test(path)) {
		return 'data';
	}
	if (
		/^packages\/(?:@markuplint\/[^/]+|markuplint)\/src\/.+\.ts$/.test(path) &&
		!path.endsWith('.spec.ts') &&
		!path.endsWith('.d.ts')
	) {
		return 'source';
	}
	// The spec data sits directly in the directory.
	if (
		path.startsWith(`${SPEC_DATA}/`) &&
		path.endsWith('.jsonc') &&
		!path.slice(SPEC_DATA.length + 1).includes('/')
	) {
		return 'source';
	}
	if (/^website\/(?:docs|i18n\/ja\/docusaurus-plugin-content-docs)\/.+\.mdx?$/.test(path)) {
		return 'doc';
	}
	return null;
}
