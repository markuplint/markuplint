import type { SelectorAttr, SelectorElement } from './types.js';

import { resolveNamespace } from '@markuplint/ml-spec';
import { asciiLowerCase, getKnownTokens, splitOnAsciiWhitespace } from '@markuplint/shared';

import { foldAttrName } from './fold-attr-name.js';
import { typeNameMatches } from './type-name.js';

/**
 * > The body-ok keywords are dns-prefetch, modulepreload, pingback, preconnect, prefetch, preload, and stylesheet.
 *
 * The registry of extension keywords says of none that it is body-ok. `allowed-in-body.spec.ts` of
 * `@markuplint/rules` holds this list to the table of link types that the `link-types` rule reads.
 *
 * @see https://html.spec.whatwg.org/multipage/links.html#body-ok
 */
const BODY_OK_KEYWORDS: ReadonlySet<string> = new Set([
	'dns-prefetch',
	'modulepreload',
	'pingback',
	'preconnect',
	'prefetch',
	'preload',
	'stylesheet',
]);

/**
 * Whether an element is a `link` that is allowed in the body, which CSS selectors cannot tell: every keyword of `rel`
 * counts, so `[rel=preload]` misses `rel="preload modulepreload"`, and no attribute selector says "no other keyword".
 *
 * > If a link element has an itemprop attribute, or has a rel attribute that contains only keywords that are body-ok,
 * > then the element is said to be allowed in the body.
 *
 * A `rel` without a keyword is taken for one that is not: it names no link type.
 *
 * An `itemprop` that is written, or a written `rel` of body-ok keywords that code cannot override, decides it whatever
 * else is not known. An `itemprop` counts as the attribute selector `[itemprop]` counts it, also one that a condition
 * of a template renders: fewer links are reported on what the markup does not tell.
 *
 * @param el - The element
 * @returns `true` or `false`, or `'unknown'` where nothing written decides it: code may set `rel` or `itemprop`, or
 * the value of `rel` is known only when it is rendered and no known keyword rules it out
 * @see https://html.spec.whatwg.org/multipage/semantics.html#allowed-in-the-body
 */
export function isAllowedInBody(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	if (!isHTMLLink(el)) {
		return false;
	}
	let rel: SelectorAttr | null = null;
	for (const attr of el.attributes) {
		// An attribute that the framework does not output, or that another of its name overrides, is not an attribute
		// of the DOM
		if (attr.absent || attr.overridden || attr.namespaceURI) {
			continue;
		}
		const name = foldAttrName(attr, el, attr.domName ?? attr.localName);
		if (name === 'itemprop') {
			return true;
		}
		if (name === 'rel') {
			rel ??= attr;
		}
	}
	const relMayBeSet = el.attributeMayBeSetByCode?.('rel');
	if (rel && !rel.dynamicValue && !relMayBeSet && hasBodyOkKeywordsOnly(rel.value)) {
		return true;
	}
	if (relMayBeSet || el.attributeMayBeSetByCode?.('itemprop')) {
		return 'unknown';
	}
	if (rel?.dynamicValue) {
		return getKnownTokens(rel.knownTexts ?? []).some(token => !isBodyOk(token)) ? false : 'unknown';
	}
	return false;
}

function hasBodyOkKeywordsOnly(value: string) {
	const keywords = splitOnAsciiWhitespace(value);
	return keywords.length > 0 && keywords.every(isBodyOk);
}

function isBodyOk(keyword: string) {
	return BODY_OK_KEYWORDS.has(asciiLowerCase(keyword));
}

function isHTMLLink(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	return (
		el.tagNameKind !== 'component' &&
		typeNameMatches('link', el) &&
		resolveNamespace(el.localName, el.namespaceURI).namespace === 'html'
	);
}
