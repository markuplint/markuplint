import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

// Astro renders a variable used as a tag as a literal HTML tag unless it is capitalized or is a member of one.
describe('isComponentName', () => {
	test.each(['Foo', 'RouterLink', 'Tabs.Root', 'ui.Item', 'motion.div'])('"%s" is a component name', name => {
		expect(parser.isComponentName(name)).toBe(true);
	});

	test.each(['div', 'foo', 'x-foo', 'foreignObject', '_Layout', 'my-widget.v2'])(
		'"%s" is not a component name',
		name => {
			expect(parser.isComponentName(name)).toBe(false);
		},
	);

	test.each(['a.B', 'Foo.bar_1', 'x.default'])('"%s", a member of a variable, is a component name', name => {
		expect(parser.isComponentName(name)).toBe(true);
	});

	// What the compiler of Astro writes as it is, or does not take
	test.each(['_a.b', '$a.b', 'é.b', 'a.b-c', 'Foo.bar-baz', 'a.1', 'a.'])(
		'"%s" is not a member of a variable',
		name => {
			expect(parser.isComponentName(name)).toBe(false);
		},
	);

	test.each(['Foo-bar', 'Foo-Bar'])('"%s", which is written to the page as a tag, is not a component name', name => {
		expect(parser.isComponentName(name)).toBe(false);
	});

	test('a tag that names a member of a variable is an authored element', () => {
		const types = parser
			.parse('<motion.div></motion.div><ui.Item />')
			.nodeList.flatMap(node => (node.type === 'starttag' ? [node.elementType] : []));
		expect(types).toStrictEqual(['authored', 'authored']);
	});
});
