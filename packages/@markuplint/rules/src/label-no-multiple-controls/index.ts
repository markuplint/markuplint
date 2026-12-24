import { createRule } from '@markuplint/ml-core';
import { getLabelableState, LABELABLE_ELEMENTS } from '@markuplint/ml-spec';

import {
	getRepeatedElements,
	getReportScope,
	isAttrUnknown,
	isPretenderAttrsUnknown,
	isTurnedOff,
	resolveForwardedReference,
} from '../helpers.js';
import { getReportedNode, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';

const LABELABLE_SELECTOR = [...LABELABLE_ELEMENTS].join(',');

/**
 * Enforce the descendant-control constraints on a `<label>` element.
 *
 * Per HTML LS §4.10.4 content model: "Phrasing content, but with no
 * descendant labelable elements unless it is the element's labeled
 * control, and no descendant label elements." The labeled control is
 * either the element whose ID equals the `for` attribute (when set to
 * a labelable element in the same tree) or the first labelable
 * descendant in tree order.
 *
 * Two branches follow from that definition:
 *
 * - `for` resolves to an external labelable element → no descendant
 *   form control may appear inside the label (the labeled control is
 *   outside).
 * - Otherwise → at most one descendant form control; the first in tree
 *   order is the labeled control, any subsequent ones are excess. Controls
 *   of which the markup may render one or the other, such as those in the
 *   branches of a condition, are not counted together (`areRenderedTogether` of
 *   `@markuplint/ml-core`).
 *
 * ID existence itself is delegated to `no-refer-to-non-existent-id`;
 * `for` referencing a non-labelable element is delegated to
 * `label-for-references-labelable`. This rule only inspects the label
 * subtree once the target's category has been classified.
 *
 * The `for` target is resolved as `label-for-references-labelable` does it: in the tree of the
 * label, so an id in the content of a `template` element is not the target of a label outside of
 * it. The controls under the label are the ones of its own tree as well: what is in the content of
 * a `template` element under the label is not a descendant of it, and what a component renders itself is
 * (`MLElement#elementsInTreeOrder`).
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	verify({ document, report, t }) {
		for (const label of selectContentOwners(document, 'label')) {
			if (isPretenderAttrsUnknown(label)) continue;

			const descendants = label.elementsInTreeOrder();
			const controls = descendants.filter(
				descendant => descendant.matches(LABELABLE_SELECTOR) && getLabelableState(descendant) === 'matched',
			);
			if (controls.length === 0) continue;

			const forAttr = label.getAttributeNode('for');
			const hasExternalLabeledControl = (() => {
				if (!forAttr || isAttrUnknown(forAttr)) return false;
				const target = label.getReferencedElement(forAttr.value);
				if (!target) return false;
				// A descendant with a matching id is still the label's labeled control
				// per the same-tree resolution rule; treat only truly external targets
				// as the external-labeled-control case.
				if (descendants.includes(target)) return false;
				// A shadow root with a reference target forwards the reference to an element in it (whatwg/html#10995)
				const resolved = resolveForwardedReference(target);
				// Where it is not known, the external control is not either, and only what holds with or without it is reported
				if (!resolved) return false;
				return getLabelableState(resolved) === 'matched';
			})();

			if (hasExternalLabeledControl) {
				for (const control of controls) {
					const scope = getReportScope(getReportedNode(control), label);
					if (!scope) continue;
					report({
						...scope,
						message: t(
							'The "{0*}" element must not contain a form-control descendant when the "{1*}" attribute references an external labelable element',
							'label',
							'for',
						),
					});
				}
				continue;
			}

			for (const control of getRepeatedElements(
				controls.filter(control => !isTurnedOff(control)),
				true,
			)) {
				const scope = getReportScope(getReportedNode(control), label);
				if (!scope) continue;
				report({
					...scope,
					message: t(
						'The "{0*}" element may contain at most one form-control descendant ({1})',
						'label',
						'button, input, meter, output, progress, select, or textarea',
					),
				});
			}
		}
	},
});
