import { test, expect, describe } from 'vitest';

import { attrTokenizer } from './attr-tokenizer.js';
import { AttrState } from './enums.js';

test('name', () => {
	expect(attrTokenizer('a').attrName).toBe('a');
	expect(attrTokenizer('abc').attrName).toBe('abc');
	expect(attrTokenizer('abc:').attrName).toBe('abc:');
	expect(attrTokenizer(':abc').attrName).toBe(':abc');
	expect(attrTokenizer('xxx:abc').attrName).toBe('xxx:abc');
	expect(attrTokenizer('@abc').attrName).toBe('@abc');
});

test('value', () => {
	expect(attrTokenizer('a=b').attrValue).toBe('b');
	expect(attrTokenizer('abc=xyz').attrValue).toBe('xyz');
	expect(attrTokenizer('abc:="xyz"').attrValue).toBe('xyz');
});

test('complex', () => {
	expect(
		attrTokenizer(
			//
			' @a:x.y\n= x + y ',
			undefined,
			undefined,
			'script',
			[],
		),
	).toStrictEqual({
		spacesBeforeAttrName: ' ',
		attrName: '@a:x.y',
		spacesBeforeEqual: '\n',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: ' x + y ',
		quoteEnd: '',
		leftover: '',
	});

	expect(attrTokenizer(' @a:x.y\n= " x\' + y " ')).toStrictEqual({
		spacesBeforeAttrName: ' ',
		attrName: '@a:x.y',
		spacesBeforeEqual: '\n',
		equal: '=',
		spacesAfterEqual: ' ',
		quoteStart: '"',
		attrValue: " x' + y ",
		quoteEnd: '"',
		leftover: ' ',
	});
});

test('jsx', () => {
	expect(
		attrTokenizer(' className={classList.map((c) => `${c.toLowerCase()}`).join(",")} ', [
			{ start: '"', end: '"', type: 'string' },
			{ start: "'", end: "'", type: 'string' },
			{ start: '{', end: '}', type: 'script' },
		]),
	).toStrictEqual({
		spacesBeforeAttrName: ' ',
		attrName: 'className',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '{',
		attrValue: 'classList.map((c) => `${c.toLowerCase()}`).join(",")',
		quoteEnd: '}',
		leftover: ' ',
	});
});

test('abc', () => {
	expect(attrTokenizer('abc')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'abc',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '',
	});
});

test('␣␣abc␣␣', () => {
	expect(attrTokenizer('  abc  ')).toStrictEqual({
		spacesBeforeAttrName: '  ',
		attrName: 'abc',
		spacesBeforeEqual: '  ',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '',
	});
});

test('␣␣abc␣=', () => {
	expect(attrTokenizer('  abc =')).toStrictEqual({
		spacesBeforeAttrName: '  ',
		attrName: 'abc',
		spacesBeforeEqual: ' ',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '',
	});
});

test('␣␣abc␣=␣d', () => {
	expect(attrTokenizer('  abc = d')).toStrictEqual({
		spacesBeforeAttrName: '  ',
		attrName: 'abc',
		spacesBeforeEqual: ' ',
		equal: '=',
		spacesAfterEqual: ' ',
		quoteStart: '',
		attrValue: 'd',
		quoteEnd: '',
		leftover: '',
	});
});

test('␣␣abc␣=␣"de"', () => {
	expect(attrTokenizer('  abc = "de"')).toStrictEqual({
		spacesBeforeAttrName: '  ',
		attrName: 'abc',
		spacesBeforeEqual: ' ',
		equal: '=',
		spacesAfterEqual: ' ',
		quoteStart: '"',
		attrValue: 'de',
		quoteEnd: '"',
		leftover: '',
	});
});

test('␣␣abc␣=␣{de}', () => {
	expect(
		attrTokenizer('  abc = {de}', [
			{ start: '"', end: '"', type: 'string' },
			{ start: "'", end: "'", type: 'string' },
			{ start: '{', end: '}', type: 'script' },
		]),
	).toStrictEqual({
		spacesBeforeAttrName: '  ',
		attrName: 'abc',
		spacesBeforeEqual: ' ',
		equal: '=',
		spacesAfterEqual: ' ',
		quoteStart: '{',
		attrValue: 'de',
		quoteEnd: '}',
		leftover: '',
	});
});

test('␣abc="123"', () => {
	expect(attrTokenizer(' abc="123"')).toStrictEqual({
		spacesBeforeAttrName: ' ',
		attrName: 'abc',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '"',
		attrValue: '123',
		quoteEnd: '"',
		leftover: '',
	});
});

