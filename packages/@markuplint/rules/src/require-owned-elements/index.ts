import type { Options } from '../wai-aria/types.js';

import { createRule, getComputedRole, getSpec } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { getContentOwner } from '../permitted-contents/slot-content.js';
import { checkingRequiredOwnedElements } from '../wai-aria/checkings/required-owned-elements.js';
import { defaultOptions } from '../wai-aria/default-options.js';
import { isRoleUnknown } from '../helpers.js';
import { isKnownToBeRendered } from '../rendered-children.js';
import meta from './meta.js';

export default createRule<boolean, Options>({
	meta,
	defaultOptions,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const elSpec = getSpec(el, document.specs.specs);
			if (!elSpec) return;
			if (!elSpec.globalAttrs['#ARIAAttrs']) return;
			const ariaVersion =
				el.rule.options?.version ?? document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
			const computed = getComputedRole(document.specs, el, ariaVersion);
			// What the element owns is judged by its role, which is not known until it is rendered
			if (!isRoleUnknown(el)) {
				report(checkingRequiredOwnedElements({ el, role: computed.role }));
			}

			/**
			 * The slot wrapper of a pretended component is a virtual element that is not in
			 * the document, so the walk never reaches it, yet it is the element that owns
			 * the children given to the component. The role of one that the pretender only names
			 * (`slots`) stands on its own: what the component renders between it and the
			 * outermost element is not told, so no context is asked of its parent.
			 */
			const wrapper = getContentOwner(el, 'pretended');
			if (wrapper !== el && isKnownToBeRendered(wrapper)) {
				const isPlaced =
					wrapper.pretenderContext?.type === 'origin' && !!wrapper.pretenderContext.knownChildren;
				const wrapperComputed = getComputedRole(document.specs, wrapper, ariaVersion, !isPlaced);
				report(checkingRequiredOwnedElements({ el: wrapper, role: wrapperComputed.role }));
			}
		});
	},
});
