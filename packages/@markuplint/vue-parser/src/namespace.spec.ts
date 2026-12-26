import { expect, test } from 'vitest';

import { parser } from './parser.js';

/** The elements with the last part of their namespace */
function namespaces(code: string) {
	const { nodeList } = parser.parse(`<template>${code}</template>`);
	return nodeList.flatMap(node =>
		node.type === 'starttag' && !node.isFragment
			? [
					`${node.nodeName}:${node.namespace.split('/').at(-1)?.replace('xhtml', 'html').replace('MathML', 'mathml')}`,
				]
			: [],
	);
}

test.each([
	['branches', '<g v-if="x" /><path v-else />', ['g:svg', 'path:svg']],
	['a slot is no element of the output', '<slot /><g />', ['g:svg']],
	['a template that is rendered away', '<template v-if="x"><g /></template>', ['template:svg', 'g:svg']],
	['a component that is an a', '<component is="a" href="/"><path /></component>', ['a:svg', 'path:svg']],
	['a component that is an svg', '<component is="svg"><g /></component>', ['svg:svg', 'g:svg']],
	['a component that is a g', '<component is="g" />', ['g:svg']],
	[
		'templates of slots are read by themselves',
		'<Foo><template #a><g /></template><template #b><div></div></template></Foo>',
		['Foo:html', 'template:html', 'g:svg', 'template:html', 'div:html'],
	],
])('%s', (_, code, expected) => {
	expect(namespaces(code)).toStrictEqual(expected);
});