test('abc=', () => {
	expect(attrTokenizer('abc=')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'abc',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '',
	});
});

test('abc=""', () => {
	expect(attrTokenizer('abc=""')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'abc',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '"',
		attrValue: '',
		quoteEnd: '"',
		leftover: '',
	});
});

test('abc="123', () => {
	expect(() => attrTokenizer('abc="123')).toThrowError('Unclosed attribute value');
});

test('{variableAsName}', () => {
	expect(
		attrTokenizer(
			//
			'{variableAsName}',
			[{ start: '{', end: '}', type: 'script' }],
			AttrState.BeforeValue,
		),
	).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: '',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '{',
		attrValue: 'variableAsName',
		quoteEnd: '}',
		leftover: '',
	});
});

test('literal={ `abc${def}ghi${`jkl${mno}pqr`}` }', () => {
	expect(
		attrTokenizer(
			//
			'literal={ `abc${def}ghi${`jkl${mno}pqr`}` }',
			[{ start: '{', end: '}', type: 'script' }],
		),
	).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'literal',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '{',
		attrValue: ' `abc${def}ghi${`jkl${mno}pqr`}` ',
		quoteEnd: '}',
		leftover: '',
	});
});

test('transition:fade="{{ duration: 2000 }}"', () => {
	expect(
		attrTokenizer(
			//
			'transition:fade="{{ duration: 2000 }}"',
			[
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script' },
			],
		),
	).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'transition:fade',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '"',
		attrValue: '{{ duration: 2000 }}',
		quoteEnd: '"',
		leftover: '',
	});
});

test('abc=def␣ghi', () => {
	expect(attrTokenizer('abc=def ghi')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'abc',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: 'def',
		quoteEnd: '',
		leftover: ' ghi',
	});
});

test('a␣b␣c', () => {
	expect(attrTokenizer('a b c')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: ' b c',
	});
});

test('a>', () => {
	expect(attrTokenizer('a>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '>',
	});
});

test('a=>', () => {
	expect(attrTokenizer('a=>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '>',
	});
});

test('a=a>', () => {
	expect(attrTokenizer('a=a>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: 'a',
		quoteEnd: '',
		leftover: '>',
	});
});

test('a/>', () => {
	expect(attrTokenizer('a/>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '',
		quoteEnd: '',
		leftover: '/>',
	});
});

test('a=/>', () => {
	expect(attrTokenizer('a=/>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: '/',
		quoteEnd: '',
		leftover: '>',
	});
});

test('a=a/>', () => {
	expect(attrTokenizer('a=a/>')).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '',
		attrValue: 'a/',
		quoteEnd: '',
		leftover: '>',
	});
});

test('a={...b}', () => {
	expect(attrTokenizer('a={...b}', [{ start: '{', end: '}', type: 'script' }])).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: 'a',
		spacesBeforeEqual: '',
		equal: '=',
		spacesAfterEqual: '',
		quoteStart: '{',
		attrValue: '...b',
		quoteEnd: '}',
		leftover: '',
	});
});

test('{a} {...b}', () => {
	expect(
		attrTokenizer(
			'{a} {...b}',
			//
			[{ start: '{', end: '}', type: 'script' }],
			AttrState.BeforeValue,
		),
	).toStrictEqual({
		spacesBeforeAttrName: '',
		attrName: '',
		spacesBeforeEqual: '',
		equal: '',
		spacesAfterEqual: '',
		quoteStart: '{',
		attrValue: 'a',
		quoteEnd: '}',
		leftover: ' {...b}',
	});
});

