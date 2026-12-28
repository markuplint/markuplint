import { XHTML_NAMESPACE } from '../../const/dom.js';

/**
 * @module
 *
 * The parent of an element as the DOM sees it, for the algorithms that walk up from an element.
 *
 * The algorithms of this package are written against the DOM `Element`, where `parentElement`
 * stops at the boundary of a tree: the parent element of a node whose parent is not an element
 * (a document fragment, such as the content of a `template` element or a shadow root) is `null`.
 * `@markuplint/ml-core` hands them its own elements, whose `parentElement` is the syntactical
 * parent: the syntax tree has no other place for the content of a `template` element than its
 * children, so the top of the content has the `template` element as its parent element, a child
 * given to a component has the component, whatever the component renders it in, and a child of an
 * element that the framework renders away has that element. The parent that the
 * DOM has is `MLNode#treeParentElement` there. An element that has none (an adapter that tells its
 * tree by `getRootNode()`) is in one tree with its parent when the two roots are the same, as they are
 * in a real DOM.
 *
 * Which helper a walk takes depends on what it follows:
 *
 * - {@link getTreeParentElement} follows a relation that the DOM defines in the tree, such as
 *   the ancestor `label` elements of a labelable element (`findAncestorLabels`, the one walk of
 *   this package that does not follow the accessibility tree).
 * - {@link getComposedParentElement} follows what the accessibility tree is built from. Its
 *   content is the flat tree: the content of a shadow root is rendered in its host, so the
 *   elements above it are the host and the ancestors of the host. The content of an ordinary
 *   `template` element is not rendered, and where it is inserted is not known from the markup,
 *   so a walk ends at its top.
 * - The HTML heading-offset walk (`getComputedHeadingOffset` in `algorithm/html/computed-heading-level.ts`)
 *   uses {@link getTreeParentElement} and, at the top of a shadow root, the host — like the shadow
 *   step of {@link getComposedParentElement}, but without slot reassignment. The HTML algorithm
 *   names the parent element and the shadow host, not the flat tree.
 *
 * A `template` element that may have a declarative shadow root but whose attachment is not known
 * from the markup (a host that is not in the file, a component, or a dynamic `shadowrootmode`),
 * or that fails to attach one, is treated as an ordinary `template` element: a walk ends at the
 * top of its content.
 *
 * The flat tree renders a light child of a shadow host where the `slot` element that takes it is,
 * so the parent of the child is that `slot`: `getFlatTreeSlot()` of `@markuplint/ml-core` tells it
 * (the named slot assignment of the shadow root). A child that no slot takes is not rendered, so a
 * walk ends there as it does at the top of the content of an ordinary `template` element. Where the
 * assignment is not known (`undefined`: manual assignment, a name written as code, a slot of a
 * framework), the walk goes to the host as it does for any other child. The `slot` element itself
 * is an element that is not mapped to the accessibility tree, which the algorithms of this package
 * pass through (`isSlotElement`): its children are the children of what is above it.
 *
 * Known limitation: a walk from the top of the shadow root goes to the host and does not model where
 * the `slot` sits in the shadow root, so the elements of the shadow root that are above the `slot` are
 * not between the host and a light child the `slot` takes. The fallback content of a slot that takes
 * nodes is not rendered either, and a walk from it still goes through the `slot`.
 *
 * @see https://dom.spec.whatwg.org/#find-a-slot
 * @see https://dom.spec.whatwg.org/#find-flattened-slotables
 * @see https://dom.spec.whatwg.org/#parent-element
 * @see https://dom.spec.whatwg.org/#concept-shadow-including-ancestor
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
 */

/** DOM `Node.DOCUMENT_FRAGMENT_NODE` */
const DOCUMENT_FRAGMENT_NODE = 11;

/**
 * What the helpers read of an element: the DOM `Element`, and `MLElement` of `@markuplint/ml-core`.
 * An element without `getRootNode` (an adapter that has no notion of a tree boundary) is in one
 * tree with its parent element.
 */
type TreeElement = {
	readonly parentElement: unknown;
	readonly treeParentElement?: unknown;
	getRootNode?(): unknown;
};

/**
 * What {@link getComposedParentElement} reads besides {@link TreeElement}: the slot that places the
 * element in the flat tree. `null` is an element of a shadow host that no slot takes (not rendered),
 * `undefined` an element that is not one or whose assignment is not known.
 *
 * @template P - The type of the parent element the element reads
 */
type FlatTreeElement<P extends TreeElement> = {
	readonly parentElement: P | null;
	readonly treeParentElement?: P | null;
	getRootNode?(): unknown;
	getFlatTreeSlot?(): P | null | undefined;
};

