import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { findAttrSpec, removeAttrValue } from '../helpers.js';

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
			const attrSpec = getAttrSpecs(attr.ownerElement, document.specs);
			if (!attrSpec) {
				return;
			}

			// The value of an expression is not written as the value of an HTML attribute
			if (attr.isExpressionValue) {
				return;
			}

			const name = attr.name;

			const spec = findAttrSpec(attrSpec, attr);
			if (!spec) {
				return;
			}

			if (spec.type !== 'Boolean') {
				return;
			}

			const extraTokens = [
				attr.spacesBeforeEqual,
				attr.equal,
				attr.spacesAfterEqual,
				attr.startQuote,
				attr.valueNode,
				attr.endQuote,
			];

			const extraRaw = extraTokens.reduce((raw, t) => raw + (t?.raw ?? ''), '');

			if (extraRaw) {
				report({
					scope: attr,
					line: attr.spacesBeforeEqual?.startLine,
					col: attr.spacesBeforeEqual?.startCol,
					raw: extraRaw,
					message:
						t('{0} is {1}', t('the "{0*}" {1}', name, 'attribute'), t('a {0}', 'boolean attribute')) +
						t('. ') +
						t("It doesn't need {0}", t('the {0}', 'value')),
					fix: fixer => removeAttrValue(fixer, attr),
				});
			}
		});
	},
});
