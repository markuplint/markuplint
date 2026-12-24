import { expect, test } from 'vitest';

import { parser } from './index.js';

test.each([
	['block a\n  b', 'always'],
	['append a\n  b', 'always'],
	['#{a}\n  b', 'always'],
	['+a\n  b', 'always'],
	['+a(b)\n  b', 'always'],
	['include a.pug\n  b', 'always'],
	['each a in c\n  b', 'always'],
	['mixin a\n  b', 'together'],
	['if a\n  b', 'together'],
	['unless a\n  b', 'together'],
	['- for (const a of c)\n  b', 'together'],
	// It renders one of the `when` blocks
	['case a\n  when 1\n    b', undefined],
])('%s', (code, rendersChildNodes) => {
	const [block] = parser.parse(code).nodeList;
	expect(block?.type === 'psblock' && [block.rendersChildNodes]).toStrictEqual([rendersChildNodes]);
});

test('each branch of a condition renders all of its nodes or none', () => {
	const said = ['if a\n  b\nelse if c\n  b\nelse\n  b', 'case a\n  when 1\n    b\n  default\n    b'].map(code =>
		parser.parse(code).nodeList.flatMap(node => (node.type === 'psblock' ? [node.rendersChildNodes] : [])),
	);
	expect(said).toStrictEqual([
		['together', 'together', 'together'],
		[undefined, 'together', 'together'],
	]);
});
