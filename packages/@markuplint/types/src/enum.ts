import type { Result } from './types.js';
import type { Enum } from './types.schema.js';
import type { ReadonlyDeep } from 'type-fest';

import { matched, unmatched } from './match-result.js';
import { asciiLowerCase, trimAsciiWhitespace } from '@markuplint/shared';

/**
 * Compares a folded copy. The reported `raw` stays the authored text, including
 * its case and, when surrounding spaces are allowed for the comparison, those
 * spaces. Folding the string that is reported made `raw` disagree with the
 * source (`FETCH` was reported as `fetch`).
 *
 * `caseInsensitive` defaults to `true`: HTML's enumerated attributes match their keywords ASCII case-insensitively,
 * and so do the SVG attributes, whose grammars are the CSS Value Definition Syntax by default. A type whose values
 * the specification gives as exact strings sets it to `false` (`xml:space`).
 *
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
 * > An ASCII case-insensitive match for one of the conforming keywords for that attribute, with no leading or
 * > trailing whitespace.
 * @see https://w3c.github.io/svgwg/svg2-draft/types.html#syntax
 * > This is the notation used to define the syntax for most attributes in this specification and is the default.
 * @see https://drafts.csswg.org/css-values-4/#keywords
 * > Keywords are identifiers and are interpreted ASCII case-insensitively (i.e., [a-z] and [A-Z] are equivalent).
 *
 * @param value - The authored attribute value
 * @param type - The enum to compare against
 * @param ref - An optional reference passed through to the mismatch
 * @returns A match, or a mismatch whose `raw` is `value`
 */
export function checkEnum(value: string, type: ReadonlyDeep<Enum>, ref?: string): Result {
	const disallowToSurroundBySpaces = type.disallowToSurroundBySpaces ?? true;
	const caseInsensitive = type.caseInsensitive ?? true;
	let comparable = value;
	if (!disallowToSurroundBySpaces) {
		comparable = trimAsciiWhitespace(comparable);
	}
	let values = [...type.enum];
	if (caseInsensitive) {
		comparable = asciiLowerCase(comparable);
		values = type.enum.map(token => asciiLowerCase(token));
	}
	if (values.includes(comparable)) {
		return matched();
	}
	return unmatched(value, 'doesnt-exist-in-enum', {
		ref,
		expects: type.enum.map(token => ({ type: 'const', value: token })),
	});
}
