import { describe } from 'vitest';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

describeParity('experimentalRustCore matches a selector as the TypeScript engine does', () => {
	describe('pseudo-classes', () => {
		itAgrees([
			{
				name: '`:heading`',
				fileName: 'a.html',
				sourceCode: '<h1>a</h1><h3>b</h3><p>c</p><div role="heading" aria-level="2">d</div>',
				config: {
					nodeRules: [
						{
							selector: ':heading',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "h1" element expects the "x" attribute',
					'1:11 error require-attr The "h3" element expects the "x" attribute',
				],
			},
			{
				name: '`:heading()` with levels',
				fileName: 'a.html',
				sourceCode:
					'<html><head><title>a</title></head><body><h1>a</h1><h2>b</h2><h3>c</h3><h6>d</h6></body></html>',
				config: {
					nodeRules: [
						{
							selector: ':heading(2, 6)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:52 error require-attr The "h2" element expects the "x" attribute',
					'1:72 error require-attr The "h6" element expects the "x" attribute',
				],
			},
			{
				name: '`:heading()` in a fragment, whose place in the page is not known',
				fileName: 'a.html',
				sourceCode: '<h1>a</h1><h2>b</h2>',
				config: {
					nodeRules: [
						{
							selector: ':heading(2)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: '`:heading()` under `headingoffset`',
				fileName: 'a.html',
				sourceCode:
					'<html><head><title>a</title></head><body headingoffset="1"><h1>a</h1><h2>b</h2></body></html>',
				config: {
					nodeRules: [
						{
							selector: ':heading(2)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:60 error require-attr The "h1" element expects the "x" attribute'],
			},
			{
				name: '`:scope` in `:has()` is the element that `:has()` is on',
				fileName: 'a.html',
				sourceCode: '<div><p><b>a</b></p></div><div><b>b</b></div>',
				config: {
					nodeRules: [
						{
							selector: 'div:has(:scope > b)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:27 error require-attr The "div" element expects the "x" attribute'],
			},
			{
				name: '`:has()` with a sibling combinator',
				fileName: 'a.html',
				sourceCode: '<div><h2>a</h2><p>b</p><h2>c</h2><ul></ul></div>',
				config: {
					nodeRules: [
						{
							selector: 'h2:has(+ p)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "h2" element expects the "x" attribute'],
			},
			{
				name: '`:not()` of a list',
				fileName: 'a.html',
				sourceCode: '<i>a</i><b>b</b><u>c</u>',
				config: {
					nodeRules: [
						{
							selector: 'div > :not(i, b), :not(:is(i, b))',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:17 error require-attr The "u" element expects the "x" attribute'],
			},
			{
				name: '`:root` is `<html>` alone',
				fileName: 'a.html',
				sourceCode: '<html><head><title>a</title></head><body><p>b</p></body></html>',
				config: {
					nodeRules: [
						{
							selector: ':root',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "html" element expects the "x" attribute'],
			},
			{
				name: '`:root` in a fragment',
				fileName: 'a.html',
				sourceCode: '<p>a</p>',
				config: {
					nodeRules: [
						{
							selector: ':root',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: '`:first-child`',
				fileName: 'a.html',
				sourceCode: 'x<p>a</p><p>b</p><div><!-- c --><i>c</i><i>d</i></div>',
				config: {
					nodeRules: [
						{
							selector: ':first-child',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:2 error require-attr The "p" element expects the "x" attribute',
					'1:33 error require-attr The "i" element expects the "x" attribute',
				],
			},
			{
				name: '`:display-size()`',
				fileName: 'a.html',
				sourceCode:
					'<select size="1"></select><select size="4"></select><select multiple></select><select></select>',
				config: {
					nodeRules: [
						{
							selector: ':display-size(> 1)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:27 error require-attr The "select" element expects the "x" attribute',
					'1:53 error require-attr The "select" element expects the "x" attribute',
				],
			},
			{
				name: '`:model()`',
				fileName: 'a.html',
				sourceCode: '<p>a</p><b>b</b><a href="c">c</a><a>d</a>',
				config: {
					nodeRules: [
						{
							selector: ':model(interactive)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:17 error require-attr The "a" element expects the "x" attribute'],
			},
			{
				name: '`:role()` of an element and of a `role`',
				fileName: 'a.html',
				sourceCode: '<button>a</button><a href="b" role="button">b</a><a href="c">c</a><div>d</div>',
				config: {
					nodeRules: [
						{
							selector: ':role(button)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "button" element expects the "x" attribute',
					'1:19 error require-attr The "a" element expects the "x" attribute',
				],
			},
			{
				name: '`:role()` in an ARIA version',
				fileName: 'a.html',
				sourceCode: '<div>a</div><button>b</button>',
				config: {
					nodeRules: [
						{
							selector: ':role(generic|1.2), :role(button|1.1)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "div" element expects the "x" attribute',
					'1:13 error require-attr The "button" element expects the "x" attribute',
				],
			},
			{
				name: '`:aria()`',
				fileName: 'a.html',
				sourceCode: '<button>a</button><button></button><button aria-label="b"></button>',
				config: {
					nodeRules: [
						{
							selector: 'button:aria(has no name)',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:19 error require-attr The "button" element expects the "x" attribute'],
			},
		]);
	});

	describe('names and namespaces', () => {
		itAgrees([
			{
				name: 'a type in upper case',
				fileName: 'a.html',
				sourceCode: '<DIV></DIV><div></div>',
				config: {
					nodeRules: [
						{
							selector: 'DIV',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "div" element expects the "x" attribute',
					'1:12 error require-attr The "div" element expects the "x" attribute',
				],
			},
			{
				name: 'a type of SVG',
				fileName: 'a.html',
				sourceCode: '<svg><linearGradient id="a"/></svg>',
				config: {
					nodeRules: [
						{
							selector: 'linearGradient',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "linearGradient" element expects the "x" attribute'],
			},
			{
				name: 'a type of SVG in lower case',
				fileName: 'a.html',
				sourceCode: '<svg><linearGradient id="a"/></svg>',
				config: {
					nodeRules: [
						{
							selector: 'lineargradient',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'the namespace of a type',
				fileName: 'a.html',
				sourceCode: '<a href="a">a</a><svg><a href="b">b</a></svg>',
				config: {
					nodeRules: [
						{
							selector: 'svg|a',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:23 error require-attr The "a" element expects the "x" attribute'],
			},
			{
				name: 'any namespace',
				fileName: 'a.html',
				sourceCode: '<a href="a">a</a><svg><a href="b">b</a></svg>',
				config: {
					nodeRules: [
						{
							selector: '*|a',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "a" element expects the "x" attribute',
					'1:23 error require-attr The "a" element expects the "x" attribute',
				],
			},
			{
				name: 'the namespace of `foreignObject`',
				fileName: 'a.html',
				sourceCode: '<svg><foreignObject><p>a</p></foreignObject></svg>',
				config: {
					nodeRules: [
						{
							selector: 'svg|*',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "svg" element expects the "x" attribute',
					'1:6 error require-attr The "foreignObject" element expects the "x" attribute',
				],
			},
			{
				name: 'an attribute with a namespace',
				fileName: 'a.html',
				sourceCode: '<svg><use xlink:href="#a"/><use href="#b"/></svg>',
				config: {
					nodeRules: [
						{
							selector: '[xlink|href]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "use" element expects the "x" attribute'],
			},
			{
				name: 'an attribute whose name has an escaped colon',
				fileName: 'a.html',
				sourceCode: '<svg><use xlink:href="#a"/><use href="#b"/></svg>',
				config: {
					nodeRules: [
						{
							selector: '[xlink\\:href]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "use" element expects the "x" attribute'],
			},
			{
				name: 'an attribute of any namespace',
				fileName: 'a.html',
				sourceCode: '<svg><use xlink:href="#a"/><use href="#b"/></svg>',
				config: {
					nodeRules: [
						{
							selector: '[*|href]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:28 error require-attr The "use" element expects the "x" attribute',
					'1:6 error require-attr The "use" element expects the "x" attribute',
				],
			},
			{
				name: 'a component',
				fileName: 'a.jsx',
				sourceCode: '<Foo><foo></foo></Foo>',
				config: {
					nodeRules: [
						{
							selector: 'Foo',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "Foo" element expects the "x" attribute'],
			},
			{
				name: 'a component by a type in lower case',
				fileName: 'a.jsx',
				sourceCode: '<Foo><foo></foo></Foo>',
				config: {
					nodeRules: [
						{
							selector: 'foo',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "foo" element expects the "x" attribute'],
			},
			{
				name: 'a component of Vue in the other case',
				fileName: 'a.vue',
				sourceCode: '<template><FooBar /><foo-bar /></template>',
				config: {
					nodeRules: [
						{
							selector: 'FooBar',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:11 error require-attr The "FooBar" element expects the "x" attribute',
					'1:21 error require-attr The "foo-bar" element expects the "x" attribute',
				],
			},
			{
				name: 'an element of SVG with a prefix in JSX',
				fileName: 'a.jsx',
				sourceCode: '<svg><svg:rect className="a" /></svg>',
				config: { nodeRules: [{ selector: 'rect', rules: { 'require-attr': 'x' } }] },
				expected: ['1:6 error require-attr The "rect" element expects the "x" attribute'],
			},
			{
				name: 'an element of SVG with a prefix in Vue',
				fileName: 'a.vue',
				sourceCode: '<template><svg><svg:rect class="a" /></svg></template>',
				config: { nodeRules: [{ selector: 'rect', rules: { 'require-attr': 'x' } }] },
				expected: ['1:16 error require-attr The "rect" element expects the "x" attribute'],
			},
		]);
	});

	describe('attribute values', () => {
		itAgrees([
			{
				name: 'the value of an attribute',
				fileName: 'a.html',
				sourceCode: '<p title="A"></p><p title="a"></p>',
				config: {
					nodeRules: [
						{
							selector: '[title=a]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:18 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: '`i`',
				fileName: 'a.html',
				sourceCode: '<p title="A"></p><p title="a"></p>',
				config: {
					nodeRules: [
						{
							selector: '[title=a i]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "p" element expects the "x" attribute',
					'1:18 error require-attr The "p" element expects the "x" attribute',
				],
			},
			{
				name: '`s`',
				fileName: 'a.html',
				sourceCode: '<input type="TEXT"><input type="text">',
				config: {
					nodeRules: [
						{
							selector: '[type=text s]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:20 error require-attr The "input" element expects the "x" attribute'],
			},
			{
				name: 'a character reference in the value',
				fileName: 'a.html',
				sourceCode: '<p title="a&amp;b"></p>',
				config: {
					nodeRules: [
						{
							selector: '[title="a&b"]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'an attribute without a value',
				fileName: 'a.html',
				sourceCode: '<input disabled><input disabled=""><input>',
				config: {
					nodeRules: [
						{
							selector: '[disabled=""]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "input" element expects the "x" attribute',
					'1:17 error require-attr The "input" element expects the "x" attribute',
				],
			},
			{
				name: 'a class that is separated by a line feed',
				fileName: 'a.html',
				sourceCode: '<p class="a\nb"></p>',
				config: {
					nodeRules: [
						{
							selector: '.b',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
		]);
	});

	describe('what the markup does not tell', () => {
		itAgrees([
			{
				name: 'an attribute that is code',
				fileName: 'a.jsx',
				sourceCode: '<><input type={t} /><input type="text" /></>',
				config: {
					nodeRules: [
						{
							selector: '[type=text]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:21 error require-attr The "input" element expects the "x" attribute'],
			},
			{
				name: 'an attribute that is code is there',
				fileName: 'a.jsx',
				sourceCode: '<input type={t} />',
				config: {
					nodeRules: [
						{
							selector: '[type]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "input" element expects the "x" attribute'],
			},
			{
				name: 'an attribute that a spread may set',
				fileName: 'a.jsx',
				sourceCode: '<><input {...p} /><input /></>',
				config: {
					nodeRules: [
						{
							selector: '[type]',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: '`:not()` of an attribute that is code',
				fileName: 'a.jsx',
				sourceCode: '<><input type={t} /><input type="text" /></>',
				config: {
					nodeRules: [
						{
							selector: 'input:not([type=button])',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:21 error require-attr The "input" element expects the "x" attribute'],
			},
			{
				name: 'the class of an element that a combinator reaches',
				fileName: 'a.jsx',
				sourceCode: '<div className={c}><p></p></div>',
				config: {
					nodeRules: [
						{
							selector: '.a > p',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'a rule that both settings report',
				fileName: 'a.jsx',
				sourceCode: '<input type={t} />',
				config: {
					rules: {
						'require-attr': ['x', 'y'],
					},
					nodeRules: [
						{
							selector: '[type=text]',
							rules: {
								'require-attr': ['y', 'z'],
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "input" element expects the "y" attribute'],
			},
			{
				name: 'a rule that the entry turns off',
				fileName: 'a.jsx',
				sourceCode: '<input type={t} />',
				config: {
					rules: {
						'require-attr': 'x',
					},
					nodeRules: [
						{
							selector: '[type=text]',
							rules: {
								'require-attr': false,
							},
						},
					],
				},
				expected: [],
			},
		]);
	});

	describe('elements that are not siblings in the source', () => {
		itAgrees([
			{
				name: 'a descendant of a block of Svelte',
				fileName: 'a.svelte',
				sourceCode: '<div>{#if a}<b>x</b>{/if}</div>',
				config: {
					nodeRules: [
						{
							selector: 'div > b',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:13 error require-attr The "b" element expects the "x" attribute'],
			},
			{
				name: 'the siblings of a block of Svelte',
				fileName: 'a.svelte',
				sourceCode: '<i>x</i>{#if a}<b>x</b>{/if}<u>x</u>',
				config: {
					nodeRules: [
						{
							selector: 'i + b, b + u, i ~ u',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:29 error require-attr The "u" element expects the "x" attribute'],
			},
			{
				name: 'the content of a `<template>`',
				fileName: 'a.html',
				sourceCode: '<div><template><p>a</p></template></div>',
				config: {
					nodeRules: [
						{
							selector: 'div p, template p, p',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:16 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'the parent of the top of a fragment',
				fileName: 'a.html',
				sourceCode: '<p>a</p><div><p>b</p></div>',
				config: {
					nodeRules: [
						{
							selector: ':not(div) > p',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'an element of a fragment of JSX',
				fileName: 'a.jsx',
				sourceCode: '<div><><b>x</b></></div>',
				config: {
					nodeRules: [
						{
							selector: 'div > b',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
		]);
	});

	describe('`regexSelector`', () => {
		itAgrees([
			{
				name: 'a name',
				fileName: 'a.html',
				sourceCode: '<h1>a</h1><h2>b</h2><p>c</p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: '/^h[1-6]$/',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "h1" element expects the "x" attribute',
					'1:11 error require-attr The "h2" element expects the "x" attribute',
				],
			},
			{
				name: 'a name in another case',
				fileName: 'a.html',
				sourceCode: '<H1>a</H1><h2>b</h2>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: 'h1',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "h1" element expects the "x" attribute'],
			},
			{
				name: 'a component in another case',
				fileName: 'a.jsx',
				sourceCode: '<><Foo /><foo /></>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: 'foo',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:10 error require-attr The "foo" element expects the "x" attribute'],
			},
			{
				name: 'a value in another case',
				fileName: 'a.html',
				sourceCode: '<p title="A"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'title',
								attrValue: 'a',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'a literal with a flag',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: '/^foo$/i',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "Foo" element expects the "x" attribute'],
			},
			{
				name: 'an attribute that is not written',
				fileName: 'a.html',
				sourceCode: '<p></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'title',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'a value that is code',
				fileName: 'a.jsx',
				sourceCode: '<p title={t}></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'title',
								attrValue: '/^a$/',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'a combination with a child',
				fileName: 'a.html',
				sourceCode: '<div class="a"><p class="a-b"></p></div>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'class',
								attrValue: '/^a$/',
								combination: {
									combinator: '>',
									attrName: 'class',
									attrValue: '/^a-b$/',
								},
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:16 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'a combination with a previous sibling',
				fileName: 'a.html',
				sourceCode: '<p class="a"></p><p class="b"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'class',
								attrValue: '/^b$/',
								combination: {
									combinator: ':has(+)',
									attrName: 'class',
									attrValue: '/^a$/',
								},
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'the escapes of the two halves of a character',
				fileName: 'a.html',
				sourceCode: '<p title="😀"></p><p title="a"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: { attrName: 'title', attrValue: String.raw`/^\uD83D\uDE00$/` },
							rules: { 'require-attr': 'x' },
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'a class of the halves of characters',
				fileName: 'a.html',
				sourceCode: '<p title="😀"></p><p title="a"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: { attrName: 'title', attrValue: String.raw`/[\uD800-\uDFFF]/` },
							rules: { 'require-attr': 'x' },
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'the escape of a control character',
				fileName: 'a.html',
				sourceCode: '<p title="a\nb"></p><p title="ab"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: { attrName: 'title', attrValue: String.raw`/a\cJb/` },
							rules: { 'require-attr': 'x' },
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'a loop in a loop that goes back',
				fileName: 'a.html',
				sourceCode: '<p title="abab"></p><p title="ab"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: { attrName: 'title', attrValue: String.raw`/^(?:(?:a|)*b)*$(?<=abab)/` },
							rules: { 'require-attr': 'x' },
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'a character that has a letter of ASCII as its other case with the `u` flag only',
				fileName: 'a.html',
				sourceCode: '<p title="s"></p><p title="ſ"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: { attrName: 'title', attrValue: String.raw`/^[\w]$/i` },
							rules: { 'require-attr': 'x' },
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
		]);
	});
});
