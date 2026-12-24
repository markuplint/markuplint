import { createRule, expandConditionalBlocks } from '@markuplint/ml-core';

import meta from './meta.js';
import {
	getChildElementsOfEveryBranch,
	getRepeatedElements,
	getReportScope,
	isPretenderAttrsUnknown,
	isTurnedOff,
} from '../helpers.js';
import { getDeclaredContent } from '../permitted-contents/slot-content.js';

/**
 * Forbid more than one `selected` option in a `<select>` that does not
 * carry the `multiple` attribute. Mirrors HTML LS §4.10.7's "list of
 * options" rule (direct `<option>` children, plus `<option>` children
 * of `<optgroup>` children).
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	verify({ document, report, t }) {
		for (const el of document.deepQuerySelectorAll('select')) {
			if (el.localName !== 'select') continue;
			if (isPretenderAttrsUnknown(el)) continue;
			if (el.hasAttribute('multiple') || el.attributeMayBeSetByCode('multiple')) continue;

			// What the pretender declares that the component renders around the children (`contents`) is content too
			const declared = getDeclaredContent(el);
			const children = declared
				? expandConditionalBlocks(declared).filter(node => node.is(node.ELEMENT_NODE))
				: getChildElementsOfEveryBranch(el);
			const selected = children
				.flatMap(child => (child.localName === 'optgroup' ? getChildElementsOfEveryBranch(child) : [child]))
				.filter(child => child.localName === 'option' && child.hasAttribute('selected') && !isTurnedOff(child));

			for (const opt of getRepeatedElements(selected)) {
				const scope = getReportScope(opt, el);
				if (!scope) continue;
				report({
					...scope,
					message: t(
						'The "{0*}" element cannot have more than one selected "{1*}" descendant unless the "{2*}" attribute is specified',
						'select',
						'option',
						'multiple',
					),
				});
			}
		}
	},
});
