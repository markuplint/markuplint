import { createRule, getAttrSpecs } from '@markuplint/ml-core';
import { toNoEmptyStringArrayFromStringOrArray } from '@markuplint/shared';

import { findAttrSpec, removeAttr } from '../helpers.js';

import meta from './meta.js';

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	async verify({ document, report, t }) {
		await document.walkOn('Attr', attr => {
			// An attribute that the framework does not output (`defer={false}`) is not an attribute of the element
			if (attr.isAbsent) {
				return;
			}

			const attrSpec = getAttrSpecs(attr.ownerElement, document.specs);
			if (!attrSpec) {
				return;
			}

			const name = attr.name;

			const spec = findAttrSpec(attrSpec, attr);
			if (!spec) {
				return;
			}

			const dynamicAttrNames = new Set(
				attr.ownerElement.attributes.filter(a => !a.isAbsent && a.isDynamicValue).map(a => a.name),
			);
			if (attr.isDynamicValue) {
				dynamicAttrNames.add(name);
			}

			const ineffectiveConditions = toNoEmptyStringArrayFromStringOrArray(spec.ineffective).filter(
				// A condition on the value of an attribute (`[dur~='media']`, `:not([type='module' i])`) is not known
				// to hold when that attribute's value is known only at run time (`dur={media}`, `<script type={t} async>`):
				// the selector would read the code as the value. A condition that does not name a dynamic attribute's
				// value (`:not([src])` of `defer={cond}`) is kept
				selector => ![...dynamicAttrNames].some(attrName => namesAttrValue(selector, attrName)),
			);

			if (ineffectiveConditions.some(selector => attr.ownerElement.matches(selector))) {
				report({
					scope: attr,
					message:
						t('{0} is {1:c}', t('the "{0*}" {1}', name, 'attribute'), 'ineffective') +
						t('. ') +
						t("It doesn't need {0}", t('the {0}', 'attribute')),
					fix: fixer => removeAttr(fixer, attr),
				});
			}
		});
	},
});

/**
 * Whether a selector has a condition on the value of the attribute of the name (`[dur~='media']`, `[dur="media" i]`,
 * `[xml\:space="preserve"]`, `[*|dur='media']`). The CSS escapes of the selector are removed before it is read, so
 * an escaped `:` of a prefixed name is the name; a namespace prefix of the attribute selector is skipped.
 *
 * @param selector - A selector of the `ineffective` condition
 * @param name - The name of the attribute
 * @returns `true` if the selector has a condition on the value of the attribute
 */
function namesAttrValue(selector: string, name: string) {
	const unescaped = selector.replaceAll(/\\(.)/g, '$1');
	const escaped = name.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
	return new RegExp(String.raw`\[\s*(?:[\w*-]*\|)?${escaped}\s*[$*^|~]?=`, 'i').test(unescaped);
}
