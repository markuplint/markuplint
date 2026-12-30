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

import type { MLAttr } from '../node/attr.js';
import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';

import { getLabelableState } from '@markuplint/ml-spec';
import { mayBeSameText } from '@markuplint/shared';

import { getLabelsForId, getLabelsForIdOfTexts, getPrecedingElementsOfId } from './id-reference.js';
import { getRenderedChildrenOfEveryBranch } from './rendered-children.js';
import { compareInTreeOrder } from './tree-order.js';
import { getDOMValue, getReferenceForwardingHosts } from './tree-scope.js';
import { rendersUnknownNode } from './unknown-content.js';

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
		.toSorted((a, b) => compareInTreeOrder(a.label, b.label));
}

function getExplicitLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Map<MLElement<any, any>, boolean> {
	const labels = new Map<MLElement<any, any>, boolean>();
	for (const target of [el, ...getReferenceForwardingHosts(el)]) {
		const idAttr = target.getAttributeNode('id');
		for (const label of idAttr?.knownTexts ? getLabelsForIdOfTexts(target, idAttr.knownTexts) : []) {
			labels.set(label, false);
		}
		const id = getDOMValue(idAttr);
		const association = id ? getAssociationById(target, id) : 'none';
		if (!id || association === 'none') {
			continue;
		}
		for (const label of getLabelsForId(target, id)) {
			labels.set(label, association === 'known');
		}
	}
	return labels;
}

/**
 * Whether a reference to the ID resolves to the element. Of two elements that have the ID, it is the first. The markup
 * does not tell it when the first may not be rendered (`{#if a}<input id="x">{/if}`), nor when the two are in different
 * pieces of the markup of a file: two pieces of JSX may be two components.
 *
 * > If the attribute is specified and there is an element in the tree whose ID is equal to the value of the for attribute, and the first such element in tree order is a labelable element, then that element is the label element's labeled control.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#attr-label-for
 */
function getAssociationById(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
	id: string,
): Association {
	const rendered = new Set(getPrecedingElementsOfId(el, id).map(other => other.isRenderedWith(el)));
	if (rendered.has('always')) {
		return 'none';
	}
	return rendered.has('maybe') ? 'unknown' : 'known';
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
		if (label.attributeMayBeSetByCode('for') || control.mayHaveUnknownAttribute('id')) {
			return 'unknown';
		}
		const idAttr = control.getAttributeNode('id');
		if (!forAttr.isDynamicValue && !idAttr?.isDynamicValue) {
			return 'none';
		}
		const textsOfFor = getTexts(forAttr);
		// A `for` that is one expression may be `undefined`, where the control in the `label` is the labeled one
		if (!textsOfFor) {
			return 'unknown';
		}
		const textsOfId = idAttr && getTexts(idAttr);
		return textsOfId === undefined || (textsOfId && mayBeSameText(textsOfFor, textsOfId)) ? 'unknown' : 'none';
	}
	const walk = walkToControl(label, control);
	if (walk.end === 'other-control') {
		return 'none';
	}
	// The walk does not meet a control that the component does not render where it is written
	return walk.end === 'control' && walk.isKnown && !label.mayHaveUnknownAttribute('for') ? 'known' : 'unknown';
}

/** The texts that are known of a value: one if it is known, and `undefined` if nothing of it is */
function getTexts(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<any, any>,
): readonly string[] | undefined {
	return attr.isDynamicValue ? attr.knownTexts : [attr.value];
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
	label: MLElement<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	control: MLElement<any, any>,
): Walk {
	let isKnown = true;
	for (const node of getRenderedDescendants(label)) {
		if (node === control) {
			return { end: 'control', isKnown };
		}
		const rendered = node.isRenderedWith(control);
		if (rendered === 'never') {
			continue;
		}
		if (node.is(node.ELEMENT_NODE)) {
			const labelable = getLabelableState(node);
			if (labelable === 'matched' && rendered === 'always') {
				return { end: 'other-control', isKnown };
			}
			isKnown &&= labelable === 'unmatched' && !mayRenderControl(node);
		} else if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			// What is written in the block is a node of its own
			isKnown &&= !node.isUnread || node.rendersUnknownElement === false;
		}
	}
	return { end: null, isKnown };
}

/**
 * Whether the element may be labelable, or render a labelable element, without the markup telling it: a component that no
 * pretender resolved, or whose pretender says so, a custom element (a form-associated one is labelable), and a slot.
 */
function mayRenderControl(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	return (
		el.isUnresolvedComponent() ||
		rendersUnknownNode(el) ||
		(el.elementType === 'web-component' && el.pretenderContext?.type !== 'pretender') ||
		el.localName === 'slot'
	);
}

/**
 * What the element holds as it is rendered, in tree order: of a component that has a pretender, what it renders around the
 * children given to it. The content of a `template` element is a tree of its own.
 */
function* getRenderedDescendants(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): Iterable<MLChildNode<any, any>> {
	if (el.isHTMLTemplateElement) {
		return;
	}
	for (const node of getRenderedChildrenOfEveryBranch(el)) {
		yield node;
		if (node.is(node.ELEMENT_NODE) && !node.isRenderedAway) {
			yield* getRenderedDescendants(node);
		}
	}
}
