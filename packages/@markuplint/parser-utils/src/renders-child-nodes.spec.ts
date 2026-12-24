import { parse } from '@typescript-eslint/typescript-estree';
import { describe, expect, test } from 'vitest';

import { rendersChildNodes, rendersOnlyElements } from './renders-child-nodes.js';

function toExpression(expression: string) {
	const [statement] = parse(`<>${expression}</>`, { jsx: true }).body;
	if (statement?.type !== 'ExpressionStatement' || statement.expression.type !== 'JSXFragment') {
		throw new Error(`${expression} is no child of a fragment`);
	}
	const [container] = statement.expression.children;
	if (container?.type !== 'JSXExpressionContainer') {
		throw new Error(`${expression} is no expression`);
	}
	return container.expression;
}

function read(expression: string) {
	return rendersChildNodes(toExpression(expression));
}

describe('all of the elements that are written in the expression are rendered', () => {
	test.each([
		['{<i />}'],
		['{(<><i /><b /></>)}'],
		['{<i /> as Item}'],
		['{<i /> satisfies Item}'],
		['{(<i />)!}'],
		['{[<i />, <b />]}'],
		["{[<i />, 'a', b, , null, <b />]}"],
		['{[<i />, ...items]}'],
		['{[[<i />, <b />], <u />]}'],
		['{(() => [<i />, <b />])()}'],
	])('%s', expression => {
		expect(read(expression)).toBe('always');
	});
});

describe('all of them are rendered, or none', () => {
	test.each([
		['{a && <i />}'],
		['{a && [<i />, <b />]}'],
		['{a && b && [<i />, <b />]}'],
		['{a || [<i />, <b />]}'],
		['{a ?? [<i />, <b />]}'],
		['{a ? [<i />, <b />] : null}'],
		['{a ? b : [<i />, <b />]}'],
		['{a ? b : c && [<i />, <b />]}'],
		['{[a && [<i />, <b />], c]}'],
		['{a.map(b => <i />)}'],
		['{a.b?.map(c => [<i />, <b />])}'],
		['{a.flatMap(b => (b ? [<i />, <b />] : []))}'],
		['{React.Children.map(a, b => [<i />, <b />])}'],
		['{(() => a && [<i />, <b />])()}'],
	])('%s', expression => {
		expect(read(expression)).toBe('together');
	});
});

describe('one of them may be rendered without another', () => {
	test.each([
		['{a ? <i /> : <b />}'],
		['{a ? <i /> : b ? <b /> : null}'],
		['{(a && <i />) || <b />}'],
		['{[a && <i />, <b />]}'],
		// The array renders one of the two, which does not depend on what is around the array
		['{[a ? <i /> : <b />]}'],
		['{a ? [b ? <i /> : <b />] : <u />}'],
		['{a ? [b ? <i /> : <b />] : null}'],
		['{[[a ? <i /> : <b />], <u />]}'],
		['{a.map(b => [b ? <i /> : <b />])}'],
		['{[<i />, ...a.map(b => <b />)]}'],
		['{a(<i />) && <b />}'],
		['{a(<i />) ? <b /> : null}'],
		['{a.map(b => (b ? <i /> : <b />))}'],
		['{[<i />, <b />].map(a => a)}'],
		['{a.map(b => <i />, <b />)}'],
		['{a.map(b => { if (b) return <i />; return <b />; })}'],
		['{render(<i />, <b />)}'],
		['{render([<i />, <b />])}'],
		['{(a => [a, <b />])(<i />)}'],
		['{(async () => [<i />, <b />])()}'],
		['{(<i />, <b />)}'],
		['{{ a: <i />, b: <b /> }[c]}'],
	])('%s', expression => {
		expect(read(expression)).toBeUndefined();
	});
});

test.each([
	['{a}'],
	["{'a'}"],
	['{/* a */}'],
	['{[]}'],
	['{[a, b]}'],
	['{a ? b : c}'],
	['{a && b}'],
	['{a.map(b => b)}'],
])('%s: no element is written in it', expression => {
	expect(read(expression)).toBeUndefined();
});

test('a private method whose name is `map` is not the one of an array', () => {
	const [statement] = parse('class A { #map() {} b() { this.#map(c => <i />); } }', { jsx: true }).body;
	const method = statement?.type === 'ClassDeclaration' ? statement.body.body[1] : undefined;
	const call = method?.type === 'MethodDefinition' ? method.value.body?.body[0] : undefined;
	const expression = call?.type === 'ExpressionStatement' ? call.expression : undefined;
	expect(expression?.type).toBe('CallExpression');
	expect(rendersChildNodes(expression)).toBeUndefined();
	expect(rendersOnlyElements(expression)).toBe(false);
});

describe('whether something else than the elements is rendered after one of them', () => {
	test.each([
		['{<i />}'],
		['{a && <i />}'],
		['{a ? <i /> : null}'],
		['{a ? <i /> : undefined}'],
		["{a ? <i /> : ''}"],
		['{a ? <i /> : false}'],
		['{null ?? <i />}'],
		['{[<i />, , <b />]}'],
		['{(<i /> as Item)!}'],
		['{a?.map(b => <i />)}'],
		['{a.flatMap(b => [<i />, <b />])}'],
		['{React.Children.map(a, b => <i />)}'],
		['{a.map(b => { const c = () => b; if (b) { return <i />; } return; })}'],
		['{(function () { return <i />; })()}'],
	])('nothing is for %s', expression => {
		expect(rendersOnlyElements(toExpression(expression))).toBe(true);
	});

	test.each([
		['{a}'],
		['{a.b}'],
		['{a || <i />}'],
		['{a ? <i /> : b}'],
		['{a ? <i /> : 0}'],
		['{a ? <i /> : true}'],
		["{a ? <i /> : 'b'}"],
		['{[<i />, a]}'],
		['{[<i />, ...a]}'],
		['{a.map(b => b.c)}'],
		['{a.map(render)}'],
		['{a.map(b => { if (b) { return <i />; } return b; })}'],
		['{a.map(async b => <i />)}'],
		['{(function* () { return <i />; })()}'],
		['{a.filter(b => <i />)}'],
		['{render(<i />)}'],
	])('something may be for %s', expression => {
		expect(rendersOnlyElements(toExpression(expression))).toBe(false);
	});
});
