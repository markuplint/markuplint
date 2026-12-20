import { createRule } from '@markuplint/ml-core';

import { getElementByIdInTree, isAttrUnknown, isPretenderAttrsUnknown, resolveForwardedReference } from '../helpers.js';

import meta from './meta.js';

/**
 * Require the `list` attribute on an `<input>` element to reference an
 * actual `<datalist>` element by ID. Per HTML LS §4.10.5.3.9:
 *
 * > The list attribute is used to identify an element that lists predefined options suggested to the user. If present,
 * > its value must be the ID of a datalist element in the same tree.
 *
 * Existence of the ID itself is the responsibility of
 * `no-refer-to-non-existent-id`; this rule only checks the element type
 * when the ID resolves.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#the-list-attribute
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			if (el.localName !== 'input') return;
			if (isPretenderAttrsUnknown(el)) return;

			const listAttr = el.getAttributeNode('list');
			if (!listAttr) return;
			if (isAttrUnknown(listAttr)) return;

			const target = getElementByIdInTree(el, listAttr.value);

			// Existence is checked by `no-refer-to-non-existent-id`. If the ID does not resolve
			// here, leave that diagnostic to the dedicated rule and stay silent.
			if (!target) return;

			// A shadow root with a reference target forwards the reference to an element in it: that element is the one whose
			// kind matters, and where the markup does not tell it there is nothing to report
			const resolved = resolveForwardedReference(target);
			if (!resolved) return;

			if (resolved.localName !== 'datalist') {
				report({
					scope: listAttr,
					line: listAttr.valueNode?.startLine,
					col: listAttr.valueNode?.startCol,
					raw: listAttr.valueNode?.raw,
					message: t(
						'The "{0*}" attribute of the "{1*}" element must reference a "{2*}" element',
						'list',
						'input',
						'datalist',
					),
				});
			}
		});
	},
});
