import type { MLElement } from '../../ml-dom/node/element.js';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { matchSelector, Selector } from '@markuplint/selector';
import { describe, expect, test } from 'vitest';

import { elementOf } from '../element-of.js';

/**
 * A selector has three outcomes: it holds, it does not, or the markup does not decide it. The last is a condition on
 * the value of an attribute that is known only when it is rendered (`type={t}`), or on an attribute that code may set
 * (a spread attribute, `{...p}`).
 */
async function jsx(html: string, selector = 'x') {
	return elementOf(html, selector, { parser: (await import('@markuplint/jsx-parser')).parser });
}

/** Markup of Vue, read with `@markuplint/vue-spec`, which says that `:class` is bound by code and merged with `class`. */
async function vue(html: string, selector = 'x') {
	const vueSpec = (await import('@markuplint/vue-spec')).default as ExtendedSpec;
	return elementOf(`<template>${html}</template>`, selector, {
		parser: (await import('@markuplint/vue-parser')).parser,
		specs: schemaToSpec([htmlSpec as unknown as MLMLSpec, vueSpec]),
	});
}

type State = 'matched' | 'unmatched' | 'unknown';

function state(selector: string, el: MLElement<any, any>): State {
	const result = new Selector(selector).matchWithUnknown(el);
	if (result === false) {
		return 'unmatched';
	}
	return 'unknown' in result ? 'unknown' : 'matched';
}

const dynamicType = () => jsx('<x type={t}></x>');

describe('a condition on the value of an attribute that is known only when it is rendered', () => {
	test.each([
		'[type="module"]',
		"[type='module' i]",
		'[type~="module"]',
		'[type|="module"]',
		'[type^="mod"]',
		'[type$="ule"]',
		'[type*="odu"]',
	])('is not decided: %s', async selector => {
		expect(state(selector, await dynamicType())).toBe('unknown');
	});

	test('a condition on its presence holds: the attribute is there', async () => {
		expect(state('[type]', await dynamicType())).toBe('matched');
		expect(state(':not([type])', await dynamicType())).toBe('unmatched');
	});

	test('the code is not read as the value', async () => {
		const el = await jsx('<x type={module}></x>');
		expect(state('[type="module"]', el)).toBe('unknown');
	});

	test('a value that is known is compared as it is', async () => {
		const el = await jsx('<x type="module"></x>');
		expect(state('[type="module"]', el)).toBe('matched');
		expect(state('[type="text"]', el)).toBe('unmatched');
	});

	test('an attribute of another name is not what is asked', async () => {
		const el = await jsx('<x src="a.js" type="module"></x>');
		expect(state('[type="text"]', el)).toBe('unmatched');
	});
});

describe('the outcomes of the parts of a selector combine as the three-valued logic does', () => {
	test('`:not()` of what is not decided is not decided', async () => {
		expect(state(':not([type="module"])', await dynamicType())).toBe('unknown');
	});

	test('a compound selector fails when any part fails, whatever the others are', async () => {
		expect(state('[type="module"][src]', await dynamicType())).toBe('unmatched');
		expect(state('[type="module"]:not([type])', await dynamicType())).toBe('unmatched');
		expect(state('y[type="module"]', await dynamicType())).toBe('unmatched');
	});

	test('a compound selector whose other parts hold is not decided', async () => {
		const el = await jsx('<x type={t} src="a.js"></x>');
		expect(state('[src][type="module"]', el)).toBe('unknown');
	});

	test('a list holds when any item holds, and is not decided when none holds and one is not decided', async () => {
		expect(state('[type="module"], x', await dynamicType())).toBe('matched');
		expect(state('[type="module"], y', await dynamicType())).toBe('unknown');
		expect(state('[src="a"], y', await dynamicType())).toBe('unmatched');
	});

	test('`:is()` and `:where()` read the list the same way', async () => {
		expect(state(':is([type="module"], y)', await dynamicType())).toBe('unknown');
		expect(state(':where([type="module"], x)', await dynamicType())).toBe('matched');
		expect(state(':not(:is([type="module"], x))', await dynamicType())).toBe('unmatched');
	});

	test('a descendant combinator goes on past an ancestor that is not decided', async () => {
		const el = await jsx('<a type="module"><b type={t}><x></x></b></a>');
		expect(state('[type="module"] x', el)).toBe('matched');
		expect(state('b[type="module"] x', el)).toBe('unknown');
		expect(state('a[type="other"] x', el)).toBe('unmatched');
	});

	test('a child combinator reads its parent', async () => {
		const el = await jsx('<b type={t}><x></x></b>');
		expect(state('b[type="module"] > x', el)).toBe('unknown');
		expect(state('b[type="module"] > y', el)).toBe('unmatched');
	});

	test('a sibling combinator reads the siblings', async () => {
		const el = await jsx('<div><b type={t}></b><x></x></div>');
		expect(state('b[type="module"] + x', el)).toBe('unknown');
		expect(state('b[type="module"] ~ x', el)).toBe('unknown');
		expect(state('c[type="module"] ~ x', el)).toBe('unmatched');
	});

	test('an element that is not decided stays not decided when the combinator holds', async () => {
		const el = await jsx('<b><x type={t}></x></b>');
		expect(state('b > x[type="module"]', el)).toBe('unknown');
	});

	test('an element that is not decided fails when the combinator fails', async () => {
		const el = await jsx('<b><x type={t}></x></b>');
		expect(state('c > x[type="module"]', el)).toBe('unmatched');
	});

	test('`:has()` reads the elements it looks for as the list does', async () => {
		const parent = await jsx('<b><c type={t}></c></b>', 'b');
		expect(state(':has(c[type="module"])', parent)).toBe('unknown');
		expect(state(':has(c[type="module"], c)', parent)).toBe('matched');
		expect(state(':has(d[type="module"])', parent)).toBe('unmatched');
	});

	test('a list holds when one item holds, whatever the specificity of the ones that are not decided', async () => {
		const el = await jsx('<x type={t} src="a"></x>');
		expect(new Selector('[type="a"], [type="b"][src]').matchWithUnknown(el)).toStrictEqual({
			unknown: true,
			specificity: [0, 2, 0],
		});
	});

	test('an attribute that is absent or overridden is not what is asked', async () => {
		// The framework does not output `type={false}`
		const absent = await jsx('<x type={false}></x>');
		expect(state('[type="module"]', absent)).toBe('unmatched');
		// A props object keeps the last of two attributes of one name
		const overridden = await jsx('<x type={t} type="other"></x>');
		expect(state('[type="module"]', overridden)).toBe('unmatched');
	});

	test('a dynamic attribute followed by a written one that matches holds', async () => {
		const el = await jsx('<x type={t} type="module"></x>');
		expect(state('[type="module"]', el)).toBe('matched');
	});
});