describe('Issues', () => {
	test('#1561', () => {
		expect(attrTokenizer(' title="Today is \'24/04/01">text</p>')).toStrictEqual({
			spacesBeforeAttrName: ' ',
			attrName: 'title',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '"',
			attrValue: "Today is '24/04/01",
			quoteEnd: '"',
			leftover: '>text</p>',
		});

		expect(
			attrTokenizer(' title="Today is \'24/04/01">text</p>', [
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script' },
			]),
		).toStrictEqual({
			spacesBeforeAttrName: ' ',
			attrName: 'title',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '"',
			attrValue: "Today is '24/04/01",
			quoteEnd: '"',
			leftover: '>text</p>',
		});
	});

	test('#1769', () => {
		expect(
			attrTokenizer('attr={"🐱"}', [
				{ start: '"', end: '"', type: 'string' },
				{ start: "'", end: "'", type: 'string' },
				{ start: '{', end: '}', type: 'script' },
			]),
		).toStrictEqual({
			spacesBeforeAttrName: '',
			attrName: 'attr',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '{',
			attrValue: '"🐱"',
			quoteEnd: '}',
			leftover: '',
		});
	});

	test('#1876', () => {
		expect(attrTokenizer("{...register('x', options)}", [{ start: '{', end: '}', type: 'script' }])).toStrictEqual({
			spacesBeforeAttrName: '',
			attrName: '',
			spacesBeforeEqual: '',
			equal: '',
			spacesAfterEqual: '',
			quoteStart: '{',
			attrValue: "...register('x', options)",
			quoteEnd: '}',
			leftover: '',
		});
	});

	// https://html.spec.whatwg.org/multipage/parsing.html#attribute-value-(unquoted)-state
	// Per WHATWG HTML, `<`, `"`, `'`, `=`, `` ` `` in an unquoted attribute value
	// are parse errors but the character itself is STILL appended to the attribute value.
	// The tokenizer must not terminate the value on these characters.
	test('#3594 spec: parse-error characters are included in the unquoted value', () => {
		expect(attrTokenizer('a=x"y')).toMatchObject({ attrName: 'a', attrValue: 'x"y', leftover: '' });
		expect(attrTokenizer("a=x'y")).toMatchObject({ attrName: 'a', attrValue: "x'y", leftover: '' });
		expect(attrTokenizer('a=x=y')).toMatchObject({ attrName: 'a', attrValue: 'x=y', leftover: '' });
		expect(attrTokenizer('a=x`y')).toMatchObject({ attrName: 'a', attrValue: 'x`y', leftover: '' });
		expect(attrTokenizer('a=x<y')).toMatchObject({ attrName: 'a', attrValue: 'x<y', leftover: '' });
	});

	// https://html.spec.whatwg.org/multipage/syntax.html#attributes-2
	// Unquoted attribute values may contain any character except whitespace, `"`, `'`, `=`, `<`, `>`, and `` ` ``.
	// The solidus `/` is explicitly permitted.
	test('#3594 unquoted value containing "/"', () => {
		expect(attrTokenizer('type=image/gif')).toStrictEqual({
			spacesBeforeAttrName: '',
			attrName: 'type',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '',
			attrValue: 'image/gif',
			quoteEnd: '',
			leftover: '',
		});

		expect(attrTokenizer('src=/foo.js>')).toStrictEqual({
			spacesBeforeAttrName: '',
			attrName: 'src',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '',
			attrValue: '/foo.js',
			quoteEnd: '',
			leftover: '>',
		});

		expect(attrTokenizer('src=/a/b alt=x')).toStrictEqual({
			spacesBeforeAttrName: '',
			attrName: 'src',
			spacesBeforeEqual: '',
			equal: '=',
			spacesAfterEqual: '',
			quoteStart: '',
			attrValue: '/a/b',
			quoteEnd: '',
			leftover: ' alt=x',
		});
	});
});

