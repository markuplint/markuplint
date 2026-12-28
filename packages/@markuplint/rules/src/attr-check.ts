import type { Translator } from '@markuplint/i18n';
import type { Attribute as AttrSpec, AttributeType } from '@markuplint/ml-spec';
import type { Type } from '@markuplint/types';
import type { ReadonlyDeep } from 'type-fest';

import { isConditionalAttributeTypeArray } from '@markuplint/ml-spec';
import { toNonNullableArrayFromItemOrArray } from '@markuplint/shared';
import { check, getCandidate } from '@markuplint/types';

import { createMessageValueExpected } from './create-message.js';
import { log } from './debug.js';

/**
 * A value that is nothing but a CSS-wide keyword. CSS ignores the white space of ASCII (not U+00A0 or U+3000, which
 * `String#trim` takes) and the comments around a keyword, and matches a keyword ASCII case-insensitively.
 *
 * @see https://drafts.csswg.org/css-values-4/#common-keywords
 * @see https://drafts.csswg.org/css-syntax-3/#whitespace
 */
const CSS_WIDE_KEYWORD_VALUE = (() => {
	const ignorable = String.raw`(?:[\t\n\f\r ]|/\*[\s\S]*?\*/)*`;
	return new RegExp(String.raw`^${ignorable}(?:inherit|initial|unset|revert|revert-layer)${ignorable}$`, 'i');
})();

type InvalidTYpe = 'non-existent' | 'invalid-value' | 'disallowed-attr';

type Invalid<T extends InvalidTYpe = InvalidTYpe> = {
	invalidType: T;
	message: string;
	loc?: Loc;
};

type Loc = {
	raw: string;
	line: number;
	col: number;
};

export function attrCheck(
	t: Translator,
	name: string,
	value: string,
	isCustomRule: boolean,
	spec?: AttrSpec,
	allAttrNames?: readonly string[],
): Invalid | Invalid<'invalid-value'>[] | false {
	if (!isCustomRule) {
		if (!spec && /^data-.+$/.test(name)) {
			// Ignore checking because "data-*" attribute is any type, unless a spec has one (`data-hx-boost` of htmx)
			return false;
		}

		if (/^aria-.+$|^role$/.test(name)) {
			// Ignore checking because ARIA attributes are check on another rule
			return false;
		}

		// @see https://www.w3.org/TR/adapt/
		// It is an experimental
		if (/^adapt-.+$/.test(name)) {
			// Ignore checking because "adapt-*" attribute is any type
			return false;
		}
	}

	// Existence
	if (!spec) {
		if (log.enabled) {
			log('The "%s" attribute DOES\'NT EXIST in the spec', name);
		}
		const baseMessage = t('{0} is {1:c}', t('the "{0*}" {1}', name, 'attribute'), 'disallowed');
		const candidate = allAttrNames ? getCandidate(name, allAttrNames) : undefined;
		if (candidate) {
			return {
				invalidType: 'non-existent',
				message: baseMessage + t('. ') + t('Did you mean "{0*}"?', candidate),
			};
		}
		return {
			invalidType: 'non-existent',
			message: baseMessage,
		};
	}

	if (spec.noUse) {
		return {
			invalidType: 'disallowed-attr',
			message: t('{0} is {1:c}', t('the "{0*}" {1}', name, 'attribute'), 'disallowed'),
		};
	}

	// Safety net: In normal flow, `isValidAttr()` resolves ConditionalAttributeType[]
	// before calling this function (#3598). This guard handles direct calls.
	if (isConditionalAttributeTypeArray(spec.type)) {
		if (log.enabled) {
			log('The "%s" attribute uses ConditionalAttributeType[] — unresolved, treating as valid', name);
		}
		return false;
	}

	// A presentation attribute is parsed as a value of its CSS property, and every CSS property accepts the
	// CSS-wide keywords; the types of the attribute do not list them, so they are accepted here (`d` and the two
	// transform attributes included: the table of the section maps them to the properties `d` and `transform`).
	// @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
	// > These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a
	// > value of that property.
	// @see https://drafts.csswg.org/css-cascade-5/#defaulting-keywords
	// > As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.
	if (spec.presentationAttribute && CSS_WIDE_KEYWORD_VALUE.test(value)) {
		return false;
	}

	const types = toNonNullableArrayFromItemOrArray(spec.type);

	const invalidMap = new Map<string, Invalid<'invalid-value'>>();

	for (const type of types) {
		const invalid = valueCheck(t, name, value, type);
		if (invalid === false) {
			return false;
		}

		const key = `${invalid[1].line}:${invalid[1].col}`;

		const current = invalidMap.get(key);

		invalidMap.set(key, {
			invalidType: 'invalid-value',
			message: current?.message ? [current.message, invalid[0]].join(t('. ') + t('Or, ')) : invalid[0],
			loc: invalid[1],
		});
	}

	return [...invalidMap.values()];
}

export function valueCheck(
	t: Translator,
	name: string,
	value: string,
	type: ReadonlyDeep<AttributeType | Type>,
): [string, Loc] | false {
	// The presence of a boolean attribute is its true value, and the value, if there is one, is the empty string or
	// the name of the attribute, which is the enumerated type of those two.
	// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes
	// > If the attribute is present, its value must either be the empty string or a value that is an ASCII
	// > case-insensitive match for the attribute's canonical name, with no leading or trailing whitespace.
	const checkedType: ReadonlyDeep<AttributeType | Type> =
		type === 'Boolean' ? { enum: ['', name], disallowToSurroundBySpaces: true } : type;

	const matches = check(value, checkedType);

	if (log.enabled) {
		log(`Result ([${name}="${value}"]): %O`, { ...matches, type: checkedType });
	}

	if (!matches.matched) {
		const location = {
			raw: matches.raw,
			line: matches.line - 1,
			col: matches.column - 1,
		};

		const base = t('the "{0*}" {1}', name, 'attribute');

		const message = createMessageValueExpected(t, base, checkedType, matches);

		return [message, location];
	}

	return false;
}
