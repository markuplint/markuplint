import type { QueryableRoot } from './id-reference.js';
import type { ARIAVersion, MLMLSpec } from '../../types/index.js';

import { splitOnAsciiWhitespace } from '@markuplint/shared';

import { answerForAnyName, getAnswers, keepIfSettled, memoizeAnswer } from '../../utils/answer-memo.js';
import { isWrittenAttrUnknown, mayAttrBeSetByCode } from '../dom/has-unknown-id.js';
import { isInvisibleByStyle } from '../dom/inline-style.js';
import { hidesSubtreeByMarkup } from '../dom/is-hidden-by-markup.js';
import {
	getAccessibilityParentElement,
	getComposedParentElement,
	getTreeChildElements,
	isNotRendered,
} from '../dom/tree-boundary.js';
import { getExplicitRole } from './get-explicit-role.js';
import { getImplicitRole } from './get-implicit-role.js';
import { getElementsInTreeOrder, getQueryableRoot, getReferencedElement } from './id-reference.js';
import { isPresentational } from './is-presentational.js';
import { isAriaTrue } from './is-aria-true.js';

/**
 * @module
 *
 * The ownership that `aria-owns` adds to the accessibility tree: an element that an `aria-owns`
 * refers to is an accessibility child of the element that refers to it, not of its DOM parent.
 *
 * > If an element has both aria-owns and DOM children then the order of the accessibility children
 * > with respect to the parent/child relationship is the DOM children first, then the elements
 * > referenced in aria-owns.
 *
 * > Authors MUST ensure that an element's ID is not specified in more than one other element's
 * > aria-owns attribute at any time. In other words, an element can have only one explicit owner.
 * > Authors MUST NOT create circular references with aria-owns. In the case of authoring error with
 * > aria-owns, the user agent MAY ignore some aria-owns element references in order to build a
 * > consistent model of the content.
 *
 * > aria-owns is resolved in the order it is encountered in the DOM.
 *
 * > User agents MUST NOT resolve aria-owns when it is set on an element that has been excluded from
 * > the accessibility tree.
 *
 * > User agents MUST NOT resolve aria-owns when it references an element that is, or has a DOM
 * > ancestor that is, hidden from all users.
 *
 * So the owner of an element is the first element in tree order whose `aria-owns` lists the ID of the
 * element and is resolved; a later element that lists it is ignored. A reference that is part of a
 * cycle of the tree (a parent is an owner when it has one, and the DOM parent otherwise) is ignored,
 * every reference of the cycle alike, so the tree does not depend on which element is asked about
 * first. Ignoring them gives the elements of the cycle their DOM parents, which can close another
 * cycle through the references left, so the references are removed until no cycle is left.
 *
 * Elements of which a render may leave one out, such as those of a `v-if` and its `v-else`, do not own one element at
 * the same time. `@markuplint/ml-core` tells them (`MLElement#isRenderedWith`), and a later one owns the element as well
 * unless one before it is in every render that has it. The parent of the element is the first of its owners.
 *
 * An ID is looked up as `id-reference.ts` describes, among the elements of the tree and the ones that a
 * component renders there, which the root of `@markuplint/ml-core` tells (`getElementsInTreeOrder`); an
 * element that a component renders may own and be owned as well. Being hidden from all users is read from the
 * markup of the element and its ancestors of the flat tree, as `isExposed` reads it: the `hidden`
 * attribute, an inline style of `display: none` or `visibility: hidden`, or a light child that no slot
 * takes. Those, `aria-hidden="true"`, and an ancestor whose role has presentational children exclude an
 * owner; `aria-hidden` does not hide the element an `aria-owns` refers to, as it does not hide an
 * element from all users. A style sheet is not read. The role of an ancestor is its explicit role, or
 * its implicit role when it has none or has `none` / `presentation`: the presentational children of a
 * role come from the role alone, and reading the computed role would ask for this ownership again. An implicit role asks for
 * it all the same when a condition of the ARIA spec reads the role of an ancestor (`:role(table) td`): that role is computed
 * as if there were no `aria-owns`, whose ownership is what is being told.
 *
 * The ownership of a tree is computed once and kept for its root as soon as the elements of the tree
 * are settled (`answer-memo.ts`): the tree that `@markuplint/ml-core` builds does not change while it
 * is linted (a fix edits the source, which is parsed again into a new tree), and every walk of the
 * accessibility tree asks for it. The references as they are written, which do not depend on the
 * specification, are kept apart from the ownership a user agent resolves, which does.
 *
 * @see https://w3c.github.io/aria/#aria-owns
 */

