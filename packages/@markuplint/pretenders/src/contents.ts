import type { IntegrationPoints, NamespaceURI } from '@markuplint/ml-ast';
import type { PretenderAttr, PretenderContent, Slot } from '@markuplint/ml-config';
import type { NamespaceSubject } from '@markuplint/parser-utils';

import { uriToPretenderNamespace } from '@markuplint/ml-config';
import { getNamespaceBelow } from '@markuplint/parser-utils';

/**
 * Where a component puts its slots and what it renders around them.
 * Same meaning as `slots` and `contents` of a pretender.
 */
export type SlotInfo = {
	/**
	 * `null`: the component never renders its children. `true`: the element that
	 * wraps the children is the root itself. An array: the inner element(s) that
	 * wrap the children.
	 *
	 * It says nothing that `contents` does not when that has the position of the slot. It is there for a reader that
	 * looks for the position in an array only: a release of `@markuplint/ml-core` that does not read `contents` as a tree.
	 */
	readonly slots: null | true | readonly Slot[];

	/**
	 * What the root holds, in order, at any depth. It has no position of the slot, though the component has one, only when
	 * a scanner that does not tell what the elements hold described the component.
	 */
	readonly contents: readonly PretenderContent[];
};

/**
 * What a component passes to the slots of the component that is its root, by the name of the slot (`null`: a name that
 * code gives), but for the default one.
 */
export type PassedContents = ReadonlyMap<string | null, readonly PretenderContent[]>;

/**
 * The place of what is given to a named slot. It is unknown content for a pretender, which has no way to tell it, and is
 * kept apart only until the component is put together with the one that passes something to the slot
 * (`composeIdentity`).
 */
export type NamedPlace = Extract<PretenderContent, { readonly dynamic: true }> & { readonly slotName: string };

/** An element that a component renders by itself. */
export type ElementContent = Extract<PretenderContent, { readonly element: string }>;

/**
 * `[]` and `[{ slot: true }]` mean "the given children are the whole content",
 * which is what omitting `contents` means, so scanners do not write them out.
 *
 * @param contents - What an element holds
 * @returns `true` if `contents` can be left out
 */
export function isTrivialContents(contents: readonly PretenderContent[]) {
	const [first] = contents;
	return contents.length === 0 || (contents.length === 1 && first != null && 'slot' in first);
}

/**
 * Whether the position of the slot is among the contents, or in one of the elements of them.
 *
 * @param contents - What an element holds
 * @returns `true` if the given children are somewhere in it
 */
export function holdsSlot(contents: readonly PretenderContent[]): boolean {
	return contents.some(isHolder);
}

/**
 * Whether an entry is the position of the slot, or an element that holds it at any depth.
 *
 * @param entry - An entry of `contents`
 * @returns `true` if the given children are in it
 */
export function isHolder(entry: PretenderContent): boolean {
	return 'slot' in entry || ('element' in entry && !!entry.contents && holdsSlot(entry.contents));
}

/**
 * The elements that directly hold the position of the slot, in document order (see {@link SlotInfo.slots}).
 *
 * @param root - The element that the component stands for, with all that it holds
 * @param integrationPoints - Which integration points the language of the component follows, for the namespace of the
 *   elements (`getNamespaceBelow`)
 * @returns The slots
 */
export function findSlots(
	root: Pick<ElementContent, 'element' | 'attrs'> & Pick<SlotInfo, 'contents'>,
	integrationPoints: IntegrationPoints,
): SlotInfo['slots'] {
	const rootSubject = toNamespaceSubject(root);
	const slots: Slot[] = [];

	const walk = (contents: readonly PretenderContent[], path: readonly NamespaceSubject[]) => {
		for (const entry of contents) {
			if (!('element' in entry) || !entry.contents) {
				continue;
			}
			const pathToEntry = [...path, toNamespaceSubject(entry)];
			if (isWrapper(entry.contents)) {
				slots.push(toSlot(entry, getNamespaceBelow(rootSubject, pathToEntry, integrationPoints)));
			}
			walk(entry.contents, pathToEntry);
		}
	};
	walk(root.contents, []);

	if (!isWrapper(root.contents)) {
		return slots.length > 0 ? slots : null;
	}
	return slots.length > 0 ? [toSlot(root, null), ...slots] : true;
}

