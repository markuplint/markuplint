import { createRule, getSpec } from '@markuplint/ml-core';

import { checkingNonExistentRole } from '../wai-aria/checkings/non-existent-role.js';
import { isAttrUnknown } from '../helpers.js';
import meta from './meta.js';

export default createRule<boolean>({
	meta,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const roleAttr = el.getAttrNode('role');
			if (!roleAttr) return;
			// A prop that the component may take for itself, or a role that a spread after it may override, is not a
			// role that the element has
			if (isAttrUnknown(roleAttr)) return;
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			report(checkingNonExistentRole({ attr: roleAttr }));
		});
	},
});
