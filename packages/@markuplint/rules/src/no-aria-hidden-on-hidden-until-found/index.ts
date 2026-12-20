import { createRule } from '@markuplint/ml-core';

import { isAttrUnknown } from '../helpers.js';
import meta from './meta.js';
import { asciiLowerCase } from '@markuplint/shared';
import { isAriaTrue } from '@markuplint/ml-spec';

/**
 * ARIA in HTML, section Rules of ARIA attribute usage by HTML feature, the `hidden` row:
 *
 * > Authors MUST NOT use `aria-hidden="true"` on any element which also has the `hidden` attribute specified in the
 * > Hidden Until Found state.
 *
 * Content revealed by the browser's find-in-page feature would otherwise stay
 * excluded from the accessibility tree, silently breaking that reveal for
 * assistive technology users.
 *
 * @see https://www.w3.org/TR/html-aria/#att-hidden
 */
export default createRule<boolean>({
	meta,
	defaultSeverity: 'error',
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			const ariaHidden = el.getAttrNode('aria-hidden');
			if (!ariaHidden || isAttrUnknown(ariaHidden)) {
				return;
			}
			if (!isAriaTrue(ariaHidden.value)) {
				return;
			}
			const hidden = el.getAttrNode('hidden');
			if (!hidden || isAttrUnknown(hidden)) {
				return;
			}
			// An enumerated attribute: the keyword ASCII case-insensitively, with no white space trimmed
			if (asciiLowerCase(hidden.value) !== 'until-found') {
				return;
			}
			report({
				scope: ariaHidden,
				message: t(
					'"aria-hidden" must not be "{0*}" on an element with "hidden" value "{1*}"',
					'true',
					'until-found',
				),
			});
		});
	},
});
