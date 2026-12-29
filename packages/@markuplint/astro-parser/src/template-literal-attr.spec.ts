import type { MLASTElement } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';
import { splitTemplateLiteralAttribute } from './template-literal-attr.js';

/** What the Astro compiler makes of the same tag is one attribute of each of these */
function read(code: string) {
	const element = parser.parse(code).nodeList.find((node): node is MLASTElement => node.type === 'starttag')!;
	return element.attributes.map(attr =>
		attr.type === 'attr'
			? {
					raw: attr.raw,
					at: `${attr.line}:${attr.col}`,
					name: attr.name.raw,
					spacesAfterEqual: attr.spacesAfterEqual.raw,
					quotes: attr.startQuote.raw + attr.endQuote.raw,
					value: attr.value.raw,
					valueAt: `${attr.value.line}:${attr.value.col}`,
					isDynamicValue: attr.isDynamicValue,
				}
			: { raw: attr.raw },
	);
}

const ID = {
	raw: 'id="z"',
	name: 'id',
	spacesAfterEqual: '',
	quotes: '""',
	value: 'z',
	isDynamicValue: undefined,
};

describe('a value that is a template literal is code, to the backtick that ends it', () => {
	test.each([
		['white space', '`a b`'],
		['a tag', '`<b>`'],
		['quotes', '`"a" \'b\'`'],
		['a brace', '`}`'],
		['an escaped backtick', '`a\\`b c`'],
		['an escaped backslash at the end', '`a\\\\`'],
		['an expression', '`a ${b > 1 ? "x y" : \'z\'}`'],
		['a template literal in an expression', '`${a ? `b ${`c`}` : ``} d`'],
		['a string that has a brace and a backtick', '`a${"}`"}b`'],
		['an object', '`${{ a: 1 }.a} b`'],
		['a comment that has a backtick', '`${/* ` */ a} b`'],
		['nothing', '``'],
	])('%s', (_, literal) => {
		const code = `<a title=${literal} id="z">b</a>`;
		expect(read(code)).toStrictEqual([
			{
				raw: `title=${literal}`,
				at: '1:4',
				name: 'title',
				spacesAfterEqual: '',
				quotes: '',
				value: literal,
				valueAt: '1:10',
				isDynamicValue: true,
			},
			{ ...ID, at: `1:${11 + literal.length}`, valueAt: `1:${15 + literal.length}` },
		]);
	});

	test('white space around the equals sign, and line breaks', () => {
		expect(read('<a\n\ttitle = `a\n\tb`id="z">b</a>')).toStrictEqual([
			{
				raw: 'title = `a\n\tb`',
				at: '2:2',
				name: 'title',
				spacesAfterEqual: ' ',
				quotes: '',
				value: '`a\n\tb`',
				valueAt: '2:10',
				isDynamicValue: true,
			},
			{ ...ID, at: '3:4', valueAt: '3:8' },
		]);
	});

	test('the solidus after it closes the tag', () => {
		const [element] = parser.parse('<img alt=`a b`/>').nodeList as [MLASTElement];
		expect(element.attributes.map(({ raw }) => raw)).toStrictEqual(['alt=`a b`']);
		expect(element.tagCloseChar).toBe('/>');
	});

	test('in an expression, and of a component', () => {
		const attributes = parser
			.parse('{a.map(b => <B class:list=`c ${b}` d=`e f` />)}')
			.nodeList.filter((node): node is MLASTElement => node.type === 'starttag')
			.map(element => element.attributes.map(({ raw }) => raw));
		expect(attributes).toStrictEqual([['class:list=`c ${b}`', 'd=`e f`']]);
	});
});

test('a backtick that is not the first character of a value starts no template literal', () => {
	expect(read('<a title=a`b id="`c d`">b</a>').map(({ raw }) => raw)).toStrictEqual(['title=a`b', 'id="`c d`"']);
});

describe('splitTemplateLiteralAttribute', () => {
	test.each([
		[' a=`b c` d', { head: ' a=', literal: '`b c`', leftover: ' d' }],
		['a = `b`', { head: 'a = ', literal: '`b`', leftover: '' }],
		['a=`b', null],
		['a=`${b`', null],
		['a="`b`"', null],
		['a b=`c`', null],
		['{`a`}', null],
		['`a`', null],
		['/ a=`b`', null],
		['', null],
	])('%j', (code, expected) => {
		expect(splitTemplateLiteralAttribute(code)).toStrictEqual(expected);
	});
});
