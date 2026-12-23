import type { Config } from '@markuplint/ml-config';

import { describe } from 'vitest';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

const unnamedButton = 'error require-accessible-name Require accessible name';
const named: Config = { rules: { 'require-accessible-name': true } };

describeParity('experimentalRustCore reads the identity of an element as the TypeScript engine does', () => {
	describe('a component is not the element that its name is in another case', () => {
		const rules: Config = {
			rules: {
				'require-accessible-name': true,
				'no-redundant-role': true,
				'no-redundant-aria-prop': true,
				'no-contradictory-aria-prop': true,
				'permitted-contents': true,
				'no-disallowed-attr': true,
				'no-deprecated-attr': true,
				'no-deprecated-element': true,
				'require-attr': true,
			},
		};
		itAgrees([
			...['Button', 'Input', 'Img', 'Progress'].map(tag => ({
				name: `<${tag}> of JSX has no name to require`,
				fileName: 'a.jsx',
				sourceCode: `<${tag} aria-disabled="true" disabled />`,
				config: rules,
				expected: [],
			})),
			{
				name: '<Dialog> of JSX has no implicit role that a role repeats',
				fileName: 'a.jsx',
				sourceCode: '<Dialog role="dialog" />',
				config: rules,
				expected: [],
			},
			{
				name: '<Marquee> of JSX is not a deprecated element',
				fileName: 'a.jsx',
				sourceCode: '<Marquee />',
				config: rules,
				expected: [],
			},
			{
				name: '<button> of JSX has a name to require',
				fileName: 'a.jsx',
				sourceCode: '<button />',
				config: rules,
				expected: [`1:1 ${unnamedButton}`],
			},
			{
				name: '<BUTTON> of HTML is the element in any case',
				fileName: 'a.html',
				sourceCode: '<BUTTON role="button"></BUTTON>',
				config: rules,
				expected: [
					`1:1 ${unnamedButton}`,
					'1:15 warning no-redundant-role The "button" role is the implicit role of the "button" element',
				],
			},
		]);
	});

	describe('a component that `as` names is not the element of that name in another case', () => {
		const rules: Config = { rules: { 'permitted-contents': true } };
		itAgrees([
			{ name: 'JSX', fileName: 'a.jsx', sourceCode: '<Foo as="Link">a</Foo>', config: rules, expected: [] },
			{
				name: 'Vue',
				fileName: 'a.vue',
				sourceCode: '<template><FooBar as="Link">a</FooBar></template>',
				config: rules,
				expected: [],
			},
			{ name: 'Astro', fileName: 'a.astro', sourceCode: '<Foo as="Link">a</Foo>', config: rules, expected: [] },
			{
				name: 'JSX, the element',
				fileName: 'a.jsx',
				sourceCode: '<Foo as="link">a</Foo>',
				config: rules,
				expected: ['1:1 error permitted-contents The element disallows contents'],
			},
		]);
	});

	describe('a pretender whose selector the markup does not decide', () => {
		const pretenders: Config = {
			pretenders: [
				{ selector: 'Foo[type=a]', as: 'span' },
				{ selector: 'Foo', as: 'button' },
			],
			...named,
		};
		itAgrees([
			{
				name: 'stops the search when a value is code',
				fileName: 'a.jsx',
				sourceCode: '<Foo type={t} />',
				config: pretenders,
				expected: [],
			},
			{
				name: 'stops the search when a spread may set the attribute',
				fileName: 'a.jsx',
				sourceCode: '<Foo {...p} />',
				config: pretenders,
				expected: [],
			},
			{
				name: 'leaves the search to the next entry when the value is another',
				fileName: 'a.jsx',
				sourceCode: '<Foo type="b" />',
				config: pretenders,
				expected: [`1:1 ${unnamedButton}`],
			},
		]);
	});

	describe('`:role()` and `:aria()` read the element as it is written when the selector is matched against that', () => {
		const requires = (selector: string): Config => ({
			pretenders: [{ selector: 'x-b', as: 'button' }],
			nodeRules: [{ selector, rules: { 'require-attr': 'data-x' } }],
		});
		const missing = ['1:1 error require-attr The "button" element expects the "data-x" attribute'];
		itAgrees(
			(
				[
					['x-b:role(button)', []],
					['button:role(button)', missing],
					[':role(button)', missing],
					['x-b:not(:role(button))', missing],
					['button:not(:role(button))', []],
					['x-b:aria(has no name)', missing],
					['x-b:aria(has name)', []],
					['button:aria(has name)', missing],
				] as const
			).map(([selector, expected]) => ({
				name: selector,
				fileName: 'a.html',
				sourceCode: '<x-b>Save</x-b>',
				config: requires(selector),
				expected,
			})),
		);
	});

	describe('`fromAttr` reads the attribute that decides the value', () => {
		const attrs: Config = {
			pretenders: [
				{
					selector: 'Foo',
					as: { element: 'button', attrs: [{ name: 'aria-label', value: { fromAttr: 'label' } }] },
				},
			],
			...named,
		};
		const aria: Config = {
			pretenders: [{ selector: 'FooBar', as: { element: 'button', aria: { name: { fromAttr: 'myLabel' } } } }],
			...named,
		};
		itAgrees([
			{
				name: 'the last one of JSX, which is empty',
				fileName: 'a.jsx',
				sourceCode: '<Foo label="a" label="" />',
				config: attrs,
				expected: [`1:1 ${unnamedButton}`],
			},
			{
				name: 'the last one of JSX, which has a value',
				fileName: 'a.jsx',
				sourceCode: '<Foo label="" label="a" />',
				config: attrs,
				expected: [],
			},
			{
				name: 'the name of a prop of Vue in kebab case',
				fileName: 'a.vue',
				sourceCode: '<template><FooBar my-label="a" /></template>',
				config: aria,
				expected: [],
			},
			{
				name: 'the name of a prop of Vue in camel case',
				fileName: 'a.vue',
				sourceCode: '<template><FooBar myLabel="a" /></template>',
				config: aria,
				expected: [],
			},
			{
				name: 'no prop of the name',
				fileName: 'a.vue',
				sourceCode: '<template><FooBar label="a" /></template>',
				config: aria,
				expected: [`1:11 ${unnamedButton}`],
			},
		]);
	});

	describe('an element that Vue does not take for a native one can pretend', () => {
		itAgrees([
			{
				name: '<marquee>, which the list of Vue leaves out',
				fileName: 'a.vue',
				sourceCode: '<template><marquee></marquee></template>',
				config: { pretenders: [{ selector: 'marquee', as: 'button' }], ...named },
				expected: [`1:11 ${unnamedButton}`],
			},
			{
				name: '<div>, which is native',
				fileName: 'a.vue',
				sourceCode: '<template><div></div></template>',
				config: { pretenders: [{ selector: 'div', as: 'button' }], ...named },
				expected: [],
			},
		]);
	});

	describe('a prefix in the name that a pretender gives', () => {
		itAgrees([
			{
				name: 'in HTML',
				fileName: 'a.html',
				sourceCode: '<svg><x-x foo="1"></x-x></svg>',
				config: { pretenders: [{ selector: 'x-x', as: 'svg:rect' }], rules: { 'permitted-contents': true } },
				expected: [],
			},
			{
				name: 'in JSX',
				fileName: 'a.jsx',
				sourceCode: '<svg><X foo="1" /></svg>',
				config: { pretenders: [{ selector: 'X', as: 'svg:rect' }], rules: { 'permitted-contents': true } },
				expected: [],
			},
			{
				name: 'where the element is not allowed',
				fileName: 'a.html',
				sourceCode: '<div><x-x></x-x></div>',
				config: {
					pretenders: [{ selector: 'x-x', as: { element: 'svg:rect', namespace: 'svg' } }],
					rules: { 'permitted-contents': true },
				},
				expected: [
					'1:6 error permitted-contents The "rect" element is not allowed in the "div" element in this context',
				],
			},
			{
				name: 'in the case it is written in',
				fileName: 'a.html',
				sourceCode: '<x-x></x-x>',
				config: {
					pretenders: [{ selector: 'x-x', as: { element: 'SVG:RECT', namespace: 'svg' } }],
					nodeRules: [{ selector: 'RECT', rules: { 'require-attr': 'data-z' } }],
				},
				expected: ['1:1 error require-attr The "RECT" element expects the "data-z" attribute'],
			},
			{
				name: 'that Vue takes for a component',
				fileName: 'a.vue',
				sourceCode: '<template><svg><X /></svg></template>',
				config: {
					pretenders: [{ selector: 'X', as: 'svg:linearGradient' }],
					nodeRules: [{ selector: 'linearGradient', rules: { 'require-attr': 'data-z' } }],
				},
				expected: ['1:16 error require-attr The "linearGradient" element expects the "data-z" attribute'],
			},
			{
				name: 'of a slot',
				fileName: 'a.html',
				sourceCode: '<x-x><p></p></x-x>',
				config: {
					pretenders: [{ selector: 'x-x', as: { element: 'div', slots: [{ element: 'x:ul' }] } }],
					rules: { 'permitted-contents': true },
				},
				expected: [
					'1:6 error permitted-contents The "p" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'of a slot that Vue takes for a component',
				fileName: 'a.vue',
				sourceCode: '<template><X><b /></X></template>',
				config: {
					pretenders: [{ selector: 'X', as: { element: 'div', slots: [{ element: 'svg:clipPath' }] } }],
					rules: { 'permitted-contents': true },
				},
				expected: [],
			},
			{
				name: 'of what is an integration point without it',
				fileName: 'a.jsx',
				sourceCode: '<svg><X><div /></X></svg>',
				config: {
					pretenders: [{ selector: 'X', as: 'svg:foreignObject' }],
					nodeRules: [{ selector: 'svg|div', rules: { 'require-attr': 'data-z' } }],
				},
				expected: ['1:9 error require-attr The "div" element expects the "data-z" attribute'],
			},
			{
				name: 'of an element that Vue takes for native',
				fileName: 'a.vue',
				sourceCode: '<template><svg><svg:rect /></svg></template>',
				config: {
					pretenders: [{ selector: 'rect', as: 'math' }],
					nodeRules: [{ selector: 'math', rules: { 'require-attr': 'data-z' } }],
				},
				expected: [],
			},
		]);
	});
});
