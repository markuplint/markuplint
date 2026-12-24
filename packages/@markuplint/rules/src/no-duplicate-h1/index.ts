import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

import { isTopHeading } from '../heading-level.js';
import { areRenderedTogether } from '../helpers.js';
import { areRenderedByOneComponent, getReportScope, selectRenderedElements } from '../rendered-children.js';
import meta from './meta.js';

/**
 * Configuration options for the `no-duplicate-h1` rule.
 */
export interface Options {
	/** Whether to apply this rule in document fragments (components, partials). */
	'in-document-fragment': boolean;
}

/**
 * Split from the former `required-h1` rule: the duplicate top-heading half.
 * Based on WCAG's Techniques H42 for Success Criterion 1.3.1 — a non-normative
 * technique, not the criterion itself, so this rule's default severity is
 * `warning`. The former rule's `expected-once` option gated this check;
 * disabling this rule entirely is how to opt out now.
 *
 * "Duplicate" means more than one **top heading** in a tree (same contract as
 * `require-h1`). A fragment that the user asked to judge (`in-document-fragment`) is read as a document of its
 * own (`fragmentAsDocument` of `getPossibleHeadingLevels`), as `require-h1` reads it: with the offset of its usage
 * site unknown, no `h1` of it could be counted.
 *
 * A top heading that a component renders by itself is counted, and is reported on the component. Two that one component
 * renders are judged in the file of the component when such a file is judged (`in-document-fragment`), and where the
 * component is used otherwise. Two of which a render may have only one (the branches of a condition) are not counted
 * together.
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
		if (document.nodeList.length === 0) {
			return;
		}

		if (!document.rule.options['in-document-fragment'] && document.isFragment) {
			return;
		}

		const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
		// Top headings are counted by tree: the content of a `template` element and a declarative
		// shadow root are trees of their own
		const topsOfTree = new Map<object, Element<boolean, Options>[]>();
		for (const el of selectRenderedElements(document, 'h1, h2, h3, h4, h5, h6, [role]')) {
			// A heading that may be a top heading (`null`) is not counted: the markup does not tell that it is a second one
			if (
				isTopHeading(el, document.specs, ariaVersion, {
					fragmentAsDocument: document.isFragment,
				}) !== true
			) {
				continue;
			}
			const root = el.getRootNode();
			topsOfTree.set(root, [...(topsOfTree.get(root) ?? []), el]);
		}
		for (const tops of topsOfTree.values()) {
			const second = tops.find((el, i) =>
				tops
					.slice(0, i)
					.some(
						top =>
							areRenderedTogether(top, el) &&
							!(document.rule.options['in-document-fragment'] && areRenderedByOneComponent(top, el)),
					),
			);
			const duplicated = second && getReportScope(second);
			if (duplicated) {
				const message = t('{0} is {1:c}', t('a heading of level {0*}', '1'), 'duplicated');
				report({
					message,
					line: duplicated.startLine,
					col: duplicated.startCol,
					raw: duplicated.raw,
				});
			}
		}
	},
});
