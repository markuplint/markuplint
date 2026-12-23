import { describe } from 'vitest';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

describeParity('experimentalRustCore judges as the rule of the TypeScript engine does', () => {
	describe('`no-refer-to-non-existent-id`', () => {
		// The rule does not judge a fragment: what it refers to may be out of it
		const inDocument = (body: string) =>
			`<!doctype html><html lang="en"><head><title>a</title></head><body>${body}</body></html>`;

		itAgrees([
			{
				name: 'an attribute that refers to one ID and one that refers to several',
				fileName: 'a.html',
				sourceCode: inDocument(
					'<label for="a b"></label><p aria-labelledby="a b c" id="a"></p><i id="a b"></i>',
				),
				config: { rules: { 'no-refer-to-non-existent-id': true } },
				expected: [
					'1:112 error no-refer-to-non-existent-id Missing "b" ID',
					'1:112 error no-refer-to-non-existent-id Missing "c" ID',
				],
			},
			{
				name: 'an empty value and white space',
				fileName: 'a.html',
				sourceCode: inDocument('<label for=""></label><p aria-labelledby=""></p><p aria-labelledby=" "></p>'),
				config: { rules: { 'no-refer-to-non-existent-id': true } },
				expected: ['1:79 error no-refer-to-non-existent-id Missing "" ID'],
			},
			{
				name: 'an ID in the content of a `template`, which is another tree',
				fileName: 'a.html',
				sourceCode: inDocument('<p aria-labelledby="a"></p><template><i id="a"></i></template>'),
				config: { rules: { 'no-refer-to-non-existent-id': true } },
				expected: ['1:87 error no-refer-to-non-existent-id Missing "a" ID'],
			},
			{
				name: '`ariaVersion`: a property that refers to one ID in WAI-ARIA 1.1',
				fileName: 'a.html',
				sourceCode: inDocument('<p aria-errormessage="a b"></p>'),
				config: { rules: { 'no-refer-to-non-existent-id': { options: { ariaVersion: '1.1' } } } },
				expected: ['1:89 error no-refer-to-non-existent-id Missing "a b" ID'],
			},
			{
				name: 'the same property, which refers to several in WAI-ARIA 1.3',
				fileName: 'a.html',
				sourceCode: inDocument('<p aria-errormessage="a b"></p>'),
				config: { rules: { 'no-refer-to-non-existent-id': true } },
				expected: [
					'1:89 error no-refer-to-non-existent-id Missing "a" ID',
					'1:89 error no-refer-to-non-existent-id Missing "b" ID',
				],
			},
		]);
	});

	describe('two attributes of one name, of which JSX sets the last', () => {
		const roles = { rules: { 'no-unknown-role': true, 'permitted-roles': true } };
		const notARole = [
			'error no-unknown-role The "buton" role does not exist according to the WAI-ARIA specification.',
			'error permitted-roles Cannot overwrite the "buton" role to the "div" element according to ARIA in HTML specification',
		];

		itAgrees([
			{
				name: 'the last is code',
				fileName: 'a.jsx',
				sourceCode: '<div role="buton" role={x} />',
				config: roles,
				expected: [],
			},
			{
				name: 'the last is a role',
				fileName: 'a.jsx',
				sourceCode: '<div role={x} role="listitem" />',
				config: roles,
				expected: [],
			},
			{
				name: 'the last is no role',
				fileName: 'a.jsx',
				sourceCode: '<div role={x} role="buton" />',
				config: roles,
				expected: notARole.map(message => `1:21 ${message}`),
			},
			{
				name: 'the last is not output, so the element has none',
				fileName: 'a.jsx',
				sourceCode: '<div role="buton" role={undefined} />',
				config: roles,
				expected: [],
			},
			{
				name: 'there is one only',
				fileName: 'a.jsx',
				sourceCode: '<div role="buton" />',
				config: roles,
				expected: notARole.map(message => `1:12 ${message}`),
			},
		]);
	});

	describe('`require-accessible-name`', () => {
		itAgrees([
			{
				name: '`ariaVersion`: a role that is not in WAI-ARIA 1.2',
				fileName: 'a.html',
				sourceCode: '<div role="image"></div><div role="img"></div><div role="meter"></div>',
				config: {
					rules: {
						'require-accessible-name': {
							options: {
								ariaVersion: '1.2',
							},
						},
					},
				},
				expected: [
					'1:25 error require-accessible-name Require accessible name',
					'1:47 error require-accessible-name Require accessible name',
				],
			},
			{
				name: '`ariaVersion` 1.1',
				fileName: 'a.html',
				sourceCode: '<div role="image"></div><div role="img"></div><div role="meter"></div>',
				config: {
					rules: {
						'require-accessible-name': {
							options: {
								ariaVersion: '1.1',
							},
						},
					},
				},
				expected: ['1:25 error require-accessible-name Require accessible name'],
			},
			{
				name: '`ariaVersion` 1.3',
				fileName: 'a.html',
				sourceCode: '<div role="image"></div><div role="img"></div><div role="meter"></div>',
				config: {
					rules: {
						'require-accessible-name': {
							options: {
								ariaVersion: '1.3',
							},
						},
					},
				},
				expected: [
					'1:1 error require-accessible-name Require accessible name',
					'1:25 error require-accessible-name Require accessible name',
					'1:47 error require-accessible-name Require accessible name',
				],
			},
			{
				name: 'a control whose type is code',
				fileName: 'a.jsx',
				sourceCode: '<><input type={t} /><input /></>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:21 error require-accessible-name Require accessible name'],
			},
			{
				name: 'SVG',
				fileName: 'a.html',
				sourceCode: '<svg role="img"></svg><svg role="img"><title>a</title></svg><svg><a href="a"></a></svg>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
		]);
	});

	describe('`no-invalid-attr-value`', () => {
		const time = (datetime: string) => `<time datetime="${datetime}"></time>`;

		itAgrees([
			{
				name: 'a character that is two code units, in a value that is read by its parts',
				fileName: 'a.html',
				sourceCode: `${time('2024-01-05T10:0🎉')}\n${time('1w あ2x 3h')}\n<input autocomplete="em🎉ail">`,
				config: { rules: { 'no-invalid-attr-value': true } },
				expected: [
					'1:31 error no-invalid-attr-value The minute part includes unexpected characters (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
					'2:24 error no-invalid-attr-value Missing the unit part. The unit part of the "datetime" attribute needs either "d", "h", "m", "s" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
					'3:22 error no-invalid-attr-value It includes unexpected characters. The "autocomplete" attribute expects either "autofill named group", "autofill field name". Did you mean "email"? (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-field)',
				],
			},
			{
				name: 'the place of a character reference that is two halves',
				fileName: 'a.html',
				sourceCode: '<time datetime="P1DT1H5M&#x1D7D9;5S"></time>',
				config: { rules: { 'no-invalid-attr-value': true } },
				expected: [
					'1:25 error no-invalid-attr-value The time part includes unexpected characters. It expects number (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
				],
			},
			{
				name: 'the place after the first half of a character reference',
				fileName: 'a.html',
				sourceCode: '<time datetime="1&#x1F389; 2d"></time>',
				config: { rules: { 'no-invalid-attr-value': true } },
				expected: [
					'1:18 error no-invalid-attr-value The unit part includes unexpected characters. It expects either "w", "d", "h", "m", "s" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
				],
			},
		]);
	});

	describe('`require-datetime`', () => {
		itAgrees([
			{
				name: 'a time before a character that is two code units',
				fileName: 'a.html',
				sourceCode: '<time>10:00:00.123🎉</time><time>🎉10:00:00.123</time>',
				config: { rules: { 'require-datetime': true } },
				expected: ['1:28 error require-datetime Need datetime="10:00:00.123"'],
			},
			{
				name: 'a content that is a date in words',
				fileName: 'a.html',
				sourceCode: '<time>21 February 2015</time><time>2015-02-21</time><time>a</time>',
				config: {
					rules: {
						'require-datetime': true,
					},
				},
				expected: [
					'1:1 error require-datetime Need datetime="2015-02-21"',
					'1:53 error require-datetime Need the "datetime" attribute',
				],
			},
			{
				name: 'an attribute that a spread may set',
				fileName: 'a.jsx',
				sourceCode: '<><time {...p}>21 February 2015</time><time>21 February 2015</time></>',
				config: {
					rules: {
						'require-datetime': true,
					},
				},
				expected: ['1:39 error require-datetime Need datetime="2015-02-21"'],
			},
			{
				name: 'a content that is code',
				fileName: 'a.jsx',
				sourceCode: '<time>{t}</time>',
				config: {
					rules: {
						'require-datetime': true,
					},
				},
				expected: [],
			},
			{
				name: '`langs`',
				fileName: 'a.html',
				sourceCode: '<time>21 February 2015</time><time>2015年2月21日</time>',
				config: {
					rules: {
						'require-datetime': {
							options: {
								langs: ['ja'],
							},
						},
					},
				},
				expected: [
					'1:1 error require-datetime Need the "datetime" attribute',
					'1:30 error require-datetime Need datetime="2015-02-21"',
				],
			},
			{
				name: 'dates of each language',
				fileName: 'a.html',
				sourceCode:
					'<time>February 21, 2015</time><time>令和5年1月3日</time><time>le 5 août 2012</time><time>10 augustus 2012</time><time>10 августа 2012</time><time>10 de agosto de 2012</time><time>二零一六年九月三日</time>',
				config: { rules: { 'require-datetime': true } },
				expected: [
					'1:1 error require-datetime Need datetime="2015-02-21"',
					'1:108 error require-datetime Need datetime="2012-08-10"',
					'1:136 error require-datetime Need datetime="2012-08-10"',
					'1:169 error require-datetime Need datetime="2016-09-03"',
					'1:31 error require-datetime Need datetime="2023-01-03"',
					'1:52 error require-datetime Need datetime="2012-08-05"',
					'1:79 error require-datetime Need datetime="2012-08-10"',
				],
			},
			{
				name: 'times, zones and incomplete dates',
				fileName: 'a.html',
				sourceCode:
					'<time>Sat Aug 17 2013 18:40:39 GMT+0900 (JST)</time><time>5 May 2012 at 10:00 EST</time><time>午後3時半</time><time>9:15:20.125</time><time>2012/Aug</time><time>8h10</time>',
				config: { rules: { 'require-datetime': true } },
				expected: [
					'1:1 error require-datetime Need datetime="2013-08-17T18:40:39+0900"',
					'1:107 error require-datetime Need datetime="09:15:20.125"',
					'1:131 error require-datetime Need datetime="2012-08"',
					'1:152 error require-datetime Need datetime="08:10"',
					'1:53 error require-datetime Need datetime="2012-05-05T10:00-0500"',
					'1:89 error require-datetime Need datetime="15:30"',
				],
			},
			{
				name: 'dates in German, the only one of `langs`',
				fileName: 'a.html',
				sourceCode: '<time>10. August 2012</time><time>5. Mai 2012 um 12:00</time>',
				config: { rules: { 'require-datetime': { options: { langs: ['de'] } } } },
				expected: [
					'1:1 error require-datetime Need datetime="2012-08-10"',
					'1:29 error require-datetime Need datetime="2012-05-05T12:00"',
				],
			},
			{
				name: 'texts that are no date, and ranges',
				fileName: 'a.html',
				sourceCode:
					'<time>version 1.12</time><time>10 - 22 August 2012</time><time>8:10am - 12.32pm</time><time>you may go</time>',
				config: { rules: { 'require-datetime': true } },
				expected: [
					'1:1 error require-datetime Need the "datetime" attribute',
					'1:26 error require-datetime Need the "datetime" attribute',
					'1:58 error require-datetime Need datetime="08:10"',
					'1:87 error require-datetime Need the "datetime" attribute',
				],
			},
			{
				name: '`langs` without a language',
				fileName: 'a.html',
				sourceCode: '<time>21 February 2015</time>',
				config: { rules: { 'require-datetime': { options: { langs: [] } } } },
				expected: ['1:1 error require-datetime Need the "datetime" attribute'],
			},
		]);
	});

	describe('`no-pseudo-list`', () => {
		itAgrees([
			{
				name: 'the bullets of the configuration',
				fileName: 'a.html',
				sourceCode: '<p>* a<br>* b</p><p>・a<br>・b</p>',
				config: {
					rules: {
						'no-pseudo-list': {
							value: ['*'],
						},
					},
				},
				expected: [
					'1:11 warning no-pseudo-list Use the "li" element',
					'1:4 warning no-pseudo-list Use the "li" element',
				],
			},
			{
				name: 'no bullet that needs a space',
				fileName: 'a.html',
				sourceCode: '<p>-a<br>-b</p><p>- a<br>- b</p>',
				config: {
					rules: {
						'no-pseudo-list': {
							options: {
								spaceNeededBullets: [],
							},
						},
					},
				},
				expected: [
					'1:10 warning no-pseudo-list Use the "li" element',
					'1:19 warning no-pseudo-list Use the "li" element',
					'1:26 warning no-pseudo-list Use the "li" element',
					'1:4 warning no-pseudo-list Use the "li" element',
				],
			},
			{
				name: 'the text before a loop',
				fileName: 'a.jsx',
				sourceCode: '<p>- a<br />{a.map(b => <i>c</i>)}- b</p>',
				config: {
					rules: {
						'no-pseudo-list': true,
					},
				},
				expected: [
					'1:35 warning no-pseudo-list Use the "li" element',
					'1:4 warning no-pseudo-list Use the "li" element',
				],
			},
			{
				name: 'the text before a `<br>` in a loop',
				fileName: 'a.jsx',
				sourceCode: '<p>- a{a.map(b => <><br />- b</>)}</p>',
				config: {
					rules: {
						'no-pseudo-list': true,
					},
				},
				expected: [
					'1:27 warning no-pseudo-list Use the "li" element',
					'1:4 warning no-pseudo-list Use the "li" element',
				],
			},
		]);
	});

	describe('an element of SVG and of MathML that code makes has no prefix', () => {
		itAgrees([
			{
				name: 'SVG in JSX',
				fileName: 'a.jsx',
				sourceCode: '<svg><svg:rect foo="1" /></svg>',
				config: { rules: { 'permitted-contents': true, 'no-unknown-attr': true } },
				expected: ['1:16 error no-unknown-attr The "foo" attribute is disallowed. Did you mean "font"?'],
			},
			{
				name: 'SVG in Vue',
				fileName: 'a.vue',
				sourceCode: '<template><svg><svg:rect foo="1" /></svg></template>',
				config: { rules: { 'permitted-contents': true, 'no-unknown-attr': true } },
				expected: ['1:26 error no-unknown-attr The "foo" attribute is disallowed. Did you mean "font"?'],
			},
			{
				name: 'MathML in JSX',
				fileName: 'a.jsx',
				sourceCode: '<math><m:mi /></math>',
				config: { rules: { 'permitted-contents': true, 'no-unknown-attr': true } },
				expected: [],
			},
			{
				name: 'contents in JSX',
				fileName: 'a.jsx',
				sourceCode: '<svg><svg:a><svg:clipPath /></svg:a></svg>',
				config: { rules: { 'permitted-contents': true, 'no-unknown-attr': true } },
				expected: [],
			},
			{
				name: 'a name with a hyphen in JSX',
				fileName: 'a.jsx',
				sourceCode: '<svg><defs><svg:font-face /></defs></svg>',
				config: { rules: { 'permitted-contents': true } },
				expected: [
					'1:12 error permitted-contents The "font-face" element is not allowed in the "defs" element in this context',
				],
			},
			{
				name: 'a name in camel case in Vue',
				fileName: 'a.vue',
				sourceCode:
					'<template><svg><svg:clipPath /><svg:foreignObject><p /></svg:foreignObject></svg></template>',
				config: {
					nodeRules: [{ selector: 'clipPath, foreignObject > p', rules: { 'require-attr': 'data-z' } }],
				},
				expected: [
					'1:16 error require-attr The "clipPath" element expects the "data-z" attribute',
					'1:51 error require-attr The "p" element expects the "data-z" attribute',
				],
			},
		]);
	});

	describe('`no-restricted-attr`', () => {
		itAgrees([
			{
				name: 'a pattern with a class of the halves of characters',
				fileName: 'a.html',
				sourceCode: '<p title="😀"></p><p title="a"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: [{ name: 'title', value: { pattern: String.raw`/[\uD800-\uDFFF]/` } }],
							},
						},
					},
				},
				expected: [
					String.raw`1:11 error no-restricted-attr The "title" attribute is matched with the below disallowed patterns: /[\uD800-\uDFFF]/`,
				],
			},
			{
				name: 'a type',
				fileName: 'a.html',
				sourceCode: '<p title="1"></p><p title="a"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: [
									{
										name: 'title',
										value: 'Int',
									},
								],
							},
						},
					},
				},
				expected: ['1:11 error no-restricted-attr The type of the "title" attribute is disallowed'],
			},
			{
				name: 'an enumeration',
				fileName: 'a.html',
				sourceCode: '<p title="a"></p><p title="c"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: [
									{
										name: 'title',
										value: {
											enum: ['a', 'b'],
										},
									},
								],
							},
						},
					},
				},
				expected: [
					'1:11 error no-restricted-attr The "title" attribute is disallowed to accept the following values: "a", "b"',
				],
			},
			{
				name: 'a pattern',
				fileName: 'a.html',
				sourceCode: '<p title="ab"></p><p title="b"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: [
									{
										name: 'title',
										value: {
											pattern: '/^a/',
										},
									},
								],
							},
						},
					},
				},
				expected: [
					'1:11 error no-restricted-attr The "title" attribute is matched with the below disallowed patterns: /^a/',
				],
			},
			{
				name: 'the last entry of the same name',
				fileName: 'a.html',
				sourceCode: '<p title="ab"></p><p title="b"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: [
									'title',
									{
										name: 'title',
										value: {
											pattern: '/^a/',
										},
									},
								],
							},
						},
					},
				},
				expected: [
					'1:11 error no-restricted-attr The "title" attribute is matched with the below disallowed patterns: /^a/',
				],
			},
			{
				name: 'an object of names',
				fileName: 'a.html',
				sourceCode: '<p title="1"></p><p id="a"></p>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: {
									title: 'Int',
									id: 'Any',
								},
							},
						},
					},
				},
				expected: [
					'1:11 error no-restricted-attr The type of the "title" attribute is disallowed',
					'1:21 error no-restricted-attr The "id" attribute is disallowed',
				],
			},
			{
				name: 'a name in another case',
				fileName: 'a.html',
				sourceCode: '<p TITLE="a"></p><svg viewbox="0 0 1 1"></svg>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: {
								disallowAttrs: ['title', 'viewBox'],
							},
						},
					},
				},
				expected: [
					'1:23 error no-restricted-attr The "viewbox" attribute is disallowed',
					'1:4 error no-restricted-attr The "TITLE" attribute is disallowed',
				],
			},
			{
				name: 'a value that is code, and the same text that is not',
				fileName: 'a.jsx',
				sourceCode: '<><p title={t}></p><p title="t"></p></>',
				config: {
					rules: {
						'no-restricted-attr': {
							options: { disallowAttrs: [{ name: 'title', value: { pattern: '/t/' } }] },
						},
					},
				},
				expected: [
					'1:30 error no-restricted-attr The "title" attribute is matched with the below disallowed patterns: /t/',
				],
			},
		]);
	});

	describe('white space that is not that of HTML', () => {
		itAgrees([
			{
				name: 'U+00A0 in `srcset` is a part of the URL',
				fileName: 'a.html',
				sourceCode: '<img srcset="a.png\u00A0100w, b.png 1x">',
				config: { rules: { 'no-mixed-srcset-descriptors': true } },
				expected: [],
			},
			{
				name: 'a space in `srcset` is before a descriptor',
				fileName: 'a.html',
				sourceCode: '<img srcset="a.png 100w, b.png 1x">',
				config: { rules: { 'no-mixed-srcset-descriptors': true } },
				expected: [
					'1:14 error no-mixed-srcset-descriptors The "srcset" attribute must not mix width and pixel density descriptors',
				],
			},
			{
				name: 'the `<source>` of a loop',
				fileName: 'a.jsx',
				sourceCode:
					'<picture>{a.map(b => <source srcSet="a.png 1x, b.png 100w" />)}<img src="a" alt="" /></picture>',
				config: {
					rules: {
						'no-mixed-srcset-descriptors': true,
					},
				},
				expected: [
					'1:38 error no-mixed-srcset-descriptors The "srcset" attribute must not mix width and pixel density descriptors',
				],
			},
			{
				name: 'U+00A0 between an element and its popover',
				fileName: 'a.html',
				sourceCode: '<button popovertarget="a">a</button> <div id="a" popover>b</div>',
				config: {
					rules: {
						'require-adjacent-popover': true,
					},
				},
				expected: [
					'1:37 warning require-adjacent-popover Detected perceptible nodes between the trigger and corresponding target',
				],
			},
			{
				name: 'white space between an element and its popover',
				fileName: 'a.html',
				sourceCode: '<button popovertarget="a">a</button>\n<div id="a" popover>b</div>',
				config: {
					rules: {
						'require-adjacent-popover': true,
					},
				},
				expected: [],
			},
		]);
	});

	describe('elements that queries do not find', () => {
		itAgrees([
			{
				name: '`<slot>` of Vue: no-restricted-element',
				fileName: 'a.vue',
				sourceCode: '<template><div><slot /><b>a</b></div></template>',
				config: {
					rules: {
						'no-restricted-element': ['b'],
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: ['1:24 error no-restricted-element The "b" element is disallowed'],
			},
			{
				name: 'an element in a fragment: no-restricted-element',
				fileName: 'a.jsx',
				sourceCode: '<div><><b>a</b></></div>',
				config: {
					rules: {
						'no-restricted-element': ['b', 'div > b'],
					},
				},
				expected: ['1:8 error no-restricted-element The "b" element is disallowed'],
			},
			{
				name: '`<template>` of Vue with a loop',
				fileName: 'a.vue',
				sourceCode: '<template><div><template v-for="a in b"><b>a</b></template></div></template>',
				config: {
					rules: {
						'no-restricted-element': ['b', 'template'],
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: ['1:41 error no-restricted-element The "b" element is disallowed'],
			},
		]);
	});
});
