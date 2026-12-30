import type { Options } from '../wai-aria/types.js';

import { createRule, getSpec } from '@markuplint/ml-core';

import { checkingAbstractRole } from '../wai-aria/checkings/abstract-role.js';
import { hasKnownToken, isAttrUnknown } from '../helpers.js';
import { defaultOptions } from '../wai-aria/default-options.js';
import meta from './meta.js';

export default createRule<boolean, Options>({
	meta,
	defaultOptions,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const roleAttr = el.getAttributeNode('role');
			if (!roleAttr) return;
			// A prop that the component may take for itself, or a value that a spread may override, is not what the
			// markup tells (`isAttrUnknown`)
			if (isAttrUnknown(roleAttr) && !hasKnownToken(roleAttr)) return;
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			report(checkingAbstractRole({ attr: roleAttr }));
		});
	},
});
