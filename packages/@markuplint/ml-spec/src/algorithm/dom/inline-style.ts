import { getComposedParentElement } from './tree-boundary.js';

/**
 * Whether the `style` attribute of an element sets `display: none` or `content-visibility: hidden`, which hide what
 * is in the element as well, whatever it sets itself.
 *
 * Known limitation of the functions of this module: they match the text of the attribute, so a shorthand property,
 * `!important` and a value inside a comment or a string are not read as a CSS declaration parser would read them.
 *
 * @param el - An element
 * @returns `true` when the inline style hides the element with its content
 * @see https://w3c.github.io/aria/#tree_exclusion
 */
export function hasSubtreeHidingStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return /(?:^|;)\s*(?:display\s*:\s*none|content-visibility\s*:\s*hidden)/i.test(el.getAttribute('style') ?? '');
}

/**
 * Whether the element is not visible. `visibility` is inherited, so the nearest `style` that sets it, on the element
 * or above it in the accessibility tree, says so: a descendant can set `visible` back.
 *
 * @param el - An element
 * @returns `true` when what is written in the element itself is not visible
 */
export function isInvisibleByStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	let current: Element | null = el;
	while (current) {
		const visibility = getVisibilityStyle(current);
		if (visibility) {
			return visibility === 'hidden';
		}
		current = getComposedParentElement(current);
	}
	return false;
}

/**
 * Whether an element in the element sets `visibility: visible`, which shows it inside an invisible one.
 *
 * @param el - An element
 */
export function hasVisibleDescendantByStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return [...el.querySelectorAll('[style]')].some(child => getVisibilityStyle(child) === 'visible');
}

/**
 * The `visibility` that the `style` attribute sets, by its last declaration, or null when it sets none of the two.
 */
function getVisibilityStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): 'hidden' | 'visible' | null {
	const declarations = (el.getAttribute('style') ?? '').matchAll(/(?:^|;)\s*visibility\s*:\s*(hidden|visible)/gi);
	const value = [...declarations].at(-1)?.[1]?.toLowerCase();
	return value === 'hidden' || value === 'visible' ? value : null;
}
