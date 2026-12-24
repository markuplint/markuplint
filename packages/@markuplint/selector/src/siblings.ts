import type { SelectorElement } from './types.js';

/**
 * The element siblings before or after an element, the nearest first, without those that are never rendered with it
 * (`SelectorElement#mayBeRenderedWith`). The first one is what `+` reaches, and all of them are what `~` does.
 *
 * @param el - The element
 * @param direction - The side to look at
 * @yields Each sibling
 */
export function* getElementSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	direction: 'previousElementSibling' | 'nextElementSibling',
): Generator<SelectorElement> {
	let sibling = el[direction];
	while (sibling) {
		if (el.mayBeRenderedWith?.(sibling) ?? true) {
			yield sibling;
		}
		sibling = sibling[direction];
	}
}

/**
 * The nearest one of {@link getElementSiblings}.
 *
 * @param el - The element
 * @param direction - The side to look at
 * @returns The sibling, or `null` when there is none
 */
export function getElementSibling(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	direction: 'previousElementSibling' | 'nextElementSibling',
): SelectorElement | null {
	for (const sibling of getElementSiblings(el, direction)) {
		return sibling;
	}
	return null;
}
