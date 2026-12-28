import type { Element } from '@markuplint/ml-core';

import {
	createRule,
	getMarkupPiece,
	isPretenderDeclaredElement,
	withPretenderDeclaredElements,
} from '@markuplint/ml-core';

import { areRenderedTogether, getDOMValue, isAttrUnknown, isTurnedOff } from '../helpers.js';

import meta from './meta.js';

/**
 * An id is unique in its tree, not in the file: the content of a `template` element and a
 * declarative shadow root are trees of their own, where an id may repeat one of another tree, and
 * so is each component of a file that has two (`getMarkupPiece` of `@markuplint/ml-core`).
 * The ids are compared after the character references are resolved (`a&#x62;` is `ab`), as the DOM
 * has them. Two elements of which a render may have only one (the branches of a condition) may
 * share one.
 *
 * What a pretender declares (the slot wrappers and the static entries of `contents`) is rendered by the
 * component, so its ids count in the tree of the pretended element, in the order the component renders
 * them (`withPretenderDeclaredElements` of `@markuplint/ml-core`). They are not in the source, so a
 * repeated one is reported on the element that the component is written as.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 * @see https://dom.spec.whatwg.org/#concept-tree
 */
export default createRule({
	meta: meta,
	verify({ document, report, t }) {
		const message = t(
			'{0} is {1:c}',
			t('{0} of {1}', t('the {0}', 'value'), t('the "{0*}" {1}', 'id', 'attribute')),
			'duplicated',
		);
		const elementsOfTree = new Map<object, Map<string, Element<any, any>[]>>();
		const elements: Element<any, any>[] = [];
		for (const node of document.nodesInTreeOrder) {
			if (node.is(node.ELEMENT_NODE) && !isTurnedOff(node)) {
				elements.push(node);
			}
		}
		for (const node of withPretenderDeclaredElements(elements)) {
			// A declared element is not in the source: it is reported where the component is written
			const context = node.pretenderContext;
			const origin = isPretenderDeclaredElement(node) && context?.type === 'origin' ? context.origin : null;
			// The id that the element has: of two `id` attributes, the one that the language keeps (the first in the
			// HTML syntax, the last in JSX); the other is no id of any element. An id that the markup does not tell
			// (`isAttrUnknown`) is neither judged nor compared with
			const idAttr = node.getAttributeNode('id');
			if (!idAttr || isAttrUnknown(idAttr) || idAttr.isDirective) {
				continue;
			}
			const id = getDOMValue(idAttr);
			if (id == null) {
				continue;
			}
			const tree = getMarkupPiece(node);
			const elementsOfId = elementsOfTree.get(tree) ?? new Map<string, Element<any, any>[]>();
			elementsOfTree.set(tree, elementsOfId);
			const others = elementsOfId.get(id) ?? [];
			elementsOfId.set(id, others);
			if (!node.rule.disabled && others.some(other => areRenderedTogether(other, node))) {
				report(
					origin
						? { scope: origin, message }
						: {
								scope: node,
								message,
								line: idAttr.startLine,
								col: idAttr.startCol,
								raw: idAttr.raw,
							},
				);
			}
			others.push(node);
		}
	},
});