describe('a value of code that the JavaScript parser cannot read to the end', () => {
	const quoteSet = [
		{ start: '"', end: '"', type: 'string' },
		{ start: "'", end: "'", type: 'string' },
		{ start: '{', end: '}', type: 'script' },
	] as const;

	test.each([
		['(l: string) => l'],
		['x.filter((l): l is string => Boolean(l))'],
		['(a: { b: string }) => `${a.b}}`'],
		['(l: string) => /}/.test(l)'],
		['(l: string) => "}"'],
		['(n: number) => n / 2'],
		['(x: T) => x! / 2'],
		["(s: string) => <b>it's {s}</b>"],
	])('%s: is read to the brace that closes it', value => {
		const { attrName, attrValue, quoteStart, quoteEnd, leftover } = attrTokenizer(` b={${value}} c={d}`, [
			...quoteSet,
		]);
		expect({ attrName, attrValue, quoteStart, quoteEnd, leftover }).toStrictEqual({
			attrName: 'b',
			attrValue: value,
			quoteStart: '{',
			quoteEnd: '}',
			leftover: ' c={d}',
		});
	});

	test.each([['b={(l: string) => l'], ['b={(l: string) => "}'], ['b={(x: T) => { x }']])(
		'%s: one without the brace that closes it is an error',
		raw => {
			expect(() => attrTokenizer(raw, [...quoteSet])).toThrowError('Unclosed attribute value');
		},
	);

	test.each([
		['a=@ c', '@', ' c'],
		['a=@>', '@', '>'],
		['a=@@ b', '@@', ' b'],
	])('%j: a value without quotes is ended by what ends one', (raw, value, rest) => {
		const { attrValue, leftover } = attrTokenizer(raw, undefined, undefined, 'script');
		expect([attrValue, leftover]).toStrictEqual([value, rest]);
	});

	test('the code units of characters that take two of them are counted as one character', () => {
		const { attrValue, leftover } = attrTokenizer('b={(l: string) => "𠮷"} c', [...quoteSet]);
		expect([attrValue, leftover]).toStrictEqual(['(l: string) => "𠮷"', ' c']);
	});

	test.each([
		['{...a} in {...b}', '...a', ' in {...b}'],
		['b={...a}\n c={d}', '...a', '\n c={d}'],
		['b={f({ a: c! })} d={e}', 'f({ a: c! })', ' d={e}'],
	])('%j: what is after the value is not a part of it', (raw, value, rest) => {
		const { attrValue, leftover } = attrTokenizer(
			raw,
			[...quoteSet],
			raw.startsWith('{') ? AttrState.BeforeValue : undefined,
		);
		expect([attrValue, leftover]).toStrictEqual([value, rest]);
	});

	test('a parser that is given for the value reads it', () => {
		// It takes numbers and spaces
		const parser = (code: string) => {
			const index = code.search(/[^\d\s]/);
			if (index !== -1) {
				throw Object.assign(new SyntaxError('Not a number'), { index });
			}
		};
		const { attrValue, leftover } = attrTokenizer('b={1 2} c', [{ start: '{', end: '}', type: 'script', parser }]);
		expect([attrValue, leftover]).toStrictEqual(['1 2', ' c']);
	});
});

describe('a language that has expressions in values', () => {
	const read = (raw: string, hasExpressions: boolean) => {
		const { quoteStart, attrValue, quoteEnd, leftover } = attrTokenizer(
			raw,
			[
				{ start: '"', end: '"', type: 'string' },
				{ start: '{', end: '}', type: 'script' },
			],
			undefined,
			undefined,
			undefined,
			hasExpressions,
		);
		return [quoteStart, attrValue, quoteEnd, leftover];
	};

	test.each([
		['a="b{c ? "d" : "e"}" f', ['"', 'b{c ? "d" : "e"}', '"', ' f'], ['"', 'b{c ? ', '"', 'd" : "e"}" f']],
		['a=b{c > d}>', ['', 'b{c > d}', '', '>'], ['', 'b{c', '', ' > d}>']],
		['a={b}{c} d', ['', '{b}{c}', '', ' d'], ['{', 'b', '}', '{c} d']],
		['a={b}/>', ['{', 'b', '}', '/>'], ['{', 'b', '}', '/>']],
		['a=b/>', ['', 'b', '', '/>'], ['', 'b/', '', '>']],
		['a=/>', ['', '/', '', '>'], ['', '/', '', '>']],
		['a={b}"c"', ['{', 'b', '}', '"c"'], ['{', 'b', '}', '"c"']],
		['a="𠮷{"𠮷"}" b', ['"', '𠮷{"𠮷"}', '"', ' b'], ['"', '𠮷{', '"', '𠮷"}" b']],
	])('%s', (raw, withExpressions, without) => {
		expect(read(raw, true)).toStrictEqual(withExpressions);
		expect(read(raw, false)).toStrictEqual(without);
	});

	test('a value of many braces that nothing closes takes no time that grows with the square of its length', () => {
		const braces = '{'.repeat(20_000);
		expect(read(`a="${braces}" b`, true)).toStrictEqual(['"', braces, '"', ' b']);
	});

	test('a brace that nothing closes is a character', () => {
		expect(read('a="{" b', true)).toStrictEqual(['"', '{', '"', ' b']);
	});

	test.each([' ', '\u00A0', '\n', '"', "'", '<', '=', '>', '`', '/>'])(
		'%j ends a value without quotes, after a text and after any expression',
		end => {
			expect(read(`a=b${end}c`, true)).toStrictEqual(['', 'b', '', `${end}c`]);
			expect(read(`a={b}${end}c`, true)).toStrictEqual(['{', 'b', '}', `${end}c`]);
			expect(read(`a={b}{c}${end}d`, true)).toStrictEqual(['', '{b}{c}', '', `${end}d`]);
			expect(read(`a={b}c${end}d`, true)).toStrictEqual(['', '{b}c', '', `${end}d`]);
		},
	);
});
