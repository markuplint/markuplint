// @ts-nocheck

import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

function attrsOf(code: string) {
	const ast = parser.parse(code);
	const el = ast.nodeList.find(node => node.type === 'starttag');
	return el.attributes;
}

describe('parser says what language an attribute value is written in', () => {
	test('JavaScript', () => {
		expect(parser.attrExpressionLanguage).toBe('javascript');
	});
});

describe('a single expression in quotes is an expression (Svelte 5)', () => {
	// "Quoting a singular expression does not affect how the value is parsed, but in Svelte 6 it will
	// cause the value to be coerced to a string" (https://svelte.dev/docs/svelte/basic-markup#Attributes-and-props)

	test.each([
		['disabled="{false}"', 'false'],
		["disabled='{false}'", 'false'],
		['title="{ x }"', ' x '],
		['title="{{ a: 1 }}"', '{ a: 1 }'],
	])('%s', (code, expression) => {
		const [attr] = attrsOf(`<button ${code}></button>`);
		expect(attr.isDynamicValue).toBe(true);
		expect(attr.potentialValue).toBe(expression);
		// The tokens are those of the source
		expect(attr.raw).toBe(code);
		expect(attr.name.raw).toBe(code.split('=')[0]);
	});

	test('the tokens of the source are kept', () => {
		const [attr] = attrsOf('<button disabled="{false}"></button>');
		expect(attr.startQuote.raw).toBe('"');
		expect(attr.value.raw).toBe('{false}');
		expect(attr.endQuote.raw).toBe('"');
	});

	test.each([
		['href="page/{p}"'],
		['href="{p}{q}"'],
		['href="{p} text"'],
		['href="text {p}"'],
		['href="{p}/"'],
		['title="plain"'],
		['title=""'],
	])('%s is a string', code => {
		const [attr] = attrsOf(`<a ${code}></a>`);
		expect(attr.isDynamicValue).toBeUndefined();
		expect(attr.potentialValue).toBeUndefined();
	});

	test('an unquoted expression is an expression', () => {
		const [attr] = attrsOf('<a href={p}></a>');
		expect(attr.isDynamicValue).toBe(true);
		expect(attr.startQuote.raw).toBe('{');
		expect(attr.potentialValue).toBeUndefined();
	});
});

describe('{@attach …} is not an attribute', () => {
	// "Attachments are functions that run in an effect when an element is mounted": a function that gets
	// the element can do anything to it, its attributes included, so it is read as a spread.

	test.each([
		['{@attach foo}'],
		['{@attach (el) => { el.x = 1 }}'],
		['{@attach false}'],
		['{@attach   foo}'],
		['{ @attach foo }'],
	])('%s', code => {
		const attrs = attrsOf(`<div ${code}></div>`);
		expect(attrs).toHaveLength(1);
		expect(attrs[0].type).toBe('spread');
		expect(attrs[0].nodeName).toBe('#spread');
		// The source as written, including the `@`
		expect(attrs[0].raw).toBe(code);
	});

	test('with attributes around it', () => {
		const attrs = attrsOf('<div a="1" {@attach foo} b="2"></div>');
		expect(attrs.map(a => a.type)).toStrictEqual(['attr', 'spread', 'attr']);
		expect(attrs[0].name.raw).toBe('a');
		expect(attrs[1].raw).toBe('{@attach foo}');
		expect(attrs[2].name.raw).toBe('b');
	});

	test.each([
		['{@attach (el) => el.setAttribute("a", "}")}'],
		["{@attach (el) => el.setAttribute('a', '}')}"],
		['{@attach (el) => el.setAttribute(`a`, `${"}"}`)}'],
		['{@attach (el) => { if (el) { el.x = 1 } }}'],
		['{@attach (el) => /}/.test(el.id)}'],
	])('%s ends at the brace that closes it', code => {
		const attrs = attrsOf(`<div ${code} b="2"></div>`);
		expect(attrs.map(a => a.type)).toStrictEqual(['spread', 'attr']);
		expect(attrs[0].raw).toBe(code);
		expect(attrs[1].name.raw).toBe('b');
	});

	test('an attribute that follows without a space is an attribute', () => {
		const attrs = attrsOf('<div {@attach foo}b="2"></div>');
		expect(attrs.map(a => a.type)).toStrictEqual(['spread', 'attr']);
		expect(attrs[0].raw).toBe('{@attach foo}');
		expect(attrs[1].name.raw).toBe('b');
	});

	test('the position is that of the source', () => {
		const attrs = attrsOf('<div a="1" {@attach foo}></div>');
		expect(attrs[1].offset).toBe(11);
		expect(attrs[1].line).toBe(1);
		expect(attrs[1].col).toBe(12);
	});

	test('an attachment that is not closed is a syntax error, as a spread that is not closed is', () => {
		expect(() => attrsOf('<div {@attach foo></div>')).toThrow();
		expect(() => attrsOf('<div {...foo></div>')).toThrow();
	});

	test('a shorthand is not an attachment', () => {
		const attrs = attrsOf('<div {attach}></div>');
		expect(attrs[0].type).toBe('attr');
		expect(attrs[0].potentialName).toBe('attach');
	});

	test('a spread is a spread', () => {
		const attrs = attrsOf('<div {...rest}></div>');
		expect(attrs[0].type).toBe('spread');
	});
});