/**
 * The parent element of an element in its own tree, which is what the DOM calls `parentElement`:
 * `null` at the top of the content of a `template` element or of a shadow root, even where the
 * `parentElement` of the element implementation is the `template` element, the element that a
 * component renders a child given to it in, and the one around an element that is rendered away
 * ({@link isRenderedAway}).
 *
 * @template P - The type of the parent element the element reads
 * @param el - The element to start from
 * @returns The parent element, or `null` when the element is at the top of its tree
 */
export function getTreeParentElement<P extends TreeElement>(el: {
	readonly parentElement: P | null;
	readonly treeParentElement?: P | null;
	getRootNode?(): unknown;
}): P | null {
	if (el.treeParentElement !== undefined) {
		return el.treeParentElement;
	}
	const parent = el.parentElement;
	if (!parent) {
		return null;
	}
	// Without a tree on either side there is no boundary between them
	if (!parent.getRootNode || !el.getRootNode) {
		return parent;
	}
	return parent.getRootNode() === el.getRootNode() ? parent : null;
}

/**
 * The child elements of an element in its tree, the other direction of {@link getTreeParentElement}: those that
 * `@markuplint/ml-core` tells to be there as the element is rendered (`MLElement#treeChildren`), where `children` are the
 * ones that are written in it. The elements in every branch of a condition are among them.
 *
 * @template E - The type of the element
 * @param el - The parent element
 * @returns The child elements
 */
export function getTreeChildElements<E extends object>(el: {
	readonly children: Iterable<E>;
	readonly treeChildren?: Iterable<E>;
}): readonly E[] {
	return [...(el.treeChildren ?? el.children)];
}

/**
 * The parent element of an element as the accessibility tree is built: the parent element in its own
 * tree, or, at the top of a shadow root, the host of the shadow root. `null` at the top of the content
 * of an ordinary `template` element, and at the top of a document or of any other root that is not a
 * shadow root. For a light child of a shadow host, the slot that takes it, or `null` when none does.
 *
 * @template P - The type of the parent element the element reads
 * @param el - The element to start from
 * @returns The parent element or the shadow host, or `null` when the walk ends
 */
export function getComposedParentElement<P extends TreeElement>(el: FlatTreeElement<P>): P | null {
	const slot = el.getFlatTreeSlot?.();
	if (slot !== undefined) {
		return slot;
	}
	const parent = getTreeParentElement(el);
	if (parent) {
		return parent;
	}
	const root = el.getRootNode?.();
	if (isShadowRoot<P>(root)) {
		return root.host;
	}
	return null;
}

/**
 * Whether a root is a shadow root: a document fragment that has a host.
 * The shadow root of `@markuplint/ml-core` is not a `ShadowRoot` of the DOM by class, and the
 * content of an ordinary `template` element is a document fragment that has no host.
 *
 * @template P - The type of the host
 * @param root - The root of a tree
 * @returns `true` if the root has a host element
 */
export function isShadowRoot<P = unknown>(root: unknown): root is { readonly host: P } {
	return (
		typeof root === 'object' &&
		root !== null &&
		'nodeType' in root &&
		root.nodeType === DOCUMENT_FRAGMENT_NODE &&
		'host' in root
	);
}

/**
 * Whether an element is a `slot` element of the HTML namespace, which the accessibility tree does not
 * map: it has no role of its own, and what it renders (the nodes assigned to it, or its children)
 * belongs to the parent of the `slot`. A walk up the ancestors of the accessibility tree that reads
 * roles passes through it. The walks that read an attribute of the ancestors (`hidden`, `aria-hidden`)
 * do not skip it: what a `slot` that has them renders is hidden as well.
 *
 * It does not look at `MLParser#slotElement` on purpose: the `slot` of a framework (Vue, Svelte, Astro)
 * is replaced with what it is given, so it is no element of the accessibility tree either, and the
 * pass-through is right for it too. Which `slot` has an assignment is `MLElement#getAssignedNodes` of
 * `@markuplint/ml-core`, which does look at it.
 *
 * > No corresponding role
 *
 * @param el - An element
 * @returns `true` for the `slot` element of the HTML namespace
 * @see https://w3c.github.io/html-aam/#el-slot
 * @see https://dom.spec.whatwg.org/#find-flattened-slotables
 */
export function isSlotElement(el: { readonly localName: string; readonly namespaceURI?: string | null }): boolean {
	return el.localName === 'slot' && el.namespaceURI === XHTML_NAMESPACE;
}

