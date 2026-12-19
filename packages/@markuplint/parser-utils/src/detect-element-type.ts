import type { ElementType, ParserAuthoredElementNameDistinguishing } from '@markuplint/ml-ast';

import { regexParser } from '@markuplint/shared';

import { isPotentialCustomElementName } from './decision.js';

export function detectElementType(
	name: string,
	option?: ParserAuthoredElementNameDistinguishing,
	defaultPattern?: ParserAuthoredElementNameDistinguishing,
): ElementType {
	if (distinguishAuthoredName(name, option, defaultPattern)) {
		return 'authored';
	}
	return isPotentialCustomElementName(name) ? 'web-component' : 'html';
}

function distinguishAuthoredName(
	name: string,
	pattern?: ParserAuthoredElementNameDistinguishing,
	defaultPattern?: ParserAuthoredElementNameDistinguishing,
) {
	if (pattern != null) {
		return _distinguishAuthoredName(name, pattern);
	}

	if (defaultPattern != null) {
		return _distinguishAuthoredName(name, defaultPattern);
	}

	return false;
}

/**
 * The regular expression of each string of a pattern, read once: the function runs for every element of
 * a document. `null` is a string that is not in the form of a regular expression literal. A literal
 * that `RegExp` rejects is not stored, so it throws on every call.
 */
const literals = new Map<string, RegExp | null>();

/**
 * The copy of each `RegExp` a caller gave. A `g` or `y` flag makes `test` stateful, and the object of
 * the caller is not written to, so the copy is the one whose `lastIndex` is reset.
 */
const copies = new WeakMap<Readonly<RegExp>, RegExp>();

function testName(regex: RegExp, name: string) {
	regex.lastIndex = 0;
	return regex.test(name);
}

/**
 * A string in the form of a regular expression literal (`/^[A-Z]/i`, read by `regexParser` of
 * `@markuplint/shared`, so with any of its flags) is that regular expression, whose `lastIndex` is
 * reset for each name so that a `g` flag keeps nothing from one element to the next. Any other
 * string is a name, and stands for the whole name only: `component` is `<component>`, not
 * `<my-component>` nor `<components>`, and a character such as `.` is that character. So a name is
 * written as it is, as in the examples of `authoredElementName`.
 */
function _distinguishAuthoredName(name: string, patterns: ParserAuthoredElementNameDistinguishing) {
	const patternList = Array.isArray(patterns) ? patterns : [patterns];

	return patternList.some(pattern => {
		if (typeof pattern === 'function') {
			return pattern(name);
		}
		if (typeof pattern === 'string') {
			let regex = literals.get(pattern);
			if (regex === undefined) {
				regex = regexParser(pattern);
				literals.set(pattern, regex);
			}
			return regex ? testName(regex, name) : name === pattern;
		}
		let copy = copies.get(pattern);
		if (!copy) {
			copy = new RegExp(pattern.source, pattern.flags);
			copies.set(pattern, copy);
		}
		return testName(copy, name);
	});
}
