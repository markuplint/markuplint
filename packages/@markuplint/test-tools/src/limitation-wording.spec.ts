import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

/**
 * Guards the words for what markuplint does not do. "Known limitation" does not tell a reader whether the author of
 * the text means a bug, something that is not supported yet, or something that no linter can know from the source, so
 * the documents and the JSDoc say which of them it is. The support policy (`website/community/support-policy.mdx`)
 * defines them, and the `doc` skill says where each is written.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');

/** The words may be on two lines of a comment. */
const VAGUE_WORDING = /known\s+(?:\*\s+|\/\/\s+)?limitations?|\*\*limitations?:\*\*|既知の制限/gi;

/**
 * @param text - The text of a file
 * @returns The number of each line on which the wording starts
 */
function findLines(text: string) {
	return [...text.matchAll(VAGUE_WORDING)].map(({ index }) => text.slice(0, index).split('\n').length);
}

/** This file, and the skill that says which words to use instead */
const NAMES_THE_WORDING: ReadonlySet<string> = new Set([
	'packages/@markuplint/test-tools/src/limitation-wording.spec.ts',
	'.claude/skills/doc/SKILL.md',
]);

/**
 * @param patterns - Glob patterns, relative to the root of the repository
 * @returns `file:line` of each place with the wording
 */
function findVagueWording(patterns: readonly string[]) {
	return patterns.flatMap(pattern => {
		const files = globSync(pattern, {
			cwd: rootDir,
			exclude: name => ['node_modules', 'lib', 'build'].includes(path.basename(name)),
		}).map(file => file.replaceAll('\\', '/'));
		// A pattern that finds no file would turn the check off without a sign
		expect(files, pattern).not.toStrictEqual([]);
		return files
			.filter(file => !NAMES_THE_WORDING.has(file))
			.flatMap(file => findLines(readFileSync(path.join(rootDir, file), 'utf8')).map(line => `${file}:${line}`));
	});
}

describe('what markuplint does not do is said to be a bug, not supported yet, or not detectable', () => {
	test('the wording to avoid is found, also when it is on two lines of a comment', () => {
		expect(findLines('# A\n\n## Known limitations')).toStrictEqual([3]);
		expect(findLines('## 既知の制限事項')).toStrictEqual([1]);
		expect(findLines('/**\n * Text. Known\n * limitation: a\n */')).toStrictEqual([2]);
		expect(findLines('// Known\n// limitation: a')).toStrictEqual([1]);
		expect(findLines(' * **Limitation:** the scan')).toStrictEqual([1]);
		expect(findLines('## Not supported yet')).toStrictEqual([]);
	});

	test('READMEs of the packages and of the rules', () => {
		expect(
			findVagueWording([
				'packages/markuplint/README*.md',
				'packages/@markuplint/*/README*.md',
				'packages/@markuplint/rules/src/*/README*.md',
			]),
		).toStrictEqual([]);
	});

	test('pages of the website', () => {
		expect(
			findVagueWording([
				'website/docs/**/*.{md,mdx}',
				'website/community/**/*.{md,mdx}',
				'website/i18n/ja/**/*.{md,mdx}',
			]),
		).toStrictEqual([]);
	});

	test('instructions of the repository, and the skill for users', () => {
		expect(
			findVagueWording([
				'*.md',
				'packages/@markuplint/*/CLAUDE.md',
				'.claude/skills/**/*.md',
				'.github/ISSUE_TEMPLATE/*.md',
				'skills/**/*.md',
			]),
		).toStrictEqual([]);
	});

	test('JSDoc and comments of the packages', () => {
		expect(findVagueWording(['packages/**/src/**/*.ts'])).toStrictEqual([]);
	});
});