/**
 * What of one tree refers to others.
 */
type Referrers = {
	/** The elements with `aria-owns`, in tree order */
	readonly elements: readonly Element[];
	/** Every ID that they list */
	readonly ids: ReadonlySet<string>;
};

/**
 * The references of one tree as the markup writes them.
 */
type WrittenReferences = {
	/** The first element in tree order whose `aria-owns` lists each element, hidden or not */
	readonly writtenOwnerOf: ReadonlyMap<Element, Element>;
	/**
	 * The first element in tree order whose `aria-owns` the markup tells and lists each element whose `id` the markup
	 * tells (`isWrittenAttrUnknown`): the references that are known to be there
	 */
	readonly knownOwnerOf: ReadonlyMap<Element, Element>;
	/** Every element whose reference {@link WrittenReferences.knownOwnerOf} chooses the first one of, in tree order */
	readonly knownReferrersOf: ReadonlyMap<Element, readonly Element[]>;
	/** {@link WrittenReferences.knownOwnerOf} without the references that are part of a cycle */
	readonly acyclicWrittenOwnersOf: OwnersOf;
	/** The elements whose reference in {@link WrittenReferences.knownOwnerOf} is part of a cycle */
	readonly circularTargets: ReadonlySet<Element>;
	/** The targets of the references that the markup does not tell: an `aria-owns` or an `id` that is not known */
	readonly mayBeOwnedByUnknown: ReadonlySet<Element>;
	/**
	 * Whether an `aria-owns` may list IDs that the markup does not tell: its value is not known until it is rendered,
	 * a spread attribute may override it, the component may take it for itself, or code may set it where it is not
	 * written. Then every element with an `id`, or whose `id` code may set, may be
	 * owned by it.
	 */
	readonly unknownIdsMayBeOwned: boolean;
};

/**
 * The ownership a user agent resolves in one tree.
 */
type Ownership = {
	readonly ownersOf: OwnersOf;
	/** The elements each owner owns, in the order its `aria-owns` lists them */
	readonly ownedBy: ReadonlyMap<Element, readonly Element[]>;
};

/**
 * The ownership while it is being computed: the tree as the DOM gives it.
 */
const NO_OWNERSHIP: Ownership = { ownersOf: new Map(), ownedBy: new Map() };

/**
 * The owners of each owned element, in tree order: more than one only when no render has to have them all
 */
type OwnersOf = ReadonlyMap<Element, readonly Element[]>;

const referrersOfRoot = new WeakMap<QueryableRoot, Map<string, Referrers>>();
const writtenOfRoot = new WeakMap<QueryableRoot, WrittenReferences>();
const ownershipOfRoot = new WeakMap<QueryableRoot, WeakMap<MLMLSpec, Map<string, Ownership>>>();

/**
 * The element whose `aria-owns` makes `el` its accessibility child, or `null` when no `aria-owns`
 * resolves to `el` (see the module comment for the order, the cycles and the excluded elements).
 *
 * @param el - The element that may be owned
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns The owner, or `null`
 */
export function getAriaOwner(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): Element | null {
	// Most elements are not referred to, which is told without the references being resolved: every ancestor of an element
	// is asked, and until the elements are settled the references would be resolved again for each
	const id = el.getAttribute('id');
	return id && getReferrers(el)?.ids.has(id)
		? (getOwnership(el, specs, version)?.ownersOf.get(el)?.[0] ?? null)
		: null;
}

