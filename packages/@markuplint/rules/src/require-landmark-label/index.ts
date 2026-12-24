import type { Element } from '@markuplint/ml-core';
import type { ARIAVersion, MLMLSpec } from '@markuplint/ml-spec';

import { createRule, mayBeRenderedTogether } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { isHeadingForLandmarkLabel, mayBeHeadingOfUnknownName } from '../heading-level.js';
import { areRenderedTogether } from '../helpers.js';
import { computeLandmarkRolesOfEachTree } from '../landmark-roles/roles.js';
import { getReportedNode } from '../rendered-children.js';
import meta from './meta.js';

import type { Roles } from '../landmark-roles/roles.js';

/**
 * Split from the former `landmark-roles` rule (#3989): when a document has
 * more than one landmark of the same role, each occurrence needs a unique
 * accessible name so assistive technology users can tell them apart, per
 * APG's Landmark Regions practice. The former rule's `labelEachArea` option
 * gated this check; disabling this rule entirely is how to opt out now.
 *
 * A descendant counts as a heading for the `aria-labelledby` labeling path when
 * its computed role is `heading` (native `h1`–`h6` and pretenders included), or it may be one by the name that a template
 * language gives it (`<h<%= level %>>`).
 *
 * Two landmarks of which a render may have only one (the branches of a condition) are not two of the document. One that
 * a component renders by itself is one of the document, and is reported on the component, as the file of the component
 * is a part of a page, which this rule does not judge.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/
 */
export default createRule<boolean>({
	meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		if (document.isFragment) {
			return;
		}

		const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;

		// Landmarks are counted by tree: the content of a `template` element is a tree of its own
		for (const roles of computeLandmarkRolesOfEachTree(document)) {
			for (const role of Object.keys(roles) as Roles[]) {
				const roleEls = roles[role];

				for (const el of roleEls) {
					if (el.rule.disabled) {
						continue;
					}
					// Those of two branches of a conditional are never in one page
					const duplicated = roleEls.some(other => other !== el && mayBeRenderedTogether(el, other));
					if (!duplicated) {
						continue;
					}

					if (!roleEls.some(other => other !== el && areRenderedTogether(el, other))) {
						continue;
					}

					if (!hasLabel(el, document.specs, ariaVersion)) {
						report({
							scope: getReportedNode(el),
							message: t('Require {0}', t('unique {0}', 'accessible name')),
						});
					}
				}
			}
		}
	},
});

/**
 * Checks whether an element has an accessible label via `aria-label` or `aria-labelledby`.
 *
 * A heading descendant, one that a component renders itself included, plus `[aria-labelledby]` counts as labeled
 * without resolving the id reference: the reference may be satisfied outside what this tree shows.
 *
 * @param el - The landmark element to check.
 * @param specs - The document specs
 * @param ariaVersion - The ARIA version used to resolve roles
 * @returns `true` if the element has an accessible name, `false` otherwise.
 */
function hasLabel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean>,
	specs: MLMLSpec,
	ariaVersion: ARIAVersion,
) {
	const hasHeading = el
		.elementsInTreeOrder()
		.some(
			child =>
				(child.matches('h1, h2, h3, h4, h5, h6, [role]') &&
					isHeadingForLandmarkLabel(child, specs, ariaVersion)) ||
				mayBeHeadingOfUnknownName(child),
		);
	if (hasHeading && el.mayMatch('[aria-labelledby]')) {
		return true;
	}

	return el.mayMatch('[aria-label]');
}
