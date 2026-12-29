import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

/** Each node with the raw of its children */
function childrenOf(code: string) {
	const { nodeList } = parser.parse(code);
	return Object.fromEntries(
		nodeList
			.filter((node): node is Extract<MLASTNodeTreeItem, { childNodes: unknown }> => 'childNodes' in node)
			.map(node => [node.raw, node.childNodes.map(child => child.raw)]),
	);
}

describe('the elements in the expressions of one element', () => {
	test('are children of the expression that they are written in', () => {
		expect(childrenOf('<p>{a && <b/>}text{c && <i/>}</p>')).toStrictEqual({
			'<p>': ['{a && <b/>}', 'text', '{c && <i/>}'],
			'{a && <b/>}': ['<b/>'],
			'<b/>': [],
			'{c && <i/>}': ['<i/>'],
			'<i/>': [],
		});
	});

	test('are not children of an expression before them that has no element', () => {
		const children = childrenOf('<p>{a}{c ? <b>x</b> : <i/>}</p>');
		expect(children['{a}']).toStrictEqual([]);
		expect(children['{c ? <b>x</b> : <i/>}']).toStrictEqual(['<b>', '</b>', '<i/>']);
	});

	test('are not children of a loop before them', () => {
		const children = childrenOf('<ul>{a.map(b => <li/>)}{c && <hr/>}</ul>');
		expect(children['{a.map(b => <li/>)}']).toStrictEqual(['<li/>']);
		expect(children['{c && <hr/>}']).toStrictEqual(['<hr/>']);
	});

	test('are children of the expression at every level', () => {
		const children = childrenOf('<p>{a && <b>{d}{e && <u/>}</b>}{c && <i/>}</p>');
		expect(children['{a && <b>{d}{e && <u/>}</b>}']).toStrictEqual(['<b>', '</b>']);
		expect(children['{d}']).toStrictEqual([]);
		expect(children['{e && <u/>}']).toStrictEqual(['<u/>']);
		expect(children['{c && <i/>}']).toStrictEqual(['<i/>']);
	});

	test.each([
		['<p>{x && <b><i>t</i></b>}</p>', ['0 <p>', '1 {', '2 <b>', '3 <i>', '4 t', '3 </i>', '2 </b>', '0 </p>']],
		[
			'<p>{x && <b>{y && <i><u/></i>}</b>}</p>',
			['0 <p>', '1 {', '2 <b>', '3 {', '4 <i>', '5 <u/>', '4 </i>', '2 </b>', '0 </p>'],
		],
	])('are one level deeper than the expression, and what is in them than they are: %s', (code, depths) => {
		const { nodeList } = parser.parse(code);
		expect(nodeList.map(node => `${node.depth} ${node.raw.replace(/^\{.*\}$/, '{')}`)).toStrictEqual(depths);
	});
});

