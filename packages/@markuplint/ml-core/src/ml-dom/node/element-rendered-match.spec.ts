import type { MLElement } from './element.js';
import type { Pretender } from '@markuplint/ml-config';

import { ARIA_RECOMMENDED_VERSION, getComputedRole } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/**
 * A component that has a pretender is matched as what it is rendered as, and as it is written when the selector names an
 * element. A condition of a specification and the role are about the rendered one alone.
 */
function create(code: string, as: Pretender['as'], selector = 'x-a'): MLElement<any, any> {
	const doc = createTestDocument(code, { pretenders: [{ selector, as }] });
	const el = doc.querySelector(selector);
	expect(el).not.toBeNull();
	return el!;
}

describe('renderedMatchState', () => {
	test('a prop that is not passed on is no attribute of the rendered element', () => {
		const el = create('<x-a tabindex="0"></x-a>', 'div');
		expect(el.matches('[tabindex]')).toBe(true);
		expect(el.matches('x-a')).toBe(true);
		expect(el.renderedMatchState('[tabindex]')).toBe('unmatched');
		expect(el.renderedMatchState('x-a')).toBe('unmatched');
		expect(el.renderedMatchState('div')).toBe('matched');
	});

	test('an element that has no pretender is matched as it is', () => {
		const el = create('<x-a></x-a><b tabindex="0"></b>', 'div').nextElementSibling!;
		expect(el.renderedMatchState('b[tabindex]')).toBe('matched');
		expect(el.renderedMatchState('i')).toBe('unmatched');
	});

	test('an empty selector matches no element, as with the other methods', () => {
		const el = create('<x-a></x-a>', 'div');
		expect(el.matches('')).toBe(false);
		expect(el.matchState('')).toBe('unmatched');
		expect(el.renderedMatchState('')).toBe('unmatched');
		expect(el.renderedMatchState('', { isTopUnknown: true })).toBe('unmatched');
	});

	test.each([
		['<li>a</li>', 'li', 'unknown'],
		['<template><li>a</li></template>', 'li', 'unknown'],
		['<div><template shadowrootmode="open"><li>a</li></template></div>', 'li', 'unmatched'],
		['<!doctype html><html><head></head><body><li>a</li></body></html>', 'li', 'unmatched'],
		['<ul><li>a</li></ul>', 'li', 'unmatched'],
		['<ol><li>a</li></ol>', 'li', 'matched'],
	])('%s: what is above a piece of a page is not known when it is asked for', (code, name, expected) => {
		const doc = createTestDocument(code);
		const el = doc.nodeList.find(node => node.is(node.ELEMENT_NODE) && node.localName === name) as MLElement<
			any,
			any
		>;
		expect(el.renderedMatchState('ol > li', { isTopUnknown: true })).toBe(expected);
		expect(el.renderedMatchState('ol > li')).toBe(expected === 'unknown' ? 'unmatched' : expected);
	});
});

describe('the role', () => {
	test('is the one of the rendered element, by an attribute that the pretender gives it', () => {
		const el = create('<x-a></x-a>', { element: 'a', attrs: [{ name: 'href', value: 'b' }] });
		expect(getComputedRole(el.ownerMLDocument.specs, el, ARIA_RECOMMENDED_VERSION).role?.name).toBe('link');
		expect(el.matches(':role(link)')).toBe(true);
		expect(el.matches(':role(generic)')).toBe(false);
	});

	test.each([':role(link)', 'x-a:role(link)', 'x-a:role(link|1.2)'])(
		'%s does not match a component by a `role` that it does not pass on',
		selector => {
			const el = create('<x-a role="link"></x-a>', 'button');
			expect(el.matches(selector)).toBe(false);
		},
	);

	test.each([':role(button)', 'x-a:role(button)', 'button:role(button)', '[role]:role(button)'])(
		'%s matches it by the role of the rendered element',
		selector => {
			const el = create('<x-a role="link"></x-a>', 'button');
			expect(el.matches(selector)).toBe(true);
			// Whether the role was computed before does not change the answer
			expect(getComputedRole(el.ownerMLDocument.specs, el, ARIA_RECOMMENDED_VERSION).role?.name).toBe('button');
			expect(el.matches(selector)).toBe(true);
		},
	);

	test('the name is the one of the rendered element too', () => {
		const el = create('<x-a aria-label="a"></x-a>', 'button');
		expect(el.matches('x-a:aria(has no name)')).toBe(true);
		expect(el.matches('x-a:aria(has name)')).toBe(false);
	});
});

describe('readAsWritten and readAsRendered', () => {
	test('the pretender is hidden while the element is read as it is written, and put back', () => {
		const el = create('<x-a tabindex="0"></x-a>', 'div');
		const context = el.pretenderContext;
		expect(el.localName).toBe('div');
		expect(
			el.readAsWritten(() => [el.localName, el.readAsRendered(() => el.localName), el.localName]),
		).toStrictEqual(['x-a', 'div', 'x-a']);
		expect(el.pretenderContext).toBe(context);
	});

	test('it is put back when the read throws', () => {
		const el = create('<x-a></x-a>', 'div');
		const context = el.pretenderContext;
		expect(() =>
			el.readAsWritten(() =>
				el.readAsRendered(() => {
					throw new Error('a');
				}),
			),
		).toThrow('a');
		expect(el.pretenderContext).toBe(context);
		expect(() => el.matches('::')).toThrow();
		expect(el.pretenderContext).toBe(context);
		// Nothing is left hidden
		expect(el.readAsRendered(() => el.localName)).toBe('div');
	});

	test('a read as it is rendered puts back every element that is read as it is written', () => {
		const outer = create('<x-a><x-b></x-b></x-a>', 'div', 'x-a, x-b');
		const inner = outer.firstElementChild!;
		expect(
			outer.readAsWritten(() =>
				inner.readAsWritten(() => [
					outer.localName,
					inner.localName,
					...inner.readAsRendered(() => [outer.localName, inner.localName]),
				]),
			),
		).toStrictEqual(['x-a', 'x-b', 'div', 'div']);
	});
});