/**
 * Only a lowercase name is the one of a native (or custom) element;
 * `Foo`, `Foo.Bar`, and `ns:tag` are components.
 *
 * @param name - The name of a tag, as written
 * @returns `true` for the name of an element
 */
export function isIntrinsicName(name: string): boolean {
	return /^[a-z][^.:]*$/.test(name);
}

/**
 * Puts the texts that are next to each other together, as they are one text in the output.
 *
 * @param contents - The entries, in order
 * @returns The entries, with no empty text and no two texts next to each other
 */
export function joinTexts(contents: readonly PretenderContent[]): readonly PretenderContent[] {
	const joined: PretenderContent[] = [];
	for (const entry of contents) {
		const last = joined.at(-1);
		if ('text' in entry && last && 'text' in last) {
			joined.splice(-1, 1, { text: last.text + entry.text });
		} else if (!('text' in entry) || entry.text !== '') {
			joined.push(entry);
		}
	}
	return joined;
}

/**
 * What is true of the contents whichever of the branches of a condition is rendered.
 *
 * - Branches that have the same nodes in the same order are those nodes, each with what the branches agree on.
 * - What only some of the branches render is not known (`{ dynamic: true }`), except for where the children given at the
 *   usage site are: an element that holds them stays, as `optional` when a branch does not have it, so that they are
 *   judged in it.
 *
 * @param branches - What each of the branches renders, an empty list for one that renders nothing
 * @returns The contents
 */
export function mergeBranches(branches: readonly (readonly PretenderContent[])[]): readonly PretenderContent[] {
	const [first = [], ...rest] = branches;
	if (rest.every(branch => branch.length === first.length)) {
		const merged = first.map((entry, i) =>
			mergeEntries([entry, ...rest.flatMap(branch => branch.slice(i, i + 1))]),
		);
		if (merged.every(entry => entry !== undefined)) {
			return merged;
		}
	}

	const holders = branches.map(branch => branch.filter(isHolder));
	const others: PretenderContent[] = branches.some(branch => !branch.every(isHolder)) ? [{ dynamic: true }] : [];
	if (holders.every(([, second]) => second === undefined)) {
		const found = holders.flat();
		const merged = mergeEntries(found);
		if (merged) {
			return [...others, found.length === branches.length ? merged : toOptional(merged)];
		}
	}

	const distinct: PretenderContent[] = [];
	for (const holder of holders.flat().map(toOptional)) {
		if (!distinct.some(entry => isSame(entry, holder))) {
			distinct.push(holder);
		}
	}
	return [...others, ...distinct];
}

/**
 * Marks an element as one that the component does not render in every case. What is not an element says nothing of when
 * it is rendered.
 *
 * @param entry - An entry of `contents`
 * @returns The marked element, or the entry as it is
 */
export function toOptional(entry: PretenderContent): PretenderContent {
	return 'element' in entry ? { ...entry, optional: true } : entry;
}

/**
 * The attributes of an element that is in every branch, as far as the branches agree.
 *
 * @param branches - The attributes that each of the branches writes on it
 * @param whenAbsent - What an attribute is that some of the branches do not write: left out, for an element whose
 *   attributes are not all told, or present with a value that is not known, for one of which the lack of an attribute says
 *   that it has none
 * @returns The attributes, in the order of the first branch that has each
 */
export function mergeAttrs(
	branches: readonly (readonly PretenderAttr[])[],
	whenAbsent: 'omit' | 'unknown',
): PretenderAttr[] {
	const names = [...new Set(branches.flatMap(attrs => attrs.map(({ name }) => name)))];
	return names.flatMap((name): PretenderAttr[] => {
		const written = branches.flatMap(attrs => attrs.filter(attr => attr.name === name).slice(0, 1));
		const [first] = written;
		if (!first || (written.length < branches.length && whenAbsent === 'omit')) {
			return [];
		}
		const isAgreed = written.length === branches.length && written.every(attr => isSame(attr, first));
		return [isAgreed ? first : { name, value: { dynamic: true } }];
	});
}

