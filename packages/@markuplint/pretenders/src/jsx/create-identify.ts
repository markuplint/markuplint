import type { SlotInfo } from '../contents.js';
import type { Identity } from '../types.js';
import type { PretenderAttr } from '@markuplint/ml-config';

import { isTrivialContents } from '../contents.js';

/**
 * What one render branch of a component says about the element it pretends to be,
 * before the branches are merged.
 */
export type Draft = SlotInfo & {
	readonly element: string;
	readonly attrs: readonly PretenderAttr[];
	readonly hasSpread: boolean;
	/**
	 * The prop that the component renders as the tag (`{ as: Tag = 'p' }`: `as`), where `element` is the
	 * default of it.
	 */
	readonly elementFromAttr?: string;
	/**
	 * The props that the component takes for itself, which the spread does not pass on to the element
	 * (`({ align, ...rest }) => <p {...rest} />`: `align`). Only the spread of the rest binding is read,
	 * so it is present with `hasSpread` only, and holds what every spread of the element leaves out.
	 */
	readonly omitInheritedAttrs?: readonly string[];
};

/**
 * Returns a detailed identity object: attributes, the slot (`null` when the
 * component does not render its children), what surrounds the slot, and whether
 * the element inherits spread attributes.
 *
 * Never just the tag name, even when there is nothing else to say: a bare name
 * reads as an element that renders the children written at the usage site, so it
 * would lose `slots: null` (issue #4082).
 */
export function createIdentity(draft: Draft): Identity {
	const { element, attrs, hasSpread, slots, contents, elementFromAttr, omitInheritedAttrs } = draft;
	const hasContents = !isTrivialContents(contents);

	return {
		element,
		slots,
		...(elementFromAttr === undefined ? {} : { elementFromAttr }),
		...(attrs.length > 0 ? { attrs } : {}),
		...(hasContents ? { contents } : {}),
		...(hasSpread ? { inheritAttrs: true as const } : {}),
		...(hasSpread && omitInheritedAttrs && omitInheritedAttrs.length > 0 ? { omitInheritedAttrs } : {}),
	};
}

/**
 * Merges the branches of one component into a single draft, so the result is
 * true for every branch, or `undefined` when there is no such draft.
 *
 * - The element must be the same in every branch, and so must be the prop that tells it
 *   (`elementFromAttr`): a branch that renders the element as the usage site writes it and a branch
 *   that renders it as it is are not one element.
 * - An attribute remains if every branch has it: with its value if they agree, and
 *   as `{ dynamic: true }` if they do not (`aria-label="x"` vs `aria-label={label}`).
 *   The spread only remains if every branch has it, and what it leaves out (`omitInheritedAttrs`) is what
 *   every branch leaves out: a prop that one branch passes on is passed on.
 * - When the branches agree on the slot they keep it. When they disagree on what
 *   surrounds it, the surroundings become unknown (`{ dynamic: true }` before the
 *   slot). When they disagree on which element wraps the slot, nothing can be said.
 */
export function mergeDrafts(drafts: readonly Draft[]): Draft | undefined {
	const [first, ...rest] = drafts;
	if (
		!first ||
		rest.some(draft => draft.element !== first.element || draft.elementFromAttr !== first.elementFromAttr)
	) {
		return undefined;
	}

	const attrs = first.attrs
		.filter(attr => rest.every(draft => draft.attrs.some(other => other.name === attr.name)))
		.map((attr): PretenderAttr => {
			const isAgreed = rest.every(draft => draft.attrs.some(other => isSame(attr, other)));
			return isAgreed ? attr : { name: attr.name, value: { dynamic: true } };
		});
	const hasSpread = drafts.every(draft => draft.hasSpread);
	const omitted = first.omitInheritedAttrs?.filter(name =>
		rest.every(draft => draft.omitInheritedAttrs?.includes(name)),
	);
	const spread = { hasSpread, ...(omitted && omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}) };

	if (rest.every(draft => isSame(getSlotInfo(draft), getSlotInfo(first)))) {
		return { ...omitSpread(first), attrs, ...spread };
	}

	const withSlot = drafts.filter(draft => draft.slots !== null);
	const [sample] = withSlot;
	if (!sample || withSlot.some(draft => !isSame(getWrapper(draft.slots), getWrapper(sample.slots)))) {
		return sample
			? undefined
			: { ...omitSpread(first), attrs, ...spread, slots: null, contents: [{ dynamic: true }] };
	}

	const unknown = [{ dynamic: true as const }, { slot: true as const }];
	if (sample.slots === true) {
		return { ...omitSpread(first), attrs, ...spread, slots: true, contents: unknown };
	}
	const [only, ...others] = sample.slots ?? [];
	return {
		...omitSpread(first),
		attrs,
		...spread,
		slots: only && others.length === 0 ? [{ ...only, contents: unknown }] : sample.slots,
		contents: [],
	};
}

function omitSpread(draft: Draft): Omit<Draft, 'hasSpread' | 'omitInheritedAttrs'> {
	return Object.fromEntries(
		Object.entries(draft).filter(([key]) => key !== 'hasSpread' && key !== 'omitInheritedAttrs'),
	) as Omit<Draft, 'hasSpread' | 'omitInheritedAttrs'>;
}

function getSlotInfo(draft: Draft): SlotInfo {
	return { slots: draft.slots, contents: draft.contents };
}

/**
 * The slot without what surrounds the slot inside it: which element wraps the children.
 */
function getWrapper(slots: SlotInfo['slots']) {
	return Array.isArray(slots) ? slots.map(({ contents: _contents, ...slot }) => slot) : slots;
}

function isSame(a: unknown, b: unknown) {
	return JSON.stringify(a) === JSON.stringify(b);
}
