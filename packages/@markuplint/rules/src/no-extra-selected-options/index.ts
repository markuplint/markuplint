import { createRule } from '@markuplint/ml-core';

import {
	getRepeatedElements,
	getReportScope,
	isAttrUnknown,
	isPretenderAttrsUnknown,
	isTurnedOff,
} from '../helpers.js';
import { getReportedNode, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';

/**
 * Forbid more than one `selected` option in a `<select>` that does not
 * carry the `multiple` attribute. Mirrors HTML LS §4.10.7's "list of
 * options" rule (direct `<option>` children, plus `<option>` children
 * of `<optgroup>` children), those that a component renders itself included.
 * Options of which the markup may render one or the other, such as those in the
 * branches of a condition, are not counted together (`areRenderedTogether` of
 * `@markuplint/ml-core`).
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	verify({ document, report, t }) {
		for (const select of selectContentOwners(document, 'select')) {
			if (isPretenderAttrsUnknown(select)) continue;
			if (select.hasAttribute('multiple') || select.attributeMayBeSetByCode('multiple')) continue;

			const selected = select.elementsInTreeOrder().filter(option => {
				const attr = option.getAttributeNode('selected');
				// Which of the options is selected when code gives it (`selected={value === 'a'}`) is not known
				return (
					attr &&
					!isAttrUnknown(attr) &&
					!isTurnedOff(option) &&
					option.matches(':scope > option[selected], :scope > optgroup > option[selected]', select)
				);
			});

			for (const option of getRepeatedElements(selected, true)) {
				const scope = getReportScope(getReportedNode(option), select);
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
