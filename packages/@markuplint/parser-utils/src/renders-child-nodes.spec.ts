import { parse } from '@typescript-eslint/typescript-estree';
import { describe, expect, test } from 'vitest';

import { findGivenElements, rendersChildNodes, rendersOnlyElements } from './renders-child-nodes.js';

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

/** The names of the elements that are given to code */
function readGiven(expression: string) {
	return [...findGivenElements(toExpression(expression))].map(node => {
		const { openingElement } = node as { readonly openingElement?: { readonly name: { readonly name: string } } };
		return openingElement?.name.name ?? '';
	});
}

describe('the elements that are given to code that may render something around them', () => {
	test.each([
		['{wrap(<i />)}', ['i']],
		['{wrap(<><i /></>)}', ['']],
		['{wrap(<i><b /></i>)}', ['i']],
		['{wrap(a, x => <i />)}', ['i']],
		['{wrap({ a: [<i />, () => <b />] })}', ['i', 'b']],
		['{wrap(...[<i />])}', ['i']],
		['{wrap?.(<i />)}', ['i']],
		['{a.b(<i />)(<b />)}', ['i', 'b']],
		['{new Item(<i />)}', ['i']],
		['{html`${<i />}`}', ['i']],
		['{a ? <i /> : wrap(<b />)}', ['b']],
		['{items.map(item => wrap(<i />))}', ['i']],
		['{wrap(items.map(item => <i />))}', ['i']],
		['{[<i />].map(item => <b>{item}</b>)}', ['i']],
		['{Children.map(<i />, child => <b />)}', ['i']],
		['{items.map(wrap(() => <i />))}', ['i']],
		['{items.map(a => a, b => b, <i />)}', ['i']],
		['{this.#map(() => <i />)}', ['i']],
		['{items.map(function* () { yield <i />; })}', ['i']],
		['{items.map(a => a, b => <i />)}', ['i']],
		['{all(<i />)}', ['i']],
		['{Item.all(<i />)}', ['i']],
		['{Item.of(<i />)}', ['i']],
		['{items.fill(a, <i />)}', ['i']],
		['{items[map](() => <i />)}', ['i']],
		['{(a => <b>{a}</b>)(<i />)}', ['i']],
		['{wrap(<i />).filter(Boolean)}', ['i']],
		['{Array.from([<i />], item => <b />)}', ['i']],
		['{List.from(items, item => <i />)}', ['i']],
		['{List.from([<i />])}', ['i']],
		['{items.reduce(wrap(<i />), <b />)}', ['i']],
		['{wrap(items.concat(<i />))}', ['i']],
	])('%s', (expression, expected) => {
		expect(readGiven(expression)).toStrictEqual(expected);
	});
});

describe('no element is given to code that is not known', () => {
	test.each([
		['{<i />}'],
		['{a && <i />}'],
		['{a ? <i /> : b ?? <b />}'],
		['{[<i />, <b />]}'],
		['{(<i /> as Item)!}'],
		['{{ a: <i /> }[key]}'],
		['{{ a: () => <i /> }[key]()}'],
		['{items.map(item => <i />)}'],
		['{items?.map(item => <i />)}'],
		['{items.map(function (item) { if (item) { return <i />; } return <b />; })}'],
		['{items.map((item => <i />) as Render)}'],
		['{items.map(a ? item => <i /> : item => <b />)}'],
		['{items.flatMap(item => [<i />, <b />])}'],
		['{items.filter(a).map(item => <i />)}'],
		['{items.filter(item => <i />)}'],
		['{items.map(async item => <i />)}'],
		['{await Promise.all(items.map(async item => <i />))}'],
		['{Promise.all([<i />, a])}'],
		['{Array(3).fill(<i />)}'],
		['{[<i />, a].fill(<b />, 1)}'],
		['{Array.of(<i />, <b />)}'],
		['{React.Children.map(children, child => <i />)}'],
		['{items.map(item => item.map(a => <i />))}'],
		['{items.reduce((all, item) => [...all, <i />], [<b />])}'],
		['{items.reduceRight((all, item) => [...all, <i />], [])}'],
		['{items.reduce(add, <i />)}'],
		['{items.reduce((all, item) => all.concat(<i />), [])}'],
		['{items.concat(<i />)}'],
		['{items.concat([<i />], [<b />])}'],
		['{Array.from({ length: 3 }, () => <i />)}'],
		['{Array.from([<i />])}'],
		['{[<i />, a].filter(Boolean)}'],
		['{[<i />, <b />].slice(0, a)}'],
		['{(() => <i />)()}'],
		['{(function () { return <i />; })()}'],
		['{(a ? () => <i /> : () => <b />)()}'],
	])('%s', expression => {
		expect(readGiven(expression)).toStrictEqual([]);
	});
});
