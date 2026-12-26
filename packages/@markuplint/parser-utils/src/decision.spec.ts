import { describe, test, expect } from 'vitest';

import { isComponentName, isSVGOnlyElement } from './decision.js';

describe('isComponentName', () => {
	test.each(['Tabs.Root', 'motion.div', 'Comp', 'RouterLink', 'Foo-Bar', 'ns.Item'])(
		'"%s" is a component name',
		name => {
			expect(isComponentName(name)).toBe(true);
		},
	);

	test.each(['div', 'svg', 'foreignObject', 'x-foo', 'my-widget.v2', 'annotation-xml', 'slot', 'component'])(
		'"%s" is not a component name',
		name => {
			expect(isComponentName(name)).toBe(false);
		},
	);
});

describe('isSVGOnlyElement', () => {
	test.each(['g', 'path', 'circle', 'clipPath', 'foreignObject', 'svg'])('"%s" is an SVG-only element', name => {
		expect(isSVGOnlyElement(name)).toBe(true);
	});

	test.each(['a', 'script', 'style', 'title', 'div', 'span', 'math', 'clippath', 'G'])(
		'"%s" is not an SVG-only element',
		name => {
			expect(isSVGOnlyElement(name)).toBe(false);
		},
	);
});
