import type { Translator } from '@markuplint/i18n';
import type { AttributeType } from '@markuplint/ml-spec';
import type { UnmatchedResult, List, Number, Expect, Type } from '@markuplint/types';
import type { ReadonlyDeep } from 'type-fest';

import { isList, isKeyword, isEnum, isNumber, isDirective, isPattern } from '@markuplint/types';

import { noTranslate } from './no-translate.js';

/**
 * The part name that `@markuplint/types` gives a token of a list (`checkList` in `src/list.ts` and `TokenCollection`
 * in `src/token/token-collection.ts`). It is already a noun phrase, so it is used as it is, not wrapped in
 * `the {0} part`.
 */
const LIST_CONTENT = 'the content of the list';

export function createMessageValueExpected(
	t: Translator,
	baseTarget: string,
	type: ReadonlyDeep<AttributeType | Type>,
	matches: UnmatchedResult,
) {
	let target = baseTarget;
	let listDescriptionPart: string | undefined;
	let tokenType: Exclude<ReadonlyDeep<AttributeType | Type>, ReadonlyDeep<List>>;

	if (isList(type)) {
		listDescriptionPart = t(
			'{0} expects {1:c}',
			target,
			type.separator === 'space' ? 'space-separated list' : 'comma-separated list',
		);

		tokenType = type.token;

		target = LIST_CONTENT;
	} else {
		tokenType = type;
	}

	const expected = createExpectedObject(tokenType, matches, t);

	return joinSentences(t, [listDescriptionPart, __createMessageValueExpected(t, target, expected, matches)]);
}

/**
 * The double-underscore prefix marks this as exposed only for testing — not
 * part of the stable public API.
 */
