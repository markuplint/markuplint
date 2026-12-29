import type { Config } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { getTreeParentElement, schemaToSpec } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';
import { getNodesInPlace } from '../helper/child-nodes.js';
import { getPossiblePrecedingElements } from '../helper/preceding-elements.js';

type Language = 'alpine' | 'jsx';

/**
 * Makes a document whose `<teleport>` is a node that renders its content in another place: a `template` of Alpine.js, or
 * the block that a call of `createPortal` is in JSX (`MLASTPreprocessorSpecificBlock#rendersElsewhere`).
 */
async function load(language: Language, code: string, config?: Config) {
	const source = code
		.replaceAll('<teleport>', language === 'alpine' ? '<template x-teleport="body">' : '{createPortal(<>')
		.replaceAll('</teleport>', language === 'alpine' ? '</template>' : '</>, document.body)}');
	if (language === 'alpine') {
		return createTestDocument(source, {
			parser: (await import('@markuplint/alpine-parser')).parser,
			specs: schemaToSpec([htmlSpec as unknown as MLMLSpec, (await import('@markuplint/alpine-spec')).default]),
			config,
		});
	}
	return createTestDocument(source, { parser: (await import('@markuplint/jsx-parser')).parser, config });
}

const elementOf = (document: Awaited<ReturnType<typeof load>>, selector: string) => {
	const el = document.querySelector(selector);
	expect(el).not.toBeNull();
	return el!;
};

describe.each<Language>(['alpine', 'jsx'])('what a framework renders in another place (%s)', language => {
	const code =
		'<section>a<teleport><div id="a"><p id="b">b</p></div><i id="c"></i></teleport><b id="d"></b></section>';

	test('is in the tree of the document', async () => {
		const document = await load(language, code);
		expect(elementOf(document, '#b').getRootNode()).toBe(document);
		expect(document.getElementById('b')).toBe(elementOf(document, 'p'));
		expect([...document.querySelectorAll('[id]')].map(el => el.id)).toStrictEqual(['a', 'b', 'c', 'd']);
		expect(document.elementsInTreeOrder().filter(el => el.id !== '').length).toBe(4);
	});

	test('has no parent that is known at the top of it', async () => {
		const document = await load(language, code);
		const top = elementOf(document, '#a');
		const inner = elementOf(document, '#b');
		expect(top.treeParentElement).toBeNull();
		expect(getTreeParentElement(top)).toBeNull();
		expect(top.closest('section')).toBeNull();
		expect(inner.treeParentElement).toBe(top);
		expect(inner.matches('section p')).toBe(false);
		expect(inner.matches('div > p')).toBe(true);
		// The syntactical one is the `template`, as for the content of any `template`
		expect(top.parentElement?.nodeName).toBe(language === 'alpine' ? 'TEMPLATE' : '#JSX-FRAGMENT');
	});

	test('tells that what is above it is not known, at any depth', async () => {
		const document = await load(language, code);
		const names = [...document.querySelectorAll('*')].filter(el => el.isRenderedElsewhere).map(el => el.localName);
		expect(names).toStrictEqual(['div', 'p', 'i']);
	});

	test('leaves a selector about the ancestors open in a whole page, too', async () => {
		const document = await load(language, `<html><head></head><body>${code}</body></html>`);
		const stateOf = (name: string, selector: string) =>
			elementOf(document, name).renderedMatchState(selector, { isTopUnknown: true });
		expect(stateOf('#a', 'main > div')).toBe('unknown');
		expect(stateOf('#b', 'main p')).toBe('unknown');
		expect(stateOf('#b', 'main > p')).toBe('unmatched');
		// It is not at the top of the document either
		expect(document.querySelectorAll(':scope > div').length).toBe(0);
	});

	test('is not in the elements around it', async () => {
		const document = await load(language, code);
		const section = elementOf(document, 'section');
		const inner = elementOf(document, '#b');
		expect(section.contains(inner)).toBe(false);
		expect([...section.querySelectorAll('[id]')].map(el => el.id)).toStrictEqual(['d']);
		expect(section.matches(':has(p)')).toBe(false);
		expect(section.matches(':has(b)')).toBe(true);
		expect((section.treeChildren ?? []).map(el => el.localName)).toStrictEqual(
			language === 'alpine' ? ['template', 'b'] : ['b'],
		);
		expect(section.deepQuerySelectorAll('[id]').map(el => el.id)).toStrictEqual(['a', 'b', 'c', 'd']);
	});

	test('is no part of an accessible name', async () => {
		const document = await load(language, '<button><teleport><i>b</i></teleport>c</button>');
		expect(elementOf(document, 'button').getAccessibleName('1.2')).toBe('c');
	});

	test('does not make what it is written in mutable', async () => {
		const attr = language === 'alpine' ? 'x-text' : 'title';
		const document = await load(language, `<button><teleport><i ${attr}={a}></i></teleport></button>`);
		expect(elementOf(document, 'button').hasMutableChildren(true)).toBe(false);
	});

	test('has siblings among what is written beside it there', async () => {
		const document = await load(language, code);
		const top = elementOf(document, '#a');
		const last = elementOf(document, '#c');
		expect(top.treeSiblings).toStrictEqual([top, last]);
		expect(last.previousElementSibling).toBe(top);
		expect(top.nextSibling).toBe(last);
		expect(last.nextSibling).toBeNull();
		expect(last.matches('div + i')).toBe(true);
		expect(top.matches(':first-child')).toBe(true);
	});

	test('is neither before nor after what is written around it', async () => {
		const document = await load(language, '<div><h1></h1><teleport><h3></h3><h4></h4></teleport><h2></h2></div>');
		const before = (selector: string) =>
			getPossiblePrecedingElements(elementOf(document, selector), 'h1, h2, h3, h4').map(el => el.localName);
		expect(before('h3')).toStrictEqual([]);
		expect(before('h4')).toStrictEqual(['h3']);
		expect(before('h2')).toStrictEqual(['h1']);
		const after = (selector: string) =>
			elementOf(document, selector)
				.findSubsequentNodes('*')
				.map(node => node.nodeName)
				.filter(name => name !== 'TEMPLATE');
		expect(after('h1')).toStrictEqual(['H2']);
		expect(after('h3')).toStrictEqual(['H4']);
	});

	test('is in the tree of the document when it is nested', async () => {
		const document = await load(language, '<teleport><div><teleport><p id="a"></p></teleport></div></teleport>');
		const p = elementOf(document, '#a');
		expect(p.getRootNode()).toBe(document);
		expect(p.treeParentElement).toBeNull();
		expect(elementOf(document, 'div').contains(p)).toBe(false);
	});

	test('is in the content of a `template` that nothing renders, when it is written there', async () => {
		const document = await load(language, '<template><teleport><p id="a"></p></teleport></template>');
		const [template] = document.deepQuerySelectorAll('template');
		expect(document.getElementById('a')).toBeNull();
		expect(template!.content!.getElementById('a')!.getRootNode()).toBe(template!.content);
	});

	test('takes the setting of a rule that an element around it hands on, as the content of a `template` does', async () => {
		const document = await load(language, code, {
			rules: { a: true },
			childNodeRules: [{ selector: 'section', inheritance: true, rules: { a: false } }],
		});
		expect(elementOf(document, '#b').rules['a']).toBe(false);
	});

	test('has texts that do not take the setting of the element around it', async () => {
		const document = await load(language, '<section>a<teleport>b</teleport></section>', {
			rules: { a: true },
			nodeRules: [{ selector: 'section', rules: { a: false } }],
		});
		const settings = document.nodeList.filter(node => node.is(node.TEXT_NODE)).map(node => node.rules['a']);
		expect(settings).toStrictEqual([false, true]);
	});
});

