import type { MLElement } from './element.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { schemaToSpec } from '@markuplint/ml-spec';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import svelteSpecs from '@markuplint/svelte-spec';
import { describe, expect, test } from 'vitest';

import { createRule } from '../../ml-rule/create-test-rule.js';
import { createTestDocument, createTestElement } from '../../test/index.js';

function attrOf(source: string, name: string) {
	return createTestElement(source, { parser: svelteParser }).getAttributeNode(name)!;
}

describe('MLAttr#knownTexts', () => {
	test.each([
		['<p title="a {b} c"></p>', ['a ', ' c']],
		['<p title="{a}{b}"></p>', ['', '', '']],
		['<p title=a{b}></p>', ['a', '']],
		// Its character references are decoded, and what looks like one across an expression is none
		['<p title="a&amp;{"&amp;"}&lt;"></p>', ['a&', '<']],
		['<p title="&am{b}p;"></p>', ['&am', 'p;']],
		// The value looks like a string of JavaScript
		[`<p title="'{a}'"></p>`, ["'", "'"]],
		['<p title="`{a}`"></p>', ['`', '`']],
	])('%s', (source, expected) => {
		const attr = attrOf(source, 'title');
		expect(attr.knownTexts).toStrictEqual(expected);
		expect(attr.isDynamicValue).toBe(true);
		expect(attr.dynamicValue).toBe(true);
		expect(attr.isExpressionValue).toBeUndefined();
		expect(attr.literal).toBeNull();
	});

	test.each(['<p title="a"></p>', '<p title={a}></p>', '<p title="{a}"></p>', '<p title></p>'])(
		'%s has no known texts',
		source => {
			expect(attrOf(source, 'title').knownTexts).toBeUndefined();
		},
	);
});

describe('MLAttr#isAlwaysOutput', () => {
	const isAlwaysOutput = async (language: string, code: string) => {
		const { parser } = await import(`@markuplint/${language}-parser`);
		return createTestDocument(code, { parser }).querySelector('p')?.getAttributeNode('hidden')?.isAlwaysOutput;
	};

	test.each([
		['html', '<p hidden></p>', true],
		['nunjucks', '<p hidden="{{ a }}"></p>', true],
		['nunjucks', '<p hidden={{ a }}></p>', true],
		['ejs', '<p hidden="<%= a %>"></p>', true],
		['svelte', '<p hidden="a{b}"></p>', true],
		['svelte', '<p hidden="{a}{b}"></p>', false],
		['svelte', '<p hidden="{a}"></p>', false],
		['svelte', '<p {hidden}></p>', false],
		['jsx', '<p hidden={a} />', false],
		['jsx', '<p hidden={`a-${b}`} />', true],
		['jsx', '<p hidden={`${a}-b`} />', true],
		['jsx', '<p hidden={`${a}`} />', false],
		['jsx', '<p hidden={"a" + b} />', true],
		['jsx', '<p hidden={"a" + b && c} />', false],
		['jsx', '<p hidden={a + "b"} />', false],
		['astro', '<p hidden={a}></p>', false],
		['tagged-template-literal', 'html`<p hidden=${a}></p>`', false],
	])('%s: %s', async (language, code, expected) => {
		expect(await isAlwaysOutput(language, code)).toBe(expected);
	});
});

test('a directive has no known texts: its value is a part of the attribute', () => {
	const specs = schemaToSpec([htmlSpec as unknown as MLMLSpec, svelteSpecs]);
	const el = createTestElement('<p style:width="{a}px"></p>', { parser: svelteParser, specs });
	const [attr] = el.attributes;
	expect([attr?.name, attr?.isDynamicValue, attr?.knownTexts]).toStrictEqual(['style', true, undefined]);
	expect(el.matches('[style$="px"]')).toBe(false);
	expect(el.matches(':not([style$=";"])')).toBe(false);
	expect(el.matches('[style]')).toBe(true);
});

test('the name of an attribute with an expression in its value is set by code', () => {
	const svg = createTestElement('<svg VIEWBOX="0 0 {a} 1" ROLE="img"></svg>', { parser: svelteParser });
	expect([svg.matches('[VIEWBOX]'), svg.matches('[viewBox]'), svg.matches('[role]')]).toStrictEqual([
		true,
		false,
		true,
	]);
});

