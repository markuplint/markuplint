import type { MLElement } from '../node/element.js';
import type { Pretender } from '@markuplint/ml-config';

/**
 * Finds the pretender that is for an element: `null` when none is, `'unknown'` when the markup does not decide whether
 * one is.
 */
export type PretenderFinder = (
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
) => Pretender | 'unknown' | null;

/**
 * Creates what finds the pretender of each element of a document, of which one element after another begins to pretend.
 *
 * An element keeps what is computed of it: its name, its role, the elements in it. A pseudo-class may ask for that
 * (`Item:role(listitem)`) while the elements do not all pretend yet, and what they are then is not what they are for a
 * rule. So a selector that has a pseudo-class is matched in a copy of the document, which nothing else reads.
 *
 * @param pretenders - The pretenders
 * @param pretendInCopy - Makes a copy of the document whose elements pretend to be what the function that it gets finds
 * @returns The finder of the document
 */
export function createPretenderFinder(
	pretenders: readonly Pretender[],
	pretendInCopy: (find: PretenderFinder) => void,
): PretenderFinder {
	if (!pretenders.some(({ selector }) => selector.includes(':'))) {
		return el => el.findPretender(pretenders);
	}
	const found = new Map<string, ReturnType<PretenderFinder>>();
	pretendInCopy(el => {
		const pretender = el.findPretender(pretenders);
		found.set(el.uuid, pretender);
		return pretender;
	});
	return el => found.get(el.uuid) ?? null;
}
