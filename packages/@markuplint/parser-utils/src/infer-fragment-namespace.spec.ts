import { describe, expect, test } from 'vitest';

import { isMathMLElement } from './element-names.js';
import { inferFragmentNamespace } from './get-namespace.js';

const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';

describe('inferFragmentNamespace', () => {
	test.each([
		[['g'], SVG],
		[['linearGradient', 'path'], SVG],
		[['title', 'path'], SVG],
		[['g', 'style', 'script', 'a', 'font'], SVG],
		[['g', 'svg'], SVG],
		[['foreignObject'], SVG],
	])('%j is SVG', (names, expected) => {
		expect(inferFragmentNamespace(names)).toBe(expected);
	});

	test.each([[['div']], [['g', 'div']], [['div', 'g']], [['my-element', 'g']], [['mi', 'g']], [['G']]])(
		'%j is HTML',
		names => {
			expect(inferFragmentNamespace(names)).toBe(HTML);
		},
	);

	test.each([[[]], [['a']], [['title', 'style', 'script', 'font']], [['svg', 'math']]])('%j does not tell', names => {
		expect(inferFragmentNamespace(names)).toBeNull();
	});
});

test('isMathMLElement', () => {
	expect(isMathMLElement('mi')).toBe(true);
	expect(isMathMLElement('math')).toBe(true);
	expect(isMathMLElement('g')).toBe(false);
	expect(isMathMLElement('div')).toBe(false);
});