describe('a comment between the attributes is not one of them', () => {
	test.each([
		['<a /* b="c" */ d="e">f</a>', [[15, 'd="e"']]],
		['<a // it\'s\n d="e">f</a>', [[12, 'd="e"']]],
		[
			'<a x/* > */d="e">f</a>',
			[
				[3, 'x'],
				[11, 'd="e"'],
			],
		],
		[
			'<a {...x} /* b */ {y}>f</a>',
			[
				[3, '{...x}'],
				[18, '{y}'],
			],
		],
		['<br /* a */ />', []],
	])('%j', (code, attrs) => {
		expect(attrsOf(code).map(attr => [attr.offset, attr.raw])).toStrictEqual(attrs);
	});
});

describe('a value with the types of TypeScript', () => {
	// Svelte takes them when the script is of TypeScript
	test.each([['(l: string) => l'], ['x.filter((line): line is string => Boolean(line))']])('%s', value => {
		const attrs = attrsOf(`<script lang="ts"></script><a b={${value}} c={d}>e</a>`);
		expect(attrs.map(attr => [attr.name.raw, attr.value.raw])).toStrictEqual([
			['b', value],
			['c', 'd'],
		]);
	});
});

describe('an attribute ends at the brace that closes it', () => {
	test.each([
		[['{...a}', 'onclick={b}'], '\n  '],
		[['{...a}', 'id="d"', 'onclick={b}'], '\n  '],
		[['{...{ a: { b } }}', '{...c}', 'title="}"'], '\r\n'],
		[['{...a}', 'in', '{...b}'], ' '],
		[['{...a}', '{...b}', 'c={d}'], ''],
		[['b={f({ a: c! })}', '{...{ a: d! }}', 'e={x! / 2}', 'g={y! / 2}'], ' '],
		[['b={<T>(c: T) => ({ d: c })}', 'e={/}/}'], ' '],
	])('%j', (attrs, space) => {
		const found = attrsOf(`<script lang="ts"></script><x-a ${attrs.join(space)}/>`);
		expect(found.map(attr => attr.raw)).toStrictEqual(attrs);
	});
});

describe('the text that an expression renders', () => {
	const textsOf = (code: string, script = '') =>
		parser
			.parse(`${script}<p>一${code}三</p>`)
			.nodeList.find(node => node.nodeName === '#ps:ExpressionTag')
			.renderedText?.map(piece => piece && piece.text);

	test.each([
		['{"二"}', ['二']],
		["{'二' + '三'}", ['二', '三']],
		['{`二`}', ['二']],
		['{`二${2}`}', ['二', '2']],
		['{true}', ['true']],
		['{false}', ['false']],
		['{null}', []],
		['{undefined}', []],
		['{ok && "二"}', [null, '二', null]],
	])('%s renders %j', (code, texts) => {
		expect(textsOf(code)).toStrictEqual(texts);
	});

	test('reads what a type assertion of TypeScript holds', () => {
		expect(textsOf('{"二" as string}', '<script lang="ts"></script>')).toStrictEqual(['二']);
	});

	test.each([['{value}'], ['{["二"]}']])('%s tells no text', code => {
		expect(textsOf(code)).toBeUndefined();
	});
});

