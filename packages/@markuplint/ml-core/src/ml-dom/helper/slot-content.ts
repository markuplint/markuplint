import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLText } from '../node/text.js';
import type { KnownChildren, PretenderSlotContent } from '../node/types.js';
import type { OriginalNode, PlainData, PretenderContent, RuleConfigValue, Slot } from '@markuplint/ml-config';

import { isVoidElement } from '@markuplint/ml-spec';
import { UNKNOWN_ELEMENT_NAME } from '@markuplint/parser-utils';

import { rendersSomething } from './child-nodes.js';
import { getGivenNodes, getNodesOfSameSlot } from './given-slot.js';

/**
 * The definition of an element that a component renders inside the one that it stands for.
 */
export type DeclaredElement = Extract<PretenderContent, { readonly element: string }> & Pick<Slot, 'namespace'>;

/**
 * What {@link createSlotContent} makes the virtual nodes with. Only `MLElement` can: a virtual element is made of the
 * syntax tree of the component that it stands for.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
type DeclaredNodeFactory<T extends RuleConfigValue, O extends PlainData> = {
	/**
	 * @param definition - The definition of the element
	 * @param id - What tells the node from the others that the component declares
	 * @param parent - The element that it is rendered in: the outermost element, or another virtual one
	 * @param knownChildren - How much of its children is told
	 */
	readonly createElement: (
		definition: DeclaredElement,
		id: string,
		parent: MLElement<T, O>,
		knownChildren: KnownChildren | undefined,
	) => MLElement<T, O>;
	/**
	 * Makes an element that stands for those that are not told ({@link UNKNOWN_ELEMENT_NAME}).
	 *
	 * @param id - What tells the node from the others that the component declares
	 * @param parent - The element that it is rendered in
	 * @param places - The elements that what it holds may be right in, which tell the namespace of that
	 * @param knownChildren - How much of its children is told
	 */
	readonly createUnknown: (
		id: string,
		parent: MLElement<T, O>,
		places: readonly MLElement<T, O>[],
		knownChildren: KnownChildren | undefined,
	) => MLElement<T, O>;
	/**
	 * @param text - The text as it is rendered
	 * @param id - What tells the node from the others that the component declares
	 * @param parent - The element that it is rendered in
	 */
	readonly createText: (text: string, id: string, parent: MLElement<T, O>) => MLText<T, O>;
	/** Gives a virtual element its children, which are made after it. */
	readonly setChildNodes: (element: MLElement<T, O>, childNodes: readonly MLChildNode<T, O>[]) => void;
};

/** The place of the children given at the usage site, among the nodes that the component renders. */
const SLOT = Symbol('slot');

type Entry<T extends RuleConfigValue, O extends PlainData> = MLElement<T, O> | MLText<T, O> | typeof SLOT;

/** An element whose content the pretender tells. */
type Holder<T extends RuleConfigValue, O extends PlainData> = {
	readonly element: MLElement<T, O>;
	/** `null` for the outermost element */
	readonly parent: Holder<T, O> | null;
	readonly entries: Entry<T, O>[];
	readonly isMutable: boolean;
};

/** Where something that the pretender does not tell the place of may be. */
type Place<T extends RuleConfigValue, O extends PlainData> = {
	/** The innermost element that is known to hold it, if it is there */
	readonly holder: Holder<T, O>;
	/** The element that it would be right in */
	readonly element: MLElement<T, O>;
};

/**
 * Makes the nodes that a component renders, from the definition of its pretender: a tree of virtual nodes, with the
 * children given at the usage site in the element that wraps them.
 *
 * The pretender does not tell the place of some of them:
 *
 * - What is given to a slot other than the default one ({@link getGivenNodes}). It may be where the pretender says that
 *   something is not known, which is what the scanners write for such a slot: a `{ dynamic: true }` entry, or an element
 *   without its `contents`. When the pretender says so of nothing, it was not written with such a slot in mind, and the
 *   place may be anywhere, so that a child or a text that an element lacks may be there. A pretender that is a name takes
 *   what it is given to be in that element.
 * - The children of a component that has several elements for them.
 * - The children of a component that is not known to render them (`slots: null`), when it renders something that is not
 *   known (`Children.map(children, …)` of React). They are none of its content.
 *
 * Nor does the markup tell all of what is given: where an attribute may give the children ({@link mayBeGivenByAttr}),
 * something that is not known is beside the place of them.
 *
 * Each of these is in a virtual element of its own, which stands for the elements around it that are not told
 * ({@link UNKNOWN_ELEMENT_NAME}), in the innermost element that has every place that it may be at. So the elements around are
 * known to be above it, and nothing is said of the one that it is right in.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param definition - What the pretender says that the component renders
 * @param host - The component
 * @param as - The element that the component stands for, whose children are made those of the component that it is known
 *   to render
 * @param factory - Makes the virtual nodes
 * @returns The content, or `undefined` when the definition says nothing about what surrounds the given children, so
 *   that they stay the whole content of the outermost element (the behavior of a pretender that is a name)
 */
