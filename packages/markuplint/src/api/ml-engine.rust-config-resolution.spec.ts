import { describe } from 'vitest';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

describeParity('experimentalRustCore resolves the settings of a rule as the TypeScript engine does', () => {
	describe('a string is the value of a rule, whatever it says', () => {
		itAgrees([
			{
				name: 'the name of a severity is the pattern of `class-naming`',
				fileName: 'a.html',
				sourceCode: '<p class="a"></p>',
				config: {
					rules: {
						'class-naming': 'warning',
					},
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "warning"',
				],
			},
			{
				name: 'the name of a severity is the attribute that `require-attr` requires',
				fileName: 'a.html',
				sourceCode: '<p></p>',
				config: {
					nodeRules: [
						{
							selector: 'p',
							rules: {
								'require-attr': 'info',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "info" attribute'],
			},
			{
				name: 'a rule without a value of its own keeps its severity',
				fileName: 'a.html',
				sourceCode: '<p id="a"></p><p id="a"></p>',
				config: {
					rules: {
						'no-duplicate-id': 'info',
					},
				},
				expected: ['1:18 error no-duplicate-id The value of the "id" attribute is duplicated'],
			},
		]);
	});

	describe('what an entry of `nodeRules` leaves out is that of `rules`', () => {
		itAgrees([
			{
				name: 'the value and the options, under a severity',
				fileName: 'a.html',
				sourceCode: '<img><img class="b">',
				config: {
					rules: {
						'require-attr': {
							value: ['id'],
							options: {
								ignoreAttrs: ['src', 'srcset'],
							},
						},
					},
					nodeRules: [
						{
							selector: '.b',
							rules: {
								'require-attr': {
									severity: 'info',
								},
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "img" element expects the "id" attribute',
					'1:6 info require-attr The "img" element expects the "id" attribute',
				],
			},
			{
				name: 'the severity and the reason, under a value',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': {
							value: '/^x$/',
							severity: 'info',
							reason: 'why',
						},
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': '/^y$/',
							},
						},
					],
				},
				expected: [
					'1:11 info class-naming The "a" class name is unmatched with the below patterns: "/^x$/" / why',
					'1:24 info class-naming The "b" class name is unmatched with the below patterns: "/^y$/" / why',
				],
			},
			{
				name: 'nothing, under a reason of its own',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': {
							value: '/^x$/',
							reason: 'why',
						},
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': {
									reason: 'because',
								},
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^x$/" / why',
					'1:24 warning class-naming The "b" class name is unmatched with the below patterns: "/^x$/" / because',
				],
			},
			{
				name: '`reasonOnly`',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': {
							value: '/^x$/',
							reason: 'why',
							reasonOnly: true,
						},
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': {
									severity: 'warning',
								},
							},
						},
					],
				},
				expected: ['1:11 warning class-naming why', '1:24 warning class-naming why'],
			},
			{
				name: 'not `reasonOnly` when the entry sets it to `false`',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': {
							value: '/^x$/',
							reason: 'why',
							reasonOnly: true,
						},
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': {
									reasonOnly: false,
								},
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming why',
					'1:24 warning class-naming The "b" class name is unmatched with the below patterns: "/^x$/" / why',
				],
			},
			{
				name: '`reasonOnly` of the entry with the reason of `rules`',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': {
							value: '/^x$/',
							reason: 'why',
						},
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': {
									reasonOnly: true,
								},
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^x$/" / why',
					'1:24 warning class-naming why',
				],
			},
			{
				name: 'the options that the entry does not set',
				fileName: 'a.html',
				sourceCode: '<img foo x-a><img foo x-a id="b">',
				config: {
					rules: {
						'no-unknown-attr': {
							options: {
								allowAttrs: ['foo'],
								ignoreAttrNamePrefix: ['x-'],
							},
						},
					},
					nodeRules: [
						{
							selector: '#b',
							rules: {
								'no-unknown-attr': {
									options: {
										allowAttrs: ['bar'],
									},
								},
							},
						},
					],
				},
				expected: ['1:19 error no-unknown-attr The "foo" attribute is disallowed'],
			},
			{
				name: 'an array of the entry replaces the array of `rules`',
				fileName: 'a.html',
				sourceCode: '<p></p><p class="b"></p>',
				config: {
					rules: {
						'require-attr': ['id'],
					},
					nodeRules: [
						{
							selector: '.b',
							rules: {
								'require-attr': ['title'],
							},
						},
					],
				},
				expected: [
					'1:1 error require-attr The "p" element expects the "id" attribute',
					'1:8 error require-attr The "p" element expects the "title" attribute',
				],
			},
			{
				name: 'the default value, under a severity, when `rules` turns the rule off',
				fileName: 'a.html',
				sourceCode: '<p foo></p><i foo></i>',
				config: {
					rules: {
						'no-unknown-attr': false,
					},
					nodeRules: [
						{
							selector: 'i',
							rules: {
								'no-unknown-attr': {
									severity: 'info',
								},
							},
						},
					],
				},
				expected: ['1:15 info no-unknown-attr The "foo" attribute is disallowed'],
			},
			{
				name: 'the entry turns the rule off',
				fileName: 'a.html',
				sourceCode: '<p class="a"><b class="b">x</b></p>',
				config: {
					rules: {
						'class-naming': '/^x$/',
					},
					nodeRules: [
						{
							selector: 'b',
							rules: {
								'class-naming': false,
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^x$/"',
				],
			},
		]);
	});

	describe('the entry that sets the rule of an element', () => {
		itAgrees([
			{
				name: 'the one of the highest specificity',
				fileName: 'a.html',
				sourceCode: '<p id="a" class="a"></p>',
				config: {
					nodeRules: [
						{
							selector: '#a',
							rules: {
								'require-attr': 'x',
							},
						},
						{
							selector: '.a',
							rules: {
								'require-attr': 'y',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: 'the last one of the same specificity',
				fileName: 'a.html',
				sourceCode: '<p id="a" class="a b"></p>',
				config: {
					nodeRules: [
						{
							selector: '.a',
							rules: {
								'require-attr': 'x',
							},
						},
						{
							selector: '.b',
							rules: {
								'require-attr': 'y',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "p" element expects the "y" attribute'],
			},
			{
				name: '`nodeRules` before `childNodeRules` of the same specificity',
				fileName: 'a.html',
				sourceCode: '<div class="a"><p class="b"></p></div>',
				config: {
					nodeRules: [
						{
							selector: '.b',
							rules: {
								'require-attr': 'x',
							},
						},
					],
					childNodeRules: [
						{
							selector: '.a',
							rules: {
								'require-attr': 'y',
							},
						},
					],
				},
				expected: ['1:16 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: '`childNodeRules` of a higher specificity',
				fileName: 'a.html',
				sourceCode: '<div id="a"><p class="b"></p></div>',
				config: {
					nodeRules: [
						{
							selector: '.b',
							rules: {
								'require-attr': 'x',
							},
						},
					],
					childNodeRules: [
						{
							selector: '#a',
							rules: {
								'require-attr': 'y',
							},
						},
					],
				},
				expected: ['1:13 error require-attr The "p" element expects the "y" attribute'],
			},
			{
				name: '`childNodeRules` reaches the children alone',
				fileName: 'a.html',
				sourceCode: '<div class="a"><p><b>x</b></p></div>',
				config: {
					childNodeRules: [
						{
							selector: '.a',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:16 error require-attr The "p" element expects the "x" attribute'],
			},
			{
				name: '`childNodeRules` with `inheritance` reaches the descendants',
				fileName: 'a.html',
				sourceCode: '<div class="a"><p><b>x</b></p></div>',
				config: {
					childNodeRules: [
						{
							selector: '.a',
							inheritance: true,
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: [
					'1:16 error require-attr The "p" element expects the "x" attribute',
					'1:19 error require-attr The "b" element expects the "x" attribute',
				],
			},
			{
				name: '`childNodeRules` reaches the elements of a block',
				fileName: 'a.svelte',
				sourceCode: '<div class="a">{#if c}<p>x</p>{:else}<b>y</b>{/if}{#each d as e}<i>z</i>{/each}</div>',
				config: {
					childNodeRules: [
						{
							selector: '.a',
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:65 error require-attr The "i" element expects the "x" attribute'],
			},
		]);
	});

	describe('a named entry runs for itself', () => {
		itAgrees([
			{
				name: 'a named group and the rule it is made of',
				fileName: 'a.html',
				sourceCode: '<p class="a"></p>',
				config: {
					rules: {
						'class-naming': '/^x$/',
						'n/one': {
							rules: {
								'class-naming': {
									value: '/^y$/',
									severity: 'info',
								},
							},
						},
					},
				},
				expected: [
					'1:11 info class-naming The "a" class name is unmatched with the below patterns: "/^y$/"',
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^x$/"',
				],
			},
			{
				name: 'a named entry of `nodeRules`',
				fileName: 'a.html',
				sourceCode: '<p class="a"></p>',
				config: {
					rules: {
						'class-naming': '/^x$/',
					},
					nodeRules: [
						{
							name: 'n/two',
							selector: 'p',
							rules: {
								'class-naming': {
									value: '/^y$/',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^x$/"',
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^y$/" / why',
				],
			},
			{
				name: 'a named entry that an element turns off',
				fileName: 'a.html',
				sourceCode: '<p class="a"></p><p class="a" id="b"></p>',
				config: {
					rules: {
						'n/one': {
							rules: {
								'class-naming': '/^y$/',
							},
						},
					},
					nodeRules: [
						{
							selector: '#b',
							rules: {
								'n/one': false,
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "a" class name is unmatched with the below patterns: "/^y$/"',
				],
			},
			{
				name: 'a named entry of `childNodeRules`',
				fileName: 'a.html',
				sourceCode: '<div><p class="a"></p></div>',
				config: {
					childNodeRules: [
						{
							name: 'n/three',
							selector: 'div',
							rules: {
								'class-naming': '/^y$/',
							},
						},
					],
				},
				expected: [
					'1:16 warning class-naming The "a" class name is unmatched with the below patterns: "/^y$/"',
				],
			},
		]);
	});

	describe('`regexSelector` gives what it captures to the rule', () => {
		itAgrees([
			{
				name: 'a number',
				fileName: 'a.html',
				sourceCode: '<img src="a_b.png">',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'src',
								attrValue: '/^([a-z])_([a-z])\\.png$/',
							},
							rules: {
								'require-attr': {
									value: ['data-{{ $2 }}'],
									reason: 'of {{ $1 }}',
								},
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "img" element expects the "data-b" attribute / of a'],
			},
			{
				name: 'a name',
				fileName: 'a.html',
				sourceCode: '<p class="card__title"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: '/^p$/',
								attrName: 'class',
								attrValue: '/^(?<block>[a-z]+)__/',
							},
							rules: {
								'class-naming': '/^{{ block }}--/',
							},
						},
					],
				},
				expected: [
					'1:11 warning class-naming The "card__title" class name is unmatched with the below patterns: "/^card--/"',
				],
			},
			{
				name: 'a pattern without a flag matches a value of HTML in another case',
				fileName: 'a.html',
				sourceCode: '<img src="A.png">',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'src',
								attrValue: '/^a/',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "img" element expects the "x" attribute'],
			},
			{
				name: 'a pattern without a flag does not match a value of a component in another case',
				fileName: 'a.jsx',
				sourceCode: '<Foo src="A.png" />',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'src',
								attrValue: '/^a/',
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
				name: 'a pattern with the flag matches a value of a component in another case',
				fileName: 'a.jsx',
				sourceCode: '<Foo src="A.png" />',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'src',
								attrValue: '/^a/i',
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
				name: 'an attribute that is absent',
				fileName: 'a.html',
				sourceCode: '<img><img src="a.png">',
				config: {
					nodeRules: [
						{
							regexSelector: {
								attrName: 'src',
								attrValue: '/^a/',
							},
							rules: {
								'require-attr': 'x',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "img" element expects the "x" attribute'],
			},
			{
				name: 'a combination',
				fileName: 'a.html',
				sourceCode: '<div class="card"><p class="a"></p></div><p class="a"></p>',
				config: {
					nodeRules: [
						{
							regexSelector: {
								nodeName: 'div',
								attrName: 'class',
								attrValue: '/^(?<name>.+)$/',
								combination: {
									combinator: ' ',
									nodeName: 'p',
								},
							},
							rules: {
								'class-naming': '/^{{ name }}__/',
							},
						},
					],
				},
				expected: [
					'1:29 warning class-naming The "a" class name is unmatched with the below patterns: "/^card__/"',
				],
			},
		]);
	});

	describe('an entry whose selector the markup does not decide', () => {
		itAgrees([
			{
				name: 'turns the rule off: nothing is reported of the element',
				fileName: 'a.jsx',
				sourceCode: '<img type={t} foo="b" />',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					nodeRules: [
						{
							selector: '[type=a]',
							rules: {
								'no-unknown-attr': false,
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'turns the rule on: nothing is reported',
				fileName: 'a.jsx',
				sourceCode: '<img type={t} foo="b" />',
				config: {
					nodeRules: [
						{
							selector: '[type=a]',
							rules: {
								'no-unknown-attr': true,
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'sets another severity: neither is reported',
				fileName: 'a.jsx',
				sourceCode: '<img type={t} foo="b" />',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					nodeRules: [
						{
							selector: '[type=a]',
							rules: {
								'no-unknown-attr': {
									severity: 'info',
								},
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'allows one of two: the other is reported',
				fileName: 'a.jsx',
				sourceCode: '<img type={t} foo="b" bar="c" />',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					nodeRules: [
						{
							selector: '[type=a]',
							rules: {
								'no-unknown-attr': {
									options: {
										allowAttrs: ['foo'],
									},
								},
							},
						},
					],
				},
				expected: [
					'1:23 error no-unknown-attr The "bar" attribute is disallowed. Did you mean "part"?',
					'1:6 error no-unknown-attr The "type" attribute is disallowed. Did you mean "style"?',
				],
			},
			{
				name: 'of `childNodeRules`: neither is reported of the children',
				fileName: 'a.jsx',
				sourceCode: '<div title={t}><p className="x" /></div>',
				config: {
					rules: {
						'require-attr': ['id'],
					},
					childNodeRules: [
						{
							selector: '[title=a]',
							rules: {
								'require-attr': ['lang'],
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "div" element expects the "id" attribute'],
			},
			{
				name: 'of a spread',
				fileName: 'a.jsx',
				sourceCode: '<img {...p} foo="b" />',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					nodeRules: [
						{
							selector: '[id=a]',
							rules: {
								'no-unknown-attr': false,
							},
						},
					],
				},
				expected: [],
			},
			{
				name: 'a `regexSelector`',
				fileName: 'a.jsx',
				sourceCode: '<img alt={t} foo="b" />',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					nodeRules: [
						{
							regexSelector: {
								attrName: 'alt',
								attrValue: '/a/',
							},
							rules: {
								'no-unknown-attr': false,
							},
						},
					],
				},
				expected: [],
			},
		]);
	});

	describe('a report has the settings of what it is of', () => {
		itAgrees([
			{
				name: 'the reason: no-malformed-character-reference',
				fileName: 'a.html',
				sourceCode: '<p>&foo;&#0;</p>',
				config: {
					rules: {
						'no-malformed-character-reference': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: [
					'1:13 info no-malformed-character-reference The character reference is null-character-reference / why',
					'1:8 info no-malformed-character-reference The character reference is unknown-named-character-reference / why',
				],
			},
			{
				name: 'the reason: require-doctype',
				fileName: 'a.html',
				sourceCode: '<html></html>',
				config: {
					rules: {
						'require-doctype': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:1 info require-doctype Require doctype / why'],
			},
			{
				name: 'the reason: no-duplicate-h1',
				fileName: 'a.html',
				sourceCode: '<!doctype html><html><head></head><body><h1>a</h1><h1>b</h1></body></html>',
				config: {
					rules: {
						'no-duplicate-h1': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:51 info no-duplicate-h1 A heading of level 1 is duplicated / why'],
			},
			{
				name: 'the reason: no-obsolete-doctype',
				fileName: 'a.html',
				sourceCode: '<!doctype html public "-//W3C//DTD HTML 4.01//EN"><html></html>',
				config: {
					rules: {
						'no-obsolete-doctype': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:1 info no-obsolete-doctype Never declare obsolete doctype / why'],
			},
			{
				name: 'the reason: require-h1',
				fileName: 'a.html',
				sourceCode: '<!doctype html><html><head></head><body><p>a</p></body></html>',
				config: {
					rules: {
						'require-h1': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:1 info require-h1 Require a heading of level 1 / why'],
			},
			{
				name: 'the reason: heading-levels-match-aria',
				fileName: 'a.html',
				sourceCode: '<h3 aria-level="2">a</h3>',
				config: {
					rules: {
						'heading-levels-match-aria': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: [
					'1:1 info heading-levels-match-aria The HTML heading level and the accessibility heading level do not match / why',
				],
			},
			{
				name: 'the reason: no-orphaned-end-tag',
				fileName: 'a.html',
				sourceCode: '<p>a</b></p>',
				config: {
					rules: {
						'no-orphaned-end-tag': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:5 info no-orphaned-end-tag Orphaned end tag detected / why'],
			},
			{
				name: 'the reason: no-invalid-attr-value',
				fileName: 'a.html',
				sourceCode: '<p tabindex="a"></p>',
				config: {
					rules: {
						'no-invalid-attr-value': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: [
					'1:14 info no-invalid-attr-value The "tabindex" attribute expects either "-1", "0", "non-negative integer" (https://html.spec.whatwg.org/multipage/interaction.html#attr-tabindex) / why',
				],
			},
			{
				name: 'the reason: label-no-multiple-controls',
				fileName: 'a.html',
				sourceCode: '<label><input><input></label>',
				config: {
					rules: {
						'label-no-multiple-controls': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: [
					'1:15 info label-no-multiple-controls The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea) / why',
				],
			},
			{
				name: 'the reason: no-skipped-heading-level',
				fileName: 'a.html',
				sourceCode: '<h1>a</h1><h3>b</h3>',
				config: {
					rules: {
						'no-skipped-heading-level': {
							reason: 'why',
							severity: 'info',
						},
					},
				},
				expected: ['1:11 info no-skipped-heading-level Heading levels must not be skipped / why'],
			},
			{
				name: 'the severity and the reason of the element: no-skipped-heading-level',
				fileName: 'a.html',
				sourceCode: '<h1>a</h1><h3 id="a">b</h3>',
				config: {
					rules: {
						'no-skipped-heading-level': true,
					},
					nodeRules: [
						{
							selector: '#a',
							rules: {
								'no-skipped-heading-level': {
									severity: 'info',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: ['1:11 info no-skipped-heading-level Heading levels must not be skipped / why'],
			},
			{
				name: 'those of the control: label-no-multiple-controls',
				fileName: 'a.html',
				sourceCode: '<label><input><input id="a"></label>',
				config: {
					rules: {
						'label-no-multiple-controls': true,
					},
					nodeRules: [
						{
							selector: '#a',
							rules: {
								'label-no-multiple-controls': {
									severity: 'info',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: [
					'1:15 info label-no-multiple-controls The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea) / why',
				],
			},
			{
				name: 'those of the second `br`: no-consecutive-br',
				fileName: 'a.html',
				sourceCode: '<p>a<br><br id="a">b</p>',
				config: {
					rules: {
						'no-consecutive-br': true,
					},
					nodeRules: [
						{
							selector: '#a',
							rules: {
								'no-consecutive-br': {
									severity: 'info',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: ['1:9 info no-consecutive-br Consecutive "br" elements detected / why'],
			},
			{
				name: 'those of the element that is not permitted: permitted-contents',
				fileName: 'a.html',
				sourceCode: '<span><div>a</div></span>',
				config: {
					rules: {
						'permitted-contents': true,
					},
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'permitted-contents': {
									severity: 'info',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: [
					'1:7 info permitted-contents The "div" element is not allowed in the "span" element in this context / why',
				],
			},
			{
				name: 'not those of its parent: permitted-contents',
				fileName: 'a.html',
				sourceCode: '<span><div>a</div></span>',
				config: {
					rules: {
						'permitted-contents': true,
					},
					nodeRules: [
						{
							selector: 'span',
							rules: {
								'permitted-contents': {
									severity: 'info',
									reason: 'why',
								},
							},
						},
					],
				},
				expected: [
					'1:7 error permitted-contents The "div" element is not allowed in the "span" element in this context',
				],
			},
			{
				name: 'the options of the element that lacks a child: permitted-contents',
				fileName: 'a.jsx',
				sourceCode: '<><x-a>{a}</x-a><x-a id="b">{a}</x-a></>',
				config: {
					rules: {
						'permitted-contents': [
							{
								tag: 'x-a',
								contents: [
									{
										require: 'x-b',
									},
								],
							},
						],
					},
					nodeRules: [
						{
							selector: '#b',
							rules: {
								'permitted-contents': {
									options: {
										ignoreHasMutableChildren: false,
									},
								},
							},
						},
					],
				},
				expected: ['1:17 error permitted-contents Require an element. (Need "x-b")'],
			},
			{
				name: 'the value of the element: attr-value-quotes',
				fileName: 'a.html',
				sourceCode: '<p id="a"></p><p id=\'b\'></p><i id=\'c\'></i><i id="d"></i>',
				config: {
					rules: {
						'attr-value-quotes': 'double',
					},
					nodeRules: [
						{
							selector: 'i',
							rules: {
								'attr-value-quotes': 'single',
							},
						},
					],
				},
				expected: [
					'1:18 warning attr-value-quotes Attribute value must be quoted with double quotation marks',
					'1:46 warning attr-value-quotes Attribute value must be quoted with single quotation marks',
				],
			},
			{
				name: 'the value of the element: case-sensitive-tag-name',
				fileName: 'a.html',
				sourceCode: '<P>a</P><I>a</I><b>a</b>',
				config: {
					rules: {
						'case-sensitive-tag-name': 'lower',
					},
					nodeRules: [
						{
							selector: 'i, b',
							rules: {
								'case-sensitive-tag-name': 'upper',
							},
						},
					],
				},
				expected: [
					'1:18 warning case-sensitive-tag-name Tag names of HTML elements should be uppercase',
					'1:2 warning case-sensitive-tag-name Tag names of HTML elements should be lowercase',
					'1:21 warning case-sensitive-tag-name Tag names of HTML elements should be uppercase',
					'1:5 warning case-sensitive-tag-name Tag names of HTML elements should be lowercase',
				],
			},
			{
				name: '"must" of an error alone: case-sensitive-tag-name',
				fileName: 'a.html',
				sourceCode: '<P>a</P><I>a</I>',
				config: {
					rules: {
						'case-sensitive-tag-name': {
							severity: 'info',
						},
					},
					nodeRules: [
						{
							selector: 'i',
							rules: {
								'case-sensitive-tag-name': {
									severity: 'error',
								},
							},
						},
					],
				},
				expected: [
					'1:10 error case-sensitive-tag-name Tag names of HTML elements must be lowercase',
					'1:13 error case-sensitive-tag-name Tag names of HTML elements must be lowercase',
					'1:2 info case-sensitive-tag-name Tag names of HTML elements should be lowercase',
					'1:5 info case-sensitive-tag-name Tag names of HTML elements should be lowercase',
				],
			},
			{
				name: 'the options of the element: no-empty-palpable-content',
				fileName: 'a.html',
				sourceCode: '<p></p><i></i>',
				config: {
					rules: {
						'no-empty-palpable-content': true,
					},
					nodeRules: [
						{
							selector: 'i',
							rules: {
								'no-empty-palpable-content': false,
							},
						},
					],
				},
				expected: ['1:1 warning no-empty-palpable-content The element should not empty'],
			},
		]);
	});

	describe('a rule that asks the document and the elements', () => {
		itAgrees([
			{
				name: 'an element with a value of its own: no-restricted-element',
				fileName: 'a.html',
				sourceCode: '<b>a</b><div><b>a</b><i>a</i></div>',
				config: {
					rules: {
						'no-restricted-element': ['b'],
					},
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'no-restricted-element': ['i'],
							},
						},
					],
				},
				expected: [
					'1:1 error no-restricted-element The "b" element is disallowed',
					'1:14 error no-restricted-element The "b" element is disallowed',
					'1:22 error no-restricted-element The "i" element is disallowed',
				],
			},
			{
				name: 'an element with a severity alone: no-restricted-element',
				fileName: 'a.html',
				sourceCode: '<div><b>a</b></div>',
				config: {
					rules: {
						'no-restricted-element': ['b'],
					},
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'no-restricted-element': {
									severity: 'info',
								},
							},
						},
					],
				},
				expected: ['1:6 error no-restricted-element The "b" element is disallowed'],
			},
			{
				name: 'an element with a value of its own: require-element',
				fileName: 'a.html',
				sourceCode: '<div>a</div>',
				config: {
					rules: {
						'require-element': ['b'],
					},
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'require-element': ['i'],
							},
						},
					],
				},
				expected: [
					'1:1 error require-element Require the "b" element',
					'1:1 error require-element Require the "i" element',
				],
			},
			{
				name: 'an element with a severity alone: require-element',
				fileName: 'a.html',
				sourceCode: '<div>a</div>',
				config: {
					rules: {
						'require-element': ['b'],
					},
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'require-element': {
									severity: 'info',
								},
							},
						},
					],
				},
				expected: ['1:1 error require-element Require the "b" element'],
			},
			{
				name: '`:scope` is the document: no-restricted-element',
				fileName: 'a.html',
				sourceCode: '<b>a</b><p><b>a</b></p>',
				config: {
					rules: {
						'no-restricted-element': [':scope > b'],
					},
				},
				expected: ['1:1 error no-restricted-element The ":scope > b" element is disallowed'],
			},
			{
				name: '`:scope` is the element: no-restricted-element',
				fileName: 'a.html',
				sourceCode: '<div><b>a</b><p><b>a</b></p></div>',
				config: {
					nodeRules: [
						{
							selector: 'div',
							rules: {
								'no-restricted-element': [':scope > b'],
							},
						},
					],
				},
				expected: ['1:6 error no-restricted-element The ":scope > b" element is disallowed'],
			},
		]);
	});
});