/**
 * The elements that the `aria-owns` of `el` makes its accessibility children, in the order the
 * attribute lists them: the ones whose owner ({@link getAriaOwner}) is `el`, and those of which `el` is the owner in a
 * render that leaves that one out.
 *
 * @param el - The element that may own elements
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns The owned elements, or an empty array
 */
export function getAriaOwnedElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): Element[] {
	return el.hasAttribute('aria-owns') ? [...(getOwnership(el, specs, version)?.ownedBy.get(el) ?? [])] : [];
}

/**
 * The child nodes of `el` in the accessibility tree with `aria-owns` resolved: its child nodes
 * without the elements that another element owns through `aria-owns`, then the elements that its own
 * `aria-owns` makes its children ({@link getAriaOwnedElements}). A node that is not an element is kept
 * as it is.
 *
 * @template N - The type of the child nodes
 * @param el - The element whose children to list
 * @param childNodes - Its child nodes before `aria-owns` moves any
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns The child nodes
 */
export function resolveAriaOwnsChildren<N extends object>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	childNodes: readonly N[],
	specs: MLMLSpec,
	version: ARIAVersion,
): (N | Element)[] {
	// A child is looked up in its own tree: the children of a shadow host are those of its shadow root
	const kept = childNodes.filter(child => {
		if (!isElement(child)) {
			return true;
		}
		const owner = getAriaOwner(child, specs, version);
		return owner === null || owner === el;
	});
	const owned = getAriaOwnedElements(el, specs, version).filter(owned => !kept.includes(owned as unknown as N));
	return [...kept, ...owned];
}

/**
 * The child elements of `el` in the accessibility tree with `aria-owns` resolved
 * ({@link resolveAriaOwnsChildren}).
 *
 * @param el - The element whose children to list
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns The child elements
 */
export function getOwnedChildElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): Element[] {
	return resolveAriaOwnsChildren(el, getTreeChildElements<Element>(el), specs, version) as Element[];
}

/**
 * The parent of an element in the accessibility tree with `aria-owns` resolved: the owner when an
 * `aria-owns` resolves to the element ({@link getAriaOwner}), otherwise the parent the DOM gives
 * ({@link getAccessibilityParentElement}).
 *
 * @param el - The element to start from
 * @param specs - The full markup language specification
 * @param version - The ARIA specification version to use
 * @returns The parent element, or `null` when the walk ends
 */
export function getOwningParentElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): Element | null {
	return getAriaOwner(el, specs, version) ?? getAccessibilityParentElement(el);
}

/**
 * The element that an ID in the `aria-owns` of `referrer` refers to: the first element in tree order
 * with the ID in the tree of `referrer`.
 *
 * @param referrer - The element that has the `aria-owns`
 * @param id - An ID that its `aria-owns` lists
 * @returns The element, or `null` when no element in the tree has the ID
 */
export function getAriaOwnsTarget(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	referrer: Element,
	id: string,
): Element | null {
	return getReferencedElement(referrer, id);
}

/**
 * Whether the reference from the `aria-owns` of `referrer` to `target` is circular: `target` is
 * `referrer` itself, or an ancestor of `referrer` in the accessibility tree, so owning it would make
 * `referrer` its own ancestor.
 *
 * > Authors MUST NOT create circular references with aria-owns.
 *
 * It reads the markup as the author wrote it: every `aria-owns` counts (the first element in tree order that lists an
 * ID), including the ones on an excluded element, which {@link getAriaOwner} does not resolve. A reference that the
 * markup does not tell (an `aria-owns` or an `id` whose value is not known until it is rendered, a prop that a
 * component may take for itself, or one that a spread attribute may override) is not known to be there, so a cycle is
 * reported only through references that are, and an element that such a reference may own has a parent that is not
 * known: no cycle is decided through it. The references that are part of a cycle are removed until none is, as
 * {@link getAriaOwner} does, and every reference removed on the way is circular: one that closes a cycle only once another
 * cycle is broken is reported as well. A later element that lists an ID that an earlier one lists is circular when
 * `target` is its ancestor in the tree that is left.
 *
 * @param referrer - The element that has the `aria-owns`
 * @param target - The element that its `aria-owns` refers to
 * @returns `true` for a circular reference
 * @see https://w3c.github.io/aria/#aria-owns
 */
