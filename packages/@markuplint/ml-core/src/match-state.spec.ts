import type { MLElement } from './ml-dom/node/element.js';
import type { Pretender } from '@markuplint/ml-config';

import { describe, test, expect } from 'vitest';

import { createTestDocument } from './test/index.js';

async function elementOf(code: string, selector: string, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(code, { parser: await import('@markuplint/jsx-parser'), pretenders });
	const el = document.querySelector(selector);
	if (!el) {
		throw new TypeError(`No element ${selector}`);
	}
	return el as MLElement<any, any>;
}

describe('a selector that the markup does not decide', () => {
	test('a value that is known only when it is rendered is read as not matched by `matches`, as matched by `mayMatch`', async () => {
		const el = await elementOf('<script type={t} async />', 'script');
		expect(el.matchState('[type="module"]')).toBe('unknown');
		expect(el.matches('[type="module"]')).toBe(false);
		expect(el.mayMatch('[type="module"]')).toBe(true);
	});

	test('what is decided is the same for the three', async () => {
		const el = await elementOf('<script type="text/javascript" async />', 'script');
		expect(el.matchState('[type="module"]')).toBe('unmatched');
		expect(el.matches('[type="module"]')).toBe(false);
		expect(el.mayMatch('[type="module"]')).toBe(false);
		expect(el.matchState('[async]')).toBe('matched');
		expect(el.matches('[async]')).toBe(true);
		expect(el.mayMatch('[async]')).toBe(true);
	});

	test('the negation of it is not decided either', async () => {
		const el = await elementOf('<script type={t} />', 'script');
		expect(el.matchState(':not([type="module"])')).toBe('unknown');
		expect(el.matches(':not([type="module"])')).toBe(false);
		expect(el.mayMatch(':not([type="module"])')).toBe(true);
	});

	test('a spread attribute may set an attribute that is not written', async () => {
		const el = await elementOf('<script {...props} />', 'script');
		expect(el.matchState('[async]')).toBe('unknown');
		expect(el.matchState(':not([async])')).toBe('unknown');
		expect(el.matches(':not([async])')).toBe(false);
	});

	test('a spread attribute before an attribute does not override it', async () => {
		const el = await elementOf('<script {...props} async />', 'script');
		expect(el.matchState('[async]')).toBe('matched');
	});

	test('the selector of a pretender that is not decided leaves the element a component that no pretender resolved', async () => {
		const el = await elementOf('<Button type={t} />', 'Button', [
			{ selector: 'Button[type="submit"]', as: 'button' },
		]);
		expect(el.localName).toBe('Button');
		expect(el.isUnresolvedComponent()).toBe(true);
		const resolved = await elementOf('<Button type="submit" />', 'button', [
			{ selector: 'Button[type="submit"]', as: 'button' },
		]);
		expect(resolved.localName).toBe('button');
	});
});

describe('`:role()` on an element whose role the markup does not decide', () => {
	test.each([
		['a role that is known only when it is rendered', '<div role={r} />', 'unknown'],
		['a spread attribute that may set the role', '<div {...props} />', 'unknown'],
		['an implicit role that a dynamic type decides', '<input type={t} />', 'unknown'],
		['another role that is written', '<div role="link" />', 'unmatched'],
		['an implicit role that is decided', '<input type="checkbox" />', 'unmatched'],
	])('%s: :role(button)', async (_, code, expected) => {
		const el = await elementOf(code, 'div, input');
		expect(el.matchState(':role(button)')).toBe(expected);
	});

	test('the role that the element has when the type is a text one is not decided to match either', async () => {
		const el = await elementOf('<input type={t} />', 'input');
		expect(el.matchState(':role(textbox)')).toBe('unknown');
		expect(el.matchState(':not(:role(textbox))')).toBe('unknown');
	});

	test('a role that is written decides it, whatever the type is', async () => {
		const el = await elementOf('<input type={t} role="searchbox" />', 'input');
		expect(el.matchState(':role(searchbox)')).toBe('matched');
		expect(el.matchState(':role(textbox)')).toBe('unmatched');
	});

	test('a role that is not output is not a role that is not decided', async () => {
		const el = await elementOf('<div role={null} />', 'div');
		expect(el.matchState(':role(button)')).toBe('unmatched');
	});

	test('the role that is decided is matched', async () => {
		expect((await elementOf('<div role="button" />', 'div')).matchState(':role(button)')).toBe('matched');
		expect((await elementOf('<input type="checkbox" />', 'input')).matchState(':role(checkbox)')).toBe('matched');
	});
});

describe('`:model()` on an element whose type the markup does not decide', () => {
	test('the category that depends on the type is not decided', async () => {
		const el = await elementOf('<input type={t} />', 'input');
		expect(el.matchState(':model(interactive)')).not.toBe('unmatched');
		expect((await elementOf('<input type="hidden" />', 'input')).matchState(':model(interactive)')).toBe(
			'unmatched',
		);
	});
});

describe('the entries of `pretenders` are read in order', () => {
	const entries: readonly Pretender[] = [
		{ selector: 'Button[type="submit"]', as: 'button' },
		{ selector: 'Button', as: 'a' },
	];

	test('an entry that is not decided stops the search: the entries after it are not applied', async () => {
		const el = await elementOf('<Button type={t} />', 'Button', entries);
		expect(el.localName).toBe('Button');
	});

	test('an entry that matches before the one that is not decided is applied', async () => {
		const el = await elementOf('<Button type="submit" />', 'button', entries);
		expect(el.localName).toBe('button');
	});

	test('an entry that does not match is passed over, and a later one that matches is applied', async () => {
		const el = await elementOf('<Button type="reset" />', 'a', entries);
		expect(el.localName).toBe('a');
	});

	test('an entry that is not decided after the ones that do not match is not applied', async () => {
		const el = await elementOf('<Link type={t} />', 'Link', [
			{ selector: 'Anchor', as: 'a' },
			{ selector: 'Link[type="x"]', as: 'a' },
		]);
		expect(el.localName).toBe('Link');
	});
});

describe('the `as` attribute of a Vue built-in that passes its attributes through', () => {
	test('is what makes the element, and not an attribute of it', async () => {
		const document = createTestDocument('<template><Transition as="div" name="fade"></Transition></template>', {
			parser: await import('@markuplint/vue-parser'),
		});
		const el = document.querySelector('div') as MLElement<any, any>;
		expect([...el.attributes].map(attr => attr.name)).toStrictEqual(['name']);
		expect(el.matches('div[as]')).toBe(false);
		expect(el.matches('div[name="fade"]')).toBe(true);
	});

	test.each([
		['KeepAlive', 'div'],
		['TransitionGroup', 'ul'],
	])('<%s as="%s"> is the same', async (component, tag) => {
		const document = createTestDocument(
			`<template><${component} as="${tag}" name="fade"></${component}></template>`,
			{
				parser: await import('@markuplint/vue-parser'),
			},
		);
		const el = document.querySelector(tag) as MLElement<any, any>;
		expect([...el.attributes].map(attr => attr.name)).toStrictEqual(['name']);
		expect(el.matches(`${tag}[as]`)).toBe(false);
	});
});
