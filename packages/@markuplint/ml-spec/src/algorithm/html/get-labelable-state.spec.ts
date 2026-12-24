import { createJSDOMElement } from '@markuplint/test-tools';
import { expect, test } from 'vitest';

import { getLabelableState } from './get-labelable-state.js';

test.each([
	['<button></button>', 'button', 'matched'],
	['<input>', 'input', 'matched'],
	['<input type="hidden">', 'input', 'unmatched'],
	['<input type="HIDDEN">', 'input', 'unmatched'],
	['<output></output>', 'output', 'matched'],
	['<fieldset></fieldset>', 'fieldset', 'unmatched'],
	['<x-a></x-a>', 'x-a', 'unmatched'],
	['<svg><button></button></svg>', 'svg > *', 'unmatched'],
])('%s', (html, selector, expected) => {
	expect(getLabelableState(createJSDOMElement(html, selector))).toBe(expected);
});
