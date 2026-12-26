import { expect, test } from 'vitest';

import { parser } from './parser.js';

/** The elements with the last part of their namespace */
function namespaces(code: string) {
	const { nodeList } = parser.parse(code);
	return nodeList.flatMap(node =>
		node.type === 'starttag' && !node.isFragment
			? [
					`${node.nodeName}:${node.namespace.split('/').at(-1)?.replace('xhtml', 'html').replace('MathML', 'mathml')}`,
				]
			: [],
	);
}

test.each([
	['a style that Astro bundles is no element of the output', '<style>a{}</style><g />', ['style:html', 'g:svg']],
	['a style that Astro bundles in SVG', '<g><style>a{}</style></g>', ['g:svg', 'style:svg']],
	['an expression', '{x ? <g /> : <path />}', ['g:svg', 'path:svg']],
	['a slot is no element of the output', '<slot /><g />', ['g:svg']],
	['a fragment', '<><g /></>', ['g:svg']],
	['the frontmatter', '---\nconst a = 1;\n---\n<g />', ['g:svg']],
])('%s', (_, code, expected) => {
	expect(namespaces(code)).toStrictEqual(expected);
});