describe('an attribute that code may set', () => {
	test('a condition on its presence is not decided when it is not written', async () => {
		const el = await jsx('<x {...p}></x>');
		expect(state('[src]', el)).toBe('unknown');
		expect(state(':not([src])', el)).toBe('unknown');
	});

	test('a condition on the value is not decided whether or not it is written', async () => {
		const written = await jsx('<x type="module" {...p}></x>');
		expect(state('[type="module"]', written)).toBe('unknown');
		expect(state('[type="text"]', written)).toBe('unknown');
		expect(state('[type="module"]', await jsx('<x {...p}></x>'))).toBe('unknown');
	});

	test('a condition on the presence of what is written holds', async () => {
		const el = await jsx('<x src="a.js" {...p}></x>');
		expect(state('[src]', el)).toBe('matched');
	});

	test('an attribute that code does not set is what the markup tells', async () => {
		// A spread may set every attribute that is not written after it, so the markup cannot make code set only
		// `type`: the element of a spread is told so
		const el = await jsx('<x {...p}></x>');
		Object.defineProperty(el, 'attributeMayBeSetByCode', { value: (name: string) => name === 'type' });
		expect(state('[src]', el)).toBe('unmatched');
		expect(state(':not([src])', el)).toBe('matched');
	});

	test('a host that has no such code reads what is written', async () => {
		expect(state('[src]', await jsx('<x></x>'))).toBe('unmatched');
		expect(state(':not([src])', await jsx('<x></x>'))).toBe('matched');
	});

	test('the id and the classes are attributes too', async () => {
		expect(state('#a', await jsx('<x id={a}></x>'))).toBe('unknown');
		expect(state('#a', await jsx('<x {...p}></x>'))).toBe('unknown');
		expect(state('#a', await jsx('<x id="a"></x>'))).toBe('matched');
		expect(state('#b', await jsx('<x id="a"></x>'))).toBe('unmatched');
		expect(state('.a', await jsx('<x class={a}></x>'))).toBe('unknown');
		// Vue merges `:class` with `class`: neither overrides the other
		expect(state('.a', await vue('<x class="a" :class="b"></x>'))).toBe('matched');
		expect(state('.c', await vue('<x class="a" :class="b"></x>'))).toBe('unknown');
		expect(state('.c', await jsx('<x class="a"></x>'))).toBe('unmatched');
		expect(state('.c', await jsx('<x {...p}></x>'))).toBe('unknown');
	});
});

describe('the result of a selector that is not decided', () => {
	test('`Selector#match` reads it as not matched', async () => {
		expect(new Selector('[type="module"]').match(await dynamicType())).toBe(false);
	});

	test('`matchSelector` tells it from a selector that does not hold', async () => {
		expect(matchSelector(await dynamicType(), '[type="module"]')).toStrictEqual({
			matched: false,
			unknown: true,
			specificity: [0, 1, 0],
		});
		expect(matchSelector(await dynamicType(), '[src]')).toStrictEqual({ matched: false });
	});
});

describe('a regex selector', () => {
	test('a value that is known only when it is rendered is not decided', async () => {
		expect(matchSelector(await dynamicType(), { attrName: 'type', attrValue: 'module' })).toStrictEqual({
			matched: false,
			unknown: true,
		});
		expect(matchSelector(await dynamicType(), { attrName: 'src', attrValue: 'a' })).toStrictEqual({
			matched: false,
		});
		expect(
			matchSelector(await dynamicType(), { nodeName: 'y', attrName: 'type', attrValue: 'module' }),
		).toStrictEqual({
			matched: false,
		});
	});
});
