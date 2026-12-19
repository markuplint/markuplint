import { createRule, ariaSpecs, getAttrSpecs, getSpec } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, getComputedRole } from '@markuplint/ml-spec';

import { checkingDefaultValue } from '../wai-aria/checkings/default-value.js';
import { getAriaAttrs, isRoleUnknown } from '../helpers.js';
import meta from './meta.js';

export default createRule<boolean>({
	meta,
	defaultSeverity: 'warning',
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			const propAttrs = getAriaAttrs(el);
			if (propAttrs.length === 0) return;
			const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
			const { props: propSpecs } = ariaSpecs(document.specs, ariaVersion);
			const attrSpecs = getAttrSpecs(el, document.specs);
			const roleUnknown = isRoleUnknown(el);
			const role = roleUnknown ? null : (getComputedRole(document.specs, el, ariaVersion).role?.name ?? null);
			for (const attr of propAttrs) {
				report(checkingDefaultValue({ attr, attrSpecs, propSpecs, role, roleUnknown, version: ariaVersion }));
			}
		});
	},
});
