import type { AttributeType } from '@markuplint/ml-spec';
import type { Pattern, Type } from '@markuplint/types';

import { createRule } from '@markuplint/ml-core';
import { check, isEnum, isPattern } from '@markuplint/types';

import { attrCheck } from '../attr-check.js';
import { createNameOptionLookup } from '../helpers.js';
import { noTranslate } from '../no-translate.js';

import meta from './meta.js';

/**
 * Configuration options for the `no-restricted-attr` rule.
 */
type Option = {
	/**
	 * Attributes to disallow, in addition to whatever the HTML spec (checked
	 * by `no-unknown-attr` / `no-disallowed-attr` / `no-invalid-attr-value`)
	 * already restricts. This is the rule's only concern — narrow, purely
	 * user-defined denylisting, independent of spec conformance.
	 *
	 * A name is compared as the DOM compares attribute names, so it is ASCII case-insensitive in the
	 * HTML syntax and for an HTML element that code sets through the DOM API (JSX, MDX, Vue), exact for an
	 * SVG/MathML element there, and a component's props are not folded.
	 *
	 * @since 3.7.0
	 */
	disallowAttrs?: (string | Attr)[] | Record<string, AttributeType | Pattern>;
};

/**
 * Describes a single attribute with its name and expected value constraint.
 */
type Attr = {
	/** The attribute name. */
	name: string;
	/** The expected attribute value type or validation rule. */
	value: AttributeType | Pattern;
};

export default createRule<boolean, Option>({
	meta: meta,
	defaultOptions: {},
	async verify({ document, report, t }) {
		// Whether an entry of `disallowAttrs` is the attribute is up to the attribute: the DOM decides
		// whether two spellings are one name (`MLAttr#isNamedBy`).
		const lookupDisallowed = createNameOptionLookup<AttributeType | Pattern | 'Any'>('Any');

		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
			if (attr.isDirective) {
				return;
			}

			const name = attr.name;
			const value = attr.value;
			const valueNode = attr.valueNode;
			const attrName = attr.nameNode;

			const disallowValue = lookupDisallowed(attr.rule.options.disallowAttrs, attr);
			if (disallowValue === undefined) {
				return;
			}

			if (disallowValue === 'Any') {
				report({
					scope: attr,
					message: t('{0} is disallowed', t('the "{0*}" {1}', name, 'attribute')),
					line: attrName?.startLine,
					col: attrName?.startCol,
					raw: attrName?.raw,
				});
				return;
			}

			if (attr.isDynamicValue) {
				return;
			}

			const checkResult = isPattern(disallowValue as Type)
				? check(value, disallowValue as Type)
				: attrCheck(t, name, value, true, {
						name,
						type: disallowValue as AttributeType,
						description: '',
					});
			const isMatched = isPattern(disallowValue as Type)
				? (checkResult as { matched: boolean }).matched
				: checkResult === false;

			if (!isMatched) {
				return;
			}

			report({
				scope: attr,
				message: createDisallowMessage(t, name, disallowValue),
				line: valueNode?.startLine,
				col: valueNode?.startCol,
				raw: valueNode?.raw,
			});
		});
	},
});

/**
 * Creates an appropriate disallow message based on the type structure.
 *
 * @param t - The i18n translator
 * @param name - The attribute name
 * @param type - The attribute type or pattern
 * @returns A localized message string
 */
function createDisallowMessage(
	t: Parameters<typeof attrCheck>[0],
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	type: AttributeType | Pattern,
): string {
	if (isPattern(type as Type)) {
		return t(
			'{0} is matched with the below disallowed patterns: {1}',
			t('the "{0*}" {1}', name, 'attribute'),
			(type as Pattern).pattern,
		);
	}
	if (typeof type !== 'string' && isEnum(type)) {
		return t(
			'{0} is disallowed to accept the following values: {1}',
			t('the "{0*}" {1}', name, 'attribute'),
			t(type.enum.map(noTranslate)),
		);
	}
	return t('{0} is disallowed', t('{0} of {1}', t('the {0}', 'type'), t('the "{0*}" {1}', name, 'attribute')));
}