export function createSlotContent<T extends RuleConfigValue, O extends PlainData>(
	definition: OriginalNode,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	as: MLElement<T, O>,
	factory: DeclaredNodeFactory<T, O>,
): PretenderSlotContent<MLElement<T, O>, T, O> | undefined {
	const { toDefaultSlot, toOtherSlots } = getGivenNodes(host);
	const rendersGiven = definition.slots !== null;
	const isGivenSomething = toDefaultSlot.some(node => rendersSomething(node));
	const isGivenUnknown = rendersGiven && !isGivenSomething && mayBeGivenByAttr(host);
	const wrappersAlone = getWrappersAlone(definition);
	const written = wrappersAlone ?? definition.contents;
	const told = isGivenUnknown ? addUnknownToSlots(written ?? []) : written;
	const isWrapperTold = !told || countWrappers(told) <= 1;
	factory.setChildNodes(as, rendersGiven && isWrapperTold ? toDefaultSlot : []);

	const otherSlots = toOtherSlots.filter(nodes => nodes.some(node => rendersSomething(node)));
	if (!told && (otherSlots.length === 0 || !rendersGiven)) {
		return undefined;
	}
	const saysWhatIsUnknown = !!told && !wrappersAlone && hasUnknownPlace(told);
	/** Whether what is given to another slot may be in any of the elements, so that none is known to lack a child */
	const mayBeAnywhere = !!told && !saysWhatIsUnknown && rendersGiven && otherSlots.length > 0;
	const tellsChildren = !wrappersAlone && !mayBeAnywhere;

	const holders: Holder<T, O>[] = [];
	const wrappers: Holder<T, O>[] = [];
	const unknownPlaces: Place<T, O>[] = [];
	const before: MLElement<T, O>[] = [];
	const after: MLElement<T, O>[] = [];

	const build = (
		list: readonly PretenderContent[],
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element: MLElement<T, O>,
		parent: Holder<T, O> | null,
		path: string,
	): Holder<T, O> => {
		const entries: Entry<T, O>[] = [];
		const holder = { element, parent, entries, isMutable: hasDynamicEntry(list) };
		holders.push(holder);
		if (holder.isMutable) {
			unknownPlaces.push({ holder, element });
		}
		for (const [i, entry] of list.entries()) {
			const id = `${path}_${i}`;
			if ('element' in entry) {
				const holdsGiven = !!entry.contents?.some(inner => 'slot' in inner);
				const child = factory.createElement(
					entry,
					id,
					element,
					countKnownChildren(entry, tellsChildren && (isWrapperTold || !isGivenSomething || !holdsGiven)),
				);
				entries.push(child);
				(wrappers.length === 0 ? before : after).push(child);
				if (entry.contents) {
					build(entry.contents, child, holder, id);
				} else if (!isVoidElement({ localName: entry.element })) {
					unknownPlaces.push({ holder, element: child });
				}
			} else if ('text' in entry) {
				entries.push(factory.createText(entry.text, id, element));
			} else if ('slot' in entry && !entries.includes(SLOT)) {
				entries.push(SLOT);
				wrappers.push(holder);
			}
		}
		return holder;
	};

	const outermost = build(told ?? [{ slot: true }], as, null, 'content');
	const unknownWrappers = new Map<readonly MLChildNode<T, O>[], MLElement<T, O>>();

	const wrapInUnknown = (nodes: readonly MLChildNode<T, O>[], places: readonly Place<T, O>[]) => {
		const holder = findInnermostOf(places.map(({ holder }) => holder)) ?? outermost;
		const unknown = factory.createUnknown(
			`given_${unknownWrappers.size}`,
			holder.element,
			places.map(({ element }) => element),
			rendersGiven ? 'all' : undefined,
		);
		factory.setChildNodes(unknown, nodes);
		unknownWrappers.set(nodes, unknown);
		if (rendersGiven) {
			holder.entries.push(unknown);
		}
	};

	if (rendersGiven) {
		if (!isWrapperTold && isGivenSomething) {
			wrapInUnknown(
				toDefaultSlot,
				wrappers.map(holder => ({ holder, element: holder.element })),
			);
		}
		const anywhere = [as, ...(mayBeAnywhere ? [...before, ...after] : [])];
		for (const nodes of otherSlots) {
			wrapInUnknown(
				nodes,
				saysWhatIsUnknown ? unknownPlaces : anywhere.map(element => ({ holder: outermost, element })),
			);
		}
	} else if (saysWhatIsUnknown) {
		for (const nodes of [toDefaultSlot, ...otherSlots]) {
			wrapInUnknown(nodes, unknownPlaces);
		}
	}

	const wrapper = wrappers[0] ?? outermost;
	for (const holder of holders) {
		if (holder !== outermost) {
			factory.setChildNodes(
				holder.element,
				holder === wrapper && isWrapperTold
					? fill(holder.entries, [...as.getPureChildNodes()])
					: place(holder.entries, []),
			);
		}
	}

	const mayHoldGiven = wrappers.length > 0 ? wrappers : [outermost];
	return {
		wrapper: isWrapperTold ? wrapper.element : null,
		wrappers: mayHoldGiven.map(({ element }) => element),
		unknownWrappers,
		mutable:
			mayBeAnywhere ||
			mayHoldGiven.some(
				({ isMutable, entries }) =>
					isMutable || entries.some(entry => entry !== SLOT && isUnknownWrapper(entry)),
			),
		knownChildren: tellsChildren ? (outermost.isMutable ? 'some' : 'all') : undefined,
		childNodes:
			wrapper === outermost && isWrapperTold
				? fill(outermost.entries, [...as.childNodes])
				: place(outermost.entries, []),
		// Where the given children go among several wrappers is not known: every element is taken to come before them
		declared: isWrapperTold ? { before, after } : { before: [...before, ...after], after: [] },
		fill: isWrapperTold ? nodes => fill(wrapper.entries, nodes) : <C>(nodes: readonly C[]) => nodes,
	};
}

