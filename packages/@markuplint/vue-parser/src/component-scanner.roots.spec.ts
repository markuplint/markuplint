import { describe, expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (template: string) => componentScanner.scanComponent(`<template>${template}</template>`);
const roots = (template: string) => scan(template)?.roots;
const slot = { slot: 'default' };

describe('conditions and loops', () => {
	test.each([
		['v-if with v-else', '<a v-if="x" /><b v-else />', [{ branches: [[{ element: 'a' }], [{ element: 'b' }]] }]],
		['v-if alone', '<a v-if="x" />', [{ branches: [[{ element: 'a' }], []] }]],
		[
			'v-else-if, with a comment and a line break between the branches',
			'<a v-if="x" />\n<!-- c -->\n<b v-else-if="y" />',
			[{ branches: [[{ element: 'a' }], [{ element: 'b' }], []] }],
		],
		[
			'two chains next to each other',
			'<a v-if="x" /><b v-if="y" />',
			[{ branches: [[{ element: 'a' }], []] }, { branches: [[{ element: 'b' }], []] }],
		],
		[
			'white space after a chain',
			'<p><a v-if="x" /> text</p>',
			[{ element: 'p', contents: [{ branches: [[{ element: 'a' }], []] }, { text: ' text' }] }],
		],
		[
			'white space between a chain and an element',
			'<p><a v-if="x" /> <i /></p>',
			[{ element: 'p', contents: [{ branches: [[{ element: 'a' }], []] }, { text: ' ' }, { element: 'i' }] }],
		],
		[
			'white space between the branches of a chain',
			'<p><a v-if="x" /> <b v-else /><i /></p>',
			[{ element: 'p', contents: [{ branches: [[{ element: 'a' }], [{ element: 'b' }]] }, { element: 'i' }] }],
		],
		[
			'a text before v-else, which Vue does not take for a chain',
			'<a v-if="x" />text<b v-else />',
			[{ branches: [[{ element: 'a' }], []] }, { text: 'text' }, { branches: [[{ element: 'b' }]] }],
		],
		['v-for', '<a v-for="(x, i) in xs" />', [{ repeated: [{ scope: '(x, i)', contents: [{ element: 'a' }] }] }]],
		[
			'v-if wins over v-for',
			'<a v-for="x of xs" v-if="y" />',
			[{ branches: [[{ repeated: [{ scope: 'x', contents: [{ element: 'a' }] }] }], []] }],
		],
		[
			'a template that is rendered away',
			'<template v-if="x"><a /><b /></template><i v-else />',
			[{ branches: [[{ element: 'a' }, { element: 'b' }], [{ element: 'i' }]] }],
		],
	])('%s', (_, template, expected) => {
		expect(roots(template)).toStrictEqual(expected);
	});
});

describe('slots', () => {
	test.each([
		['the default one', '<p><slot /></p>', [{ element: 'p', contents: [slot] }]],
		['one with a name', '<p><slot name="a" /></p>', [{ element: 'p', contents: [{ slot: 'a' }] }]],
		['one that code names', '<p><slot :name="a" /></p>', [{ element: 'p', contents: [{ slot: null }] }]],
		[
			'what it holds when nothing is given',
			'<p><slot>a</slot></p>',
			[{ element: 'p', contents: [{ slot: 'default', fallback: [{ text: 'a' }] }] }],
		],
		[
			'what is given to the slots of a component',
			'<Card><template #a="{ x }"><b /></template><template v-slot:[y]><i /></template><template #default><u /></template></Card>',
			[
				{
					element: 'Card',
					isComponent: true,
					contents: [
						{ passedTo: 'a', contents: [{ scope: '{ x }', contents: [{ element: 'b' }] }] },
						{ passedTo: null, contents: [{ element: 'i' }] },
						{ element: 'u' },
					],
				},
			],
		],
		[
			'a component that names the slot itself',
			'<Card #a><b /></Card>',
			[{ element: 'Card', isComponent: true, contents: [{ passedTo: 'a', contents: [{ element: 'b' }] }] }],
		],
	])('%s', (_, template, expected) => {
		expect(roots(template)).toStrictEqual(expected);
	});
});

describe('elements and components', () => {
	test.each([
		['a kebab-case tag', 'router-link'],
		['a lowercase tag that Vue has no element for', 'card'],
	])('%s is a component', (_, name) => {
		expect(roots(`<${name} />`)).toStrictEqual([{ element: name, isComponent: true }]);
	});

	test('a native tag with is="vue:…" is a component', () => {
		expect(roots('<table><tr is="vue:my-row" /></table>')).toMatchObject([
			{ element: 'table', contents: [{ element: 'tr', isComponent: true }] },
		]);
	});

	test('the name of <component> is told by code', () => {
		expect(roots('<p><component :is="x"><slot /></component></p>')).toStrictEqual([
			{
				element: 'p',
				contents: [{ element: null, isComponent: true, contents: [slot] }],
			},
		]);
	});

	test.each(['v-html="x"', 'v-text="x"', ':innerHTML="x"', '.textContent="x"', ':text-content.prop="x"'])(
		'%s replaces what the element holds',
		attr => {
			expect(roots(`<p ${attr}>a</p>`)).toMatchObject([{ element: 'p', contents: [{ dynamic: true }] }]);
		},
	);

	test('the attributes and the objects that are bound', () => {
		expect(roots('<p class="a" :id="x" v-bind="$attrs" @click="go" />')).toStrictEqual([
			{
				element: 'p',
				attrs: [
					{ name: 'class', value: 'a' },
					{ name: 'id', dynamic: true, expression: 'x' },
				],
				spreads: ['$attrs'],
			},
		]);
	});
});

describe('texts', () => {
	test.each([
		['a line break between two elements is removed', '<p><a />\n<b /></p>', [{ element: 'a' }, { element: 'b' }]],
		[
			'a space between two elements is kept',
			'<p><a />  <b /></p>',
			[{ element: 'a' }, { text: ' ' }, { element: 'b' }],
		],
		['one beside a comment is removed', '<p><a /> <!-- c --> <b /></p>', [{ element: 'a' }, { element: 'b' }]],
		[
			'a line break between a value and an element is a space',
			'<p>{{ x }}\n<b /></p>',
			[{ code: [' x '], nodes: [] }, { text: ' ' }, { element: 'b' }],
		],
		[
			'a character reference is decoded, and a run of white space is one space',
			'<p>\n&lt;a\n b </p>',
			[{ text: ' <a b ' }],
		],
		['a no-break space is a character', '<p>&nbsp;</p>', [{ text: '\u{A0}' }]],
		['white space alone at the ends is dropped', '<p>\n<a />\n</p>', [{ element: 'a' }]],
	])('%s', (_, template, contents) => {
		expect(roots(template)).toStrictEqual([{ element: 'p', contents }]);
	});
});

describe('the texts in an element that keeps its white space', () => {
	test.each([
		['<pre>\n a\n  b\n</pre>', [{ text: ' a\n  b\n' }]],
		['<pre>\n\n</pre>', [{ text: '\n' }]],
		[
			'<pre> <b> a </b>\n<i v-if="x"> c </i>\n</pre>',
			[
				{ text: ' ' },
				{ element: 'b', contents: [{ text: ' a ' }] },
				{ text: '\n' },
				{ branches: [[{ element: 'i', contents: [{ text: ' c ' }] }], []] },
				{ text: '\n' },
			],
		],
	])('%j', (template, contents) => {
		expect(roots(template)).toStrictEqual([{ element: 'pre', contents }]);
	});
});

describe('a component without a root that is an element in every render', () => {
	test('several roots are all reported, beside the first one', () => {
		expect(scan('<a /><b />')).toMatchObject({ rootElement: 'a', roots: [{ element: 'a' }, { element: 'b' }] });
	});

	test('the first root is the one that code names', () => {
		expect(scan('<component :is="x" v-if="y" /><p v-else />')).toMatchObject({
			rootElement: null,
			roots: [{ branches: [[{ element: null }], [{ element: 'p' }]] }],
		});
	});

	test.each(['text', '<slot />', '<component :is="x"><p /></component>', '{{ x }}', ''])('%s has none', template => {
		expect(scan(template)).toBeNull();
	});
});
