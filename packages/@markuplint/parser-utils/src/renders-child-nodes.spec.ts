import { parse } from '@typescript-eslint/typescript-estree';
import { describe, expect, test } from 'vitest';

import { rendersChildNodes } from './renders-child-nodes.js';

function read(expression: string) {
	const [statement] = parse(`<>${expression}</>`, { jsx: true }).body;
	if (statement?.type !== 'ExpressionStatement' || statement.expression.type !== 'JSXFragment') {
		throw new Error(`${expression} is no child of a fragment`);
	}
	const [container] = statement.expression.children;
	if (container?.type !== 'JSXExpressionContainer') {
		throw new Error(`${expression} is no expression`);
	}
	return rendersChildNodes(container.expression);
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
