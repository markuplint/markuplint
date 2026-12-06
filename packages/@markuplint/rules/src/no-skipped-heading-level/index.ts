import { createRule } from '@markuplint/ml-core';

import { getHtmlHeadingLevels } from '../heading-level.js';
import meta from './meta.js';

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
 * A heading under a `headingoffset` or `headingreset` known only at run time (`headingoffset={n}`) may have more
 * than one level. It is reported only when the skip holds for every level of the two headings: the lowest level it
 * may have is more than one above the highest level the heading lead may have. An `h3` after an `h1` skips a level
 * whatever offset it gets, as an offset only adds.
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
		const headings = document.deepQuerySelectorAll('h1, h2, h3, h4, h5, h6');
		const prevLevelsOfTree = new Map<object, readonly number[]>();
		for (const heading of headings) {
			// The selector is only h1–h6; null is a defensive guard if a non-heading matched.
			const levels = getHtmlHeadingLevels(heading);
			if (levels === null) {
				continue;
			}
			const root = heading.getRootNode();
			// The levels are in ascending order: the highest level of the lead and the lowest of the heading
			const highestOfLead = prevLevelsOfTree.get(root)?.at(-1);
			const lowest = levels[0];

			if (highestOfLead !== undefined && lowest !== undefined && highestOfLead + 1 < lowest) {
				report({
					scope: heading,
					message: t('{0} must not be skipped', t('Heading levels')),
				});
			}
			prevLevelsOfTree.set(root, levels);
		}
	},
});
