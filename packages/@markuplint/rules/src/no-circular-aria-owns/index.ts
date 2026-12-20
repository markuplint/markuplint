import { createRule, getSpec } from '@markuplint/ml-core';
import { getAriaOwnsTarget, isCircularAriaOwnsReference } from '@markuplint/ml-spec';

import { isAttrUnknown } from '../helpers.js';

import meta from './meta.js';

/**
 * WAI-ARIA 1.3, the `aria-owns` property:
 *
 * > Authors MUST NOT create circular references with aria-owns.
 *
 * A reference is circular when the element it refers to is the element itself or an ancestor of it in
 * the accessibility tree, where the ancestors follow the DOM and every `aria-owns`
 * (`isCircularAriaOwnsReference` of `@markuplint/ml-spec`). Every reference of a cycle is reported at its ID,
 * as each of them closes it. The rule reports under every ARIA version, although the aria-owns property
 * of WAI-ARIA 1.1 and 1.2 does not state the requirement.
 *
 * An ID is resolved as `aria-owns` resolves it (`getAriaOwnsTarget` of `@markuplint/ml-spec`), and an
 * ID that no element has is left to `no-refer-to-non-existent-id`. A document with a template-language
 * block, or an `aria-owns` that the markup does not tell (`isAttrUnknown`: a value known only when it is rendered,
 * a prop that a component may take for itself, a value that a spread may override), is not judged. A reference to an
 * element whose `id` the markup does not tell, and a cycle through an element that such a reference may own, are not
 * decided to be circular either (`isCircularAriaOwnsReference`), as the reference may not be there.
 *
 * @see https://w3c.github.io/aria/#aria-owns
 */
export default createRule<boolean>({
	meta,
	defaultSeverity: 'error',
	async verify({ document, report, t }) {
		if (document.nodeList.some(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK))) {
			return;
		}

		await document.walkOn('Element', el => {
			const attr = el.getAttributeNode('aria-owns');
			if (!attr || attr.isAbsent || isAttrUnknown(attr)) {
				return;
			}
			if (!getSpec(el, document.specs.specs)?.globalAttrs['#ARIAAttrs']) {
				return;
			}
			const reported = new Set<string>();
			for (const token of attr.tokenList?.allTokens() ?? []) {
				const id = token.value;
				if (reported.has(id)) {
					continue;
				}
				const target = getAriaOwnsTarget(el, id);
				if (!target || !isCircularAriaOwnsReference(el, target)) {
					continue;
				}
				reported.add(id);
				report({
					scope: token,
					message: t('Referring to {0} from "aria-owns" makes a cycle', t('the {0}', t('"{0*}" ID', id))),
				});
			}
		});
	},
});
