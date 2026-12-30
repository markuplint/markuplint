import { createRule } from '@markuplint/ml-core';
import { getKnownTokens, splitOnAsciiWhitespace, toNoEmptyStringArrayFromStringOrArray } from '@markuplint/shared';

import { match } from '../helpers.js';

import meta from './meta.js';

/** One or more regex or glob patterns that class names must match, or `null` to disable. */
export type Value = string | string[] | null;

export default createRule<Value>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultValue: null,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			const classPatterns = toNoEmptyStringArrayFromStringOrArray(el.rule.value).filter(
				className => !!className && typeof className === 'string',
			);
			// No pattern means the rule is disabled for this element (`null` is
			// documented as "disable"); without this every class name would be
			// reported against an empty pattern list. See #4202.
			if (classPatterns.length === 0) {
				return;
			}
			const attrs = el.getAttributeToken('class');
			for (const attr of attrs) {
				const classAttr = attr.valueNode;
				// Of a value that is known only when it is rendered, the classes that are written beside the expressions
				const classList = attr.isDynamicValue
					? getKnownTokens(attr.knownTexts ?? [])
					: splitOnAsciiWhitespace(attr.value);
				for (const className of classList) {
					if (!classPatterns.some(pattern => match(className, pattern))) {
						report({
							scope: attr,
							message: t(
								'{0} is unmatched with the below patterns: {1}',
								t('the "{0*}" {1}', className, 'class name'),
								`"${classPatterns.join('", "')}"`,
							),
							line: classAttr?.startLine,
							col: classAttr?.startCol,
							raw: classAttr?.raw,
						});
					}
				}
			}
		});
	},
});