/**
 * Whether an element is a `datalist`. The page does not render it, nor what is in it: the browser shows its options as
 * the suggestions of the controls that refer to it.
 *
 * @param el - An element
 * @returns `true` for the `datalist` element of the HTML namespace
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-datalist-element
 * > In the rendering, the datalist element represents nothing and it, along with its children, should be hidden.
 */
export function isDatalistElement(el: { readonly localName: string; readonly namespaceURI?: string | null }): boolean {
	return el.localName === 'datalist' && el.namespaceURI === XHTML_NAMESPACE;
}

/**
 * Whether an element is not rendered: it is a light child of a shadow host, and no slot of the shadow
 * root takes it (`getFlatTreeSlot()` is `null`). The flat tree has no place for it, so it is not in the
 * accessibility tree either, whatever its host is.
 *
 * @param el - An element
 * @returns `true` for an element that is known not to be rendered
 * @see https://dom.spec.whatwg.org/#find-flattened-slotables
 */
export function isNotRendered(el: object): boolean {
	// The DOM `Element` has no `getFlatTreeSlot`: only the element of `@markuplint/ml-core` knows it
	return (el as { getFlatTreeSlot?(): unknown }).getFlatTreeSlot?.() === null;
}

/**
 * Whether the framework or the template engine renders an element away and renders its children in its
 * place (`MLElement#isRenderedAway` of `@markuplint/ml-core`): a fragment such as JSX's `<>`, Vue's
 * `<template>` that has `v-if`, `v-else-if`, `v-else`, `v-for` or `v-slot`, and a component that a pretender
 * resolves to a fragment. It is no element of the output, so it is no element of the accessibility tree either: a
 * walk up the ancestors that reads roles passes through it as it does a `slot` ({@link isSlotElement}).
 *
 * The DOM `Element` has no such notion: only the element of `@markuplint/ml-core` knows it, as with
 * {@link isNotRendered}.
 *
 * @param el - An element
 * @returns `true` for an element that is known to be rendered away
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vIf.ts#transformIf
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vFor.ts#transformFor
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vSlot.ts#buildSlots
 */
export function isRenderedAway(el: object): boolean {
	return (el as { isRenderedAway?: unknown }).isRenderedAway === true;
}

/**
 * Whether the children of an element are rendered in its place: it is rendered away ({@link isRenderedAway}), or it is a
 * component that renders what it is given (`MLElement#isPassThroughComponent` of `@markuplint/ml-core`: `Transition` of
 * Vue).
 *
 * @param el - An element
 * @returns `true` for an element that is known to be no element of the output
 */
export function isReplacedByChildren(el: object): boolean {
	return isRenderedAway(el) || (el as { isPassThroughComponent?: unknown }).isPassThroughComponent === true;
}

/**
 * Whether an element is a component that renders an element that the markup does not tell
 * (`MLElement#rendersUnknownElement` of `@markuplint/ml-core`), or more than one: what it is given has parents that
 * are not known, up to the component itself. Any chain of roles may be there, so an algorithm that asks the ancestors for
 * a role cannot decide past it (`mayMatchContextRole`).
 *
 * The DOM `Element` has no such notion: only the element of `@markuplint/ml-core` knows it, as with
 * {@link isNotRendered}.
 *
 * @param el - An element
 * @returns `true` for a component whose output is not known
 */
export function rendersUnknownElement(el: object): boolean {
	return (el as { rendersUnknownElement?: unknown }).rendersUnknownElement === true;
}

/**
 * The parent element of an element in the accessibility tree: the composed parent element
 * ({@link getComposedParentElement}) with the `slot` elements ({@link isSlotElement}), the elements the
 * framework renders away ({@link isRenderedAway}), and the components that the language says render what they are
 * given (`MLElement#isPassThroughComponent` of `@markuplint/ml-core`: `Transition` of Vue) passed through. The walks
 * that read the roles of the ancestors take it; the walks that read an attribute of the ancestors take
 * {@link getComposedParentElement}, as what a `slot` that has `hidden` renders is hidden.
 *
 * It may be a component whose output is not known: see {@link rendersUnknownElement}.
 *
 * @template E - The type of the element
 * @param el - The element to start from
 * @returns The parent element, or `null` when the walk ends
 */
export function getAccessibilityParentElement<
	E extends {
		readonly parentElement: E | null;
		readonly treeParentElement?: E | null;
		readonly localName: string;
		readonly namespaceURI?: string | null;
		readonly isRenderedAway?: boolean;
		getRootNode?(): unknown;
		getFlatTreeSlot?(): E | null | undefined;
	},
>(el: E): E | null {
	let parent = getComposedParentElement(el);
	while (parent && (isSlotElement(parent) || isReplacedByChildren(parent))) {
		parent = getComposedParentElement(parent);
	}
	return parent;
}
