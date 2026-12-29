import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** An expression is two blocks, and the second one starts where its last element does, or the text after that */
function targetsOf(template: string) {
	return parser
		.parse(template)
		.nodeList.flatMap(node =>
			node.type === 'starttag' || node.type === 'psblock'
				? [[node.nodeName.replace('#ps:MustacheTag', node.isFragment ? '{' : '}'), node.slotTarget]]
				: [],
		);
}

/**
 * What `@astrojs/compiler-rs` makes of a `slot` attribute.
 *
 * @see https://docs.astro.build/en/basics/astro-components/#named-slots
 */
describe('The slot of a component that a node written in it is passed to', () => {
	test.each([
		['an element', '<Card><p slot="footer">a</p></Card>', [['p', 'footer']]],
		['the default slot', '<Card><p slot="default">a</p></Card>', [['p', 'default']]],
		['a slot of an empty name', '<Card><p slot="">a</p></Card>', [['p', '']]],
		['the first of two attributes', '<Card><p slot="a" slot="b">a</p></Card>', [['p', 'a']]],
		['a string in code', '<Card><p slot={"footer"}>a</p></Card>', [['p', 'footer']]],
		['a name written as code', '<Card><p slot={a}>a</p></Card>', [['p', null]]],
		['a shorthand attribute', '<Card><p {slot}>a</p></Card>', [['p', null]]],
		['a template literal', '<Card><p slot=`a${b}`>a</p></Card>', [['p', null]]],
		['a component', '<Card><Foot slot="footer" /></Card>', [['Foot', 'footer']]],
		[
			'Fragment',
			'<Card><Fragment slot="footer"><p>a</p></Fragment></Card>',
			[
				['Fragment', 'footer'],
				['p', undefined],
			],
		],
		['a slot', '<Card><slot name="a" slot="footer" /></Card>', [['slot', 'footer']]],
		['nothing that names one', '<Card><p>a</p></Card>', [['p', undefined]]],
		['an attribute without a value', '<Card><p slot>a</p></Card>', [['p', undefined]]],
	])('%s', (_, template, targets) => {
		expect(targetsOf(template)).toStrictEqual([['Card', undefined], ...targets]);
	});

	test.each([
		[
			'a condition',
			'<Card>{a && <p slot="footer">a</p>}</Card>',
			[
				['{', 'footer'],
				['p', 'footer'],
				['}', 'footer'],
			],
		],
		[
			'a loop',
			'<Card>{a.map(b => <li slot="items">{b}</li>)}</Card>',
			[
				['{', 'items'],
				['li', 'items'],
				['{', undefined],
				['}', 'items'],
			],
		],
		[
			'a condition whose other branch names none: the whole expression is passed to the slot',
			'<Card>{a ? <p slot="footer">a</p> : <b>b</b>}</Card>',
			[
				['{', 'footer'],
				['p', 'footer'],
				['b', undefined],
				['}', 'footer'],
			],
		],
		[
			'branches that name one slot',
			'<Card>{a ? <p slot="footer">a</p> : <b slot="footer">b</b>}</Card>',
			[
				['{', 'footer'],
				['p', 'footer'],
				['b', 'footer'],
				['}', 'footer'],
			],
		],
		[
			'branches that name different slots',
			'<Card>{a ? <p slot="footer">a</p> : <b slot="header">b</b>}</Card>',
			[
				['{', null],
				['p', 'footer'],
				['b', 'header'],
				['}', null],
			],
		],
		[
			'three branches of which two name one slot: the other is passed to the default one',
			'<Card>{a ? <p slot="footer">a</p> : c ? <b slot="footer">b</b> : <i>c</i>}</Card>',
			[
				['{', null],
				['p', 'footer'],
				['b', 'footer'],
				['i', undefined],
				['}', null],
			],
		],
		[
			'an element that is given to code',
			'<Card>{wrap(<p slot="footer">a</p>)}</Card>',
			[
				['{', 'footer'],
				['#unknown', undefined],
				['p', 'footer'],
				['}', 'footer'],
			],
		],
		[
			'an expression in which nothing names one',
			'<Card>{a && <p>a</p>}{c}</Card>',
			[
				['{', undefined],
				['p', undefined],
				['}', undefined],
				['{', undefined],
			],
		],
	])('%s', (_, template, targets) => {
		expect(targetsOf(template)).toStrictEqual([['Card', undefined], ...targets]);
	});
});

describe('A slot attribute that passes nothing to a component', () => {
	test.each([
		['a light child of a custom element', '<my-card><p slot="footer">a</p></my-card>'],
		['an element in another one', '<Card><div><p slot="footer">a</p></div></Card>'],
		['an element in another one in an expression', '<Card>{a && <div><p slot="footer">a</p></div>}</Card>'],
		['an element in a fragment', '<Card><><p slot="footer">a</p></></Card>'],
		['an element in Fragment', '<Card><Fragment><p slot="footer">a</p></Fragment></Card>'],
		[
			'elements next to each other in an expression',
			'<Card>{a && <p slot="footer">a</p><p slot="footer">b</p>}</Card>',
		],
		['an element that is given to code in an element', '<div>{wrap(<p slot="footer">a</p>)}</div>'],
		['an expression in an element', '<div>{a && <p slot="footer">a</p>}</div>'],
		['an element at the top', '<p slot="footer">a</p>'],
	])('%s', (_, template) => {
		expect(targetsOf(template)).toContainEqual(['p', undefined]);
		expect(targetsOf(template).filter(([, target]) => target !== undefined)).toStrictEqual([]);
	});
});