export function __createMessageValueExpected(
	t: Translator,
	baseTarget: string,
	expected: string | null,
	matches: Pick<UnmatchedResult, 'partName' | 'reason' | 'raw' | 'candidate' | 'ref' | 'extra' | 'fallbackTo'>,
) {
	let target = baseTarget;
	let reasonPart: string | undefined;
	let expectPart: string | undefined;
	let unnecessaryPart: string | undefined;
	let candidatePart: string | undefined;
	let fallbackToPart: string | undefined;
	let expectOrNeed: 'expects' | 'needs' = 'expects';

	if (matches.partName) {
		if (matches.partName === LIST_CONTENT) {
			target = LIST_CONTENT;
		} else {
			target = t('{0} part of {1}', t('the {0}', matches.partName), target);
		}
	}

	switch (matches.reason) {
		case 'doesnt-exist-in-enum': {
			break;
		}
		case 'duplicated': {
			reasonPart = t('{0} is {1:c}', target, 'duplicated');
			target = 'it';
			break;
		}
		case 'empty-token': {
			reasonPart = t('{0} must not be {1}', target, 'empty');
			target = 'it';
			break;
		}
		case 'extra-token': {
			const token = matches.partName == null || matches.partName === LIST_CONTENT ? 'token' : matches.partName;
			reasonPart = t('Found {0}', t('extra {0}', token)) + ' ' + t([noTranslate(matches.raw)]);
			if (matches.extra) {
				const extra = expectValueToWord(t, matches.extra, 'Any');
				unnecessaryPart = t("It doesn't need {0}", extra);
			}
			break;
		}
		case 'illegal-combination': {
			reasonPart = t('Found {0}', t('an {0}', 'illegal combination'));
			break;
		}
		case 'illegal-order': {
			break;
		}
		case 'missing-comma': {
			if (matches.partName) {
				reasonPart = t('Missing {0} in {1}', t('a {0}', 'comma'), partNoun(t, matches.partName));
				target = 'it';
			} else {
				reasonPart = t('Missing {0}', t('a {0}', 'comma'));
			}
			break;
		}
		case 'missing-token': {
			// A token missing from a list is a token: "Missing the content of the list" would name the whole list,
			// and with no expected value it would be what the list needs, the list itself.
			if (matches.partName && matches.partName !== LIST_CONTENT) {
				const part = t('the {0} part', matches.partName);
				reasonPart = t('Missing {0}', part);
				if (!expected) {
					expected = part;
					target = baseTarget;
				}
			} else {
				reasonPart = t('Missing {0}', t('a {0}', 'token'));
			}
			expectOrNeed = 'needs';
			break;
		}
		case 'must-be-percent-encoded': {
			break;
		}
		case 'must-be-serialized': {
			break;
		}
		case 'out-of-range': {
			break;
		}
		case 'syntax-error': {
			break;
		}
		case 'typo': {
			break;
		}
		case 'unexpected-comma': {
			reasonPart = t('Found {0}', t('unexpected {0}', 'comma'));
			break;
		}
		case 'unexpected-newline': {
			reasonPart = t('Found {0}', t('unexpected {0}', 'newline'));
			break;
		}
		case 'unexpected-space': {
			reasonPart = t('Found {0}', t('unexpected {0}', 'whitespace'));
			break;
		}
		case 'unexpected-token': {
			const chars = t('unexpected {0}', 'characters');
			if (matches.partName) {
				const part = partNoun(t, matches.partName);
				reasonPart = t('{0} includes {1}', part, chars);
				target = 'it';
			} else {
				reasonPart = t('It includes {0}', chars);
			}
			break;
		}
		default: {
			if ('type' in matches.reason) {
				switch (matches.reason.type) {
					case 'out-of-range-length-digit': {
						const { gte, lte } = matches.reason;
						let expectedDigits: string | null;
						if (lte != null && gte === lte) {
							expectedDigits = t('{0} digits', gte);
						} else if (lte == null) {
							expectedDigits = t('{0} or more digits', gte);
						} else {
							expectedDigits = t('{0} to {1} digits', gte, lte);
						}
						if (!expected) {
							expected = expectedDigits;
						} else if (expected && expectedDigits) {
							expected = t('{0:c} and {1:c}', expectedDigits, expected);
						}
						break;
					}
					case 'out-of-range-length-list': {
						const { gte, lte } = matches.reason;
						// A list has no other expectation
						expected =
							gte === lte
								? t(gte === 1 ? '{0} item' : '{0} items', gte)
								: gte === 0
									? t(lte === 1 ? 'at most {0} item' : 'at most {0} items', lte)
									: t('{0} to {1} items', gte, lte);
						break;
					}
					case 'out-of-range': {
						const expectedNum = createExpectedNumber(t, {
							...matches.reason,
							type: 'integer',
						});
						if (!expected) {
							expected = expectedNum;
						} else if (expected) {
							expected = t('{0:c} and {1:c}', expectedNum, expected);
						}
						break;
					}
				}
			}
		}
	}

	if (expected) {
		if (target === 'it') {
			if (expectOrNeed === 'expects') {
				expectPart = t('It expects {0:c}', expected);
			} else {
				expectPart = t('It needs {0}', expected);
			}
		} else {
			if (expectOrNeed === 'expects') {
				expectPart = t('{0} expects {1:c}', target, expected);
			} else {
				expectPart = t('{0} needs {1}', target, expected);
			}
		}
	}

	if (matches.candidate) {
		candidatePart = t('Did you mean "{0*}"?', matches.candidate);
	}

	if (matches.fallbackTo) {
		fallbackToPart = t('The user agent will automatically use "{0*}" instead', matches.fallbackTo);
	}

	let message = joinSentences(t, [reasonPart, unnecessaryPart, expectPart, candidatePart, fallbackToPart]);

	if (matches.ref) {
		message += ` (${matches.ref})`;
	}

	return message;
}

/**
 * The noun phrase of a part of a value: `the C part`, or the content of a list as it is.
 */
function partNoun(t: Translator, partName: string) {
	return partName === LIST_CONTENT ? LIST_CONTENT : t('the {0} part', partName);
}

/**
 * Joins the sentences of a message, each sentence after the first starting with a capital letter.
 *
 * The templates of a sentence that can come first or after another (`{0} expects {1:c}`, whose `{0}` is the
 * lowercase noun phrase the caller passes, such as `the "content" attribute`) cannot be capitalized by an `en.json`
 * override, the only means that the dictionary contract of `@markuplint/i18n` provides: the first letter is the
 * placeholder's. So the first letter of each following sentence is capitalized here, by the same test as
 * `MLRuleContext` uses for the first letter of the message that a rule reports (an ASCII lowercase letter), in any
 * locale and whatever the letter comes from: a translated sentence that starts with a placeholder whose value is an
 * untranslated lowercase word (`iframe`) starts with a capital too, as the first sentence of a message does. A
 * sentence that starts with a letter of a script that has no case is left as it is. The first sentence is left to the caller, which may put
 * the message after other words (`attr-check.ts` puts the message of each further type it tried after `Or, `).
 */
