import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { valueCheck } from '../attr-check.js';
import { findAttrSpec } from '../helpers.js';

import meta from './meta.js';

export default createRule<boolean>({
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
			if (!attr.valueNode) {
				return;
			}

			// The value of an attribute that is not known, or that is not output, is not a name to judge
			if (attr.isDynamicValue) {
				return;
			}

			const attrSpecs = getAttrSpecs(attr.ownerElement, document.specs);

			if (!attrSpecs) {
				return;
			}

			const attrSpec = findAttrSpec(attrSpecs, attr);

			if (attrSpec?.type !== 'NavigableTargetNameOrKeyword' && attrSpec?.type !== 'NavigableTargetName') {
				return;
			}

			// A keyword is matched as written (no white space trimmed)
			const value = attr.value;

			if (value.startsWith('_')) {
				// This is a keyword
				return;
			}

			const valueWithUnderscore = `_${value}`;

			const invalid = valueCheck(t, attr.name, valueWithUnderscore, 'NavigableTargetNameOrKeyword');

			if (invalid !== false) {
				return;
			}

			report({
				scope: attr,
				line: attr.valueNode.startLine,
				col: attr.valueNode.startCol,
				raw: attr.valueNode.raw,
				message:
					//
					t("don't use {0}", t('an {0}', t('ambiguous {0}', 'navigable target name'))) +
					(attrSpec.type === 'NavigableTargetNameOrKeyword'
						? t('. ') + t('Did you mean "{0}"?', valueWithUnderscore)
						: ''),
			});
		});
	},
});
