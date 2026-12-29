import type { ChildNode, Element } from '@markuplint/ml-core';

import { createRule, isPretenderDeclaredElement } from '@markuplint/ml-core';

import { areRenderedTogether, getKnownTextOfCode, getMovableCodeBetween, isTurnedOff } from '../helpers.js';
import { areRenderedByOneComponent, getReportedNode, selectRenderedElements } from '../rendered-children.js';

import meta from './meta.js';

/**
 * Whether a node renders nothing, or only white space. Any white space, a no-break space (`&nbsp;`) and an ideographic
 * space included: what the rule looks for is a blank line made of `br`, which such a space does not fill.
 */
function isBlank(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<any, any>,
): boolean {
	if (node.is(node.COMMENT_NODE)) {
		return true;
	}
	const text = node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)
		? getKnownTextOfCode(node)
		: node.is(node.TEXT_NODE)
			? node.data
			: null;
	return text?.trim() === '';
}

/**
 * The `br` that a render has right before another, in the tree as it is rendered (`MLElement#treeSiblings`).
 *
 * What is between them only in a render that lacks one of the two (the other branch of a condition) does not separate
 * them. What a condition may leave out, and code whose output the markup does not tell, may be there, so it does.
 */
function getPrecedingBr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	br: Element<any, any>,
): Element<any, any> | null {
	const siblings = br.treeSiblings ?? [];
	const between: ChildNode<any, any>[] = [];
	for (let i = siblings.indexOf(br) - 1; i >= 0; i--) {
		const node = siblings[i]!;
		const rendered = node.isRenderedWith(br);
		if (rendered === 'never' || isBlank(node)) {
			continue;
		}
		const isBr = node.is(node.ELEMENT_NODE) && node.localName === 'br' && areRenderedTogether(br, node);
		const others = isBr ? [...between, ...getMovableCodeBetween(node, br).filter(code => !isBlank(code))] : between;
		if (isBr && others.every(other => other.isRenderedWith(node) === 'never')) {
			return node;
		}
		if (rendered === 'always') {
			return null;
		}
		between.push(node);
	}
	return null;
}

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		for (const br of selectRenderedElements(document, 'br')) {
			if (br.rule.disabled) {
				continue;
			}
			const preceding = getPrecedingBr(br);
			if (!preceding || isTurnedOff(preceding) || areRenderedByOneComponent(preceding, br)) {
				continue;
			}
			report({
				scope: getReportedNode(br),
				message: t('{0} detected', t('Consecutive {0}', t('"{0*}" {1}', 'br', 'elements'))),
				fix: isPretenderDeclaredElement(br)
					? undefined
					: fixer => fixer.remove({ startOffset: br.startOffset, raw: br.raw }),
			});
		}
	},
});
