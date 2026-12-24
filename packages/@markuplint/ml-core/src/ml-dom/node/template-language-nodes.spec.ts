import type { MLBlock } from './block.js';
import type { MLElement } from './element.js';

import * as ejsParser from '@markuplint/ejs-parser';
import * as htmlParser from '@markuplint/html-parser';
import * as jsxParser from '@markuplint/jsx-parser';
import * as nunjucksParser from '@markuplint/nunjucks-parser';
import * as pugParser from '@markuplint/pug-parser';
import * as svelteParser from '@markuplint/svelte-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

describe('MLElement#partialName', () => {
	test.each([
		['<h<%= n %>>x</h<%= n %>>', 'h', 'authored'],
		['<H<%= n %>>x</H<%= n %>>', 'h', 'authored'],
		['<<%= t %>>x</<%= t %>>', '', 'authored'],
		['<div <%= a %>>x</div>', undefined, 'html'],
	])('%s', (code, partialName, elementType) => {
		const doc = createTestDocument(code, { parser: ejsParser });
		const element = doc.nodeList[0] as MLElement<any, any>;
		expect(element.partialName).toBe(partialName);
		expect(element.elementType).toBe(elementType);
	});

	test.each([
		[svelteParser, '<svelte:element this={t}>x</svelte:element>', '', 'authored'],
		[svelteParser, '<svelte:component this={C}>x</svelte:component>', undefined, 'authored'],
		[pugParser, '#{t} x', '', 'authored'],
		[pugParser, '+a x', undefined, 'authored'],
	])('of a language that has a syntax for it, %#: %s', (parser, code, partialName, elementType) => {
		const element = createTestDocument(code, { parser }).nodeList[0] as MLElement<any, any>;
		expect(element.partialName).toBe(partialName);
		expect(element.elementType).toBe(elementType);
		expect(element.isUnresolvedComponent()).toBe(true);
	});
});

describe('MLBlock#rendersNothing', () => {
	test.each([
		[ejsParser, '<p><%# c %></p>', '<%# c %>', true],
		[ejsParser, '<p><%= a %></p>', '<%= a %>', false],
		[ejsParser, '<p><% a %></p>', '<% a %>', false],
		[nunjucksParser, '<p>{# c #}</p>', '{# c #}', true],
		[nunjucksParser, '<p>{{ a }}</p>', '{{ a }}', false],
		[jsxParser, '<p>{/* a */ /* b */}</p>', '{/* a */ /* b */}', true],
		[jsxParser, '<p>{// a\n}</p>', '{// a\n}', true],
		[jsxParser, '<p>{/* a */ b}</p>', '{/* a */ b}', false],
		[jsxParser, '<p>{/* a */ b /* c */}</p>', '{/* a */ b /* c */}', false],
		[jsxParser, '<p>{"/* a */"}</p>', '{"/* a */"}', false],
		[jsxParser, '<p>{}</p>', '{}', true],
		[jsxParser, '<p>{" "}</p>', '{" "}', false],
		[svelteParser, '<p>{#key a}{/key}</p>', '{/key}', true],
	])('%#: %s', (parser, code, raw, expected) => {
		const doc = createTestDocument(code, { parser });
		expect((doc.nodeList.find(node => node.raw === raw) as MLBlock<any, any>).rendersNothing).toBe(expected);
	});

	test('many comments before the code', () => {
		const code = `{${'/* a */\n'.repeat(1000)}b}`;
		const doc = createTestDocument(`<p>${code}</p>`, { parser: jsxParser });
		expect((doc.nodeList.find(node => node.raw === code) as MLBlock<any, any>).rendersNothing).toBe(false);
	});

	test('the front matter', () => {
		const doc = createTestDocument('---\na: b\n---\n<p></p>', {
			parser: htmlParser,
			config: { parserOptions: { ignoreFrontMatter: true } },
		});
		const block = doc.nodeList[0] as MLBlock<any, any>;
		expect(block.raw).toBe('---\na: b\n---\n');
		expect(block.rendersNothing).toBe(true);
	});
});

describe('MLBlock#isUnread', () => {
	test.each([
		// What is written in it, or nothing
		[svelteParser, '<p>{#key a}b{/key}</p>', '{#key a}', false],
		[svelteParser, '<p>{#key a}b{/key}</p>', '{/key}', false],
		[svelteParser, '<p>{#if a}b{/if}</p>', '{#if a}', false],
		[svelteParser, '<p>{#each a as b}b{/each}</p>', '{#each a as b}', false],
		[pugParser, 'p\n  case a\n    when 1\n      b', 'case a', false],
		[pugParser, 'p\n  if a\n    b', 'if a', false],
		[jsxParser, '<p>{/* a */}</p>', '{/* a */}', false],
		[ejsParser, '<p><%# a %></p>', '<%# a %>', false],
		// What the code decides
		[svelteParser, '<p>{a}</p>', '{a}', true],
		[svelteParser, '<p>{@render a()}</p>', '{@render a()}', true],
		[svelteParser, '<p>{#snippet a()}b{/snippet}</p>', '{#snippet a()}', true],
		[pugParser, 'p\n  block a\n    b', 'block a', true],
		// It is an element, which has none
		[pugParser, 'p\n  +a\n    b', '+a', undefined],
		[jsxParser, '<p>{a && <b />}</p>', '{a && <b />}', true],
		[ejsParser, '<p><% if (a) { %>b<% } %></p>', '<% if (a) { %>', false],
		// The statement has no end
		[ejsParser, '<p><% if (a) { %>b</p>', '<% if (a) { %>', true],
		[ejsParser, '<p><% for (const a of b) { %>c<% } %></p>', '<% for (const a of b) { %>', false],
		[ejsParser, '<p><% if (a) { %>b<% } else { %>c<% } %></p>', '<% } else { %>', false],
		// It stands for what is after the statement, which is in the second `b`
		[ejsParser, '<p><% if (a) { %><b id="a"><% } else { %><b><% } %>c</b></p>', '<% } else { %>', true],
		[ejsParser, '<p><% if (a) { %><b id="a"><% } else { %><b><% } %>c</b></p>', '<% } %>', false],
	])('%#: %j', (parser, code, raw, expected) => {
		const doc = createTestDocument(code, { parser });
		const block = doc.nodeList.find(node => node.raw === raw) as MLBlock<any, any>;
		expect(block.isUnread).toBe(expected);
	});
});
