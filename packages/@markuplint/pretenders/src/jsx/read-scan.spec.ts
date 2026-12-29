import { scanComponents } from '@markuplint/js-native';
import { describe, expect, test } from 'vitest';

import { readScan } from './read-scan.js';

const SOURCE = `const A = memo(({ as: T = "p", k, children, ...r }) => <T {...r} a b="c" d={1+e} f={k} {...{ g: h, i: 2 }} {...j}>{l ? "m" : children}{n(<o/>)}{q.map(() => "s")}</T>);
styled.u\`v\`; export default t.w\`x\``;

/**
 * What the native code gives for the source: the test of `crates/markuplint-js-bindings/src/component_wire.rs` has the same
 * numbers.
 */
const NUMBERS: readonly (readonly number[])[] = [
	[2],
	// `A`, which renders the node 11, and has the call `memo(…)`
	[1, 0, 1, 5, 12, 0, 1, 10, 14, 1, 15, 165],
	// The default export, with the tag `t.w`
	[0, 181, 0, 1, 196, 199, 0],
	[12],
	// The first four are the same in each file: nothing, the children, something unknown, and one that can have them
	[0],
	[2],
	[3, 0],
	[3, 2, 2, 1],
	// `"m"`, and `l ? "m" : children`
	[1, 1, 2],
	[4, 2, 4, 1],
	// `<o/>`, and `n(<o/>)`
	[7, 2, 3, 0, 0, 0, 0, 0],
	[3, 1, 6],
	// `"s"`, and `q.map(() => "s")`
	[1, 3, 4],
	[6, 8],
	// What `<T>` has in it
	[5, 3, 5, 7, 9],
	// `<T>`, which is `p` without the prop `as`, and has 8 attributes
	[7, 4, 5, 0, 1, 5, 7, 1, 7, 8, 0, 10, 8],
	// `{...r}`, without `as` and `k`
	[1, 2, 8, 10, 10, 11],
	// `a b="c" d={1+e} f={k}`
	[2, 11, 12],
	[3, 12, 13, 13, 14],
	[4, 14, 15, 76, 79],
	[6, 15, 16, 16, 17],
	// `{...{ g: h, i: 2 }}`
	[7, 17, 18],
	[5, 18, 19, 19, 20],
	// `{...j}`
	[0],
];
const TEXT = 'AmosTaspaskabcdfkgi2';

test('the numbers and the text are what the native code gives', () => {
	expect(scanComponents(SOURCE, true, true)).toStrictEqual({ numbers: new Uint32Array(NUMBERS.flat()), text: TEXT });
});

describe('what is read of the numbers', () => {
	const { components, nodes } = readScan({ numbers: new Uint32Array(NUMBERS.flat()), text: TEXT });

	test('has the components', () => {
		expect(components).toStrictEqual([
			{
				name: 'A',
				offset: 5,
				rendered: 11,
				templateTags: [],
				calls: [{ callee: [10, 14], arguments: [[15, 165]] }],
			},
			{ name: undefined, offset: 181, rendered: undefined, templateTags: [[196, 199]], calls: [] },
		]);
		expect(SOURCE.slice(196, 199)).toBe('t.w');
	});

	test('has a node of each kind', () => {
		expect(nodes).toStrictEqual([
			{ type: 'nothing' },
			{ type: 'children' },
			{ type: 'unknown', nodes: [] },
			{ type: 'unknown', nodes: [2, 1] },
			{ type: 'text', text: 'm' },
			{ type: 'one-of', nodes: [4, 1] },
			{
				type: 'element',
				tag: 'o',
				written: undefined,
				tagProp: undefined,
				declared: undefined,
				content: 0,
				attributes: [],
			},
			{ type: 'unknown', nodes: [6] },
			{ type: 'text', text: 's' },
			{ type: 'repeated', node: 8 },
			{ type: 'list', nodes: [5, 7, 9] },
			{
				type: 'element',
				tag: 'T',
				written: undefined,
				tagProp: { name: 'as', default: 'p' },
				declared: undefined,
				content: 10,
				attributes: [
					{ type: 'spread', omitted: ['as', 'k'] },
					{ type: 'boolean', name: 'a' },
					{ type: 'string', name: 'b', value: 'c' },
					{ type: 'code', name: 'd', range: [76, 79] },
					{ type: 'prop', name: 'f', value: 'k' },
					{ type: 'unknown', name: 'g' },
					{ type: 'expression', name: 'i', value: '2' },
					{ type: 'spread', omitted: undefined },
				],
			},
		]);
		expect(SOURCE.slice(76, 79)).toBe('1+e');
	});
});

test('an element tells whether the file declares the component', () => {
	const declaredIn = (source: string) => {
		const { components, nodes } = readScan(scanComponents(source, true, false));
		const node = nodes[components.at(-1)?.rendered ?? 0];
		return node?.type === 'element' ? node.declared : node;
	};
	expect(declaredIn('const B = () => <p/>; const A = () => <B/>;')).toBe(0);
	expect(declaredIn('const B = make(); const A = () => <B/>;')).toBeNull();
	expect(declaredIn("import B from 'b'; const A = () => <B/>;")).toBeUndefined();
});

test('an element tells the tag as written when the component has another name', () => {
	const { nodes } = readScan(
		scanComponents("import { B } from 'b'; const C = B; const A = () => <C><B/></C>;", true, false),
	);
	expect(nodes.filter(node => node.type === 'element').map(({ tag, written }) => [tag, written])).toStrictEqual([
		['B', undefined],
		['B', 'C'],
	]);
});

test('there is nothing in a file without components', () => {
	expect(readScan(scanComponents('a;', true, true)).components).toStrictEqual([]);
});