export function isCircularAriaOwnsReference(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	referrer: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	target: Element,
): boolean {
	// An element whose `id` the markup does not tell is not known to be the one that the ID refers to
	if (isWrittenAttrUnknown(target, 'id')) {
		return false;
	}
	if (referrer === target) {
		return true;
	}
	const written = getWrittenReferences(referrer);
	if (written?.knownOwnerOf.get(target) === referrer) {
		return written.circularTargets.has(target);
	}
	const visited = new Set<Element>();
	let ancestor: Element | null = referrer;
	while (ancestor && !visited.has(ancestor)) {
		if (ancestor === target) {
			return true;
		}
		// An element that a reference the markup does not tell may own has a parent that is not known
		if (written && mayBeOwnedByUnknownReference(written, ancestor)) {
			return false;
		}
		visited.add(ancestor);
		ancestor = written?.acyclicWrittenOwnersOf.get(ancestor)?.[0] ?? getAccessibilityParentElement(ancestor);
	}
	return false;
}

/**
 * The first element in tree order whose `aria-owns` lists the ID of `target`, as the markup writes it:
 * an element that is excluded from the accessibility tree counts. The ones after it specify the ID in
 * more than one element's `aria-owns`.
 *
 * @param target - The element that may be referred to
 * @returns The element, or `null` when no `aria-owns` lists it (an element that lists its own ID does
 * not count)
 * @see https://w3c.github.io/aria/#aria-owns
 */
export function getFirstAriaOwnsReferrer(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	target: Element,
): Element | null {
	return getWrittenReferences(target)?.writtenOwnerOf.get(target) ?? null;
}

/**
 * The first element in tree order whose `aria-owns`, as far as the markup tells it, lists the ID of `target`: an
 * `aria-owns` or an `id` that the markup does not tell (its value is not known until it is rendered, a prop that a
 * component may take for itself, or one that a spread attribute may override) is not known to make a reference, and
 * is passed over. {@link getFirstAriaOwnsReferrer} counts it.
 *
 * @param target - The element that may be referred to
 * @param counts - Which elements are asked: one that a render may leave out where another one is does not refer to the
 * target at the same time
 * @returns The element, or `null` when no `aria-owns` that the markup tells lists it
 * @see https://w3c.github.io/aria/#aria-owns
 */
export function getFirstKnownAriaOwnsReferrer(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	target: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	counts: (referrer: Element) => boolean = () => true,
): Element | null {
	return (
		getWrittenReferences(target)
			?.knownReferrersOf.get(target)
			?.find(referrer => counts(referrer)) ?? null
	);
}

/**
 * Whether a reference that the markup does not tell may own the element ({@link WrittenReferences.mayBeOwnedByUnknown},
 * {@link WrittenReferences.unknownIdsMayBeOwned}): only an element with an `id` can be owned.
 *
 * @param written - The references of the tree
 * @param el - An element of the tree
 * @returns `true` if its owner is not known
 */
function mayBeOwnedByUnknownReference(
	written: Pick<WrittenReferences, 'mayBeOwnedByUnknown' | 'unknownIdsMayBeOwned'>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (written.mayBeOwnedByUnknown.has(el)) {
		return true;
	}
	return written.unknownIdsMayBeOwned && (el.hasAttribute('id') || mayAttrBeSetByCode(el, 'id'));
}

function isElement(node: object): node is Element {
	return (node as { nodeType?: number }).nodeType === 1;
}

function getWrittenReferences(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): WrittenReferences | null {
	const root = getQueryableRoot(el);
	return (
		root &&
		keepIfSettled(writtenOfRoot, root, el, () => computeWrittenReferences(root, getReferrers(el)?.elements ?? []))
	);
}

