import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { findAttrSpec, removeAttr, toNormalizedValue } from '../helpers.js';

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
			// Of two attributes of one name, the element has the other one (`no-duplicate-attr` reports this one)
			if (attr.overridden) {
				return;
			}
			const attrSpec = getAttrSpecs(attr.ownerElement, document.specs);

			if (!attrSpec) {
				return;
			}

			// The value of an attribute that is not known, or that is not output, is not the default value
			if (attr.isDynamicValue) {
				return;
			}

			const spec = findAttrSpec(attrSpec, attr);

			if (!spec) {
				return;
			}

			if (!spec.defaultValue) {
				return;
			}

			// An element that leaves out an inherited property takes its parent's value, not the default value, so a
			// value equal to the default value is not redundant: `<g color="red"><path color="CanvasText" /></g>`
			if (spec.inherited) {
				return;
			}

			const normalizedValue = toNormalizedValue(attr.value, spec);
			const defaultValue = toNormalizedValue(spec.defaultValue, spec);

			if (defaultValue === normalizedValue) {
				report({
					scope: attr,
					line: attr.valueNode?.startLine,
					col: attr.valueNode?.startCol,
					raw: attr.valueNode?.raw,
					message: t('It is {0}', t('the {0}', 'default value')),
					fix: fixer => removeAttr(fixer, attr),
				});
			}
		});
	},
});
