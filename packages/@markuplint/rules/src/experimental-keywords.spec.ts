import type { Translator } from '@markuplint/i18n';

import htmlSpec from '@markuplint/html-spec';
import { translator } from '@markuplint/i18n';
import { getAttrSpecsByNames, isConditionalAttributeTypeArray, resolveNamespace } from '@markuplint/ml-spec';
import { i18n } from 'markuplint';
import { test, expect, beforeAll } from 'vitest';

import { attrCheck } from './attr-check.js';

/*
 * A keyword that the bundled data lists as experimental (`experimentalValues`, `experimentalTokens`) is a value that
 * `no-experimental-features` reports as experimental, so the type of its attribute has to accept it: otherwise
 * `no-invalid-attr-value` reports the same keyword as invalid. Each element is read with the attributes it resolves
 * (its own and the categories it selects), as the rules read it.
 */

let t: Translator;

beforeAll(() => {
	t = translator(i18n('en'));
});

const listed = htmlSpec.specs.flatMap(el => {
	const { localName, namespaceURI } = resolveNamespace(el.name);
	return (getAttrSpecsByNames(localName, namespaceURI, htmlSpec) ?? []).flatMap(attr =>
		[...(attr.experimentalValues ?? []), ...(attr.experimentalTokens ?? [])].map(
			keyword => [el.name, attr.name, keyword, attr] as const,
		),
	);
});

test('the bundled data lists these experimental keywords', () => {
	// A keyword added to the data fails here too, as a reminder to check that the cases below reach it
	expect(listed.map(([el, attr, keyword]) => `${el}[${attr}=${keyword}]`)).toStrictEqual([
		'button[command=toggle-overscroll]',
		'button[command=show-overscroll]',
		'button[command=hide-overscroll]',
		'link[rel=messages]',
		'script[type=messages]',
	]);
});

test.each(listed)('<%s %s="%s"> passes the type of the attribute', (_, name, keyword, spec) => {
	// `attrCheck` takes as valid, unchecked, a conditional type (decided by the element) and the attributes whose
	// names it leaves to other rules; a keyword of one of them would pass here without being checked, so it fails
	expect(isConditionalAttributeTypeArray(spec.type)).toBe(false);
	expect(/^(?:data-|aria-|adapt-)|^role$/.test(name)).toBe(false);
	expect(attrCheck(t, name, keyword, false, spec)).toBe(false);
});