function getReferrers(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): Referrers | null {
	const root = getQueryableRoot(el);
	return (
		root &&
		memoizeAnswer(getAnswers(referrersOfRoot, root, el), root, 'referrers', () => {
			// The elements that a component renders are elements of the tree as well, in the order it renders them
			const elements = [...getElementsInTreeOrder(root)].filter(
				el => el.hasAttribute('aria-owns') && el.getRootNode() === root,
			);
			return { elements, ids: new Set(elements.flatMap(el => getOwnedIds(el))) };
		})
	);
}

function getOwnedIds(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	referrer: Element,
): readonly string[] {
	return splitOnAsciiWhitespace(referrer.getAttribute('aria-owns') ?? '');
}

function getOwnership(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): Ownership | null {
	const root = getQueryableRoot(el);
	if (!root) {
		return null;
	}
	const ofSpecs = keepIfSettled(ownershipOfRoot, root, el, () => new WeakMap());
	// The computation of a name may be what asks first: the role of an owner may depend on that name
	return memoizeAnswer(
		getAnswers(ofSpecs, specs, el),
		root,
		`ownership:${version}`,
		() => computeOwnership(getReferrers(el)?.elements ?? [], specs, version),
		() => NO_OWNERSHIP,
	);
}

function computeWrittenReferences(root: QueryableRoot, referrers: readonly Element[]): WrittenReferences {
	const writtenOwnerOf = new Map<Element, Element>();
	const knownReferrersOf = new Map<Element, Element[]>();
	const mayBeOwnedByUnknown = new Set<Element>();
	let unknownIdsMayBeOwned = false;
	for (const referrer of referrers) {
		// An `aria-owns` that the markup does not tell may list any ID: a value that code gives, one that a spread
		// may override, or a prop that the component may take for itself and render as another
		const ownsUnknown = isWrittenAttrUnknown(referrer, 'aria-owns');
		if (ownsUnknown) {
			unknownIdsMayBeOwned = true;
		}
		for (const id of getOwnedIds(referrer)) {
			const target = getReferencedElement(referrer, id);
			if (!target || target === referrer) {
				continue;
			}
			if (!writtenOwnerOf.has(target)) {
				writtenOwnerOf.set(target, referrer);
			}
			if (ownsUnknown || isWrittenAttrUnknown(target, 'id')) {
				mayBeOwnedByUnknown.add(target);
			} else {
				knownReferrersOf.set(target, [...(knownReferrersOf.get(target) ?? []), referrer]);
			}
		}
	}
	const mayOwnUnknown = (el: Element) => !el.hasAttribute('aria-owns') && mayAttrBeSetByCode(el, 'aria-owns');
	if ([...getElementsInTreeOrder(root)].some(el => mayOwnUnknown(el) && el.getRootNode() === root)) {
		unknownIdsMayBeOwned = true;
	}

	const knownOwnerOf = new Map(
		[...knownReferrersOf].flatMap(([target, [first]]) => (first ? [[target, first] as const] : [])),
	);
	const acyclicWrittenOwnersOf = new Map([...knownOwnerOf].map(([target, owner]) => [target, [owner]] as const));
	const circularTargets = removeCycles(acyclicWrittenOwnersOf, el =>
		mayBeOwnedByUnknownReference({ mayBeOwnedByUnknown, unknownIdsMayBeOwned }, el),
	);

	return {
		writtenOwnerOf,
		knownOwnerOf,
		knownReferrersOf,
		acyclicWrittenOwnersOf,
		circularTargets,
		mayBeOwnedByUnknown,
		unknownIdsMayBeOwned,
	};
}

function computeOwnership(referrers: readonly Element[], specs: MLMLSpec, version: ARIAVersion): Ownership {
	const ownersOf = new Map<Element, readonly Element[]>();
	for (const referrer of referrers) {
		// The `aria-owns` of an excluded element is not resolved, so it takes no part in the order
		if (isExcludedOwner(referrer, specs, version)) {
			continue;
		}
		for (const id of getOwnedIds(referrer)) {
			const target = getReferencedElement(referrer, id);
			if (!target || target === referrer || isHiddenFromAllUsers(target)) {
				continue;
			}
			const owners = ownersOf.get(target) ?? [];
			if (!owners.some(owner => owner === referrer || isInEveryRenderWith(owner, referrer))) {
				ownersOf.set(target, [...owners, referrer]);
			}
		}
	}

	removeCycles(ownersOf);

	const ownedBy = new Map<Element, Element[]>();
	for (const referrer of referrers) {
		for (const id of getOwnedIds(referrer)) {
			const target = getReferencedElement(referrer, id);
			if (!target || !ownersOf.get(target)?.includes(referrer)) {
				continue;
			}
			const owned = ownedBy.get(referrer) ?? [];
			if (!owned.includes(target)) {
				owned.push(target);
			}
			ownedBy.set(referrer, owned);
		}
	}

	return { ownersOf, ownedBy };
}