/**
 * The names that every one of the lists has.
 *
 * @param lists - The lists of names
 * @returns The names, in the order of the first list
 */
export function intersect(lists: readonly (readonly string[])[]): readonly string[] {
	const [first = [], ...rest] = lists;
	return first.filter(name => rest.every(list => list.includes(name)));
}

/**
 * Whether two descriptions are the same, their keys written in the same order.
 *
 * @param a - A description, of plain data
 * @param b - Another one
 * @returns `true` if they are
 */
export function isSame(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

function isWrapper(contents: readonly PretenderContent[]) {
	return contents.some(entry => 'slot' in entry);
}

/**
 * A component has no more than its name: what it renders is unknown here, so it stays a name that no spec knows.
 */
function toSlot(
	{ element, attrs, inheritAttrs, omitInheritedAttrs, dynamicAttrs, contents }: ElementContent,
	namespace: NamespaceURI | null,
): Slot {
	if (!isIntrinsicName(element) && element !== '#fragment') {
		return { element };
	}
	const namespaceName = namespace ? uriToPretenderNamespace(namespace) : undefined;
	return {
		element,
		...(namespaceName ? { namespace: namespaceName } : {}),
		...(attrs && attrs.length > 0 ? { attrs } : {}),
		// A slot cannot tell what is left out, so that all of the attributes would be taken to be on it: what the usage site
		// writes may be on it, and is not told
		...(inheritAttrs && !omitInheritedAttrs ? { inheritAttrs } : {}),
		...(dynamicAttrs || (inheritAttrs && omitInheritedAttrs) ? { dynamicAttrs: true } : {}),
		...(contents && !isTrivialContents(contents) ? { contents } : {}),
	};
}

/**
 * An element for `getNamespaceBelow`. A component is `null`, as it does not enter a namespace by its name.
 */
function toNamespaceSubject({ element, attrs }: Pick<ElementContent, 'element' | 'attrs'>): NamespaceSubject {
	const encoding = attrs?.find(({ name }) => name === 'encoding')?.value;
	return isIntrinsicName(element)
		? { name: element, encoding: typeof encoding === 'string' ? encoding : null }
		: null;
}

/**
 * One entry for those that the branches have at the same place, or `undefined` when none is true of all of them.
 */
function mergeEntries(entries: readonly PretenderContent[]): PretenderContent | undefined {
	const [first, ...rest] = entries;
	if (!first) {
		return undefined;
	}
	if (rest.every(entry => isSame(entry, first))) {
		return first;
	}
	const elements = entries.filter(entry => 'element' in entry);
	if (elements.length === entries.length && elements.every(({ element }) => element === elements[0]?.element)) {
		return mergeElements(elements);
	}
	return entries.some(isHolder) ? undefined : { dynamic: true };
}

function mergeElements(elements: readonly ElementContent[]): ElementContent {
	const [{ element }] = elements as readonly [ElementContent];
	const attrs = mergeAttrs(
		elements.map(entry => entry.attrs ?? []),
		'unknown',
	);
	const inheritAttrs = elements.every(entry => entry.inheritAttrs);
	const omitted = inheritAttrs ? intersect(elements.map(entry => entry.omitInheritedAttrs ?? [])) : [];
	const dynamicAttrs = elements.some(entry => entry.dynamicAttrs || (entry.inheritAttrs && !inheritAttrs));
	const isTold = elements.some(entry => entry.contents);
	return {
		element,
		...(attrs.length > 0 ? { attrs } : {}),
		...(inheritAttrs ? { inheritAttrs } : {}),
		...(omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}),
		...(dynamicAttrs ? { dynamicAttrs } : {}),
		...(elements.some(entry => entry.optional) ? { optional: true } : {}),
		...(isTold ? { contents: mergeBranches(elements.map(entry => entry.contents ?? [{ dynamic: true }])) } : {}),
	};
}
