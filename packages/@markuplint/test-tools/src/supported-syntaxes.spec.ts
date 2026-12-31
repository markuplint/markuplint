import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

/**
 * Guards the "Supported syntaxes" table of the page "Beyond HTML". A version that is not in it is not supported, by
 * which a report is told to be a bug or not, so the table has to say the same in both languages, and to be looked at
 * when a parser takes a new major version of the compiler that reads the syntax.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');

const PAGES = {
	en: 'website/docs/guides/beyond-html.md',
	ja: 'website/i18n/ja/docusaurus-plugin-content-docs/current/guides/beyond-html.md',
} as const;

/**
 * @param page - The path of the page
 * @returns The versions of each parser or spec that the table names
 */
function readSupportedVersions(page: string) {
	const rows = readFileSync(path.join(rootDir, page), 'utf8')
		.split('\n')
		.filter(line => line.startsWith('| [**'))
		.map(line =>
			line
				.split('|')
				.slice(1, -1)
				.map(cell => cell.trim()),
		);
	return rows.map(([, versions, parser, spec]) => ({
		// The words differ between the languages, and the numbers do not
		versions: versions?.match(/\d+/g) ?? [],
		parser,
		spec,
	}));
}

function readDependencies(name: string) {
	const manifest = JSON.parse(
		readFileSync(path.join(rootDir, 'packages/@markuplint', name, 'package.json'), 'utf8'),
	) as { readonly dependencies: Readonly<Record<string, string>> };
	return manifest.dependencies;
}

describe('the table of the supported syntaxes', () => {
	const en = readSupportedVersions(PAGES.en);

	test('has the same versions, parsers and specs in both languages', () => {
		expect(en.length).toBeGreaterThan(0);
		expect(readSupportedVersions(PAGES.ja)).toStrictEqual(en);
	});

	test.each([
		{ parser: 'vue-parser', dependency: 'vue-eslint-parser', major: '10', versions: ['3'] },
		{ parser: 'svelte-parser', dependency: 'svelte', major: '5', versions: ['5'] },
		{ parser: 'astro-parser', dependency: 'astro-eslint-parser', major: '3', versions: ['7'] },
		{ parser: 'mdx-parser', dependency: 'remark-mdx', major: '3', versions: ['2', '3'] },
		{ parser: 'pug-parser', dependency: 'pug-parser', major: '6', versions: ['3'] },
	])('$parser: $dependency $major reads the versions of the table', ({ parser, dependency, major, versions }) => {
		// When this fails after an update, check which versions the new major reads, then change the table and this list
		expect(readDependencies(parser)[dependency]).toMatch(new RegExp(`^[~^]?${major}\\.`));
		expect(en.find(row => row.parser === `\`@markuplint/${parser}\``)?.versions).toStrictEqual(versions);
	});

	// No dependency tells the versions of these: they are what the spec package says, and for SvelteKit the versions
	// whose `app.html` has the placeholders that the parser reads
	test.each([
		{ name: '@markuplint/jsx-parser', versions: ['19', '18', '18'] },
		{ name: '@markuplint/svelte-parser/kit', versions: ['1', '2', '3'] },
		{ name: '@markuplint/alpine-parser', versions: ['3'] },
		{ name: '@markuplint/htmx-spec', versions: ['2'] },
	])('$name: the versions of the table', ({ name, versions }) => {
		expect(en.find(row => [row.parser, row.spec].includes(`\`${name}\``))?.versions).toStrictEqual(versions);
	});
});
