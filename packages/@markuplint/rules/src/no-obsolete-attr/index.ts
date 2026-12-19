import type { Attribute } from '@markuplint/ml-spec';

import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { findAttrSpec, namePatternOf } from '../helpers.js';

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
					message: t(
						'{0} is {1:c}',
						t('the "{0*}" {1}', nameOf(attrSpec, attr.name), 'attribute'),
						'obsolete',
					),
				});
			}
		});
	},
});

/**
 * @returns The name of the spec, or the name as written for a member of a family of names (`old-*`), whose key is
 *   no name
 */
function nameOf(spec: Pick<Attribute, 'name'>, written: string) {
	return namePatternOf(spec) === null ? spec.name : written;
}