/**
 * The innermost element that holds every one of `holders`.
 */
function findInnermostOf<T extends RuleConfigValue, O extends PlainData>(
	holders: readonly Holder<T, O>[],
): Holder<T, O> | null {
	const isIn = (holder: Holder<T, O> | null, outer: Holder<T, O>): boolean =>
		holder !== null && (holder === outer || isIn(holder.parent, outer));
	let innermost = holders[0] ?? null;
	while (innermost && !holders.every(holder => isIn(holder, innermost!))) {
		innermost = innermost.parent;
	}
	return innermost;
}

/**
 * The element that a component renders a child in, when the child was given to it at the usage site and the component
 * does not render it in the element that it stands for ({@link PretenderSlotContent.wrapper}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param child - A node
 * @param parent - The element that it is written in
 * @returns The virtual element, which is one that stands for others when the pretender does not tell which one it is
 *   ({@link isUnknownWrapper}), or `null` when the element is the one that the component stands for, when the pretender says
 *   nothing of what it renders, and when the component does not render the child
 */
export function getSlotWrapper<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLElement<T, O>,
): MLElement<T, O> | null {
	const context = parent.pretenderContext;
	if (context?.type !== 'pretender' || !context.slotContent || isRenderedByComponent(child)) {
		return null;
	}
	const { wrapper } = context.slotContent;
	return getUnknownWrapper(child, parent) ?? (wrapper === context.as ? null : wrapper);
}

/**
 * The element that stands for those that a component renders around a child given to it, when its pretender does not tell
 * which ones they are (`PretenderSlotContent#unknownWrappers`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param child - A node that is written in the component, at any depth
 * @param parent - The component
 * @returns The virtual element, or `null` when they are told, or the component does not render the child
 */
export function getUnknownWrapper<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLElement<T, O>,
): MLElement<T, O> | null {
	const context = parent.pretenderContext;
	const unknownWrappers = context?.type === 'pretender' ? context.slotContent?.unknownWrappers : undefined;
	// Most components have none
	return (unknownWrappers?.size && unknownWrappers.get(getNodesOfSameSlot(child, parent))) || null;
}

/**
 * Whether a node is a virtual element that stands for those that a component renders around what is given to it, as its
 * pretender does not tell which ones they are (`PretenderSlotContent#unknownWrappers`), or one that a parser puts around
 * an element of an expression that is not known to be rendered in its place (`createUnknownElement` of
 * `@markuplint/parser-utils`). Of the latter, `isRenderedByAnotherPart` tells those that render nothing where they are.
 *
 * It is no element of the output. A reader takes it as it takes a component that no pretender resolves
 * (`MLElement#isUnresolvedComponent`), which it is one of.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns `true` for such an element
 */
export function isUnknownWrapper<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return node.is(node.ELEMENT_NODE) && node.localName === UNKNOWN_ELEMENT_NAME;
}

/**
 * The nodes that a component renders next to one that it renders itself ({@link isRenderedByComponent}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - The parent of that node: the component, or another node that it renders itself
 * @returns The nodes that have the parent, the children given at the usage site as they are written included
 */
