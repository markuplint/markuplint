import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { findAttrSpec } from '../helpers.js';

import meta from './meta.js';

export default createRule({
	meta: meta,
	async verify({ document, report, t }) {
		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
			const attrSpecs = getAttrSpecs(attr.ownerElement, document.specs);

			if (!attrSpecs) {
				return;
			}

			const attrSpec = findAttrSpec(attrSpecs, attr);
			if (!attrSpec) {
				return;
			}
			if (attrSpec.obsolete) {
				report({
					scope: attr,
					line: attr.nameNode?.startLine,
					col: attr.nameNode?.startCol,
					raw: attr.nameNode?.raw,
					message: t('{0} is {1:c}', t('the "{0*}" {1}', attrSpec.name, 'attribute'), 'obsolete'),
				});
			}
		});
	},
});
