import { createRule } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { isTopHeading, mayBeHeadingOfUnknownName, mayRenderUnknownHeading } from '../heading-level.js';
import meta from './meta.js';

/**
 * Configuration options for the `require-h1` rule.
 */
export interface Options {
	/** Whether to apply this rule in document fragments (components, partials). */
	'in-document-fragment': boolean;
}

/**
 * Split from the former `required-h1` rule: the missing top-heading half.
 * Based on WCAG's Techniques H42 for Success Criterion 1.3.1 — a non-normative
 * technique, not the criterion itself, so this rule's default severity is
 * `warning`.
 *
 * A document is satisfied by a **top heading**: accessibility heading level 1, or
 * HTML computed heading level 1 while the computed role is still `heading`. Under
 * current HTML-AAM an offset `h1` still exposes level 1, so it still satisfies
 * this rule (the HTML↔a11y mismatch is `heading-levels-match-aria`). So does an element that may be an `h1` by the name that
 * a template language gives it (`<h<%= level %>>`). One that a component renders by itself is one of the document.
 *
 * A document in which something may render a heading that the markup does not tell (`<body><%= yield %></body>`) is not
 * reported: the heading may be there.
 *
 * @see https://www.w3.org/WAI/WCAG22/Techniques/html/H42
 * @see https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level
 */
export default createRule<boolean, Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {
		'in-document-fragment': false,
	},
	verify({ document, report, t }) {
		if (document.rule.disabled || document.nodeList.length === 0) {
			return;
		}

		if (!document.rule.options['in-document-fragment'] && document.isFragment) {
			return;
		}

		const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
		// Non-deep: the content of a `template` element or a declarative shadow root is a tree of
		// its own, and where it is inserted is not known from the markup
		// A heading that may be a top heading (`null`) is taken for one: the markup does not tell that there is none
		const hasTop = document
			.elementsInTreeOrder()
			.some(
				el =>
					(el.matches('h1, h2, h3, h4, h5, h6, [role]') &&
						isTopHeading(el, document.specs, ariaVersion) !== false) ||
					mayBeHeadingOfUnknownName(el, 1),
			);
		if (
			!hasTop &&
			!document.nodeList.some(node => node.getRootNode() === document && mayRenderUnknownHeading(node))
		) {
			const message = t('Require {0}', t('a heading of level {0*}', '1'));
			report({
				message,
				line: 1,
				col: 1,
				raw: document.nodeList[0]?.raw.slice(0, 1) ?? '',
			});
		}
	},
});
