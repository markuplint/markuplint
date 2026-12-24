import type { Element } from '@markuplint/ml-core';

import { createRule, getSpec } from '@markuplint/ml-core';
import { getAriaOwnsTarget, getFirstKnownAriaOwnsReferrer } from '@markuplint/ml-spec';

import { isAttrUnknown, isTurnedOff } from '../helpers.js';

import meta from './meta.js';

/**
 * WAI-ARIA, the `aria-owns` property:
 *
 * > Authors MUST ensure that an element's ID is not specified in more than one other element's
 * > aria-owns attribute at any time. In other words, an element can have only one explicit owner.
 *
 * Every `aria-owns` after the first one in tree order that lists an ID is reported, at the ID. The
 * first one is the one `getFirstKnownAriaOwnsReferrer` of `@markuplint/ml-spec` reads from the markup, so
 * an element of any kind counts there, the ones this rule does not judge included. Which of them a user
 * agent takes as the owner also depends on the excluded ones it does not resolve, and does not change
 * that all but one are errors.
 *
 * An ID is resolved as `aria-owns` resolves it (`getAriaOwnsTarget` of `@markuplint/ml-spec`: the first
 * element with the ID in the tree of the `aria-owns`), and an ID that no element has is left to
 * `no-refer-to-non-existent-id`. An element that lists its own ID is a circular reference
 * (`no-circular-aria-owns`), not an owner of another element. A document with a template-language
 * block, or an `aria-owns` that the markup does not tell (`isAttrUnknown`: a value known only when it is rendered,
 * a prop that a component may take for itself, or one that a spread may override), is not judged. Such an
 * `aria-owns` is not known to make its element an owner either, so the first one that the markup tells, in tree
 * order, is taken as the first referrer. An element whose `id` the markup does not tell is not known to be the one
 * that the IDs refer to.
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

		// The elements in tree order, to find the first referrer that the markup tells
		const elements: Element<boolean, any>[] = [];
		await document.walkOn(
			'Element',
			el => {
				if (!isTurnedOff(el)) {
					elements.push(el);
				}
			},
			false,
		);
		const referrers = new Map<Element<boolean, any>, Element<boolean, any>>();

		for (const el of elements) {
			const attr = el.getAttributeNode('aria-owns');
			if (!attr || attr.isAbsent || isAttrUnknown(attr)) {
				continue;
			}
			if (!getSpec(el, document.specs.specs)?.globalAttrs['#ARIAAttrs']) {
				continue;
			}

			const reported = new Set<string>();
			for (const token of attr.tokenList?.allTokens() ?? []) {
				const id = token.value;
				if (reported.has(id)) {
					continue;
				}
				// The elements of the tree are the ones of the document
				const target = getAriaOwnsTarget(el, id) as Element<boolean, any> | null;
				if (!target || target === el) {
					continue;
				}
				const idAttr = target.getAttributeNode('id');
				if (!idAttr || isAttrUnknown(idAttr)) {
					continue;
				}
				const referrer = getFirstKnownAriaOwnsReferrer(target) as Element<boolean, any> | null;
				// One that the rule is turned off for does not count: the first is the next one
				const first = referrer && isTurnedOff(referrer) ? referrers.get(target) : referrer;
				if (!referrers.has(target)) {
					referrers.set(target, el);
				}
				if (!first || first === el || el.rule.disabled) {
					continue;
				}
				reported.add(id);
				report({
					scope: token,
					message: t(
						'{0} is already referred to by the "aria-owns" of another element',
						t('the {0}', t('"{0*}" ID', id)),
					),
				});
			}
		}
	},
});
