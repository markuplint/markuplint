import { describe } from 'vitest';

import { describeParity, itAgrees, itFixesAlike } from '../../test/rust-parity.js';

describeParity('experimentalRustCore reads the attributes of a component as the TypeScript engine does', () => {
	describe('an attribute that the element takes over is an attribute of the element', () => {
		itAgrees([
			{
				name: 'a boolean attribute without a value',
				fileName: 'a.jsx',
				sourceCode: '<Foo disabled />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-invalid-attr-value': true,
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: 'a name in camel case that JSX renders in lower case',
				fileName: 'a.jsx',
				sourceCode: '<Foo tabIndex="a">b</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-invalid-attr-value': true,
					},
				},
				expected: [
					'1:16 error no-invalid-attr-value The "tabIndex" attribute expects either "-1", "0", "non-negative integer" (https://html.spec.whatwg.org/multipage/interaction.html#attr-tabindex)',
				],
			},
			{
				name: 'an event handler of JSX',
				fileName: 'a.jsx',
				sourceCode: '<Foo onClick="a">b</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-event-handler-attr': true,
					},
				},
				expected: ['1:6 warning no-event-handler-attr The "onClick" attribute is disallowed'],
			},
			{
				name: 'an event handler that is code',
				fileName: 'a.jsx',
				sourceCode: '<Foo onClick={a}>b</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-event-handler-attr': true,
					},
				},
				expected: ['1:6 warning no-event-handler-attr The "onClick" attribute is disallowed'],
			},
			{
				name: 'a prop that the component may take for itself is not known',
				fileName: 'a.jsx',
				sourceCode: '<Foo variant="a">b</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: '`false`, which an ARIA attribute renders as a string',
				fileName: 'a.jsx',
				sourceCode: '<Foo aria-label={false} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: '`null`, which is not rendered',
				fileName: 'a.jsx',
				sourceCode: '<Foo aria-label={null} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a string of an expression is the value',
				fileName: 'a.jsx',
				sourceCode: '<Foo aria-label={"a"} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'the last one of the same name',
				fileName: 'a.jsx',
				sourceCode: '<Foo aria-label="a" aria-label="" />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'the first one of the same name in HTML',
				fileName: 'a.html',
				sourceCode: '<x-foo aria-label="a" aria-label=""></x-foo>',
				config: {
					pretenders: [
						{
							selector: 'x-foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'white space that is a character reference',
				fileName: 'a.html',
				sourceCode: '<x-foo aria-label="&#32;"></x-foo>',
				config: {
					pretenders: [
						{
							selector: 'x-foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a name in upper case in HTML',
				fileName: 'a.html',
				sourceCode: '<x-foo ARIA-LABEL="a"></x-foo>',
				config: {
					pretenders: [
						{
							selector: 'x-foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a name in upper case in HTML is reported as it is written',
				fileName: 'a.html',
				sourceCode: '<x-foo ID="a">b</x-foo>',
				config: {
					pretenders: [
						{
							selector: 'x-foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'case-sensitive-attr-name': true,
					},
				},
				expected: ['1:8 warning case-sensitive-attr-name Attribute names of HTML elements should be lowercase'],
			},
			{
				name: 'a binding of Vue with a literal',
				fileName: 'a.vue',
				sourceCode: '<template><Foo :aria-label="\'a\'" /></template>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: [],
			},
			{
				name: 'a binding of Vue that is `null`',
				fileName: 'a.vue',
				sourceCode: '<template><Foo :aria-label="null" /></template>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: ['1:11 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a class of Svelte',
				fileName: 'a.svelte',
				sourceCode: '<Foo class="a" />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'class-naming': '/^b/',
					},
				},
				expected: ['1:13 warning class-naming The "a" class name is unmatched with the below patterns: "/^b/"'],
			},
			{
				name: 'an attribute of SVG in the case of SVG',
				fileName: 'a.jsx',
				sourceCode: '<Foo viewBox="a" />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'svg',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'no-invalid-attr-value': true,
					},
				},
				expected: [
					'1:15 error no-invalid-attr-value The "viewBox" attribute expects the CSS Syntax "<view-box>" (https://w3c.github.io/svgwg/svg2-draft/coords.html#ViewBoxAttribute)',
				],
			},
		]);
	});

	describe('an attribute that a pretender gives', () => {
		itAgrees([
			{
				name: 'a value',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: 'a',
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a text that is not a character reference',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: '&#32;',
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'an expression that is a string',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: {
											expression: '"a"',
										},
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'an expression that is `null`',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: {
											expression: 'null',
										},
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'an expression that is code',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: {
											expression: 'a',
										},
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'of another attribute that is not written',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: {
											fromAttr: 'label',
										},
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'of another attribute that is code',
				fileName: 'a.jsx',
				sourceCode: '<Foo label={a} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'aria-label',
										value: {
											fromAttr: 'label',
										},
									},
								],
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'is reported at the element, once',
				fileName: 'a.jsx',
				sourceCode: '<Foo>a</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'tabindex',
										value: 'a',
									},
									{
										name: 'tabindex',
										value: 'a',
									},
								],
							},
						},
					],
					rules: {
						'no-invalid-attr-value': true,
					},
				},
				expected: [
					'1:1 error no-invalid-attr-value The "tabindex" attribute expects either "-1", "0", "non-negative integer" (https://html.spec.whatwg.org/multipage/interaction.html#attr-tabindex)',
				],
			},
			{
				name: 'a role in upper case',
				fileName: 'a.jsx',
				sourceCode: '<Foo>a</Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'role',
										value: 'BUTTON',
									},
								],
							},
						},
					],
					rules: {
						'no-redundant-role': true,
					},
				},
				expected: [
					'1:1 warning no-redundant-role The "BUTTON" role is the implicit role of the "button" element',
				],
			},
		]);
	});

	describe('the `as` attribute names the element', () => {
		itAgrees([
			{
				name: 'a component, which may give the name itself',
				fileName: 'a.jsx',
				sourceCode: '<Foo as="button" />',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'the content of a component',
				fileName: 'a.jsx',
				sourceCode: '<Foo as="ul"><div>a</div></Foo>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:14 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'the role of a component, which may take the attribute for itself',
				fileName: 'a.jsx',
				sourceCode: '<Foo as="button" role="button">a</Foo>',
				config: {
					rules: {
						'no-redundant-role': true,
					},
				},
				expected: [],
			},
			{
				name: 'a boolean attribute',
				fileName: 'a.jsx',
				sourceCode: '<Foo as="button" disabled>a</Foo>',
				config: {
					rules: {
						'no-invalid-attr-value': true,
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: 'a name that is code',
				fileName: 'a.jsx',
				sourceCode: '<Foo as={a}><div>a</div></Foo>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: 'a custom element of HTML, which gives nothing',
				fileName: 'a.html',
				sourceCode: '<x-foo as="button"></x-foo>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a component of Vue',
				fileName: 'a.vue',
				sourceCode: '<template><Foo as="ul"><div>a</div></Foo></template>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:24 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'the attribute that a pretender names',
				fileName: 'a.jsx',
				sourceCode: '<Foo tag="ul"><div>a</div></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								elementFromAttr: 'tag',
							},
						},
					],
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:15 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'the element without the attribute that a pretender names',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								elementFromAttr: 'tag',
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
		]);
	});

	describe('what is in a component is in the namespace of the element that it is', () => {
		itAgrees([
			{
				name: '`<foreignObject>` holds HTML',
				fileName: 'a.jsx',
				sourceCode: '<Foo><foreignObject><div foo="1" /></foreignObject></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'svg',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: ['1:26 error no-unknown-attr The "foo" attribute is disallowed'],
			},
			{
				name: '`<path>` of SVG',
				fileName: 'a.jsx',
				sourceCode: '<Foo><path foo="1" /></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'svg',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: ['1:12 error no-unknown-attr The "foo" attribute is disallowed. Did you mean "font"?'],
			},
			{
				name: '`<desc>` holds SVG in JSX, so that `<div>` is not an element of HTML',
				fileName: 'a.jsx',
				sourceCode: '<Foo><desc><div foo="1" /></desc></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'svg',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: '`<mi>` holds MathML in JSX',
				fileName: 'a.jsx',
				sourceCode: '<Foo><mi><div foo="1" /></mi></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'math',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: '`<clipPath>`, which is an element of SVG',
				fileName: 'a.jsx',
				sourceCode: '<Foo><clipPath foo="1" /></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'svg',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: ['1:16 error no-unknown-attr The "foo" attribute is disallowed. Did you mean "font"?'],
			},
			{
				name: '`<clippath>`, which is not',
				fileName: 'a.jsx',
				sourceCode: '<Foo><clippath foo="1" /></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'svg',
						},
					],
					rules: {
						'no-unknown-attr': true,
					},
				},
				expected: [],
			},
			{
				name: 'the names of PHP are those of HTML in any case',
				fileName: 'a.php',
				sourceCode: '<DIV FOO="1"></DIV><BUTTON></BUTTON>',
				config: {
					rules: {
						'no-unknown-attr': true,
						'require-accessible-name': true,
					},
				},
				expected: [
					'1:20 error require-accessible-name Require accessible name',
					'1:6 error no-unknown-attr The "FOO" attribute is disallowed',
				],
			},
		]);
	});

	describe('a pretender whose selector names what does not exist', () => {
		itAgrees([
			{
				name: 'a content model that does not exist',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo:model(nothing)',
							as: 'button',
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:0 error parse-error Unknown content model category: nothing in the configuration'],
			},
			{
				name: 'a role that does not exist',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo:role(nothing)',
							as: 'button',
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:0 error parse-error Unknown role in WAI-ARIA 1.3: nothing in the configuration'],
			},
		]);
	});

	describe('what a component renders may not be known', () => {
		itAgrees([
			{
				name: 'a spread may set the name',
				fileName: 'a.jsx',
				sourceCode: '<Foo {...a} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								inheritAttrs: true,
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a spread does not reach the element',
				fileName: 'a.jsx',
				sourceCode: '<Foo {...a} />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'button',
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a name that the pretender does not tell',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								aria: {
									name: true,
								},
							},
						},
					],
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a control in a label',
				fileName: 'a.jsx',
				sourceCode: '<label><Foo /></label>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'input',
						},
					],
					rules: {
						'require-accessible-name': true,
						'label-has-control': true,
					},
				},
				expected: ['1:8 error require-accessible-name Require accessible name'],
			},
		]);
	});

	describe('a rule asks a component by the name of its element', () => {
		itAgrees([
			{
				name: 'no-restricted-element: the element',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'button',
						},
					],
					rules: {
						'no-restricted-element': ['button'],
					},
				},
				expected: ['1:1 error no-restricted-element The "button" element is disallowed'],
			},
			{
				name: 'no-restricted-element: the component',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'button',
						},
					],
					rules: {
						'no-restricted-element': ['Foo'],
					},
				},
				expected: ['1:1 error no-restricted-element The "Foo" element is disallowed'],
			},
			{
				name: 'nodeRules: the element',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'button',
						},
					],
					nodeRules: [
						{
							selector: 'button',
							rules: {
								'require-attr': 'id',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "button" element expects the "id" attribute'],
			},
			{
				name: 'nodeRules: an attribute that the pretender gives',
				fileName: 'a.jsx',
				sourceCode: '<Foo />',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: {
								element: 'button',
								attrs: [
									{
										name: 'type',
										value: 'submit',
									},
								],
							},
						},
					],
					nodeRules: [
						{
							selector: '[type=submit]',
							rules: {
								'require-attr': 'id',
							},
						},
					],
				},
				expected: ['1:1 error require-attr The "button" element expects the "id" attribute'],
			},
			{
				name: 'nodeRules: a child of the component',
				fileName: 'a.jsx',
				sourceCode: '<Foo><b>a</b></Foo>',
				config: {
					pretenders: [
						{
							selector: 'Foo',
							as: 'button',
						},
					],
					nodeRules: [
						{
							selector: 'button > b',
							rules: {
								'require-attr': 'id',
							},
						},
					],
				},
				expected: ['1:6 error require-attr The "b" element expects the "id" attribute'],
			},
		]);
	});

	describe('an attribute that the pretender makes is not in the source, and has no fix', () => {
		const pretenders = (...attrs: readonly { readonly name: string; readonly value?: string }[]) => [
			{ selector: 'x-foo', as: { element: 'button', inheritAttrs: true, attrs } },
		];

		itFixesAlike([
			{
				name: 'the letters of a name',
				fileName: 'a.html',
				sourceCode: '<x-foo CLASS="b"></x-foo>',
				config: {
					pretenders: pretenders({ name: 'ID', value: 'a' }),
					rules: { 'case-sensitive-attr-name': true },
				},
				fixed: '<x-foo class="b"></x-foo>',
			},
			{
				name: 'the quotes of a value',
				fileName: 'a.html',
				sourceCode: '<x-foo class="b"></x-foo>',
				config: {
					pretenders: pretenders({ name: 'id', value: 'a' }),
					rules: { 'attr-value-quotes': 'single' },
				},
				fixed: "<x-foo class='b'></x-foo>",
			},
			{
				name: 'the value of a boolean attribute',
				fileName: 'a.html',
				sourceCode: '<x-foo autofocus="autofocus"></x-foo>',
				config: {
					pretenders: pretenders({ name: 'disabled', value: 'disabled' }),
					rules: { 'no-boolean-attr-value': true },
				},
				fixed: '<x-foo autofocus></x-foo>',
			},
			{
				name: 'an attribute without an effect',
				fileName: 'a.html',
				sourceCode: '<x-foo></x-foo>',
				config: {
					pretenders: [
						{ selector: 'x-foo', as: { element: 'script', attrs: [{ name: 'async' }, { name: 'defer' }] } },
					],
					rules: { 'no-ineffective-attr': true },
				},
				fixed: '<x-foo></x-foo>',
			},
			{
				name: 'an attribute that is there twice',
				fileName: 'a.html',
				sourceCode: '<x-foo class="a" class="b"></x-foo>',
				config: {
					pretenders: pretenders({ name: 'id', value: 'a' }, { name: 'id', value: 'b' }),
					rules: { 'no-duplicate-attr': true },
				},
				fixed: '<x-foo class="a"></x-foo>',
			},
		]);
	});
});
