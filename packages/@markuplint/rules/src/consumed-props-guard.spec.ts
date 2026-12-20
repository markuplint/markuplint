/**
 * A rule that judges the name or the value of an attribute asks {@link MLAttr.mayBeConsumed}: the props of a
 * component that its `as` attribute makes stand for an element are not attributes the markup tells, and a rule
 * that forgets to ask reports them as if they were. This reads the source of every rule and fails for one that
 * reads the attributes of an element (`walkOn('Attr')`, `.attributes`, `getAriaAttrs`, or one by its name with
 * `getAttribute`, `getAttributeNode` and `hasAttribute`) and neither asks nor is on the list of those that judge
 * something else. Every source file of the directory of a rule is read (a helper module beside `index.ts` reads for
 * it), and each directory of shared helpers is held to the same, without its comments.
 *
 * It tells whether a directory asks at all, not whether each read asks: a directory that asks for one attribute and
 * forgets another passes, and so does a read that takes absence for a fact where code may set the attribute
 * (`MLElement#attributeMayBeSetByCode`). Those are read by the tests of each rule.
 *
 * @module
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

const SRC = path.dirname(fileURLToPath(import.meta.url));

/**
 * The rules that read the attributes of an element and have no use for `mayBeConsumed`, with the reason.
 */
const NOT_ASKING: Readonly<Record<string, string>> = {
	'attr-value-quotes': 'It judges how the value is quoted in the source, whatever the element is.',
	'no-broken-fragment-link':
		'It judges only a document that is a whole page (`MLDocument#isFragment`), which the languages that have components and spread attributes never make.',
	'no-unescaped-char': 'It judges the characters of the value as they are written in the source.',
};

/**
 * What a rule asks to leave alone what the markup does not tell: the attribute itself (`mayBeConsumed`, or
 * `isAttrUnknown`, `getAriaAttrs`, `isRoleUnknown` and `accnameMayBeMutable` of `helpers.ts` and `hasUnknownSpan` of
 * `table-row-column-alignment/unknown-span.ts`, which ask it), or the element, as a whole
 * (`hasSpreadAttr`, `hasMutableAttributes`: true for a spread and for the element that a bare `as` names) or by name
 * (`attributeMayBeSetByCode`).
 */
const ASKS =
	/mayBeConsumed|getAriaAttrs\(|isAttrUnknown\(|isRoleUnknown\(|accnameMayBeMutable\(|hasUnknownSpan\(|hasSpreadAttr\b|hasMutableAttributes\(|attributeMayBeSetByCode\(/;

const READS_ATTRIBUTES =
	/walkOn\('Attr'|\.attributes\b|getAriaAttrs\(|\b(?:getAttribute|getAttributeNode|hasAttribute)\(/;

describe('the rules that read the attributes of an element', () => {
	const rules = readdirSync(SRC, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
		.map(name => ({ name, source: readSources(name) }))
		.filter(rule => rule.source !== null && READS_ATTRIBUTES.test(rule.source));

	test('something was read', () => {
		expect(rules.length).toBeGreaterThan(20);
	});

	test('each asks what the markup does not tell of an attribute, or is on the list with its reason', () => {
		const forgetting = rules
			.filter(rule => !ASKS.test(rule.source ?? ''))
			.map(rule => rule.name)
			.filter(name => !(name in NOT_ASKING));
		expect(forgetting).toStrictEqual([]);
	});

	test('a rule on the list reads attributes', () => {
		const names = new Set(rules.map(rule => rule.name));
		expect(Object.keys(NOT_ASKING).filter(name => !names.has(name))).toStrictEqual([]);
	});
});

/**
 * The source of the files of a directory that are not specs, without their comments.
 *
 * @param dir - The name of the directory
 * @returns The source, or `null` for a directory without such a file
 */
function readSources(dir: string): string | null {
	const files = readdirSync(path.join(SRC, dir)).filter(
		file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.d.ts'),
	);
	if (files.length === 0) {
		return null;
	}
	return files.map(file => stripComments(readFileSync(path.join(SRC, dir, file), 'utf8'))).join('\n');
}

/**
 * The source without its block comments and line comments, so that a name in a comment is not an answer. A `//` after
 * `:` or a quote is part of a string (`https://`), and is kept.
 *
 * @param source - The source
 * @returns The source without comments
 */
function stripComments(source: string): string {
	return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}