export function getNodesOfComponent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	const context = parent.pretenderContext;
	const slotContent = context?.type === 'pretender' ? context.slotContent : undefined;
	return slotContent?.childNodes ?? [...parent.childNodes];
}

/**
 * Whether a node is one that a component renders by itself: no node of the markup, but one that its pretender declares.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns `true` for a virtual element or text
 */
export function isRenderedByComponent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	return (node.is(node.ELEMENT_NODE) || node.is(node.TEXT_NODE)) && node.pretenderContext?.type === 'origin';
}

/**
 * The slot wrappers as the whole content of the outermost element, when the definition has only them: an array of
 * `slots`, and no `contents` that say where they are. Several of them may be a choice
 * (`noMain ? children : <main>{children}</main>`), so none is taken to be rendered in every case.
 */
function getWrappersAlone({ slots, contents }: OriginalNode): readonly DeclaredElement[] | undefined {
	if (!slots || slots === true || !slots[0] || (contents && holdsSlot(contents))) {
		return undefined;
	}
	return slots.map(slot => {
		const inner = slot.contents ?? [];
		return {
			...slot,
			optional: slots.length > 1,
			contents: inner.some(entry => 'slot' in entry) ? inner : [...inner, { slot: true }],
		};
	});
}

/**
 * Whether an attribute may give a component the children that are not written in it: `children`, or a spread. The children
 * that are written win over both.
 */
function mayBeGivenByAttr<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): boolean {
	return (
		host.ownerMLDocument.hasChildrenProp &&
		host.attributes.some(attr => attr.isSpread === true || attr.name === 'children')
	);
}

/** Puts something that is not known beside each place of the given children, which come last when no place is told. */
function addUnknownToSlots(contents: readonly PretenderContent[]): readonly PretenderContent[] {
	if (!holdsSlot(contents)) {
		return [...contents, { slot: true }, { dynamic: true }];
	}
	return contents.flatMap<PretenderContent>(entry =>
		'slot' in entry
			? [entry, { dynamic: true }]
			: 'element' in entry && entry.contents && holdsSlot(entry.contents)
				? [{ ...entry, contents: addUnknownToSlots(entry.contents) }]
				: [entry],
	);
}

function holdsSlot(contents: readonly PretenderContent[]): boolean {
	return countWrappers(contents) > 0;
}

/**
 * How many elements have a place for the children given at the usage site right in them, the one that holds `contents`
 * included.
 */
function countWrappers(contents: readonly PretenderContent[]): number {
	return contents.reduce(
		(count, entry) => count + ('element' in entry && entry.contents ? countWrappers(entry.contents) : 0),
		contents.some(entry => 'slot' in entry) ? 1 : 0,
	);
}

function hasDynamicEntry(contents: readonly PretenderContent[]): boolean {
	return contents.some(entry => 'dynamic' in entry);
}

/**
 * Whether the content has something that is not told, at any depth: a slot other than the default one may be there.
 */
function hasUnknownPlace(contents: readonly PretenderContent[]): boolean {
	return contents.some(
		entry =>
			'dynamic' in entry ||
			('element' in entry &&
				(entry.contents ? hasUnknownPlace(entry.contents) : !isVoidElement({ localName: entry.element }))),
	);
}

/**
 * How much of the children of a declared element is told.
 *
 * @param definition - The definition of the element
 * @param tellsAll - Whether the `contents` of the element tell all that it holds. Those of a slot wrapper that stands
 *   alone may leave out a text, as a scanner that does not record texts writes them, and any may leave out what is given
 *   to a slot whose place is not told.
 */
function countKnownChildren({ element, contents }: DeclaredElement, tellsAll: boolean): KnownChildren | undefined {
	if (!contents) {
		return isVoidElement({ localName: element }) ? 'all' : undefined;
	}
	if (hasDynamicEntry(contents)) {
		return 'some';
	}
	return tellsAll ? 'all' : undefined;
}

/**
 * The nodes with `given` in the place of the slot, or none when there is no place.
 */
function place<T extends RuleConfigValue, O extends PlainData, C>(
	entries: readonly Entry<T, O>[],
	given: readonly C[],
): (C | MLElement<T, O> | MLText<T, O>)[] {
	return entries.flatMap<C | MLElement<T, O> | MLText<T, O>>(entry => (entry === SLOT ? given : [entry]));
}

/**
 * The nodes with `given` in the place of the slot, or after every entry when there is no place.
 */
function fill<T extends RuleConfigValue, O extends PlainData, C>(
	entries: readonly Entry<T, O>[],
	given: readonly C[],
): (C | MLElement<T, O> | MLText<T, O>)[] {
	return place(entries.includes(SLOT) ? entries : [...entries, SLOT], given);
}
