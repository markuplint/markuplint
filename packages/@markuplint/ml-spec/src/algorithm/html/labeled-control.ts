/**
 * @module
 *
 * Which `label` elements name an element. The computation of an accessible name and the rules read it from here.
 *
 * A label names one element: the one that `for` refers to, and not a control in the label, or, without `for`, the first
 * control in the label.
 *
 * > If the attribute is specified and there is an element in the tree whose ID is equal to the value of the `for` attribute, and the first such element in tree order is a labelable element, then that element is the `label` element's labeled control.
 *
 * > If the `for` attribute is not specified, but the `label` element has a labelable element descendant, then the first such descendant in tree order is the `label` element's labeled control.
 *
 * The markup may not tell which element that is: a `for` or an `id` that code gives, an element before it that a branch
 * may leave out (`{a ? <input /> : <textarea />}`). The label may name the element then, and `isKnown` is `false`.
 *
 * A custom element can have a label when it is form-associated, which only its class tells. It is taken for one that is
 * not, as the rules on labels take it (`label-for-references-labelable`).
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#labeled-control
 */

import type { MatchState } from '../../utils/match-state.js';
import type { AccnameElement, AccnameResolver } from '../aria/accname/types.js';

import { asciiLowerCase } from '@markuplint/shared';

import { XHTML_NAMESPACE } from '../../const/index.js';
import { getElementsInTreeOrder, getQueryableRoot } from '../aria/id-reference.js';
import { isWrittenAttrUnknown, mayAttrBeSetByCode } from '../dom/has-unknown-id.js';
import { getTreeParentElement } from '../dom/tree-boundary.js';

/**
 * The elements of HTML that can have a label.
 *
 * @see https://html.spec.whatwg.org/multipage/forms.html#category-label
 */
const LABELABLE: ReadonlySet<string> = new Set([
	'button',
	'input',
	'meter',
	'output',
	'progress',
	'select',
	'textarea',
]);

/**
 * What `@markuplint/ml-core` tells of an element besides the DOM: its descendants in every branch of a conditional
 * block (`elementsInTreeOrder`), and whether it is rendered where another element is (`isRenderedWith`). A DOM has
 * neither: every element of it is rendered.
 */
type MLElementLike = AccnameElement & {
	readonly elementsInTreeOrder?: () => Iterable<MLElementLike>;
	readonly isRenderedWith?: (other: AccnameElement) => 'always' | 'maybe' | 'never';
};

/**
 * A `label` element that names an element, or may name it.
 *
 * @template E - The type of the element
 */
export type LabelOfElement<E = AccnameElement> = {
	readonly label: E;
	/** `false` when the markup does not tell whether the label names the element or another one */
	readonly isKnown: boolean;
};

/**
 * The labels that name the element, or may name it: those that refer to it, and the one that it is in.
 *
 * > Labelable elements and all `input` elements have a live `NodeList` object associated with them that represents the list of `label` elements, in tree order, whose labeled control is the element in question.
 *
 * @param el - An element
 * @param resolver - The lookups in the tree of the element
 * @returns The labels in tree order, empty for an element that cannot have one
 * @see https://html.spec.whatwg.org/multipage/forms.html#dom-lfe-labels
 */
export function getLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	resolver: Pick<AccnameResolver, 'getElementById' | 'getLabelsForId'>,
): readonly LabelOfElement[] {
	if (isLabelable(el) === 'unmatched') {
		return [];
	}
	const referring = getReferringLabels(el, resolver);
	const around = findLabelAround(el);
	if (!around) {
		return referring;
	}
	return referring.length === 0 ? [around] : inTreeOrder([...referring, around], el);
}

function getReferringLabels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	resolver: Pick<AccnameResolver, 'getElementById' | 'getLabelsForId'>,
): readonly LabelOfElement[] {
	if (!el.id) {
		return [];
	}
	const first = resolver.getElementById(el.id, el);
	const firstIsRendered = first && first !== el ? isRenderedWith(first, el) : 'never';
	if (firstIsRendered === 'always') {
		return [];
	}
	const isKnown = firstIsRendered === 'never' && !isAttrUnknown(el, 'id');
	return resolver
		.getLabelsForId(el.id, el)
		.map(label => ({ label, isKnown: isKnown && !isAttrUnknown(label, 'for') }));
}

