import { createRule } from '@markuplint/ml-core';

import { contentIsGivenByAttr, isPretenderAttrsUnknown, mayHoldUnknownElement } from '../helpers.js';
import { getUnmovedChildrenOfEveryBranch, getReportedNode, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';

/**
 * Detects a `<label>` that is not associated with any control: it has no
 * descendant elements at all and no `for` attribute. This is the only check
 * this rule performs — a `<label>` with an excess of descendant controls is
 * `label-no-multiple-controls`'s responsibility, which also accounts for the
 * `for`-references-an-external-control case that this rule does not see.
 *
 * An element inside a conditional preprocessor block counts, because the
 * branch that renders it puts that element in the label's tree:
 *
 * > If the `for` attribute is not specified, but the `label` element has a labelable element descendant, then the first such descendant in tree order is the `label` element's labeled control.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#labeled-control
 *
 * `childNodes` does not list that element, because a conditional block is not
 * flattened into it. This rule still treats any element among the children
 * or in a branch (`getUnmovedChildrenOfEveryBranch`) as enough; it does not
 * check that the element is labelable. For a component the children are the ones that it
 * renders, so one that it is given and does not render is not enough.
 *
 * A `label` whose content the markup does not tell may have a control in it (`<label>{children}</label>`,
 * `<label v-html="a">`), and is not reported. Code that renders a text or nothing (`{'a'}`, `{{ a }}` of Vue) brings
 * none ({@link mayHoldUnknownElement}).
 *
 * A block that is not a fragment and has no `blockBehavior` is neither
 * flattened nor a branch, so an element that exists only inside it is not
 * counted. A Svelte `{#snippet}` is that kind of block: its body is a
 * definition, not a branch rendered where the block is written.
 */
export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		for (const label of selectContentOwners(document, 'label')) {
			if (label.rule.disabled || isPretenderAttrsUnknown(label)) {
				continue;
			}
			// What else it has is in the label of another branch
			if (label.isCutByBranch) {
				continue;
			}

			// `for` already associates the label, so the branch walk is wasted there.
			if (label.hasAttribute('for') || label.attributeMayBeSetByCode('for')) {
				continue;
			}
			if (contentIsGivenByAttr(label, 'element') || mayHoldUnknownElement(label)) {
				continue;
			}
			const hasElementInSomeBranch = getUnmovedChildrenOfEveryBranch(label).some(node =>
				node.is(node.ELEMENT_NODE),
			);
			if (!hasElementInSomeBranch) {
				report({
					scope: getReportedNode(label),
					message: t(
						'{0} should associate with {1}',
						t('The "{0*}" {1}', 'label', 'element'),
						t('a {0}', 'control'),
					),
				});
			}
		}
	},
});
