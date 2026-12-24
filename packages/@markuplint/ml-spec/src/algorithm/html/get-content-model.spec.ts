import type { ElementSpec } from '../../types/index.js';

import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test, vi } from 'vitest';

import { getContentModel } from './get-content-model.js';

/** The specification of `div`, which takes nothing where a condition is met, and anything elsewhere. */
function specsWith(...conditions: readonly string[]): readonly Pick<ElementSpec, 'name' | 'contentModel'>[] {
	const conditional = conditions.map(condition => ({ condition, contents: false }));
	return [{ name: 'div', contentModel: { contents: true, conditional } }];
}

describe('a condition on the elements around the element', () => {
	test.each([
		['menubar > div', '<menubar><div></div></menubar>', true],
		['menubar > div', '<menubar><section><div></div></section></menubar>', false],
		['menubar div', '<menubar><section><div></div></section></menubar>', true],
		['menubar div', '<section><menubar></menubar><div></div></section>', false],
		[':is(menubar, menuitem) div', '<menuitem><section><div></div></section></menuitem>', true],
		[':is(menubar, menuitem) div', '<section><div></div></section>', false],
		[':is(menubar, menuitem) > div', '<menuitem><div></div></menuitem>', true],
		[':is(menubar, menuitem) section > div', '<menuitem><b><section><div></div></section></b></menuitem>', true],
		[':is(menubar, menuitem) section > div', '<section><menuitem><div></div></menuitem></section>', false],
		// The element itself is not one that it is in
		['div div', '<section><div></div></section>', false],
		// The names in the condition are not all of elements that the element is in
		['menubar, div', '<section><div></div></section>', true],
		[':is(menubar, div)', '<section><div></div></section>', true],
		[':not(menubar) > div', '<section><div></div></section>', true],
		[':is(:not(menubar)) div', '<section><div></div></section>', true],
		['menubar + div', '<section><menubar></menubar><div></div></section>', true],
		['menubar ~ div', '<section><menubar></menubar><b></b><div></div></section>', true],
		['section menubar + div', '<section><menubar></menubar><div></div></section>', true],
		['* > div', '<section><div></div></section>', true],
		['x-menu div', '<x-menu><section><div></div></section></x-menu>', true],
	])('%s on %s: %s', (condition, html, isMet) => {
		expect(getContentModel(createJSDOMElement(html, 'div'), specsWith(condition))).toBe(!isMet);
	});

	test('is not tried on each ancestor of an element that is in none of the names', () => {
		const div = createJSDOMElement('<section><b><div></div></b></section>', 'div');
		const matches = vi.spyOn(div, 'matches');
		getContentModel(div, specsWith('dl > div', 'menubar div', ':is(menubar, menuitem) div'));
		expect(matches).not.toHaveBeenCalled();
	});
});
