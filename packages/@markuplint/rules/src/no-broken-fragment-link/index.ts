import { createRule } from '@markuplint/ml-core';
import { decodeHref } from '@markuplint/shared';

import meta from './meta.js';

/** CSS selector matching hyperlink elements that have an `href` attribute. */
const HYPERLINK_SELECTOR = 'a[href], area[href]';

/**
 * The target of a fragment link is an element of the document tree: the content of a `template`
 * element and a shadow root are not where the navigation scrolls to. So the ids and names are the ones
 * of the document (`document.elementsInTreeOrder`, not the other trees), those of what a component renders by
 * itself included, and a link in any tree is checked against them. A dynamic id in the document, not in another
 * tree, stops the check, and so does a file that is a part of a page (a component, a partial:
 * `MLDocument#isFragment`), which the file that completes it may hold the target of (as `hasElementOfUnknownId` of
 * `@markuplint/ml-spec` takes it).
 *
 * Split out of the former `no-refer-to-non-existent-id` rule. Unlike the
 * `DOMID`-typed attributes and ARIA ID references that rule covers, HTML LS
 * does not treat a broken hyperlink fragment as a conformance violation —
 * scrolling to a fragment simply does nothing when its target is absent
 * (§ Scrolling to a fragment). Reporting it is still useful (almost always
 * an author mistake), which is why the default severity stays `warning`
 * rather than `no-refer-to-non-existent-id`'s `error`.
 *
 * @see https://html.spec.whatwg.org/multipage/browsing-the-web.html#scrolling-to-a-fragment
 */
export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {
		fragmentRefersNameAttr: false,
	},
	async verify({ document, report, t }) {
		const idList = new Set<string>();
		const nameList = new Set<string>();
		let hasDynamicId = false;
		let hasDynamicName = false;

		const isMutable = document.nodeList.some(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK));

		if (isMutable || document.isFragment) {
			return;
		}

		for (const el of document.elementsInTreeOrder().filter(el => el.matches('[id]'))) {
			const attr = el.getAttributeNode('id');
			if (!attr) {
				continue;
			}
			if (attr.isDynamicValue) {
				hasDynamicId = true;
			}
			if (attr.valueType !== 'code') {
				// `MLAttr#value` is the value the DOM has (its character references decoded)
				idList.add(attr.value);
			}
		}

		if (hasDynamicId) {
			return;
		}

		for (const el of document.elementsInTreeOrder().filter(el => el.matches('[name]'))) {
			const attr = el.getAttributeNode('name');
			if (!attr) {
				continue;
			}
			if (attr.isDynamicValue) {
				hasDynamicName = true;
			}
			if (attr.valueType !== 'code') {
				nameList.add(attr.value);
			}
		}

		await document.walkOn('Element', el => {
			if (el.rule.options.fragmentRefersNameAttr && hasDynamicName) {
				return;
			}

			if (el.renderedMatchState(HYPERLINK_SELECTOR) !== 'matched') {
				return;
			}

			const href = el.getAttributeNode('href');

			if (!href) {
				return;
			}

			const rawFragment = href.value.match(/^#(.+)/)?.[1];

			if (rawFragment == null) {
				return;
			}

			const decodedFragment = decodeHref(rawFragment);

			// > 2. If fragment is the empty string, then return the special value top of the document.
			// >
			// > 9. If decodedFragment is an ASCII case-insensitive match for the string top, then return the top of the document.
			if (decodedFragment === '' || /^top$/i.test(decodedFragment)) {
				return;
			}

			if (
				!idList.has(decodedFragment) &&
				(el.rule.options.fragmentRefersNameAttr ? !nameList.has(decodedFragment) : true)
			) {
				report({
					scope: href,
					line: href.valueNode?.startLine,
					col: href.valueNode?.startCol,
					raw: href.valueNode?.raw,
					message: t('Missing {0}', t('"{0*}" ID', decodedFragment)),
				});
			}
		});
	},
});
