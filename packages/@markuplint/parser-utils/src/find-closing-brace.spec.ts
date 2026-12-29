import { describe, expect, test } from 'vitest';

import { findClosingBrace } from './find-closing-brace.js';

describe('findClosingBrace', () => {
	test.each([
		'{a}',
		'{(n: number) => n}',
		'{(l: string) => /}/.test(l)}',
		'{(l: string) => /{/.test(l)}',
		"{(s: string) => <b>it's {s}</b>}",
		'{(u: URL) => <a>http://example.com/{u}</a>}',
		'{(a: { b: string }) => `${a.b}}`}',
		'{(x: T) => x! / 2}',
	])('%j: the brace at its end closes the first one', code => {
		expect(findClosingBrace(`${code} c={d} it's }`)).toBe(code.length - 1);
	});

	test.each(['{a', '{(x: T) => { x }', 'a', 'a}'])('%j: nothing closes a brace', code => {
		expect(findClosingBrace(code)).toBe(-1);
	});

	test.each([
		// The parser of JavaScript reads the next braces as a part of the same expression or statements
		['{...a}', '\n b={c} d="}"/>'],
		['{...a}', ' in {...b}/>'],
		['{ /* b */ }', '\n c={d}/>'],
		// The characters alone give another brace
		['{.../}/}', ' b={c}/>'],
		['{{ a: /[{]/g }}', ' b={c}/>'],
		["{<b>it's {a}</b>}", " b='}'/>"],
		// TypeScript
		['{f({ a: b! })}', ' c={d}/>'],
		['{...f({ a: b } as C)}', '\n d={e}/>'],
		['{x! / 2}', ' a={y! / 2}/>'],
		['{{ a: x! / 2 }}', ' b={c}/>'],
		['{<T>(a: T) => ({ b: a })}', ' b={c}/>'],
		['{<T,>(a: T) => /}/.test(a)}', ' b={c}/>'],
		['{f<{ a: B }>({ b: "}" })}', ' b={c}/>'],
		['{a ? /}/ : (b as { c: D })}', ' b={c}/>'],
		['{(a as B)! / 2}', ' d={(e as F)! / 2}/>'],
		['{a[0]! / 2}', ' b={c[0]! / 2}/>'],
		["{a! < b && c > d && <i>it's</i>}", ' e={f}/>'],
		['{<T>(a: T) => /}/.test(a)}', ' b={c}/>'],
		["{<T,>(a: T) => <b>it's {a}</b>}", ' c={d}/>'],
		['{a ? <i>{b}</i> : <T extends B<C>, D>(c: T) => /}/}', ' c={d}/>'],
		// A `!` that is no mark of TypeScript
		['{/a!/.test(b)}', ' c={/}/}/>'],
		['{() => { return!/[}]/.test(a); }}', ' b={c}/>'],
		['{() => { b\n!/}/.test(c) / 2 }}', ' d={e}/>'],
		// What comes before a slash or a `<`
		['{async () => await /}/.test(a)}', ' b={c}/>'],
		['{async () => { if (await /[{]/.test(a)) b(); }}', ' c={d}/>'],
		["{async () => await <b>it's</b>}", ' c={d}/>'],
		['{async () => await function () {} / 2 + /}/}', ' b={c}/>'],
		['{async () => { for await (const a of b) /}/.test(a); }}', ' c={d}/>'],
		['{async () => await /[a-await]}/}', ' b={c}/>'],
		['{/(?<await>a)}/}', ' b={c}/>'],
		['{/(<!--).*-->}/}', ' b={c}/>'],
		['{a.await / 2 + "}"}', ' b={c / 2}/>'],
		['{function* () { yield /}/; }}', ' b={c}/>'],
		['{function () {} / 2 + /}/}', ' b={c}/>'],
		['{{ a: 1 } / 2 + /}/}', ' b={c}/>'],
		['{a ? b : { c: 1 } / 2 + /}/}', ' b={c}/>'],
		['{$await / 2 + "}"}', ' b={c / 2}/>'],
		// The end tags after the value close nothing in it
		["{<b>it's {a}</b>}", '></c></d>{e}</f>'],
		// A template in a template, and one that ends where the code that is read ends
		['{`a${`}${{ b: 1 }}`}}`}', ' c={`d`}/>'],
		[`{\`${'a'.repeat(58)}\${b}\`}`, ' c={d}/>'],
	])('%s before %j: what is after it does not matter', (code, rest) => {
		expect(findClosingBrace(`${code}${rest}`)).toBe(code.length - 1);
	});

	// Astro takes it in the elements of an expression
	test.each([
		"{<p>it's<br>a</p>}",
		"{<p><img src='> }' alt={b > /}/} {...c}>it's</p>}",
		"{<p><input\n  disabled\n>it's</p>}",
		"{a ? <p>it's</p> : <br>}",
		"{<p>it's <!-- } --> a</p>}",
		"{<><!-- it's --><b>a</b></>}",
		`{<p>${'a'.repeat(50)}<!--\n} it's --></p>}`,
		"{<p>it's a > b</p>}",
	])('%s: HTML that is no JSX', code => {
		expect(findClosingBrace(`${code} b="it's }" c={d}/>`)).toBe(code.length - 1);
	});

	test.each(['{)</b>}', '{</b>+</b>}'])('%s: an end tag that closes nothing is no failure', code => {
		expect(findClosingBrace(`${code} c={d}`)).toBe(code.length - 1);
	});

	test.each([
		['the types', '{ a: { b: 1 }, ', 'c: a as B, d: /}/ }'],
		['a regular expression', '{ a: { b: 1 }, ', 'c: /}/ }'],
		['a text of JSX', '{ a: { b: 1 }, ', "c: <b>it's</b> }"],
		['type parameters', '{ a: { b: 1 }, ', 'c: <T>(a: T) => "}" }'],
		['a string in each item', '{ a: "}", ', 'c: 1 }'],
		['what is no token', '{ a: { b: 1 }, ', 'c: 3px }'],
		['no end', '{ a: { b: 1 }, ', 'c: "'],
	])('the time grows with the length alone: %s', (_, first, last) => {
		const value = `{${first}${first.slice(2).repeat(5000)}${last}`;
		const code = value.endsWith('}') ? `${value}} d={e}/>` : value;
		const start = performance.now();
		expect(findClosingBrace(code)).toBe(value.endsWith('}') ? value.length : -1);
		// Reading from the start again at each brace takes half a minute
		expect(performance.now() - start).toBeLessThan(5000);
	});
});
