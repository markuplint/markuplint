import type { CreateTestOptions } from '@markuplint/ml-core';

import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument, dummySchemas } from '@markuplint/ml-core';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { ContentCategories } from './content-categories.js';

/** The element that is asked about is the one with the `id`. */
function find(source: string, options?: CreateTestOptions) {
	const document = createTestDocument(source, options);
	const element = document.querySelector('#it');
	if (!element) {
		throw new Error(`No element has the id: ${source}`);
	}
	return { element, categories: new ContentCategories(document) };
}

function roleOf(source: string, options?: CreateTestOptions) {
	const { element, categories } = find(source, options);
	return categories.roleOf(element);
}

describe('roleOf', () => {
	test.each([
		['<p><span id="it"></span></p>'],
		['<p><abbr id="it"></abbr></p>'],
		['<p><b id="it"></b></p>'],
		['<p><small id="it"></small></p>'],
		['<p><time id="it"></time></p>'],
	])('%s is a phrasing element, which the text goes on through', source => {
		expect(roleOf(source)).toBe('inline');
	});

	test.each([
		['<div id="it"></div>'],
		['<p id="it"></p>'],
		['<h2 id="it"></h2>'],
		['<hr id="it">'],
		['<ul><li id="it"></li></ul>'],
		['<table><tr><td id="it"></td></tr></table>'],
		['<details><summary id="it"></summary></details>'],
	])('%s is not a phrasing element, so a paragraph ends before it', source => {
		expect(roleOf(source)).toBe('block');
	});

	test.each([
		['a link', '<p><a id="it" href="/"></a></p>'],
		['an emphasis', '<p><em id="it"></em></p>'],
		['a strong importance', '<p><strong id="it"></strong></p>'],
		['a text that is no longer there', '<p><del id="it"></del></p>'],
		['a text that is no longer right', '<p><s id="it"></s></p>'],
		['a code', '<p><code id="it"></code></p>'],
		['a ruby annotation', '<p><ruby id="it"></ruby></p>'],
		['a gauge', '<p><meter id="it"></meter></p>'],
		['the progress of a task', '<p><progress id="it"></progress></p>'],
		['a list of options, which is not shown', '<p><datalist id="it"></datalist></p>'],
		['a line break', '<p><br id="it"></p>'],
		['an image', '<p><img id="it"></p>'],
		['a fallback', '<p><object id="it" data="a"></object></p>'],
		['a control', '<p><button id="it"></button></p>'],
		['a label', '<p><label id="it"></label></p>'],
		['a hidden control', '<p><input id="it" type="hidden"></p>'],
		['a script', '<p><script id="it"></script></p>'],
		['an element whose content is that of its parent', '<p><ins id="it"></ins></p>'],
		['an obsolete element', '<p><font id="it"></font></p>'],
		['a custom element', '<p><x-y id="it"></x-y></p>'],
		['a name that is not HTML', '<p><unknown id="it"></unknown></p>'],
		['an element of SVG', '<svg><text id="it"></text></svg>'],
		['an element of SVG with a name that HTML has', '<svg><a id="it"></a></svg>'],
	])('%s is opaque', (_, source) => {
		expect(roleOf(source)).toBe('opaque');
	});

	test.each([
		['<link id="it" rel="stylesheet" href="a.css">', 'opaque'],
		['<link id="it" rel="icon" href="a.png">', 'block'],
		['<meta id="it" itemprop="a" content="b">', 'opaque'],
		['<meta id="it" name="a" content="b">', 'block'],
	])('%s: the attributes tell whether it is a phrasing element', (source, role) => {
		expect(roleOf(`<div>${source}</div>`)).toBe(role);
	});

	test('an element that the configuration of the parser says the author has made is opaque', () => {
		const options = { config: { parserOptions: { authoredElementName: ['b'] } } };
		expect(roleOf('<p><b id="it"></b></p>', options)).toBe('opaque');
	});

	test.each([
		['nothing', [], 'opaque'],
		['a phrasing element', [{ selector: 'Text', as: 'span' }], 'inline'],
		['an element that is not', [{ selector: 'Text', as: 'p' }], 'block'],
		['an image', [{ selector: 'Text', as: 'img' }], 'opaque'],
		['another component', [{ selector: 'Text', as: 'Other' }], 'opaque'],
	])('a component that a pretender says is %s', (_, pretenders, role) => {
		expect(roleOf('<Text id="it"></Text>', { parser: jsxParser, pretenders })).toBe(role);
	});
});

describe('an extension of the specification', () => {
	const [html] = dummySchemas();
	const phrasing = (name: string) =>
		schemaToSpec([
			html,
			{
				def: { '#contentModels': { '#phrasing': [name] } },
				specs: [{ name, contentModel: { contents: [{ oneOrMore: ':model(phrasing)' }] } }],
			},
		]);

	test('what it changes of an element of HTML is what counts', () => {
		const source = '<div id="it"></div>';
		const specs = phrasing('div');
		expect(roleOf(source)).toBe('block');
		expect(roleOf(source, { specs })).toBe('inline');
		const { element, categories } = find(source, { specs });
		expect(categories.takesFlowContent(element)).toBe(false);
	});

	test('an element that HTML does not have stays opaque', () => {
		expect(roleOf('<x-y id="it"></x-y>', { specs: phrasing('x-y') })).toBe('opaque');
	});
});

describe('takesFlowContent', () => {
	test.each([
		['<div id="it"></div>', true],
		['<ul><li id="it"></li></ul>', true],
		// With an exception: `:model(flow):not(…)`
		['<dl><dt id="it"></dt></dl>', true],
		// What a `div` takes depends on what it is in
		['<dl><div id="it"></div></dl>', false],
		['<figure id="it"></figure>', true],
		['<p id="it"></p>', false],
		['<h2 id="it"></h2>', false],
		['<ul id="it"></ul>', false],
		['<hr id="it">', false],
		['<template id="it"></template>', false],
		['<x-y id="it"></x-y>', false],
	])('%s: %s', (source, expected) => {
		const { element, categories } = find(source);
		expect(categories.takesFlowContent(element)).toBe(expected);
	});
});
