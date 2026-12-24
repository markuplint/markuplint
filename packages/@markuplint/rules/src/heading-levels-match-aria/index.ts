import { createRule } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { getAccessibilityHeadingLevel, getHtmlHeadingLevels } from '../heading-level.js';
import meta from './meta.js';

/**
 * Warns when an HTML `h1`–`h6` element's HTML computed heading level differs from the
 * accessibility-exposed heading level (`aria-level` of the heading role).
 *
 * The Living Standard's heading-offset algorithm and HTML-AAM's native mapping are separate:
 * offset can change the outline level while the exposed level stays the tag rank until HTML-AAM
 * maps native headings to the HTML computed level. An explicit `aria-level` can also diverge on
 * purpose. This rule surfaces the mismatch as a warning so authors can choose; it is not a MUST
 * in HTML or ARIA.
 *
 * A heading under an offset that the markup does not tell (a `headingoffset` or `headingreset` known only at run
 * time, set by a spread attribute or a component, or above a file that is a part of a page) may have more than one
 * HTML level; it is reported only when the accessibility level is none of them. An offset only adds, so an
 * accessibility level below the rank is still reported.
 *
 * Known limitation: after that HTML-AAM mapping change, offset-only divergence without an explicit
 * `aria-level` will stop matching this rule.
 *
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 * @see https://w3c.github.io/html-aam/#el-h1-h6
 * @see https://w3c.github.io/aria/#heading
 */
export default createRule({
	meta,
	defaultSeverity: 'warning',
	defaultOptions: null,
	verify({ document, report, t }) {
		const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
		const headings = document.deepQuerySelectorAll('h1, h2, h3, h4, h5, h6');
		for (const heading of headings) {
			if (heading.rule.disabled) {
				continue;
			}
			const htmlLevels = getHtmlHeadingLevels(heading);
			if (htmlLevels === null) {
				continue;
			}
			const a11yLevel = getAccessibilityHeadingLevel(heading, document.specs, ariaVersion);
			if (a11yLevel === null) {
				continue;
			}
			if (!htmlLevels.includes(a11yLevel)) {
				report({
					scope: heading,
					message: t('The HTML heading level and the accessibility heading level do not match'),
				});
			}
		}
	},
});
