import { expect, test } from 'vitest';

import { parser } from './parser.js';

/** What the parser says of the first expression in braces */
function rendersUnknownElement(expression: string) {
	const block = parser.parse(`<ul>${expression}</ul>`).nodeList.find(node => node.type === 'psblock');
	if (!block) {
		throw new Error(`${expression} is no expression`);
	}
	return block.rendersUnknownElement;
}

test.each([
	['{/* comment */}'],
	["{' '}"],
	['{`${n} items`}'],
	['{1}'],
	['{null}'],
	['{undefined}'],
	['{!a}'],
	['{a.length > 0}'],
	["{a ? 'b' : 1}"],
	['{<li />}'],
	['{<><li /></>}'],
	['{a && <li />}'],
	['{a.b() && c > 0 && <li />}'],
	['{a ? <li /> : <li />}'],
	['{a ? <li /> : null}'],
	['{a ? <li /> : b ? <li /> : undefined}'],
	['{null ?? <li />}'],
	['{[<li />, null, , <li />]}'],
	['{(a, <li />)}'],
	['{<li /> as Item}'],
	['{(<li />)!}'],
	['{<li /> satisfies Item}'],
	['{a.map(b => <li />)}'],
	['{a?.map(b => <li />)}'],
	['{a.map(b => b.c ? <li /> : null)}'],
	['{a.flatMap(b => [<li />, <li />])}'],
	['{React.Children.map(a, b => <li />)}'],
	['{a.map(b => { return <li />; })}'],
	['{a.map(function (b) { if (b.c) { return <li />; } return null; })}'],
	['{React.Children.map(a, b => { return <li />; })}'],
	['{(() => <li />)()}'],
	['{(function () { return <li />; })()}'],
	['{(() => { if (a) { return <li />; } else return null; })()}'],
	['{(() => { switch (a) { case 1: return <li />; default: { return; } } })()}'],
	['{(() => { for (const c of b) { try { return <li />; } catch { return null; } finally { d(); } } })()}'],
	['{(() => { const c = () => d; return <li />; })()}'],
])('%s renders no element but the ones that are written in it', expression => {
	expect(rendersUnknownElement(expression)).toBe(false);
});

test.each([
	['{items}'],
	['{a.b}'],
	['{render()}'],
	['{await a}'],
	['{a ? <li /> : rest}'],
	['{a ? rest : <li />}'],
	['{a ? <li /> : b && rest}'],
	['{a || <li />}'],
	['{a ?? <li />}'],
	['{a && rest}'],
	['{[<li />, rest]}'],
	['{[...items, <li />]}'],
	['{(<li />, rest)}'],
	['{render(<li />)}'],
	['{a.map(render)}'],
	['{a.map(b => b.c)}'],
	['{a.map(b => b.c ? <li /> : b.d)}'],
	['{(() => { if (a) return <li />; return b; })()}'],
	['{a.map(b => { return b.c; })}'],
	['{a.map(b => { if (b.c) { return <li />; } return b.d; })}'],
	['{a.map(async b => { return <li />; })}'],
	['{a.filter(b => <li />)}'],
	['{a.map()}'],
	['{(() => rest)()}'],
	['{(async () => <li />)()}'],
	['{(function* () { return <li />; })()}'],
	['{...items}'],
])('%s may render another element', expression => {
	expect(rendersUnknownElement(expression)).toBe(true);
});
