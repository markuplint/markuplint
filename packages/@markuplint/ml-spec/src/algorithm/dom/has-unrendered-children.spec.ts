import { createJSDOMElement as c } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { element } from '../aria/accname/__tests__/test-helpers.js';

import { hasUnrenderedChildren } from './has-unrendered-children.js';

describe('hasUnrenderedChildren', () => {
	test.each([
		['<video></video>', true],
		['<audio></audio>', true],
		['<iframe></iframe>', true],
		['<meter></meter>', true],
		['<progress></progress>', true],
		['<object data="a"></object>', true],
		['<object data=""></object>', false],
		['<object></object>', false],
		['<canvas></canvas>', false],
		['<div></div>', false],
	])('%s: %s', (html, expected) => {
		expect(hasUnrenderedChildren(c(html))).toBe(expected);
	});

	test('an element of another namespace', () => {
		expect(hasUnrenderedChildren(c('<svg><video></video></svg>').children[0]!)).toBe(false);
	});

	test('an element that has no more than the computation of a name requires', () => {
		expect(hasUnrenderedChildren(element('object', { attrs: { data: 'a' } }))).toBe(true);
		expect(hasUnrenderedChildren(element('object'))).toBe(false);
	});
});
