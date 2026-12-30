import { describe, expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (source: string) => componentScanner.scanComponent(source);
const roots = (source: string) => scan(source)?.roots;
const contents = (source: string) => {
	const [root] = roots(`<p>${source}</p>`) ?? [];
	return root && 'element' in root ? root.contents : undefined;
};

describe('expressions', () => {
	test.each([
		['a value', '{x}', [{ code: ['x'], nodes: [] }]],
		['a comment', '{/* c */}', [{ code: ['/* c */'], nodes: [] }]],
		['an element alone', '{<b />}', [{ code: ['', ''], nodes: [[{ element: 'b' }]] }]],
		[
			'a condition',
			'{x && <b>a</b>}',
			[{ code: ['x && ', ''], nodes: [[{ element: 'b', contents: [{ text: 'a' }] }]] }],
		],
		[
			'two branches',
			'{x ? <b /> : <i>a</i>}',
			[{ code: ['x ? ', ' : ', ''], nodes: [[{ element: 'b' }], [{ element: 'i', contents: [{ text: 'a' }] }]] }],
		],
		[
			'elements that are given to code',
			'{wrap(<b>c</b>, <i />)}',
			[
				{
					code: ['wrap(', ', ', ')'],
					nodes: [
						[
							{
								element: '#unknown',
								isComponent: true,
								contents: [{ element: 'b', contents: [{ text: 'c' }] }],
							},
						],
						[{ element: '#unknown', isComponent: true, contents: [{ element: 'i' }] }],
					],
				},
			],
		],
		[
			'the default of a parameter',
			'{xs.map(({ a = <b /> }) => <i />)}',
			[
				{
					code: ['xs.map(({ a = ', ' }) => ', ')'],
					nodes: [
						[{ element: '#unknown', isComponent: true, contents: [{ element: 'b' }] }],
						[{ element: 'i' }],
					],
				},
			],
		],
		['a loop', '{xs.map(x => <b />)}', [{ code: ['xs.map(x => ', ')'], nodes: [[{ element: 'b' }]] }]],
		[
			'a loop with a void element',
			'{xs.map(x => <img>)}',
			[{ code: ['xs.map(x => ', ')'], nodes: [[{ element: 'img' }]] }],
		],
		[
			'elements next to each other',
			'{x && <b>a</b><i />}',
			[{ code: ['x && ', ''], nodes: [[{ element: 'b', contents: [{ text: 'a' }] }, { element: 'i' }]] }],
		],
		[
			'a fragment',
			'{x && <><b /> <i /></>}',
			[{ code: ['x && ', ''], nodes: [[{ element: 'b' }, { text: ' ' }, { element: 'i' }]] }],
		],
	])('%s', (_, source, expected) => {
		expect(contents(source)).toStrictEqual(expected);
	});
});

describe('the code of an expression goes up to its end when there is a comment', () => {
	test('before the element', () => {
		expect(roots('{x && (// c\n<b />)}')).toStrictEqual([
			{ code: ['x && (// c\n', ')'], nodes: [[{ element: 'b' }]] },
		]);
	});

	test('in the code that the element has', () => {
		expect(roots('{x && (<b>{(// c\n<i />)}</b>)}')).toStrictEqual([
			{
				code: ['x && (', ')'],
				nodes: [[{ element: 'b', contents: [{ code: ['(// c\n', ')'], nodes: [[{ element: 'i' }]] }] }]],
			},
		]);
	});
});

describe('slots', () => {
	test.each([
		['the default one', '<slot />', [{ slot: 'default' }]],
		['one with a name', '<slot name="a">b</slot>', [{ slot: 'a', fallback: [{ text: 'b' }] }]],
		['one that code names', '<slot name={a} />', [{ slot: null }]],
		[
			'what is given to a component',
			'<Card><Fragment slot="a"><b /></Fragment><i /></Card>',
			[
				{
					element: 'Card',
					isComponent: true,
					contents: [{ passedTo: 'a', contents: [{ element: 'b' }] }, { element: 'i' }],
				},
			],
		],
		[
			'an expression of which one element names a slot',
			'<Card>{x ? <b slot="a" /> : <i />}</Card>',
			[
				{
					element: 'Card',
					isComponent: true,
					contents: [
						{
							passedTo: 'a',
							contents: [
								{
									code: ['x ? ', ' : ', ''],
									nodes: [
										[{ element: 'b', attrs: [{ name: 'slot', value: 'a' }] }],
										[{ element: 'i' }],
									],
								},
							],
						},
					],
				},
			],
		],
		[
			'an expression whose elements name two',
			'<Card>{x ? <Fragment slot="a"><b /></Fragment> : <Fragment slot="c"><i /></Fragment>}</Card>',
			[
				{
					element: 'Card',
					isComponent: true,
					contents: [
						{
							passedTo: null,
							contents: [
								{
									code: ['x ? ', ' : ', ''],
									nodes: [
										[{ passedTo: 'a', contents: [{ element: 'b' }] }],
										[{ passedTo: 'c', contents: [{ element: 'i' }] }],
									],
								},
							],
						},
					],
				},
			],
		],
	])('%s', (_, source, expected) => {
		expect(contents(source)).toStrictEqual(expected);
	});
});

describe('elements and texts', () => {
	test.each(['set:html={x}', 'set:text="a"'])('%s replaces what the element holds', attr => {
		expect(roots(`<p ${attr} />`)).toMatchObject([{ element: 'p', contents: [{ dynamic: true }] }]);
		expect(contents(`<Fragment ${attr} />`)).toStrictEqual([{ dynamic: true }]);
	});

	test('a custom element is an element', () => {
		expect(roots('<my-element><slot /></my-element>')).toStrictEqual([
			{ element: 'my-element', contents: [{ slot: 'default' }] },
		]);
	});

	test('a character reference is decoded, and white space is condensed', () => {
		expect(contents('\n&amp;  a\n<b />\n<i />\n')).toStrictEqual([
			{ text: '& a' },
			{ element: 'b' },
			{ element: 'i' },
		]);
	});
});

describe('the lines of a text', () => {
	test('are put together as the compiler of Astro does', () => {
		expect(contents('\n  a\n  b\n  <b />\n  c\n')).toStrictEqual([
			{ text: 'a b' },
			{ element: 'b' },
			{ text: 'c' },
		]);
		expect(roots('<p>a\n<b />\n</p>')).toStrictEqual([
			{ element: 'p', contents: [{ text: 'a' }, { element: 'b' }] },
		]);
	});

	test('are put together in the braces of an expression, in a component too', () => {
		expect(roots('<Card>{<b />\n x\n}</Card>')).toStrictEqual([
			{
				element: 'Card',
				isComponent: true,
				contents: [{ code: ['', ''], nodes: [[{ element: 'b' }, { text: 'x' }]] }],
			},
		]);
	});

	test.each([
		['<Card>\n  a\n  <b />\n</Card>', 'Card', ' a '],
		['<my-card>\n  a\n  <b />\n</my-card>', 'my-card', ' a '],
		['<div is:raw>\n  a\n</div>', 'div', ' a '],
		['<title>\n  a\n</title>', 'title', ' a '],
	])('are white space where the compiler leaves it: %j', (source, element, text) => {
		const [root] = roots(source) ?? [];
		expect(root).toHaveProperty('element', element);
		expect(root).toHaveProperty(['contents', 0], { text });
	});
});

describe('the roots', () => {
	test('a front matter, a comment, a style sheet and a script that Astro bundles are none', () => {
		expect(
			scan('---\nconst a = 1;\n---\n<!-- c -->\n<style>p {}</style>\n<p />\n<script src="./a.js"></script>'),
		).toMatchObject({ rootElement: 'p', line: 6, col: 1, roots: [{ element: 'p' }] });
	});

	test.each(['<script is:inline></script>', '<script type="module"></script>', '<style is:inline></style>'])(
		'%s stays where it is written',
		element => {
			expect(roots(`${element}<p />`)).toHaveLength(2);
		},
	);

	test('a root in an expression has no name for a reader of the root element', () => {
		expect(scan('{x ? <a /> : <b />}')).toMatchObject({
			rootElement: null,
			line: 1,
			col: 6,
			roots: [{ code: ['x ? ', ' : ', ''], nodes: [[{ element: 'a' }], [{ element: 'b' }]] }],
		});
	});

	test.each(['text', '<slot />', '{x}', '{x && <slot />}'])('%s has none', source => {
		expect(scan(source)).toBeNull();
	});
});
