import type { Options } from '../wai-aria/types.js';

import { createRule, getSpec } from '@markuplint/ml-core';
import { hasUnknownARIACondition } from '@markuplint/ml-spec';

import { isAttrUnknown } from '../helpers.js';
import { checkingImplicitRole } from '../wai-aria/checkings/implicit-role.js';
import { defaultOptions } from '../wai-aria/default-options.js';
import meta from './meta.js';

/**
 * A role that the markup does not tell (`isAttrUnknown`) is not judged, and neither is one of an element whose
 * implicit role the markup does not tell: a condition of the role (`input[type=checkbox]`) names a value that is known
 * only when it is rendered, an attribute that code may set, or an attribute that a component whose `as` attribute
 * names the element may take for itself (`hasUnknownARIACondition` of `@markuplint/ml-spec`).
 */
export default createRule<boolean, Options>({
	meta,
	defaultSeverity: 'warning',
	defaultOptions,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const roleAttr = el.getAttributeNode('role');
			if (!roleAttr) return;
			if (isAttrUnknown(roleAttr)) return;
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			if (hasUnknownARIACondition(document.specs, el)) return;
			report(checkingImplicitRole({ attr: roleAttr }));
		});
	},
});
