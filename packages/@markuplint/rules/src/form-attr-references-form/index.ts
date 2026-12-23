import { createRule } from '@markuplint/ml-core';

import { getElementByIdInTree, isAttrUnknown, isPretenderAttrsUnknown, resolveForwardedReference } from '../helpers.js';

import meta from './meta.js';

/**
 * Form-associated elements (HTML LS §4.10.2). Listed elements may carry
 * a `form` attribute that explicitly associates them with a `<form>`
 * element; the implicit ancestor-based association is otherwise used.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#category-listed
 */
const FORM_ASSOCIATED_SELECTOR = [
	'button',
	'fieldset',
	'input',
	'label',
	'meter',
	'object',
	'output',
	'progress',
	'select',
	'textarea',
].join(',');

/**
 * Require the `form` attribute on a form-associated element to reference
 * an actual `<form>` element by ID. Per HTML LS §4.10.18.3:
 *
 * > If a listed form-associated element has a form attribute specified, then that attribute's value must be the ID of a
 * > form element in the element's tree.
 *
 * Existence of the ID itself is the responsibility of
 * `no-refer-to-non-existent-id`; this rule only checks the element type
 * when the ID resolves.
 *
 * @see https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fae-form
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			if (el.renderedMatchState(FORM_ASSOCIATED_SELECTOR) !== 'matched') return;
			if (isPretenderAttrsUnknown(el)) return;

			const formAttr = el.getAttributeNode('form');
			if (!formAttr) return;
			if (isAttrUnknown(formAttr)) return;

			const target = getElementByIdInTree(el, formAttr.value);

			// Existence is checked by `no-refer-to-non-existent-id`. If the ID does not resolve
			// here, leave that diagnostic to the dedicated rule and stay silent.
			if (!target) return;

			// A shadow root with a reference target forwards the reference to an element in it: that element is the one whose
			// kind matters, and where the markup does not tell it there is nothing to report
			const resolved = resolveForwardedReference(target);
			if (!resolved) return;

			if (resolved.localName !== 'form') {
				report({
					scope: formAttr,
					line: formAttr.valueNode?.startLine,
					col: formAttr.valueNode?.startCol,
					raw: formAttr.valueNode?.raw,
					message: t(
						'The "{0*}" attribute on a form-associated element must reference a "{1*}" element',
						'form',
						'form',
					),
				});
			}
		});
	},
});
