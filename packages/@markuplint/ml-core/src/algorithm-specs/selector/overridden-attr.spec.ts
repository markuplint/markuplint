import { Selector } from '@markuplint/selector';
import { describe, expect, test } from 'vitest';

import { elementOf } from '../element-of.js';

/**
 * Of two attributes of one name, the element has one (the first in the HTML syntax, the last in a props object): the
 * other is in the list of the attributes of the element but is not an attribute of the DOM, so no selector matches it.
 */
describe('a selector of an attribute', () => {
	// The HTML parser keeps the first of the two: `role="b"` is overridden
	const el = elementOf('<x role="a" role="b"></x>', 'x');

	test('matches the attribute that the element has', () => {
		expect(new Selector('[role=a]').match(el)).not.toBe(false);
	});

	test('does not match an attribute that another of its name overrides', () => {
		expect(new Selector('[role=b]').match(el)).toBe(false);
		expect(new Selector('[role$=b]').match(el)).toBe(false);
	});
});
