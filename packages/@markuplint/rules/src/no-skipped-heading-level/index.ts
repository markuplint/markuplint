import type { Element } from '@markuplint/ml-core';

import { createRule, getMarkupPiece } from '@markuplint/ml-core';

import { getHtmlHeadingLevelPairs } from '../heading-level.js';
import { areRenderedTogether } from '../helpers.js';
import { areRenderedByOneComponent, getReportScope, selectRenderedElements } from '../rendered-children.js';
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
 * The heading lead of one in a branch of a condition is not one of another branch, which is never rendered with it.
 * Where the markup does not tell whether a render has both (`{a ? <h2 /> : <h4 />}`), the heading before them may be
 * the lead as well, and a skip is reported when it holds for each that may be the lead, up to one that is.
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
		const headingsOfTree = new Map<object, Element<boolean, null>[]>();
		for (const heading of selectRenderedElements(document, 'h1, h2, h3, h4, h5, h6')) {
			const tree = getMarkupPiece(heading);
			const preceding = headingsOfTree.get(tree) ?? [];
			headingsOfTree.set(tree, preceding);
			if (skipsLevel(heading, preceding)) {
				report({
					scope: getReportScope(heading),
					message: t('{0} must not be skipped', t('Heading levels')),
				});
			}
			preceding.push(heading);
		}
	},
});

function skipsLevel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	heading: Element<boolean, null>,
	preceding: readonly Element<boolean, null>[],
): boolean {
	for (const lead of preceding.toReversed()) {
		if (lead.isRenderedWith(heading) === 'never') {
			continue;
		}
		// The selector is only h1–h6; null is a defensive guard if a non-heading matched.
		const pairs = getHtmlHeadingLevelPairs(lead, heading);
		// A skip that holds for every level the two may have together
		const skips = pairs?.every(([leadLevel, level]) => leadLevel + 1 < level) ?? false;
		if (!skips || areRenderedByOneComponent(lead, heading)) {
			return false;
		}
		if (areRenderedTogether(lead, heading)) {
			return true;
		}
	}
	return false;
}
