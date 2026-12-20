import type { Options } from '../wai-aria/types.js';

import { ariaSpecs, createRule, getComputedRole, getSpec } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { checkingRequiredProp, requiredPropsOf } from '../wai-aria/checkings/required-prop.js';
import { defaultOptions } from '../wai-aria/default-options.js';
import meta from './meta.js';

export default createRule<boolean, Options>({
	meta,
	defaultOptions,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const roleAttr = el.getAttributeNode('role');
			if (!roleAttr) return;
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			const ariaVersion =
				el.rule.options?.version ?? document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
			const computed = getComputedRole(document.specs, el, ariaVersion);
			// A required state or property that code may set (a spread, the component that an `as` attribute makes
			// stand for the element) is not read as absent
			const mayBeSetByCode = requiredPropsOf(el, computed.role).some(
				name =>
					!el.attributes.some(attr => !attr.isAbsent && attr.nameKey === name) &&
					el.attributeMayBeSetByCode(name),
			);
			if (mayBeSetByCode) return;
			const { props: propSpecs } = ariaSpecs(document.specs, ariaVersion);
			report(checkingRequiredProp({ el, role: computed.role, propSpecs }));
		});
	},
});