describe('the elements of a function whose result is rendered where it is written', () => {
	/** The raw of the children of the expression, and of the elements that are in no element */
	function read(expression: string) {
		const { nodeList } = parser.parse(`<p>${expression}</p>`);
		const block = nodeList.find(node => node.type === 'psblock');
		return {
			children: block?.childNodes.map(child => child.raw),
			others: nodeList
				.filter(node => node.type === 'starttag' && node.parentNodeUuid === null && node.nodeName !== 'p')
				.map(node => node.raw),
		};
	}

	test.each([
		['{(() => <b/>)()}', ['<b/>']],
		['{(() => <b/>)?.()}', ['<b/>']],
		['{(function () { return <b/>; })()}', ['<b/>']],
		['{(() => (a ? <b/> : <i/>))()}', ['<b/>', '<i/>']],
		['{(() => { if (a) { return <b/>; } return <i/>; })()}', ['<b/>', '<i/>']],
		['{(() => { switch (a) { case 1: return <b/>; default: { return <i/>; } } })()}', ['<b/>', '<i/>']],
		['{(() => { for (const b of a) { try { return <b/>; } finally { c(); } } })()}', ['<b/>']],
		['{(() => { return a.map(b => <b/>); })()}', ['<b/>']],
		['{a && (() => { return (() => { return <b/>; })(); })()}', ['<b/>']],
		['{a.map(b => { return <b/>; })}', ['<b/>']],
		['{a.map(function (b) { if (b) { return <b/>; } return <i/>; })}', ['<b/>', '<i/>']],
		['{React.Children.map(a, b => { return <b/>; })}', ['<b/>']],
	])('are children of the expression when it returns them: %s', (expression, children) => {
		expect(read(expression)).toStrictEqual({ children, others: [] });
	});

	test.each([
		['{(() => { const b = <b/>; return <i/>; })()}', ['<i/>'], ['<b/>']],
		['{(() => { const c = () => { return <b/>; }; return c(); })()}', [], ['<b/>']],
		['{a.filter(b => { return <b/>; })}', [], ['<b/>']],
		['{a.map(b => { const c = <b/>; return <i/>; })}', ['<i/>'], ['<b/>']],
	])('are in no element when it does something else with them: %s', (expression, children, others) => {
		expect(read(expression)).toStrictEqual({ children, others });
	});

	test.each([['{[<b/>].map(b => <i/>)}', ['<i/>'], ['<b/>']]])(
		'nor are those that other code is called on: %s',
		(expression, children, others) => {
			expect(read(expression)).toStrictEqual({ children, others });
		},
	);

	test('nor are those of a call whose result is called, and what that one is given is in an element that is not known', () => {
		const { nodeList } = parser.parse('<p>{a(<b/>)(<i/>)}</p>');
		const nameOfParent = (raw: string) => {
			const uuid = nodeList.find(node => node.raw === raw)!.parentNodeUuid;
			return nodeList.find(node => node.uuid === uuid)?.nodeName;
		};
		expect([nameOfParent('<b/>'), nameOfParent('<i/>')]).toStrictEqual([undefined, '#unknown']);
	});

	test('are children of the expression when they are items of a list that a method gives back', () => {
		expect(read('{[a && <b/>].filter(Boolean)}')).toStrictEqual({ children: ['<b/>'], others: [] });
	});

	test.each([
		['{a.map(({ b = <b/> }) => <i/>)}', ['<i/>'], ['<b/>']],
		['{a.map((b = <b/>) => { return <i/>; })}', ['<i/>'], ['<b/>']],
		['{((b = <b/>) => b)()}', [], ['<b/>']],
		['{({ b = <b/> } = a)}', [], ['<b/>']],
		['{{ [c(<b/>)]: <i/> }}', ['<i/>'], ['<b/>']],
		['{class extends c(<b/>) {}}', [], ['<b/>']],
		['{import(c(<b/>))}', [], ['<b/>']],
	])('nor are those of a default, a key and the like: %s', (expression, children, others) => {
		expect(read(expression)).toStrictEqual({ children, others });
	});

	test('are read outside an element as well', () => {
		expect(parser.parse('const a = (() => { return <b/>; })();').nodeList.map(node => node.raw)).toStrictEqual([
			'<b/>',
		]);
	});
});

describe('whether the elements of an expression are rendered together', () => {
	test.each([
		['<p>{<b/>}</p>', 'always'],
		['<p>{[<b/>, <i/>]}</p>', 'always'],
		['<p>{a && <b/>}</p>', 'together'],
		['<p>{a && [<b/>, <i/>]}</p>', 'together'],
		// One of them, or a number that is not told
		['<p>{a ? <b/> : <i/>}</p>', undefined],
		['<p>{[a && <b/>, !a && <i/>]}</p>', undefined],
		['<p>{render(<b/>)}</p>', undefined],
		['<p>{a}</p>', undefined],
	])('%s: %s', (code, rendersChildNodes) => {
		const block = parser.parse(code).nodeList.find(node => node.type === 'psblock');
		expect(block?.type === 'psblock' && [block.rendersChildNodes]).toStrictEqual([rendersChildNodes]);
	});
});