test('the tokens of a list are those that no expression is a part of', async () => {
	const tokensOf = async (source: string) => {
		const document = createTestDocument(source, { parser: svelteParser });
		let tokens: (readonly [string, number])[] | undefined;
		await createRule({
			name: 'test-rule',
			defaultValue: true,
			verify({ document }) {
				tokens = document
					.querySelector('a')
					?.getAttributeNode('rel')
					?.tokenList?.allTokens()
					.map(({ value, startCol }) => [value, startCol] as const);
			},
		}).verify(document, { locale: 'en' }, false);
		return tokens;
	};
	expect(await tokensOf('<a rel="a {b} c-{d} e"></a>')).toStrictEqual([
		['a', 9],
		['e', 21],
	]);
	// What is in an expression does not stand for a token after it
	expect(await tokensOf('<a rel="{x ? \'a\' : b} b ? :"></a>')).toStrictEqual([
		['b', 23],
		['?', 25],
		[':', 27],
	]);
	expect(await tokensOf('<a rel={a}></a>')).toBeUndefined();
});

describe('whether the attributes of an element tell what it is', () => {
	test.each([
		['id="a-{b}"', false],
		['href="/{b}"', false],
		['data-a="{b}c"', false],
		['title="a-{b}"', true],
		['role="a-{b}"', true],
		['aria-label="a-{b}"', true],
		['id={b}', false],
	])('%s', (attr, expected) => {
		expect(createTestElement(`<p ${attr}></p>`, { parser: svelteParser }).hasMutableAttributes()).toBe(expected);
	});
});

describe('the labels of a control', () => {
	const labelsOf = (source: string) =>
		createTestDocument(source, { parser: svelteParser })
			.querySelector('input')!
			.getLabels()
			.map(({ isKnown }) => isKnown);

	test.each([
		['<label for="x">a</label><input id="a-{b}">', []],
		['<label for="a-1">a</label><input id="a-{b}">', [false]],
		['<label for="a-{b}">a</label><input id="a-{b}">', [false]],
		['<label for="c-{b}">a</label><input id="a-{b}">', []],
		['<label for={b}>a</label><input id="a-{b}">', []],
		['<label for="x">a<input id="a-{b}"></label>', []],
		['<label for="a-1">a<input id="a-{b}"></label>', [false]],
		['<label for="a-{b}">a<input id="a-1"></label>', [false]],
		['<label for="a-{b}">a<input id="x"></label>', []],
		['<label for="a-{b}">a<input></label>', []],
		['<label for={b}>a<input></label>', [false]],
		['<label for={b}>a<input id="a-{b}"></label>', [false]],
		['<label for="a-{b}">a<input id={b}></label>', [false]],
		['<label>a<input id="a-{b}"></label>', [true]],
	])('%s', (source, expected) => {
		expect(labelsOf(source)).toStrictEqual(expected);
	});
});

describe('a selector', () => {
	const el = createTestElement('<p id="a-{b}" class="c {d}" data-e="f/{g}"></p>', { parser: svelteParser });

	test.each([
		['.c', true],
		['p.c[id]', true],
		['[data-e^="f/"]', true],
		[':not([data-e^="g"])', true],
		[':not(#b)', true],
		['.d', false],
		[':not(.d)', false],
		['#a-1', false],
		[':not(#a-1)', false],
	])('%s: %s', (selector, expected) => {
		expect(el.matches(selector)).toBe(expected);
	});
});

describe('the attribute of a pretender that takes its value from the component', () => {
	const pretenders: readonly Pretender[] = [
		{ selector: 'X', as: { element: 'a', attrs: [{ name: 'href', value: { fromAttr: 'to' } }] } },
	];
	const rendered = (source: string, parser: MLParser = svelteParser): MLElement<any, any> => {
		const context = createTestDocument(source, { parser, pretenders }).querySelector('X')?.pretenderContext;
		if (context?.type !== 'pretender') {
			throw new TypeError('Not a pretender');
		}
		return context.as;
	};

	test('it has the texts that the component is given', () => {
		const el = rendered('<X to="/a&amp;b/{c}/{d.e}" />');
		const attr = el.getAttributeNode('href')!;
		expect(attr.knownTexts).toStrictEqual(['/a&b/', '/', '']);
		expect(attr.isDynamicValue).toBe(true);
		expect(attr.value).toBe('/a&b/{c}/{d.e}');
		expect(el.matches('[href^="/a&b/"]')).toBe(true);
		expect(el.matches('[href="/a"]')).toBe(false);
	});

	test('it has no known texts when the component is given an expression', () => {
		const attr = rendered('<X to={c} />', jsxParser).getAttributeNode('href')!;
		expect(attr.knownTexts).toBeUndefined();
		expect(attr.isDynamicValue).toBe(true);
	});
});