/**
 * The closest `label` that the element is in and that names it, or may name it. The ancestors are those of its own
 * tree, so a `label` around a `template` element does not name a control in its content.
 */
function findLabelAround(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): LabelOfElement | null {
	let ancestor = getTreeParentElement(el);
	while (ancestor) {
		const names = ancestor.localName === 'label' ? namesDescendant(ancestor, el) : 'unmatched';
		if (names !== 'unmatched') {
			return { label: ancestor, isKnown: names === 'matched' };
		}
		ancestor = getTreeParentElement(ancestor);
	}
	return null;
}

function namesDescendant(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	label: AccnameElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): MatchState {
	if (isAttrUnknown(label, 'for')) {
		return 'unknown';
	}
	if (label.hasAttribute('for')) {
		// A label whose `for` is the known `id` of the element is one of those that refer to it
		return isAttrUnknown(el, 'id') ? 'unknown' : 'unmatched';
	}
	let names: MatchState = 'matched';
	for (const descendant of getDescendants(label)) {
		if (descendant === el) {
			return names;
		}
		const labelable = isLabelable(descendant);
		const rendered = labelable === 'unmatched' ? 'never' : isRenderedWith(descendant, el);
		if (rendered === 'never') {
			continue;
		}
		if (labelable === 'matched' && rendered === 'always') {
			return 'unmatched';
		}
		names = 'unknown';
	}
	return 'unknown';
}

function* getDescendants(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElementLike,
): Iterable<AccnameElement> {
	if (el.elementsInTreeOrder) {
		yield* el.elementsInTreeOrder();
		return;
	}
	for (const child of el.children) {
		yield child;
		yield* getDescendants(child);
	}
}

function isRenderedWith(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElementLike,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: AccnameElement,
) {
	return el.isRenderedWith?.(other) ?? 'always';
}

function isLabelable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): MatchState {
	if (el.namespaceURI !== XHTML_NAMESPACE || !LABELABLE.has(el.localName)) {
		return 'unmatched';
	}
	if (el.localName !== 'input') {
		return 'matched';
	}
	if (isAttrUnknown(el, 'type')) {
		return 'unknown';
	}
	return asciiLowerCase(el.getAttribute('type') ?? '') === 'hidden' ? 'unmatched' : 'matched';
}

/**
 * Whether the markup does not tell what the element has for an attribute, which is written or may be set by code.
 */
function isAttrUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
	name: string,
): boolean {
	if (!el.hasAttribute(name)) {
		return mayAttrBeSetByCode(el as Element, name);
	}
	return 'getAttributeNode' in el && isWrittenAttrUnknown(el as Element, name);
}

/**
 * The labels in tree order. One that is not in the tree of the element (a label of a shadow host that forwards its
 * references) comes last.
 */
function inTreeOrder(
	labels: readonly LabelOfElement[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: AccnameElement,
): readonly LabelOfElement[] {
	const root = el.getRootNode ? getQueryableRoot(el as Element) : null;
	const positions = getPositions(root ? getElementsInTreeOrder(root) : []);
	const positionOf = ({ label }: LabelOfElement) => positions.get(label) ?? positions.size;
	return labels.toSorted((a, b) => positionOf(a) - positionOf(b));
}

/**
 * The root of `@markuplint/ml-core` hands over the same list each time, and every control of a form may ask for it.
 */
const positionsOfList = new WeakMap<Iterable<AccnameElement>, ReadonlyMap<AccnameElement, number>>();

function getPositions(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: Iterable<AccnameElement>,
): ReadonlyMap<AccnameElement, number> {
	let positions = positionsOfList.get(elements);
	if (!positions) {
		positions = new Map([...elements].map((element, position) => [element, position]));
		positionsOfList.set(elements, positions);
	}
	return positions;
}
