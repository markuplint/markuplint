import { parseSync } from 'oxc-parser';
import { describe, expect, test } from 'vitest';

import { findGivenElements, rendersChildNodes, rendersLoop, rendersOnlyElements } from './renders-child-nodes.js';

/** The statements of a piece of TSX, which has to parse: the parser recovers from an error and gives a tree anyway */
function parse(code: string) {
	const { program, errors } = parseSync('code.tsx', code);
	if (errors.length > 0) {
		throw new Error(`${code}: ${errors[0]!.message}`);
	}
	return program.body;
}

function toExpression(expression: string) {
	const [statement] = parse(`<>${expression}</>`);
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
	const [statement] = parse('class A { #map() {} b() { this.#map(c => <i />); } }');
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
		['{a.map(async b => <i />)}'],
		['{await Promise.all(a.map(async b => <i />))}'],
		['{[a && <i />, <b />].filter(Boolean)}'],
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
		['{(function* () { return <i />; })()}'],
		['{a.filter(b => <i />)}'],
		['{render(<i />)}'],
		['{a.map(async b => await b.load(<i />))}'],
		['{a.map(b => <i />).concat(c)}'],
		['{a.map(b => <i />).join()}'],
		['{all(a.map(b => <i />))}'],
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

describe('the elements that are written where the expression renders nothing', () => {
	test.each([
		// The default of a parameter
		['{items.map(({ a = <i /> }) => <b>{a}</b>)}', ['i']],
		['{items.map((a = <i />) => <b>{a}</b>)}', ['i']],
		['{(({ a = <i /> }) => <b>{a}</b>)({})}', ['i']],
		['{items.map(function ({ a = <i /> }) { return <b>{a}</b>; })}', ['i']],
		// The statements of a function
		['{items.map(a => { const c = <i />; return <b>{c}</b>; })}', ['i']],
		['{items.map(a => { let c; if (a) { c = <i />; } return <b>{c}</b>; })}', ['i']],
		['{items.map(a => { const { c = <i /> } = a; return <b>{c}</b>; })}', ['i']],
		['{items.map(a => { const c = () => { return <i />; }; return <b>{c()}</b>; })}', ['i']],
		['{items.map(a => { function c() { return <i />; } return <b>{c()}</b>; })}', ['i']],
		['{items.map(a => { const c = [<i />]; return c.map(d => <b>{d}</b>); })}', ['i']],
		['{(() => { const c = <i />; return <b>{c}</b>; })()}', ['i']],
		['{() => { const c = <i />; return <b>{c}</b>; }}', ['i']],
		['{items.map(a => { const c = <i />; return c ? <b>{c}</b> : null; })}', ['i']],
		['{items.map(a => { const c = <i />; return c && <b>{c}</b>; })}', ['i']],
		['{items.map(a => { const c = <i />; return wrap(c); })}', ['i']],
		// What a function that is given to code returns
		['{wrap(() => { return <i />; })}', ['i']],
		// A computed key, and a class
		['{{ [<i />]: <b /> }[key]}', ['i']],
		['{items.map(a => { class C { d() { return <i />; } } return <b>{new C().d()}</b>; })}', ['i']],
		// The name is not that of the variable that has the element
		['{items.map(a => { const c = <i />; return a.map(c => c); })}', ['i']],
		['{items.map(a => { const c = <i />; return a.map(({ c }) => c); })}', ['i']],
		['{items.map(a => { if (a) { const c = <i />; return <b>{c}</b>; } const c = 1; return c; })}', ['i']],
		['{items.map(a => { { const c = <i />; } return c; })}', ['i']],
		// What `filter` calls only tells which items are left
		['{items.filter(item => <i />)}', ['i']],
		// Something else has taken its place where the variable is returned
		['{items.map(a => { let c = <i />; if (a) { c = <b>{c}</b>; } else { c = <u />; } return c; })}', ['i']],
		['{items.map(a => { let c = <i />; if (a) { return <b>{c}</b>; } c = <u />; return c; })}', ['i']],
		['{items.map(a => { const c = <i />; return <><b>{c}</b></>; })}', ['i']],
		// Nothing of a list is rendered by its length
		['{(() => { const c = a.map(b => <i />); return c.length || <b>{c}</b>; })()}', ['i']],
		['{(() => { const c = a.map(b => ({ d: <i /> })); return c[0]; })()}', ['i']],
		['{[<i />].map((a, b) => b)}', ['i']],
		[
			'{(() => { for (const a of b) { let c = <b />; switch (a) { case 1: c = <i />; continue; } return c; } })()}',
			['i'],
		],
		// Another part of an object, or of a list
		['{items.map(a => { const c = { d: <i />, e: <b /> }; return c.e; })}', ['i']],
		['{items.map(a => { const [c, d] = [<i />, <b />]; return <u>{c}{d}</u>; })}', ['i', 'b']],
		['{items.map(a => { const c = [<i />, <b />]; return c[1]; })}', ['i']],
		// It is changed by code that is not read
		['{items.map(a => { const c = { d: <i /> }; c.d = <b>{c.d}</b>; return c.d; })}', ['i', 'b']],
		// It is rendered in what takes its place
		['{items.map(a => { let c = <i />; c = <b>{c}</b>; return c; })}', ['i']],
		['{items.map(a => { let c = <i />; if (a) { c = <b>{c}</b>; } c = <u>{c}</u>; return c; })}', ['i', 'b']],
		['{items.map(a => { let c = <i />; if (a) { c = <b>{c}</b>; } else { c = <u>{c}</u>; } return c; })}', ['i']],
	])('%s', (expression, expected) => {
		expect(readGiven(expression)).toStrictEqual(expected);
	});
});

describe('the elements that the expression renders by the name of a variable', () => {
	test.each([
		['{items.map(a => { const c = <i />; return c; })}'],
		['{items.map(a => { const c = <i />; return a ? c : null; })}'],
		['{items.map(a => { const c = <i />; return a && [c, ...b]; })}'],
		['{items.map(a => { const c = <i />; return b ?? c; })}'],
		['{items.map(a => { const c = a && <i />; const d = c as Item; return d; })}'],
		['{items.map(a => { let c; if (a) { c = <i />; } else { c = <b />; } return c; })}'],
		['{items.map(a => { let c = null; switch (a) { case 1: c = <i />; } return c; })}'],
		['{items.map(a => { const c = a.map(d => <i />); return c; })}'],
		['{items.map(a => { const c = [<i />, null]; return c.filter(Boolean); })}'],
		['{items.map(a => { const c = d => <i />; return a.map(c); })}'],
		['{items.map(a => { const c = d => { return <i />; }; return c(a); })}'],
		['{items.map(a => { function c() { return <i />; } return c(); })}'],
		['{items.map(a => { function c() { return <i />; } return a.map(c); })}'],
		['{items.map(a => { const c = <i />; return a.map(b => c); })}'],
		['{items.map(({ a = <i /> }) => a)}'],
		['{items.map((a = <i />) => { return a; })}'],
		['{items.map(a => { const { c = <i /> } = a; return c; })}'],
		['{(() => { const c = <i />; return c; })()}'],
		['{(async () => { const c = <i />; return c; })()}'],
		['{() => { const c = <i />; return c; }}'],
		// A block has names of its own
		['{items.map(a => { if (a) { const c = <i />; return c; } else { const c = <b />; return c; } })}'],
		['{items.map(a => { switch (a) { case 1: { const c = <i />; return c; } } const c = <b />; return c; })}'],
		// What the variable has at each of the places where it is returned
		['{items.map(a => { let c = <i />; if (a) { return c; } c = <b />; return c; })}'],
		['{items.map(a => { let c = <i />; if (a) { return c; } c = <b>{c}</b>; return c; })}'],
		['{items.map(a => { let c = <i />; for (const d of a) { if (d) { return c; } c = <b />; } return null; })}'],
		['{items.map(a => { let c; try { c = <i />; load(); } catch { c = <b />; } return c; })}'],
		['{items.map(a => { let c = a.b && <i />; c ??= <b />; return c; })}'],
		['{items.map(a => { let c = a.b && <i />; c ||= <b />; return c; })}'],
		['{(() => { let c = null; l: { if (a) { c = <i />; break l; } c = <b />; } return c; })()}'],
		[
			'{(() => { let c; l: for (const a of b) { for (const d of a) { c = <i />; continue l; } c = <b />; } return c; })()}',
		],
		['{(() => { let c = <i />; for (const a of b) { c = <b>{c}</b>; } return c; })()}'],
		['{(() => { let c; let d; for (const a of b) { c = d; d = <i />; } return c; })()}'],
		['{(() => { let c; try { c = <i />; load(); c = <b />; } catch { return c; } return null; })()}'],
		['{(() => { let c; try { if (a) { c = <i />; throw a; } } catch { return c; } return null; })()}'],
		// A variable whose first value is not told
		['{items.map(a => { let { c } = a; if (!c) { c = <i />; } return c; })}'],
		['{items.map(a => { if (!a.b) { a = <i />; } return a; })}'],
		['{items.map(a => { let c; const set = () => { c = <i />; }; set(); return c; })}'],
		// A part of an object, or of a list
		['{items.map(a => { const c = { d: <i />, e: <b /> }; return c[a.f]; })}'],
		['{items.map(a => { const c = { d: () => <i /> }; return c.d(); })}'],
		['{items.map(a => { const c = { d: <i /> }; return c.d; })}'],
		['{items.map(a => { const { c } = { c: <i /> }; return c; })}'],
		['{items.map(a => { const [c] = [<i />]; return c; })}'],
		['{items.map(a => { let c; return (c = <i />); })}'],
		// What a function that is written there is given
		['{[<i />].map(a => a)}'],
		['{(() => { const c = [<i />]; return c.map(a => a); })()}'],
		['{(() => { const c = [{ d: <i /> }]; return c.map(({ d }) => d); })()}'],
		['{(a => a)(<i />)}'],
		['{(() => { const c = () => <i />; return Array.from(items, c); })()}'],
		['{(() => { const c = a.map(b => <i />); return c[0]; })()}'],
		['{(() => { const c = a.map(b => ({ d: <i /> })); return c[0].d; })()}'],
		['{items.map(a => { const c = <i />; return (load(), c); })}'],
		['{(function* () { const c = <i />; yield c; })()}'],
		['{(function* () { const c = [<i />]; yield* c; })()}'],
		['{(async () => { const c = await <i />; return c; })()}'],
		['{items.map(a => { const c = <i />; return <>{c}</>; })}'],
		['{items.map(({ c = <i /> }) => <>{c}{a}</>)}'],
		['{items.map(a => { const c = <i />; return <Fragment>{c}</Fragment>; })}'],
		['{items.map(a => { const c = <i />; return <><>{a && c}</></>; })}'],
		// Rendered in one way as it is, and in another in an element
		['{items.map(a => { let c = <i />; if (a) { c = <b>{c}</b>; } return c; })}'],
		['{items.map(a => { const c = <i />; return a ? <b>{c}</b> : c; })}'],
		// Astro renders what a generator gives
		['{(function* () { yield <i />; })()}'],
		['{(function* () { for (const a of items) { yield <i />; } })()}'],
		['{items.map(a => { if (a) { return <i />; } for (;;) { return <b />; } })}'],
	])('%s', expression => {
		expect(readGiven(expression)).toStrictEqual([]);
	});
});

test('any number of variables that have each other as their values', () => {
	const count = 3000;
	const names = Array.from({ length: count }, (_, i) => `const a${i + 1} = a${i};`).join(' ');
	expect(readGiven(`{(() => { const a0 = <i />; ${names} const b = <b />; return a${count}; })()}`)).toStrictEqual([
		'b',
	]);
});

test('a variable that is several parts of itself ends', () => {
	const parts = Array.from({ length: 12 }, (_, i) => `a.b${i}`).join(' || ');
	expect(
		readGiven(
			`{(() => { let a = c; const d = <i />; const e = <b />; while (a.f) { a = ${parts}; } return [a, d]; })()}`,
		),
	).toStrictEqual(['b']);
});

test('a variable that has itself as its value ends', () => {
	expect(
		readGiven('{(() => { const a = () => a(); let b = c; let c = b; return [a(), b, <i />]; })()}'),
	).toStrictEqual([]);
});

describe('whether the elements are those of a loop', () => {
	test.each([
		['{a.map(b => <i />)}', true],
		['{a?.map(b => { return <i />; })}', true],
		['{a.flatMap(b => [<i />, <b />])}', true],
		['{a.map(async b => <i />)}', true],
		['{await Promise.all(a.map(async b => <i />))}', true],
		['{a && a.map(b => <i />)}', true],
		['{a ? b.map(c => <i />) : <b />}', true],
		['{a.filter(b => b.c).map(b => <i />)}', true],
		['{a.map(b => <i />).slice(1)}', true],
		['{(() => a.map(b => <i />))()}', true],
		['{(() => { const c = <b />; return a.map(b => <i>{c}</i>); })()}', true],
		['{a.map(({ b = <b /> }) => <i>{b}</i>)}', true],
		['{<i />}', false],
		['{a ? <b /> : b.map(c => <i />)}', false],
		['{[<i />, <b />].filter(b => b)}', false],
		['{a.filter(b => <i />)}', false],
		['{(() => { const c = a.map(b => b.c); return <i>{c}</i>; })()}', false],
		['{a(({ b = <i /> }) => c.map(d => <b>{b}</b>))}', false],
		['{a.map(render)}', false],
	])('%s: %s', (expression, expected) => {
		expect(rendersLoop(toExpression(expression))).toBe(expected);
	});
});