describe('a `template` whose content is rendered in another place', () => {
	test.each([
		['<template x-teleport="body"><p id="a"></p></template>', true],
		['<template x-teleport.append="body"><p id="a"></p></template>', true],
		['<template x-teleport.prepend="body"><p id="a"></p></template>', true],
		// A copy of the content is rendered where the `template` is as well
		['<template x-teleport="body" x-if="a"><p id="a"></p></template>', false],
		['<template x-for="a in b" x-teleport="body"><p id="a"></p></template>', false],
		// The HTML parser consumes it before the framework runs
		['<div><template shadowrootmode="open" x-teleport="body"><p id="a"></p></template></div>', false],
		['<template x-ref="a"><p id="a"></p></template>', false],
		['<div x-teleport="body"><p id="a"></p></div>', false],
	])('%s: %s', async (code, expected) => {
		const document = await load('alpine', code);
		const [p] = document.deepQuerySelectorAll('p');
		expect(p!.isRenderedElsewhere).toBe(expected);
	});

	test('is a `template` element that has no content, as the nodes are in the document', async () => {
		const document = await load('alpine', '<div><teleport><p id="a"></p></teleport></div>');
		const template = elementOf(document, 'template');
		expect(template.isHTMLTemplateElement).toBe(true);
		expect(template.isRenderedAway).toBe(false);
		expect(template.rendersContentElsewhere).toBe(true);
		expect(template.content).toBeNull();
		expect(template.contains(document.getElementById('a'))).toBe(false);
		expect(template.treeParentElement).toBe(elementOf(document, 'div'));
	});
});

describe('MLBlock#rendersElsewhere', () => {
	const read = async (code: string) => {
		const document = await load('jsx', code);
		return document.nodeList.find(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersElsewhere);
	};

	test('is code that renders nothing where it is written', async () => {
		const block = await read('<ul>{createPortal(<li>a</li>, document.body)}</ul>');
		if (!block?.is(block.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			throw new Error('No block');
		}
		expect(block).toMatchObject({
			rendersNothing: true,
			isUnread: false,
			rendersUnknownElement: false,
			blockBehavior: null,
			isFragment: false,
			isTransparent: false,
			textContent: '',
		});
		expect(block.childNodes.length).toBe(0);
		expect(getNodesInPlace(block)).toStrictEqual([]);
		const nodes = [...block.getPureChildNodes()];
		expect(nodes.map(node => node.nodeName)).toStrictEqual(['LI']);
		expect(nodes[0]!.parentElement).toBeNull();
	});

	test('leaves the element empty that has nothing else', async () => {
		const document = await load('jsx', '<ul><teleport><li>a</li></teleport></ul>');
		const ul = elementOf(document, 'ul');
		expect(ul.isEmpty()).toBe(true);
		expect(ul.children.length).toBe(0);
		expect(ul.conditionalChildNodes().map(nodes => nodes.length)).toStrictEqual([0]);
	});
});
