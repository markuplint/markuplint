import type { MLASTElement, MLASTPreprocessorSpecificBlock } from '@markuplint/ml-ast';

import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The nodes as they are nested: the name of an element, or the source of a block */
function outline(code: string) {
	const { nodeList } = parser.parse(code);
	const write = (parentNodeUuid: string | null): string =>
		nodeList
			.filter(node => node.parentNodeUuid === parentNodeUuid && node.type !== 'endtag' && node.type !== 'text')
			.map(node => {
				const inner = write(node.uuid);
				return (node.type === 'starttag' ? node.nodeName : `[${node.raw}]`) + (inner ? `(${inner})` : '');
			})
			.join(' ');
	return write(null);
}

const blocksOf = (code: string) =>
	parser.parse(code).nodeList.filter((node): node is MLASTPreprocessorSpecificBlock => node.type === 'psblock');

describe('an element that is given to code', () => {
	test.each([
		['<p>{f(<a/>)}</p>', 'p([{f(<a/>)}](#unknown(a)))'],
		['<p>{f(<a/>, <b/>)}</p>', 'p([{f(<a/>, <b/>)}](#unknown(a) #unknown(b)))'],
		['<p>{f({ a: b => <a/> })}</p>', 'p([{f({ a: b => <a/> })}](#unknown(a)))'],
		['<p>{f(<><a/></>)}</p>', 'p([{f(<><a/></>)}](#unknown(#jsx-fragment(a))))'],
		// The place of what is in an attribute, or in the body of a function, is not known at all
		['<p a={f(<a/>)}/>', 'p a'],
		['<p>{f(() => { return <a/> })}</p>', 'p([{f(() => { return <a/> })}]) a'],
	])('is in an element that is not known: %s', (code, expected) => {
		expect(outline(code)).toBe(expected);
	});

	test.each([
		['<p>{a.map(b => <a/>)}</p>', 'p([{a.map(b => <a/>)}](a))'],
		['<p>{[<a/>, b].filter(Boolean)}</p>', 'p([{[<a/>, b].filter(Boolean)}](a))'],
		['<p>{Array.from(b, () => <a/>)}</p>', 'p([{Array.from(b, () => <a/>)}](a))'],
		['<p>{cloneElement(<a/>)}</p>', 'p([{cloneElement(<a/>)}](a))'],
	])('is in the expression when the code gives it back: %s', (code, expected) => {
		expect(outline(code)).toBe(expected);
	});

	test('has an empty one around it, which is in the list before it', () => {
		const { nodeList } = parser.parse('<p>{f(<a>b</a>)}</p>', { depth: 1 });
		expect(nodeListToDebugMaps(nodeList)).toStrictEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:17](3,16)#ps:JSXExpressionContainer: {f(<a>b</a>)}',
			'[1:7]>[1:7](6,6)#unknown(👻): ',
			'[1:7]>[1:10](6,9)a: <a>',
			'[1:10]>[1:11](9,10)#text: b',
			'[1:11]>[1:15](10,14)a: </a>',
			'[1:17]>[1:21](16,20)p: </p>',
		]);
		expect(nodeList.map(node => node.depth)).toStrictEqual([1, 2, 3, 4, 5, 4, 1]);
		expect(nodeList[2]).toMatchObject({
			elementType: 'authored',
			isGhost: true,
			isFragment: false,
			attributes: [],
		});
		expect((nodeList[2] as MLASTElement).childNodes).toStrictEqual([nodeList[3], nodeList[5]]);
	});
});

describe('an element that is rendered in another place', () => {
	test('is in a block that says so, which renders nothing where it is', () => {
		expect(outline('<p>{createPortal(a && <a/>, b)}</p>')).toBe(
			'p([{createPortal(a && <a/>, b)}]([a && <a/>](a)))',
		);
		const [expression, portal] = blocksOf('<p>{createPortal(a && <a/>, b)}</p>');
		expect(expression).toMatchObject({ rendersUnknownElement: false, renderedText: [] });
		expect(expression).not.toHaveProperty('rendersElsewhere');
		expect(portal).toMatchObject({
			nodeName: '#ps:JSXPortal',
			rendersElsewhere: true,
			rendersChildNodes: 'together',
			rendersUnknownElement: false,
			renderedText: [],
		});
	});
});

describe('an element that a variable or a function gives', () => {
	test.each([
		['const f = () => { const a = <a/>; return <p>{a}</p> }', 'p([{a}]([a](a)))', 'always'],
		['const f = b => { const a = b ? <a/> : null; return <p>{a}</p> }', 'p([{a}]([a](a)))', 'together'],
		['const f = b => { const a = b ? <a/> : <i/>; return <p>{a}</p> }', 'p([{a}]([a](a i)))', 'one'],
		['const f = () => <p>{a()}</p>; const a = () => <a/>', 'p([{a()}]([a()](a)))', 'always'],
	] as const)('is in what stands for it: %s', (code, expected, rendersChildNodes) => {
		expect(outline(code)).toBe(expected);
		expect(blocksOf(code)[1]).toMatchObject({ nodeName: '#ps:JSXValue', rendersChildNodes, blockBehavior: null });
	});

	test('is rendered for each item of a list', () => {
		const code = 'const f = b => { const a = b.map(c => <a/>); return <p>{a}</p> }';
		expect(outline(code)).toBe('p([{a}]([a](a)))');
		expect(blocksOf(code)[1]).toMatchObject({ blockBehavior: { type: 'each', expression: 'a' } });
	});

	test('keeps its place in the list, before what it is in', () => {
		const { nodeList } = parser.parse('const f = () => { const a = <a>b</a>; return <p>{a}</p> }');
		expect(nodeList.map(node => `${node.depth} ${node.raw}`)).toStrictEqual([
			'3 <a>',
			'4 b',
			'3 </a>',
			'0 <p>',
			'1 {a}',
			'2 a',
			'0 </p>',
		]);
		const value = nodeList[5] as MLASTPreprocessorSpecificBlock;
		expect(value.childNodes).toStrictEqual([nodeList[0], nodeList[2]]);
		expect(nodeList[0]!.parentNodeUuid).toBe(value.uuid);
	});
});
