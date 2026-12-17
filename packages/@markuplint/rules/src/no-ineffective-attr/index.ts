import { createRule, getAttrSpecs } from '@markuplint/ml-core';
import { toNoEmptyStringArrayFromStringOrArray } from '@markuplint/shared';

import { findAttrSpec, removeAttr } from '../helpers.js';

import meta from './meta.js';

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	async verify({ document, report, t }) {
		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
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

			// A condition on a value that is known only when it is rendered (`dur={media}`, `type={t}`) or on an attribute
			// that a spread attribute may set is not known to hold, and `matches()` reads it as not matched
			const ineffectiveConditions = toNoEmptyStringArrayFromStringOrArray(spec.ineffective);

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
