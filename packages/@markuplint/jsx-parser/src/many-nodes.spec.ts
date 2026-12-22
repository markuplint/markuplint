import { afterEach, describe, test, expect, vi } from 'vitest';

import { parser } from './parser.js';

afterEach(() => {
	vi.restoreAllMocks();
});

/** How many nodes the walks of a parse visit */
function countVisits(code: string) {
	let visits = 0;
	const walk = parser.walk.bind(parser);
	const spy = vi.spyOn(parser, 'walk').mockImplementation((nodeList, walker, depth) => {
		walk(
			nodeList,
			(...args) => {
				visits++;
				walker(...args);
			},
			depth,
		);
	});
	parser.parse(code);
	spy.mockRestore();
	return visits;
}

/** How many times a parse slices the code */
function countSlices(code: string) {
	const spy = vi.spyOn(parser, 'sliceFragment');
	parser.parse(code);
	const { length } = spy.mock.calls;
	spy.mockRestore();
	return length;
}

describe('a code of many nodes', () => {
	// Twice the code: about 2 times the work, and 4 times when each node looks at all of the others

	test('the elements in expressions are given to their containers without a walk of the tree for each one', () => {
		const code = (count: number) => `<div>${'<p>{a && <b/>}</p>'.repeat(count)}</div>`;
		expect(countVisits(code(100)) / countVisits(code(50))).toBeLessThan(2.5);
	});

	test('a tag looks only at the comments in it', () => {
		const code = (count: number) => `<div>${'{/* c */}<p>a</p>'.repeat(count)}</div>`;
		expect(countSlices(code(100)) / countSlices(code(50))).toBeLessThan(2.5);
	});
});

describe('a comment in a tag', () => {
	test('is no attribute, wherever the other comments are', () => {
		const code = '/* a */ <div /* b="1" */ c="2" // d="3"\n e="4">{/* f */}<i /* g */ h/></div> /* i */';
		const { nodeList } = parser.parse(code);
		const tags = nodeList.filter(node => node.type === 'starttag');
		expect(tags.map(tag => tag.attributes.map(attr => `${attr.raw}@${attr.offset}`))).toStrictEqual([
			['c="2"@25', 'e="4"@41'],
			['h@67'],
		]);
	});
});
