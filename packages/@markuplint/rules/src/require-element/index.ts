import { createRule, isRenderedByAnotherPart } from '@markuplint/ml-core';

import { contentIsGivenByAttr, mayRenderUnknownElement, someDescendantMayMatch } from '../helpers.js';
import { getUnmovedChildrenOfEveryBranch, tellsRenderedChildren } from '../rendered-children.js';

import meta from './meta.js';

/**
 * Configuration options for the require-element rule.
 */
type Options = {
	/** Whether to skip validation for elements that contain mutable (dynamic) content. */
	ignoreHasMutableContents: boolean;
	/** Whether to ignore omitted (ghost) elements that are implicitly created by the HTML parser. */
	ignoreOmittedElements: boolean;
};

export default createRule<string[], Options>({
	meta: meta,
	defaultValue: [],
	defaultOptions: {
		ignoreHasMutableContents: true,
		ignoreOmittedElements: true,
	},
	async verify({ document, report, t }) {
		// The element that a global rule asks for may be anywhere, so what any component, block or
		// descendant renders may be it
		const hasMutableContent =
			document.rule.options.ignoreHasMutableContents &&
			(document.nodeList.some(
				n =>
					n.is(n.ELEMENT_NODE) &&
					!isRenderedByAnotherPart(n) &&
					(n.hasMutableChildren(false, undefined, mayRenderUnknownElement) || n.isUnresolvedComponent()),
			) ||
				document
					.elementsInTreeOrder()
					.some(el => contentIsGivenByAttr(el, 'element') || !tellsRenderedChildren(el)));
		if (!hasMutableContent) {
			for (const query of document.rule.value) {
				const matched = document.querySelectorAll(query);
				const exists = document.rule.options.ignoreOmittedElements
					? [...matched].filter(el => !el.isOmitted)
					: [...matched];
				// What the markup does not decide (an attribute that code may set) may be the element that is required
				if (
					exists.length === 0 &&
					!someDescendantMayMatch(
						document,
						query,
						el => !(document.rule.options.ignoreOmittedElements && el.isOmitted),
					)
				) {
					const message = t('Require {0}', t('the "{0*}" {1}', query, 'element'));
					report({
						message,
						line: 1,
						col: 1,
						raw: document.nodeList[0]?.raw.slice(0, 1) ?? '',
					});
				}
			}
		}

		await document.walkOn('Element', el => {
			if (el.rule.value === document.rule.value) {
				return;
			}
			const children = getUnmovedChildrenOfEveryBranch(el);
			// What a descendant renders is not a child of the element that has to have the required one
			if (
				el.rule.options.ignoreHasMutableContents &&
				(!tellsRenderedChildren(el) ||
					contentIsGivenByAttr(el, 'element') ||
					children.some(child => mayRenderUnknownElement(child)))
			) {
				return;
			}
			for (const query of el.rule.value) {
				const exists = children.some(
					child =>
						child.is(child.ELEMENT_NODE) &&
						!(el.rule.options.ignoreOmittedElements && child.isOmitted) &&
						child.mayMatch(query),
				);
				if (!exists) {
					const message = t('Require {0}', t('the "{0*}" {1}', query, 'element'));
					report({
						scope: el,
						message,
					});
				}
			}
		});
	},
});
