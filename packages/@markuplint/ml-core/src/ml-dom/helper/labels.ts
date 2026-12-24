/**
 * @module
 *
 * The `label` elements of a control, as far as the markup tells.
 *
 * > The label element represents a caption in a user interface. The caption can be associated with a specific form control, known as the label element's labeled control, either using the for attribute, or by putting the form control inside the label element itself.
 *
 * Inside of it, the control is the labeled one only when it is the first labelable descendant and the `label` has no
 * `for`. The markup of a framework does not tell this in every case: the `for` or the `id` may be code
 * (`<label htmlFor={id}>`), a component before the control may render a control of its own, and a control in a branch of a
 * conditional may not be rendered. So there are three answers, and who asks decides which of them is the safe one: a rule
 * that reports a missing name takes a `label` that may be the one, and a rule that reports what a `label` does takes only
 * one that is.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#the-label-element
 */

import type { MLDocumentFragment } from '../node/document-fragment.js';
import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';

import { getLabelableState } from '@markuplint/ml-spec';

import { mayBeAbsentWith, mayBeRenderedTogether } from './conditional-block.js';
import { getDOMValue, getReferenceForwardingHosts } from './tree-scope.js';

/**
 * A `label` element of a control.
 */
export type LabelOfControl<E> = {
	readonly label: E;
	/**
	 * Whether the control is known to be the labeled control. It is not where the markup does not tell it.
	 */
	readonly isKnown: boolean;
};

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

type Tree = MLDocument<any, any> | MLDocumentFragment<any, any>;

type Association = 'known' | 'unknown' | 'none';

/**
 * The `label` elements that label the element, or may label it, in tree order.
 *
 * What refers to the element by `for` is found in the tree of the element, and in the tree of a host whose shadow root
 * forwards the reference (a proposal, whatwg/html#10995). An unknown `for` counts only on an ancestor: any other
 * `label` with one may be of any control.
 *
 * @param el - A labelable element
 * @returns The labels, empty for an element that has none
 * @see https://html.spec.whatwg.org/multipage/forms.html#dom-lfe-labels
 */
export function getLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): readonly LabelOfControl<MLElement<any, any>>[] {
	const labels = getExplicitLabels(el);
	let ancestor = el.treeParentElement;
	while (ancestor) {
		if (ancestor.localName === 'label' && ancestor.namespaceURI === HTML_NAMESPACE && !labels.has(ancestor)) {
			const association = getAssociationWithAncestor(ancestor, el);
			if (association !== 'none') {
				labels.set(ancestor, association === 'known');
			}
		}
		ancestor = ancestor.treeParentElement;
	}
	return [...labels]
		.map(([label, isKnown]) => ({ label, isKnown }))
		.toSorted((a, b) => a.label.startOffset - b.label.startOffset);
}

function getExplicitLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Map<MLElement<any, any>, boolean> {
	const labels = new Map<MLElement<any, any>, boolean>();
	for (const target of [el, ...getReferenceForwardingHosts(el)]) {
		const tree = getTree(target);
		const id = getDOMValue(target.getAttributeNode('id'));
		const association = tree && id ? getAssociationById(tree, id, target) : 'none';
		if (!tree || association === 'none') {
			continue;
		}
		for (const label of tree.querySelectorAll('label[for]')) {
			if (getDOMValue(label.getAttributeNode('for')) === id) {
				labels.set(label, association === 'known');
			}
		}
	}
	return labels;
}

/**
 * Whether a reference to the ID resolves to the element. Of two elements that have the ID, it is the first. The markup
 * does not tell it when the first may not be rendered (`{#if a}<input id="x">{/if}`), nor when the two have no element
 * around them: two pieces of JSX in a file may be two components.
 *
 * > If the attribute is specified and there is an element in the tree whose ID is equal to the value of the for attribute, and the first such element in tree order is a labelable element, then that element is the label element's labeled control.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#attr-label-for
 */
function getAssociationById(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tree: Tree,
	id: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Association {
	if (tree.getElementById(id) === el) {
		return 'known';
	}
	let association: Association = 'known';
	for (const other of tree.querySelectorAll('[id]')) {
		if (other === el) {
			break;
		}
		if (getDOMValue(other.getAttributeNode('id')) !== id || !mayBeRenderedTogether(other, el)) {
			continue;
		}
		if (haveCommonAncestorElement(other, el) && !mayBeAbsentWith(other, el)) {
			return 'none';
		}
		association = 'unknown';
	}
	return association;
}

function haveCommonAncestorElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: MLElement<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: MLElement<any, any>,
): boolean {
	for (let ancestor = a.parentElement; ancestor; ancestor = ancestor.parentElement) {
		if (ancestor.contains(b)) {
			return true;
		}
	}
	return false;
}

