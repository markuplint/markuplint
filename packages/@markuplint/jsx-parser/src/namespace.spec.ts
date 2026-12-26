import { expect, test } from 'vitest';

import { parser } from './parser.js';

/** The elements with the last part of their namespace */
function namespaces(code: string) {
	const { nodeList } = parser.parse(`<>${code}</>`);
	return nodeList.flatMap(node =>
		node.type === 'starttag' && !node.isFragment
			? [
					`${node.nodeName}:${node.namespace.split('/').at(-1)?.replace('xhtml', 'html').replace('MathML', 'mathml')}`,
				]
			: [],
	);
}

test.each([
	['a style in SVG', '<g><style>{css}</style></g>', ['g:svg', 'style:svg']],
	['an expression', '{x ? <g /> : <path />}', ['g:svg', 'path:svg']],
	['a prop', '<div><Foo icon={<g />} /></div>', ['div:html', 'Foo:html', 'g:svg']],
])('%s', (_, code, expected) => {
	expect(namespaces(code)).toStrictEqual(expected);
});
