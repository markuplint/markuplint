import type { Element } from '@markuplint/ml-core';

import { createRule, findPossiblePrecedingElements } from '@markuplint/ml-core';

import { getHtmlHeadingLevelPairs, mayBeHeadingOfUnknownName } from '../heading-level.js';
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
 * @see https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultOptions: null,
	verify({ document, report, t }) {
		// The content of a `template` element and a declarative shadow root are trees of their own, and
		// where they are inserted is not known from the markup: the headings of each tree are the
		// sequence that the heading lead is judged in, as the headings of the document are.
		// Which heading is the lead depends on the branch of a conditional block that is rendered.
		for (const heading of document.deepQuerySelectorAll(HEADINGS)) {
			if (heading.rule.disabled) {
				continue;
			}
			let isSkipped = false;
			for (const lead of findPossiblePrecedingElements(
				heading,
				el => el.matches(HEADINGS) || mayBeHeadingOfUnknownName(el),
			)) {
				isSkipped = skipsLevel(lead, heading);
				if (!isSkipped) {
					break;
				}
			}
			if (isSkipped) {
				report({
					scope: heading,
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