/**
 * Whether every render that has `other` has the element, as `@markuplint/ml-core` tells it. A DOM has both.
 */
function isInEveryRenderWith(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element & { readonly isRenderedWith?: (other: Element) => string },
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: Element,
): boolean {
	return typeof el.isRenderedWith !== 'function' || el.isRenderedWith(other) === 'always';
}

/**
 * Removes the references that are part of a cycle, until none is.
 *
 * @param ownersOf - The owners of each owned element, which loses the references that are removed
 * @param parentIsUnknown - Whether the parent of an element is not known (a reference that the markup does not tell
 * may own it): no cycle is decided through it
 * @returns The owned elements whose references were removed
 */
function removeCycles(
	ownersOf: Map<Element, readonly Element[]>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parentIsUnknown: (el: Element) => boolean = () => false,
): Set<Element> {
	const removed = new Set<Element>();
	for (;;) {
		const inCycle = [...ownersOf].flatMap(([target, owners]) =>
			owners
				.filter(owner => isSelfOrAncestor(target, owner, ownersOf, parentIsUnknown))
				.map(owner => ({ target, owner })),
		);
		if (inCycle.length === 0) {
			return removed;
		}
		for (const { target, owner } of inCycle) {
			const rest = (ownersOf.get(target) ?? []).filter(other => other !== owner);
			if (rest.length > 0) {
				ownersOf.set(target, rest);
			} else {
				ownersOf.delete(target);
			}
			removed.add(target);
		}
	}
}

/**
 * Whether `ancestor` is `el`, or above it through the owner of each element, or the parent of one that has none.
 */
function isSelfOrAncestor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	ownersOf: OwnersOf,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parentIsUnknown: (el: Element) => boolean,
): boolean {
	const visited = new Set<Element>();
	const queue = [el];
	for (const current of queue) {
		if (current === ancestor) {
			return true;
		}
		if (visited.has(current) || parentIsUnknown(current)) {
			continue;
		}
		visited.add(current);
		const parent = getAccessibilityParentElement(current);
		queue.push(...(ownersOf.get(current) ?? (parent ? [parent] : [])));
	}
	return false;
}

function isHiddenFromAllUsers(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (isInvisibleByStyle(el)) {
		return true;
	}
	let current: Element | null = el;
	while (current) {
		if (isNotRendered(current) || hidesSubtreeByMarkup(current)) {
			return true;
		}
		current = getComposedParentElement(current);
	}
	return false;
}

function isExcludedOwner(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	if (isInvisibleByStyle(el)) {
		return true;
	}
	let current: Element | null = el;
	while (current) {
		if (
			isNotRendered(current) ||
			hidesSubtreeByMarkup(current) ||
			isAriaTrue(current.getAttribute('aria-hidden'))
		) {
			return true;
		}
		const parent: Element | null = getComposedParentElement(current);
		if (parent && hasPresentationalChildren(parent, specs, version)) {
			return true;
		}
		current = parent;
	}
	return false;
}

/**
 * Whether the role of an element has presentational children, read from its explicit role, or its
 * implicit role when it has none or has `none` / `presentation` (see the module comment).
 */
function hasPresentationalChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): boolean {
	return answerForAnyName(() => {
		const explicit = getExplicitRole(specs, el, version).role;
		const role = explicit && !isPresentational(explicit.name) ? explicit : getImplicitRole(specs, el, version).role;
		return role?.childrenPresentational ?? false;
	});
}
