import { describe } from 'vitest';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

describeParity('experimentalRustCore reads what is in an element as the TypeScript engine does', () => {
	describe('what a loop and a fragment hold is the content of the element around them', () => {
		itAgrees([
			{
				name: '`{#each}` of Svelte',
				fileName: 'a.svelte',
				sourceCode: '<ul>{#each a as b}<div>c</div>{/each}</ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:19 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: '`.map()` of JSX',
				fileName: 'a.jsx',
				sourceCode: '<ul>{a.map(b => <div>c</div>)}</ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:17 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: '`v-for` on a `<template>` of Vue',
				fileName: 'a.vue',
				sourceCode: '<template><ul><template v-for="a in b"><div>c</div></template></ul></template>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:40 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'a fragment of JSX',
				fileName: 'a.jsx',
				sourceCode: '<ul><><div>c</div></></ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:7 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'a fragment of Astro',
				fileName: 'a.astro',
				sourceCode: '<ul><Fragment><div>c</div></Fragment></ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:15 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'the `<br>` before a loop and the one in it',
				fileName: 'a.svelte',
				sourceCode: '<p>a<br>{#each a as b}<br>{/each}</p>',
				config: {
					rules: {
						'no-consecutive-br': true,
					},
				},
				expected: ['1:23 warning no-consecutive-br Consecutive "br" elements detected'],
			},
			{
				name: 'the rows of a loop, which may be of any length: nothing is compared',
				fileName: 'a.svelte',
				sourceCode: '<table><tr><td>a</td><td>b</td></tr>{#each a as b}<tr><td>c</td></tr>{/each}</table>',
				config: {
					rules: {
						'consistent-table-row-length': true,
					},
				},
				expected: [],
			},
			{
				name: 'the `<source>` after a loop',
				fileName: 'a.svelte',
				sourceCode:
					'<picture>{#each a as b}<source srcset="a">{/each}<source srcset="b"><img src="c" alt=""></picture>',
				config: {
					rules: {
						'no-always-matching-source': true,
					},
				},
				expected: [],
			},
			{
				name: 'the `<optgroup>` in a fragment',
				fileName: 'a.jsx',
				sourceCode:
					'<select><optgroup label="a"><><optgroup label="b"><option>c</option></optgroup></></optgroup></select>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:31 error permitted-contents The "optgroup" element is not allowed in the "optgroup" element in this context',
				],
			},
			{
				name: 'the selected options of a loop',
				fileName: 'a.svelte',
				sourceCode:
					'<select><option selected>a</option>{#each a as b}<option selected>b</option>{/each}</select>',
				config: {
					rules: {
						'no-extra-selected-options': true,
					},
				},
				expected: [
					'1:50 error no-extra-selected-options The "select" element cannot have more than one selected "option" descendant unless the "multiple" attribute is specified',
				],
			},
			{
				name: 'the elements of `<head>` in a loop',
				fileName: 'a.svelte',
				sourceCode: '<head><title>a</title>{#each a as b}<meta charset="utf-8">{/each}</head>',
				config: {
					rules: {
						'head-element-order': true,
					},
				},
				expected: [
					'1:37 warning head-element-order The "title" element should be before the "meta" element',
					'1:7 warning head-element-order The "meta" element should be before the "title" element',
				],
			},
		]);
	});

	describe('what a condition holds may be absent', () => {
		itAgrees([
			{
				name: 'it is not held to the content model of Svelte',
				fileName: 'a.svelte',
				sourceCode: '<ul>{#if a}<div>c</div>{/if}</ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: 'it is held to the content model of JSX',
				fileName: 'a.jsx',
				sourceCode: '<ul>{a && <div>c</div>}</ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:11 error permitted-contents The "div" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'the `<br>` before it and the one in it',
				fileName: 'a.svelte',
				sourceCode: '<p>a<br>{#if a}<br>{/if}</p>',
				config: {
					rules: {
						'no-consecutive-br': true,
					},
				},
				expected: [],
			},
			{
				name: 'the rows of two branches',
				fileName: 'a.svelte',
				sourceCode: '<table>{#if a}<tr><td>a</td><td>b</td></tr>{:else}<tr><td>c</td></tr>{/if}</table>',
				config: {
					rules: {
						'consistent-table-row-length': true,
					},
				},
				expected: [],
			},
			{
				name: 'the text of a pseudo list after it',
				fileName: 'a.svelte',
				sourceCode: '<p>{#if a}<b>・a</b>{/if}・b<br>・c</p>',
				config: {
					rules: {
						'no-pseudo-list': true,
					},
				},
				expected: [
					'1:14 warning no-pseudo-list Use the "li" element',
					'1:31 warning no-pseudo-list Use the "li" element',
				],
			},
		]);
	});

	describe('a name is computed from what an expression and a condition may give', () => {
		itAgrees([
			{
				name: 'an element of a condition with a text',
				fileName: 'a.jsx',
				sourceCode: '<button>{a && <b>c</b>}</button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'an empty element of a condition',
				fileName: 'a.jsx',
				sourceCode: '<button>{a && <b></b>}</button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'an empty element of a loop',
				fileName: 'a.svelte',
				sourceCode: '<button>{#each a as b}<b></b>{/each}</button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a branch with an image that has no text',
				fileName: 'a.svelte',
				sourceCode: '<button>{#if a}<img src="a" alt="">{/if}</button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'white space of a fragment',
				fileName: 'a.jsx',
				sourceCode: '<button><> </></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a `<title>` of white space',
				fileName: 'a.html',
				sourceCode: '<button><svg><title> </title></svg></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a `<title>` with a text',
				fileName: 'a.html',
				sourceCode: '<button><svg><title>a</title></svg></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
		]);
	});

	describe('a name is computed from the value of a control in it', () => {
		itAgrees([
			{
				name: 'a text field',
				fileName: 'a.html',
				sourceCode: '<button><input value="a"></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a text field without a value',
				fileName: 'a.html',
				sourceCode: '<button><input></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a range',
				fileName: 'a.html',
				sourceCode: '<button><input type="range" value="5"></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a color',
				fileName: 'a.html',
				sourceCode: '<button><input type="color" value="#ffffff"></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a checkbox',
				fileName: 'a.html',
				sourceCode: '<button><input type="checkbox" value="a"></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a slider with `aria-valuetext`',
				fileName: 'a.html',
				sourceCode: '<button><span role="slider" aria-valuenow="1" aria-valuetext="one"></span></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a spin button with `aria-valuenow`',
				fileName: 'a.html',
				sourceCode: '<button><span role="spinbutton" aria-valuenow="1"></span></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a selected option',
				fileName: 'a.html',
				sourceCode: '<button><select><option>a</option><option selected>b</option></select></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'an option without a text',
				fileName: 'a.html',
				sourceCode: '<button><select><option></option></select></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a list box with a selected option',
				fileName: 'a.html',
				sourceCode:
					'<button><span role="listbox"><span role="option" aria-selected="true">a</span></span></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
		]);
	});

	describe('a spread and a value of code leave the content model open', () => {
		itAgrees([
			{
				name: '`<option>` whose `value` a spread may set, with a `label` and a text',
				fileName: 'a.jsx',
				sourceCode: '<select><option label="a" {...a}>b</option></select>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: '`<option>` with a `label`, a `value` and a text',
				fileName: 'a.jsx',
				sourceCode: '<select><option label="a" value="c">b</option></select>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: ['1:9 error permitted-contents The element disallows contents'],
			},
			{
				name: '`<a>` with an `href`, in a button',
				fileName: 'a.jsx',
				sourceCode: '<button><a href="a">b</a></button>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:9 error permitted-contents The "a" element is not allowed in the "button" element in this context',
				],
			},
			{
				name: '`<meta>` whose `itemprop` a spread may set',
				fileName: 'a.jsx',
				sourceCode: '<h3><meta {...a} />b</h3>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: '`<meta>` without an `itemprop`',
				fileName: 'a.jsx',
				sourceCode: '<h3><meta name="a" content="b" />b</h3>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:5 error permitted-contents The "meta" element is not allowed in the "h3" element in this context',
				],
			},
			{
				name: '`<a>` whose `href` a spread may set, in a button',
				fileName: 'a.jsx',
				sourceCode: '<button><a {...a}>b</a></button>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
		]);
	});

	describe('a component of a specification', () => {
		itAgrees([
			{
				name: '`<slot>` of Vue, which takes any attribute',
				fileName: 'a.vue',
				sourceCode: '<template><slot name="a" foo="b"></slot></template>',
				config: {
					rules: {
						'no-unknown-attr': true,
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: [],
			},
			{
				name: '`<slot>` of Vue, whose content is that of the element around it',
				fileName: 'a.vue',
				sourceCode: '<template><ul><slot><div>a</div></slot></ul></template>',
				config: {
					rules: {
						'permitted-contents': true,
					},
					specs: {
						'.*': '@markuplint/vue-spec',
					},
				},
				expected: [
					'1:21 error permitted-contents The "div" element is not allowed in the "ul" element through the transparent model in this context',
				],
			},
			{
				name: '`<slot>` of HTML, which stays',
				fileName: 'a.html',
				sourceCode: '<ul><slot><div>a</div></slot></ul>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:5 error permitted-contents The "slot" element is not allowed in the "ul" element in this context',
				],
			},
			{
				name: 'an element that React moves to `<head>`',
				fileName: 'a.jsx',
				sourceCode: '<ul role="menu"><title>a</title></ul>',
				config: {
					rules: {
						'require-owned-elements': true,
						'permitted-contents': true,
					},
					specs: {
						'.*': '@markuplint/react-spec',
					},
				},
				expected: [
					'1:1 error require-owned-elements The child element requires the roles: "group > menuitem", "group > menuitemradio", "group > menuitemcheckbox", "menuitem", "menuitemcheckbox", "menuitemradio", "separator". Or, require aria-busy="true"',
				],
			},
			{
				name: 'the same element without React',
				fileName: 'a.jsx',
				sourceCode: '<ul role="menu"><title>a</title></ul>',
				config: {
					rules: {
						'require-owned-elements': true,
						'permitted-contents': true,
					},
				},
				expected: [
					'1:1 error require-owned-elements The "menu" role expects the roles: "group > menuitem", "group > menuitemradio", "group > menuitemcheckbox", "menuitem", "menuitemcheckbox", "menuitemradio", "separator"',
					'1:17 error permitted-contents The "title" element is not allowed in the "ul" element in this context',
				],
			},
		]);
	});

	describe('an attribute of an element is read as its language reads it', () => {
		itAgrees([
			{
				name: 'a character reference that JSX decodes',
				fileName: 'a.jsx',
				sourceCode: '<img alt="a&#x20;b" role="i&#109;g" />',
				config: {
					rules: {
						'no-redundant-role': true,
					},
				},
				expected: ['1:27 warning no-redundant-role The "img" role is the implicit role of the "img" element'],
			},
			{
				name: 'white space that is a character reference',
				fileName: 'a.html',
				sourceCode: '<button aria-label="&#32;"></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a reference without a semicolon before a letter',
				fileName: 'a.html',
				sourceCode: '<p title="&ampa">a</p>',
				config: {
					rules: {
						'no-restricted-element': ['[title="&ampa"]', '[title="&a"]'],
					},
				},
				expected: ['1:1 error no-restricted-element The "[title="&ampa"]" element is disallowed'],
			},
			{
				name: 'a reference without a semicolon before an equals sign',
				fileName: 'a.html',
				sourceCode: '<p title="&copy=a">a</p>',
				config: {
					rules: {
						'no-restricted-element': ['[title="&copy=a"]', '[title="©=a"]'],
					},
				},
				expected: ['1:1 error no-restricted-element The "[title="&copy=a"]" element is disallowed'],
			},
			{
				name: 'a reference without a semicolon at the end',
				fileName: 'a.html',
				sourceCode: '<p title="a&copy">a</p>',
				config: {
					rules: {
						'no-restricted-element': ['[title="a&copy"]', '[title="a©"]'],
					},
				},
				expected: ['1:1 error no-restricted-element The "[title="a©"]" element is disallowed'],
			},
			{
				name: 'a no-break space, which does not separate two ids',
				fileName: 'a.html',
				sourceCode:
					'<!doctype html><html><head><title>a</title></head><body><p id="a">a</p><button aria-labelledby="a&nbsp;b"></button></body></html>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:72 error require-accessible-name Require accessible name'],
			},
			{
				name: 'a space, which separates two ids',
				fileName: 'a.html',
				sourceCode:
					'<!doctype html><html><head><title>a</title></head><body><p id="a">a</p><button aria-labelledby="b&#32;a"></button></body></html>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
			{
				name: 'a literal of an expression',
				fileName: 'a.jsx',
				sourceCode: '<div role={"button"} tabIndex={0}></div>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'the last of two attributes of JSX',
				fileName: 'a.jsx',
				sourceCode: '<button aria-label="a" aria-label=""></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: ['1:1 error require-accessible-name Require accessible name'],
			},
			{
				name: 'the first of two attributes of HTML',
				fileName: 'a.html',
				sourceCode: '<button aria-label="a" aria-label=""></button>',
				config: {
					rules: {
						'require-accessible-name': true,
					},
				},
				expected: [],
			},
		]);
	});

	describe('a source that opens with a part of a document', () => {
		itAgrees([
			{
				name: '`<body>`: a table ends a paragraph',
				fileName: 'a.html',
				sourceCode: '<body><p>a<table><tr><td>b</td></tr></table></body>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: '`<head>`: a table ends a paragraph',
				fileName: 'a.html',
				sourceCode: '<head><title>a</title></head><body><p>a<table><tr><td>b</td></tr></table></body>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
			{
				name: '`<html>` without a DOCTYPE: a table is in a paragraph',
				fileName: 'a.html',
				sourceCode:
					'<html><head><title>a</title></head><body><p>a<table><tr><td>b</td></tr></table></body></html>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [
					'1:46 error permitted-contents The "table" element is not allowed in the "p" element in this context',
				],
			},
			{
				name: '`<html>` with a DOCTYPE: a table ends a paragraph',
				fileName: 'a.html',
				sourceCode:
					'<!doctype html><html><head><title>a</title></head><body><p>a<table><tr><td>b</td></tr></table></body></html>',
				config: {
					rules: {
						'permitted-contents': true,
					},
				},
				expected: [],
			},
		]);
	});
});
