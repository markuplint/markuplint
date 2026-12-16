/**
 * A rule that judges the name or the value of an attribute asks {@link MLAttr.mayBeConsumed}: the props of a
 * component that its `as` attribute makes stand for an element are not attributes the markup tells, and a rule
 * that forgets to ask reports them as if they were. This reads the source of every rule and fails for one that
 * reads the attributes of an element (`walkOn('Attr')`, `.attributes`, `getAriaAttrs`) and neither asks nor is
 * on the list of those that judge something else.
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
	'no-unescaped-char': 'It judges the characters of the value as they are written in the source.',
};

const READS_ATTRIBUTES = /walkOn\('Attr'|\.attributes\b|getAriaAttrs\(/;

describe('the rules that read the attributes of an element', () => {
	const rules = readdirSync(SRC, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
		.map(name => ({ name, source: readSource(name) }))
		.filter(rule => rule.source !== null && READS_ATTRIBUTES.test(rule.source));

	test('something was read', () => {
		expect(rules.length).toBeGreaterThan(20);
	});

	test('each asks `mayBeConsumed` (directly or through `getAriaAttrs`), or is on the list with its reason', () => {
		const forgetting = rules
			.filter(rule => !/mayBeConsumed|getAriaAttrs\(/.test(rule.source ?? ''))
			.map(rule => rule.name)
			.filter(name => !(name in NOT_ASKING));
		expect(forgetting).toStrictEqual([]);
	});

	test('a rule on the list reads attributes', () => {
		const names = new Set(rules.map(rule => rule.name));
		expect(Object.keys(NOT_ASKING).filter(name => !names.has(name))).toStrictEqual([]);
	});
});

function readSource(rule: string): string | null {
	try {
		return readFileSync(path.join(SRC, rule, 'index.ts'), 'utf8');
	} catch {
		return null;
	}
}
