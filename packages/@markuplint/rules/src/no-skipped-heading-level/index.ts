import type { Element } from '@markuplint/ml-core';

import { createRule, findPossiblePrecedingElements } from '@markuplint/ml-core';

import { getHtmlHeadingLevelPairs, mayBeHeadingOfUnknownName } from '../heading-level.js';
import { areRenderedTogether } from '../helpers.js';
import { areRenderedByOneComponent, getReportedNode, selectRenderedElements } from '../rendered-children.js';
import meta from './meta.js';

const HEADINGS = 'h1, h2, h3, h4, h5, h6';

/**
 * Rule that warns when a heading skips a level relative to the previous
 * heading lead.
 *
 * Per HTML LS §4.3.11, the constraint applies only to a heading "following
 * another heading lead". A document whose first heading is at any level
 * (e.g., an article fragment starting with h3) has no lead, so it is
 * unaffected and never fires on the first heading. The level compared is the
 * HTML computed heading level (native rank plus `headingoffset` /
 * `headingreset`), not the tag-name rank alone and not the accessibility-exposed
 * level (`aria-level`).
 *
 * An offset that the markup does not tell (known only at run time: `headingoffset={n}`; set by a spread attribute or a
 * component that no pretender resolved; above a file that is a part of a page) gives a heading more than one level.
 * It is reported only when the skip holds for every level the two headings may have together: the lowest level of
 * the heading is more than one above the highest level of the heading lead. An `h3` after an `h1` skips a level
 * whatever offset it gets, as an offset only adds. An offset that both have above them is one value for both, so it
 * is taken out of the comparison (`getPossibleHeadingLevelPairs` of `@markuplint/ml-spec`): the `h1` and the
 * `h3` of `<section {...props}><h1 /><h3 /></section>` skip a level whatever `props` gives, but for the cap at 9.
 *
 * A heading that a component renders by itself is one of the sequence, where the component renders it: the `h3` of
 * `<h1 /><Section><h3 /></Section>` skips no level when `Section` renders an `h2` before its children. Two that one
 * component renders are judged in the file of the component.
 *
 * Which heading is the lead may depend on a condition (`<h1 />{#if a}<h2 />{/if}<h3 />`): a skip is reported when it
 * holds for each that may be the lead (`getPossiblePrecedingElements` of `@markuplint/ml-core`), and the markup tells that
 * a render has one of them with the heading.
 *
 * @see https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultOptions: null,
	verify({ document, report, t }) {
		// The content of a `template` element and a declarative shadow root are trees of their own, and
		// where they are inserted is not known from the markup, nor where a component of a file that has two is: the
		// headings of each tree are the sequence that the heading lead is judged in, as the headings of the document are.
		for (const heading of selectRenderedElements(document, HEADINGS)) {
			if (heading.rule.disabled) {
				continue;
			}
			// Which heading is the lead depends on the branch of a conditional that is rendered
			let isSkipped = false;
			let hasLead = false;
			for (const lead of findPossiblePrecedingElements(
				heading,
				el => el.matches(HEADINGS) || mayBeHeadingOfUnknownName(el),
			)) {
				isSkipped = skipsLevel(lead, heading) && !areRenderedByOneComponent(lead, heading);
				if (!isSkipped) {
					break;
				}
				hasLead ||= areRenderedTogether(lead, heading);
			}
			if (isSkipped && hasLead) {
				report({
					scope: getReportedNode(heading),
					message: t('{0} must not be skipped', t('Heading levels')),
				});
			}
		}
	},
});

/**
 * Whether the heading skips a level after the lead for every level that the two may have together.
 */
function skipsLevel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	lead: Element<boolean, null>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	heading: Element<boolean, null>,
): boolean {
	// `null` is a lead whose name a template language gives (`<h<%= level %>>`): its level is not known.
	return !!getHtmlHeadingLevelPairs(lead, heading)?.every(([leadLevel, level]) => leadLevel + 1 < level);
}
