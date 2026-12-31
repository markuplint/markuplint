/**
 * Checks the tables of the selectors guide of the website against `createSelector`.
 *
 * The "Specification" column is not checked by anything: a selector moves between the levels of Selectors, so when
 * the tables are edited, compare the column with the sections "Changes" of
 * https://drafts.csswg.org/selectors-4/ and https://drafts.csswg.org/selectors-5/.
 */
import fs from 'node:fs';

import { describe, test, expect } from 'vitest';

import { createSelector } from './create-selector.js';
import { InvalidSelectorError } from './invalid-selector-error.js';

interface Guide {
	readonly path: string;
	/** The first header cell of every table of selectors that Markuplint accepts or not */
	readonly selectorHeader: string;
	/** The last header cell of the tables that say which selectors are supported */
	readonly supportHeader: string;
	/** The first header cell of the table of the selectors that the specification does not allow */
	readonly invalidHeader: string;
}

const EN: Guide = {
	path: '../../../../website/docs/guides/selectors.md',
	selectorHeader: 'Selector',
	supportHeader: 'Support',
	invalidHeader: 'Invalid selector',
};

const JA: Guide = {
	path: '../../../../website/i18n/ja/docusaurus-plugin-content-docs/current/guides/selectors.md',
	selectorHeader: 'セレクタ',
	supportHeader: '対応',
	invalidHeader: '無効なセレクタ',
};

/** The rows of each table of a guide, without the delimiter row. A pipe in a cell is written `\|`. */
function readTables({ path }: Guide): string[][][] {
	const text = fs.readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
	return Array.from(text.matchAll(/^(?:\|.*\n)+/gm), ([table]) =>
		table
			.trim()
			.split('\n')
			.map(line =>
				line
					.split(/(?<!\\)\|/)
					.slice(1, -1)
					.map(cell => cell.trim().replaceAll(String.raw`\|`, '|')),
			)
			.filter(cells => !cells.every(cell => /^:?-+:?$/.test(cell))),
	);
}

/** A code span, or a link whose text is one, with the space after it */
const SPAN = /(?:`[^`]+`|\[`[^`]+`\]\([^)]*\))\s*/;

/** The code spans at the start of a cell: what follows them is a note, which may have code too. */
function readSelectors(cell: string): string[] {
	const [spans] = new RegExp(`^(?:${SPAN.source})*`).exec(cell)!;
	return Array.from(spans.matchAll(/`([^`]+)`/g), ([, code]) => code!);
}

function readGuide(guide: Guide) {
	const tables = readTables(guide);
	const rowsOf = (accept: (header: readonly string[]) => boolean) =>
		tables.filter(([header]) => accept(header!)).flatMap(([, ...rows]) => rows);
	const support = rowsOf(header => header.at(-1) === guide.supportHeader);
	// The namespaces and the extended selectors
	const others = rowsOf(header => header[0] === guide.selectorHeader && header.at(-1) !== guide.supportHeader);
	const invalid = rowsOf(header => header[0] === guide.invalidHeader);
	const marked = (mark: string) => support.filter(row => row.at(-1) === mark).flatMap(row => readSelectors(row[0]!));
	return {
		/** The first and the last cell of each row of the support tables */
		supportRows: support.map(row => [row[0]!, row.at(-1)!] as const),
		supported: marked('✅'),
		unsupported: marked('❌'),
		others: others.flatMap(([selector]) => readSelectors(selector!)),
		invalid: invalid.flatMap(([selector]) => readSelectors(selector!)),
		rewritten: invalid.flatMap(([, rewrite]) => readSelectors(rewrite!)),
	};
}

const en = readGuide(EN);
const ja = readGuide(JA);

describe('the tables of the selectors guide', () => {
	test('each kind has selectors, so that the checks below are not vacuous', () => {
		expect(en.supported).toContain(':has(img)');
		expect(en.unsupported).toContain('col || td');
		expect(en.others).toContain('[*|href]');
		expect(en.others).toContain(':role(button)');
		expect(en.invalid).toContain('p >');
		expect(en.rewritten).toContain('p > *');
	});

	test('the two languages have the same selectors', () => {
		expect(ja).toStrictEqual(en);
	});

	test.each(en.supportRows)('the row of %s has only selectors in its first cell, and says %s', (selectors, mark) => {
		expect(selectors.replaceAll(new RegExp(SPAN.source, 'g'), '')).toBe('');
		expect(['✅', '❌']).toContain(mark);
	});

	test.each([...new Set([...en.supported, ...en.others, ...en.rewritten])])('%s is accepted', selector => {
		expect(() => createSelector(selector)).not.toThrow();
	});

	test.each([...new Set([...en.unsupported, ...en.invalid])])('%s is an invalid selector', selector => {
		expect(() => createSelector(selector)).toThrow(InvalidSelectorError);
	});

	/** The code spans of the item that lists what can't be detected, each without its argument */
	const readUndetectable = ({ path }: Guide) => {
		const text = fs.readFileSync(new URL(path, import.meta.url), 'utf8');
		const [item = ''] = /^- .*#bugs-and-unsupported\).*$/m.exec(text) ?? [];
		return Array.from(item.matchAll(/`([^`]+)`/g), ([, code]) => code!.replace('()', ''));
	};

	/** The two that are named as what the item does not mean */
	const DETECTABLE_PSEUDO_ELEMENTS = new Set(['::slotted', '::part']);

	test("the two languages list the same selectors that can't be detected", () => {
		expect(readUndetectable(EN)).toContain(':hover');
		expect(readUndetectable(JA)).toStrictEqual(readUndetectable(EN));
	});

	test.each(en.unsupported.filter(selector => !selector.startsWith('&')))(
		'the message of %s says of which kind it is, as the guide does',
		selector => {
			const name = selector.replace(/\(.*$/, '');
			const isUndetectable = name.startsWith('::')
				? !DETECTABLE_PSEUDO_ELEMENTS.has(name)
				: readUndetectable(EN).includes(name);
			expect(() => createSelector(selector)).toThrow(
				isUndetectable
					? 'The source code does not tell what it matches.'
					: /\byet\b.*\?template=unsupported\.md/,
			);
		},
	);
});