describe('where a value ends, as the compiler of Svelte reads it', () => {
	test.each([
		[`alt="{b ? "c" : "d"}"`],
		[`alt='{b ? 'c' : 'd'}'`],
		[`class="f {b ? "c" : "d"} {e["f"]}"`],
		[`class="{fn({ a: "}" })}"`],
		[`class="{/"}/.test(a)}"`],
		[`class="{/* " } */ a}"`],
		[`on:click="{() => go("x")}"`],
		[`class=f{b ? "c" : "d"}`],
		['class=f{a > b}'],
		['class=f{b}g'],
		['class={a}{b}'],
		['class={a}g'],
		['class={a > b}g{c}h'],
		['class = {a}{b}'],
		['href={a}/{b}'],
		['title="}"'],
		['title=}'],
	])('%s is one attribute', code => {
		expect(attrsOf(`<p ${code} id="x">a</p>`).map(attr => attr.raw)).toStrictEqual([code, 'id="x"']);
	});

	test('a value without quotes that has more than one expression has no quotes', () => {
		const [attr] = attrsOf('<p class={a}{b}></p>');
		expect([attr.startQuote.raw, attr.value.raw, attr.endQuote.raw]).toStrictEqual(['', '{a}{b}', '']);
	});

	test.each([
		['class="a {b} c{d}"', ['{b}', '{d}']],
		[`class='{a ? "b" : '}'}c'`, [`{a ? "b" : '}'}`]],
		['class=a{b}', ['{b}']],
		['class={a}{b}', ['{a}', '{b}']],
		['class={a}b', ['{a}']],
	])('%s tells where its expressions are', (code, expected) => {
		const [attr] = attrsOf(`<p ${code}></p>`);
		expect(attr.expressionRanges.map(({ start, end }) => attr.value.raw.slice(start, end))).toStrictEqual(expected);
		expect(attr.isDynamicValue).toBeUndefined();
	});

	test.each(['class="a"', 'class={a}', 'class="{a}"', 'class', '{a}'])('%s has no text with expressions', code => {
		const [attr] = attrsOf(`<p ${code}></p>`);
		expect(attr.expressionRanges).toBeUndefined();
	});

	test.each([
		['{a}{b}', ['{a}', '{b}']],
		['{a}class="b"', ['{a}', 'class="b"']],
		['{...a}{...b}', ['{...a}', '{...b}']],
		['{@attach a}class="b"', ['{@attach a}', 'class="b"']],
		['class={a} {b}', ['class={a}', '{b}']],
		['class={a}\ng', ['class={a}', 'g']],
		['class="{a}\r\n{b}"\r\ng', ['class="{a}\r\n{b}"', 'g']],
		['class={a}{b}\u00A0g', ['class={a}{b}', 'g']],
		['class=f\u00A0g', ['class=f', 'g']],
		['class={a}{b}`', ['class={a}{b}', '`']],
		['class="a"\u00A0g', ['class="a"', 'g']],
		['class\u00A0=\u00A0a\u3000g\u00A0', ['class\u00A0=\u00A0a', 'g']],
	])('%j is two attributes', (code, expected) => {
		expect(attrsOf(`<p ${code}>a</p>`).map(attr => attr.raw)).toStrictEqual(expected);
	});

	test.each(['class={a}', 'class={a}g', 'class=f{b}', 'class=f', 'class="{b ? "c" : "d"}"'])(
		'the solidus of %s/> is that of the tag',
		code => {
			const [el] = parser.parse(`<br ${code}/>`).nodeList;
			expect(el.attributes.map(attr => attr.raw)).toStrictEqual([code]);
			expect(el.tagCloseChar).toBe('/>');
		},
	);
});
