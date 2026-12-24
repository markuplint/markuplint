import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';

import { isTurnedOff, scopeAt } from '../helpers.js';

import meta from './meta.js';

export default createRule<string[]>({
	meta: meta,
	defaultValue: [],
	async verify({ document, report, t }) {
		const restrictedInDocument = document.rule.disabled ? [] : document.rule.value;

		// It walks the elements that are written, wherever they are: the content of a `template` element, a declarative
		// shadow root, and a `slot` of Vue, which the DOM of the document does not have (`MLElement#isFragment`)
		await document.walkOn(
			'Element',
			el => {
				if (el.nodeName.startsWith('#') || isTurnedOff(el)) {
					return;
				}
				const holders = getHolders(el);
				const queries = new Set([
					...holders.flatMap(holder => holder.selectedRule?.value ?? []),
					...restrictedInDocument,
				]);
				for (const query of queries) {
					const holder = holders.find(
						holder => holder.selectedRule?.value.includes(query) && el.matches(query, holder),
					);
					if (!holder && !(restrictedInDocument.includes(query) && el.matches(query, document))) {
						continue;
					}
					const message = t('{0} is disallowed', t('the "{0*}" {1}', query, 'element'));
					if (holder) {
						report({ ...scopeAt(el, holder), message });
						continue;
					}
					// A setting that is given to the element itself is about what it holds. It is about the element, too,
					// when it keeps the query: one that gives another severity alone, for example.
					report({
						...(el.selectedRule?.value.includes(query) ? { scope: el } : scopeAt(el, document)),
						message,
					});
				}
			},
			false,
		);
	},
});

/**
 * The elements that hold the element and have a setting of their own (`nodeRules`, `childNodeRules`), the innermost
 * first. When more than one restricts the element, the innermost one gives the severity and the reason.
 */
function getHolders(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<string[]>,
): Element<string[]>[] {
	const holders: Element<string[]>[] = [];
	for (let parent = el.parentElement; parent; parent = parent.parentElement) {
		if (parent.selectedRule && !parent.selectedRule.disabled) {
			holders.push(parent);
		}
	}
	return holders;
}
