import type { PassedContents, SlotInfo } from '../contents.js';
import type { ScannedIdentity } from '../compose-identity.js';
import type { IntegrationPoints } from '@markuplint/ml-ast';
import type { PretenderAttr, PretenderContent } from '@markuplint/ml-config';

import { findSlots, intersect, isTrivialContents, mergeAttrs, mergeBranches } from '../contents.js';

/**
 * What one render branch of a component says about the element it pretends to be,
 * before the branches are merged.
 */
export type Draft = Pick<SlotInfo, 'contents'> & {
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
	/** What a component is given in its named slots, for an element that is one */
	readonly passed?: PassedContents;
};

/**
 * Returns a detailed identity object: attributes, the slot (`null` when the
 * component does not render its children), what the element holds, and whether
 * the element inherits spread attributes.
 *
 * Never just the tag name, even when there is nothing else to say: a bare name
 * reads as an element that renders the children written at the usage site, so it
 * would lose `slots: null` (issue #4082).
 *
 * @param draft - The draft that is true for every branch
 * @param integrationPoints - Which integration points the language of the component follows
 */
export function createIdentity(draft: Draft, integrationPoints: IntegrationPoints): ScannedIdentity {
	const { element, attrs, hasSpread, contents, elementFromAttr, omitInheritedAttrs, passed } = draft;

	return {
		element,
		slots: findSlots(draft, integrationPoints),
		...(elementFromAttr === undefined ? {} : { elementFromAttr }),
		...(attrs.length > 0 ? { attrs } : {}),
		...(isTrivialContents(contents) ? {} : { contents }),
		...(hasSpread ? { inheritAttrs: true as const } : {}),
		...(hasSpread && omitInheritedAttrs && omitInheritedAttrs.length > 0 ? { omitInheritedAttrs } : {}),
		...(passed ? { passed } : {}),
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
 * - What the element holds is what the branches have in common ({@link mergeBranches}).
 */
export function mergeDrafts(drafts: readonly Draft[]): Draft | undefined {
	const [first, ...rest] = drafts;
	if (
		!first ||
		rest.some(draft => draft.element !== first.element || draft.elementFromAttr !== first.elementFromAttr)
	) {
		return undefined;
	}

	const omitted = intersect(drafts.map(draft => draft.omitInheritedAttrs ?? []));
	const names = new Set(drafts.flatMap(({ passed }) => [...(passed?.keys() ?? [])]));
	return {
		element: first.element,
		...(first.elementFromAttr === undefined ? {} : { elementFromAttr: first.elementFromAttr }),
		attrs: mergeAttrs(
			drafts.map(draft => draft.attrs),
			'omit',
		),
		hasSpread: drafts.every(draft => draft.hasSpread),
		...(omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}),
		contents: mergeBranches(drafts.map(draft => draft.contents)),
		...(names.size > 0
			? {
					passed: new Map(
						[...names].map(name => [
							name,
							mergeBranches(drafts.map(({ passed }) => passed?.get(name) ?? UNKNOWN)),
						]),
					),
				}
			: {}),
	};
}

const UNKNOWN: readonly PretenderContent[] = [{ dynamic: true }];
