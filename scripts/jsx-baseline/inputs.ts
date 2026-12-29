/**
 * The inputs of the records: snippets, and files that import each other.
 *
 * - The snippets (`fixtures/snippets/*.json`, lists of code) are for the parser. `syntax` has the syntax that TypeScript
 *   and JavaScript allow or refuse around JSX, `positions` one `<x-a/>` in each place of the grammar that an expression
 *   can be in, `boundaries` the characters, names, attributes and texts
 *   that a position or a decoded value goes wrong on, and `places` the elements that are rendered in another place than
 *   the one that they are written in, or in one that is not told.
 * - `components` (`fixtures/components`) is a project whose components a scanner has to follow through variables,
 *   branches, props, wrappers and modules, and a page (`page.tsx`) that is wrong only when it is known what they render.
 * - The other projects are the fixtures of the specs of `@markuplint/pretenders` and `markuplint`, read where they
 *   are: what those specs assert about them is a part of what is recorded here.
 *
 * @module
 */
import type { LintMode, SourceFile } from './record.ts';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compareText } from '../spec-baseline/fixtures.ts';
import { ROOT } from './implementation.ts';
import { isRecorded, readSource } from './record.ts';

const FIXTURES = fileURLToPath(new URL('fixtures', import.meta.url));

/** The directory of the records. */
export const EXPECTED = join(FIXTURES, 'expected');

/** The names of the lists of snippets. */
export const SNIPPET_GROUPS = ['syntax', 'positions', 'boundaries', 'places'] as const;

/** Files that import each other. */
export interface Project {
	readonly name: string;
	/** The directory that the files are in. */
	readonly base: string;
	/** How the files are linted. */
	readonly modes: readonly LintMode[];
	/** Whether the scanners are also asked with each of their options. */
	readonly variants: boolean;
}

/** Linted as a file is that no configuration says anything about the components of. */
export const PLAIN: LintMode = { of: 'lint' };

const AUTO: LintMode = { of: 'lint with auto', pretenders: { auto: true } };

/** The projects. */
export const PROJECTS: readonly Project[] = [
	{
		name: 'components',
		base: join(FIXTURES, 'components'),
		modes: [
			PLAIN,
			AUTO,
			{
				of: 'lint with manual',
				pretenders: { files: [join(FIXTURES, 'components', 'manual-pretenders.json')] },
			},
		],
		variants: true,
	},
	{
		name: 'pretenders',
		base: join(ROOT, 'packages', '@markuplint', 'pretenders', 'test', 'fixtures'),
		modes: [PLAIN, AUTO],
		variants: false,
	},
	{ name: 'jsx', base: join(ROOT, 'test', 'fixture', 'jsx'), modes: [PLAIN], variants: false },
];

/**
 * Reads a list of snippets.
 *
 * @param group - The name of the list
 * @returns The code of each snippet
 */
export function readSnippets(group: (typeof SNIPPET_GROUPS)[number]): string[] {
	return JSON.parse(readFileSync(join(FIXTURES, 'snippets', `${group}.json`), 'utf8')) as string[];
}

/**
 * Gives a snippet a path to be linted under.
 *
 * @param code - The snippet
 * @returns The snippet as a file that does not exist
 */
export function snippetFile(code: string): SourceFile {
	return { name: code, path: join(FIXTURES, 'snippets', 'snippet.tsx'), source: code };
}

/**
 * Reads the files under a directory.
 *
 * @param base - The directory, which the files are named from
 * @returns Every file whose language is recorded, in the order of the paths; those of `node_modules` are left out
 */
export function readFiles(base: string): SourceFile[] {
	return readdirSync(base, { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => join(entry.parentPath, entry.name))
		.filter(path => isRecorded(path) && !path.slice(base.length).split(/[/\\]/).includes('node_modules'))
		.map(path => readSource(path, base))
		.toSorted((a, b) => compareText(a.name, b.name));
}