function joinSentences(t: Translator, sentences: readonly (string | undefined)[]) {
	return sentences
		.filter((sentence): sentence is string => !!sentence)
		.map((sentence, i) => (i === 0 ? sentence : sentence.replace(/^[a-z]/, letter => letter.toUpperCase())))
		.join(t('. '));
}

/**
 * What the value is expected to be, as the object of `{0} expects {1}`: one expectation as it is, or several as
 * `either …`. A keyword (an item of an enumerated type, a `const` expect) is quoted, also alone; a description
 * (`common`, `format`, …) is not. The spec-baseline records hold the resulting messages.
 *
 * @param type - The type the value was checked against
 * @param matches - The result of the check
 * @param t - The translator
 * @returns The expected object, or `null` when nothing is expected
 */
function createExpectedObject(
	type: ReadonlyDeep<Exclude<AttributeType | Type, List>>,
	matches: UnmatchedResult,
	t: Translator,
): string | null {
	const expectedObject: string[] = [];
	// A keyword the value can be (an item of an enumerated type, a `const` expect) is quoted as an item of a list
	// is (`either "media", "indefinite"`), also when it is the only one (`expects "media"`); a description of what is
	// expected (`integer`, `the CSS Syntax "…"`) is not
	let keywordOnly = false;

	if (matches.expects && matches.expects.length > 0) {
		keywordOnly = matches.expects.every(expect => expect.type === 'const');
		expectedObject.push(
			...matches.expects.map(expect => {
				return expectValueToWord(t, expect, type);
			}),
		);
	} else if (isKeyword(type)) {
		if (type[0] === '<') {
			expectedObject.push(t('the CSS Syntax "{0*}"', type));
		}
	} else if (isEnum(type)) {
		keywordOnly = true;
		expectedObject.push(...type.enum.map(noTranslate));
	} else if (isNumber(type)) {
		expectedObject.push(createExpectedNumber(t, type));
	} else if (isDirective(type)) {
		expectedObject.push(t('a {0}', 'directive'));
	} else if (isPattern(type)) {
		expectedObject.push(t('{0} ({1})', 'regular expression', type.pattern));
	}

	const expects =
		expectedObject.length === 0
			? null
			: 1 < expectedObject.length
				? t('either {0}', t(expectedObject))
				: keywordOnly
					? t(expectedObject)
					: (expectedObject[0] ?? null);

	return expects;
}

function expectValueToWord(t: Translator, expect: Expect, type: ReadonlyDeep<Exclude<AttributeType | Type, List>>) {
	switch (expect.type) {
		case 'common': {
			return expect.value;
		}
		case 'const': {
			return noTranslate(expect.value);
		}
		case 'format': {
			return t('the {0} format', expect.value);
		}
		case 'regexp': {
			return t('{0} ({1})', 'regular expression', expect.value);
		}
		case 'syntax': {
			if (isKeyword(type) && type[0] === '<') {
				return t('the CSS Syntax "{0*}"', expect.value);
			}
			return t('{0} syntax', expect.value);
		}
	}
}

function createExpectedNumber(t: Translator, type: Readonly<Number>) {
	if (type.gt != null) {
		if (type.lt != null) {
			return t('{0} greater than {1} less than {2}', type.type, type.gt, type.lt);
		}
		if (type.lte != null) {
			return t('{0} greater than {1} less than or equal to {2}', type.type, type.gt, type.lte);
		}
		return t('{0} greater than {1}', type.type, type.gt);
	}
	if (type.gte != null) {
		if (type.lt != null) {
			return t('{0} greater than or equal to {1} less than {2}', type.type, type.gte, type.lt);
		}
		if (type.lte != null) {
			return t('{0} greater than or equal to {1} less than or equal to {2}', type.type, type.gte, type.lte);
		}
		return t('{0} greater than or equal to {1}', type.type, type.gte);
	}
	if (type.lt != null) {
		return t('{0} less than {1}', type.type, type.lt);
	}
	if (type.lte != null) {
		return t('{0} less than or equal to {1}', type.type, type.lte);
	}
	return type.type;
}