/**
 * The tree that the element is in. An element that is in no tree (a `template` that a declarative shadow root is attached
 * to) is its own root.
 */
function getTree(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Tree | null {
	const root = el.getRootNode();
	return root.is(root.DOCUMENT_NODE) || root.is(root.DOCUMENT_FRAGMENT_NODE) ? root : null;
}

/**
 * @param label - An ancestor `label` that no `for` is known to associate with the control
 * @param control - The control
 * @returns Whether the control is its labeled control
 */
function getAssociationWithAncestor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	label: MLElement<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	control: MLElement<any, any>,
): Association {
	const forAttr = label.getAttributeNode('for');
	if (forAttr) {
		const isUnknown =
			forAttr.isDynamicValue ||
			label.attributeMayBeSetByCode('for') ||
			control.getAttributeNode('id')?.isDynamicValue ||
			control.mayHaveUnknownAttribute('id');
		return isUnknown ? 'unknown' : 'none';
	}
	const walk = walkToControl(getRenderedDescendantNodes(label), control);
	if (walk.end === 'other-control') {
		return 'none';
	}
	// The walk does not meet a control that the component does not render where it is written
	return walk.end === 'control' && walk.isKnown && !label.mayHaveUnknownAttribute('for') ? 'known' : 'unknown';
}

type Walk = {
	/**
	 * What the walk met first: the control, another labelable element that is rendered whenever the control is, or neither
	 */
	readonly end: 'control' | 'other-control' | null;
	/**
	 * Whether nothing on the way may be, or render, another labelable element
	 */
	readonly isKnown: boolean;
};

function walkToControl(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLNode<any, any>>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	control: MLElement<any, any>,
): Walk {
	let isKnown = true;
	for (const node of nodes) {
		if (node === control) {
			return { end: 'control', isKnown };
		}
		if (!mayBeRenderedTogether(node, control)) {
			continue;
		}
		if (node.is(node.ELEMENT_NODE)) {
			const labelable = getLabelableState(node);
			if (labelable === 'matched' && !mayBeAbsentWith(node, control)) {
				return { end: 'other-control', isKnown };
			}
			isKnown &&= labelable === 'unmatched' && !mayRenderControl(node);
		} else if (!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			continue;
		} else if (!node.blockBehavior) {
			// What code renders is not known (`{children}`), and neither is whether it renders what is written in it
			// (`{a && <input />}`): only what has the control in it is rendered whenever the control is
			isKnown = false;
			const holder = [...node.getPureChildNodes()].find(child => holds(child, control));
			const inside = holder ? walkToControl([holder], control) : null;
			if (inside?.end) {
				return { end: inside.end, isKnown };
			}
			continue;
		}
		const inside = walkToControl(getRenderedDescendantNodes(node), control);
		isKnown &&= inside.isKnown;
		if (inside.end) {
			return { end: inside.end, isKnown };
		}
	}
	return { end: null, isKnown };
}

function holds(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	control: MLElement<any, any>,
): boolean {
	return node === control || [...getRenderedDescendantNodes(node)].some(child => holds(child, control));
}

/**
 * Whether the element may be labelable, or render a labelable element, without the markup telling it: a component that no
 * pretender resolved, a custom element (a form-associated one is labelable), and a slot.
 */
function mayRenderControl(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	return (
		el.isUnresolvedComponent() ||
		(el.elementType === 'web-component' && el.pretenderContext?.type !== 'pretender') ||
		el.localName === 'slot'
	);
}

/**
 * The children in the tree that the element is rendered in: for a component that a pretender stands for, what it renders
 * around the children given to it. A shadow root and the content of a `template` element are trees of their own, whose
 * elements are no descendants.
 */
function getRenderedDescendantNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): Iterable<MLNode<any, any>> {
	if (!node.is(node.ELEMENT_NODE)) {
		return node.getPureChildNodes();
	}
	if (node.isHTMLTemplateElement) {
		return [];
	}
	const context = node.pretenderContext;
	if (context?.type === 'pretender') {
		const given = [...context.as.childNodes];
		return context.slotContent ? context.slotContent.fill(given) : given;
	}
	// An element that a pretender declares has the children that the pretender gives it, not those of the source
	return context ? node.childNodes : node.getPureChildNodes();
}
