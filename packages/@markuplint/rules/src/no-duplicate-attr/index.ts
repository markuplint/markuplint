import type { Attr, RuleConfigValue } from '@markuplint/ml-core';

import { createRule, keepsLastDuplicateAttr, mayBeAbsentWith, mayBeRenderedTogether } from '@markuplint/ml-core';

import { removeAttr } from '../helpers.js';

import meta from './meta.js';

export default createRule({
	meta: meta,
	async verify({ document, report, t }) {
		const message = t('{0} is {1:c}', t('the {0}', 'attribute name'), 'duplicated');
		await document.walkOn('Element', node => {
			const found = new Map<string, Attr<RuleConfigValue>[]>();
			for (const attr of node.getAttributeTokens()) {
				// A directive is not an attribute of the DOM, so the name that it resolves to says nothing of a
				// repeat: the framework tells it by the key that it keeps of the name as written, which
				// `MLAttr#duplicateKey` is, and for an attribute of the DOM it is the name that the DOM gives.
				const key = attr.duplicateKey;
				if (key === null) {
					continue;
				}
				const others = found.get(key) ?? [];
				found.set(key, [...others, attr]);
				const repeated = others.filter(other => mayBeRenderedTogether(other, attr));
				if (repeated.length > 0) {
					const scope = attr.nameNode ?? attr;
					report({
						scope: {
							rule: node.rule,
							startLine: scope.startLine,
							startCol: scope.startCol,
							raw: scope.raw,
						},
						message,
						// What is removed is the one that says nothing, and only where the one that decides is always
						// with it: `<p <% if (a) { %>class="b"<% } %> class="c">` needs both
						fix: fixer => {
							const isLastKept = keepsLastDuplicateAttr(node);
							// Two names of one attribute (`className` and `class`) are two props. The DOM gets the last one,
							// and the HTML that a server renders has both, of which the first one decides
							const removed = isLastKept
								? repeated.findLast(other => other.nameNode?.raw === attr.nameNode?.raw)
								: attr;
							const kept = isLastKept ? [attr] : repeated;
							return removed && kept.some(other => !mayBeAbsentWith(other, removed))
								? removeAttr(fixer, removed)
								: [];
						},
					});
				}
			}
		});
	},
});
