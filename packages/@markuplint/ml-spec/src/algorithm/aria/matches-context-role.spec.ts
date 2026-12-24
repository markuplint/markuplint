import specs from '@markuplint/html-spec';
import { createSelector } from '@markuplint/selector';
import { createJSDOMElement, markAttrAsDynamic, markElementAsComponent } from '@markuplint/test-tools';
import { describe, test, expect } from 'vitest';

import { matchesContextRole, mayMatchContextRole } from './matches-context-role.js';

function _(html: string, selector?: string) {
	return createJSDOMElement(html, selector, function (selector) {
		// JSDOM supports no level 4 selectors yet.
		return createSelector(selector, specs).match(this) !== false;
	});
}

describe('1.2', () => {
	const version = '1.2';

	test('rowgroup', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['rowgroup'], el, specs, version)).toBe(true);
	});

	test('rowgroup owned by table', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['table > rowgroup'], el, specs, version)).toBe(true);
	});

	test('no rowgroup', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['group'], el, specs, version)).toBe(false);
	});

	test('rowgroup owned by no table', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['grid > rowgroup'], el, specs, version)).toBe(false);
	});

	test('presentation parent IS transparent in 1.2', () => {
		const el = _('<ul><div role="presentation"><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});

	test('none parent IS transparent in 1.2', () => {
		const el = _('<ul><div role="none"><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});
});

describe('1.3', () => {
	const version = '1.3';

	test('rowgroup', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['rowgroup'], el, specs, version)).toBe(true);
	});

	test('rowgroup owned by table', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['table > rowgroup'], el, specs, version)).toBe(true);
	});

	test('no rowgroup', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['group'], el, specs, version)).toBe(false);
	});

	test('rowgroup owned by no table', () => {
		const el = _('<table><tbody><tr><td></td></tr></tbody></table>', 'tr');
		expect(matchesContextRole(['grid > rowgroup'], el, specs, version)).toBe(false);
	});

	test('generic role parent is transparent in 1.3', () => {
		// <div> has implicit role "generic" — should be skipped in 1.3
		const el = _('<ul><div><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});

	test('generic role parent is NOT transparent in 1.2', () => {
		const el = _('<ul><div><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, '1.2')).toBe(false);
	});

	test('nested generic parents are transparent in 1.3', () => {
		const el = _('<ul><div><div><li></li></div></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});

	test('non-generic role parent is NOT transparent in 1.3', () => {
		const el = _('<div role="list"><div role="group"><div role="listitem"></div></div></div>', '[role=listitem]');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(false);
	});

	test('generic parent with explicit role context in 1.3', () => {
		const el = _('<div role="listbox"><div><div role="option">Item</div></div></div>', '[role=option]');
		expect(matchesContextRole(['listbox'], el, specs, version)).toBe(true);
	});

	test('presentation parent is transparent in 1.3', () => {
		const el = _('<ul><div role="presentation"><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});

	test('none parent is transparent in 1.3', () => {
		const el = _('<ul><div role="none"><li></li></div></ul>', 'li');
		expect(matchesContextRole(['list'], el, specs, version)).toBe(true);
	});
});

describe('slot', () => {
	test('a slot between the element and its parent is passed through', () => {
		const el = _('<div role="list"><slot><div role="listitem"></div></slot></div>', '[role="listitem"]');
		expect(matchesContextRole(['list'], el, specs, '1.3')).toBe(true);
	});

	test('a slot is passed through in the middle of a chain', () => {
		const nested = _('<div role="list"><div role="group"><slot><li></li></slot></div></div>', 'li');
		expect(matchesContextRole(['list > group'], nested, specs, '1.3')).toBe(true);
	});

	test('a slot does not satisfy a required parent role', () => {
		const el = _('<div><slot><div role="listitem"></div></slot></div>', '[role="listitem"]');
		expect(matchesContextRole(['list'], el, specs, '1.3')).toBe(false);
	});
});

describe('mayMatchContextRole', () => {
	const unknown = (el: Element) => markElementAsComponent(el, 'unknown');
	const dynamicRole = (el: Element) => markAttrAsDynamic(el, 'role');

	test.each([
		['the required parent is there', '<div role="list"><li></li></div>', ['list'], true],
		['another parent is there', '<div role="group"><li></li></div>', ['list'], false],
		['nothing is above the element', '<li></li>', ['list'], false],
	])('%s', (_name, html, conditions, expected) => {
		expect(mayMatchContextRole(_(html, 'li'), conditions, specs, '1.3')).toBe(expected);
	});

	test.each([
		['the role may be the required one', '<span role="x"><li></li></span>', ['list'], true],
		[
			'the role may let what is above through',
			'<div role="list"><span role="x"><li></li></span></div>',
			['list'],
			true,
		],
		[
			'the one above the required role',
			'<span role="x"><div role="group"><li></li></div></span>',
			['menu > group'],
			true,
		],
		['one role for one entry of the chain', '<span role="x"><li></li></span>', ['menu > group'], false],
		['a known role between', '<span role="x"><div role="group"><li></li></div></span>', ['list'], false],
	])('an ancestor whose role is written as code: %s', (_name, html, conditions, expected) => {
		const el = _(html, 'li');
		dynamicRole(el.closest('span')!);
		expect(mayMatchContextRole(el, conditions, specs, '1.3')).toBe(expected);
	});

	test.each([
		['any chain may be in it', '<span><li></li></span>', ['menu > group'], true],
		['a role that is written on it is its prop', '<span role="group"><li></li></span>', ['list'], true],
		['what is above it does not decide', '<div role="group"><span><li></li></span></div>', ['list'], true],
		['a known role between', '<span><div role="group"><li></li></div></span>', ['list'], false],
		['the rest of a chain', '<span><div role="group"><li></li></div></span>', ['menu > group'], true],
	])('a component whose output is not known: %s', (_name, html, conditions, expected) => {
		const el = _(html, 'li');
		unknown(el.closest('span')!);
		expect(mayMatchContextRole(el, conditions, specs, '1.3')).toBe(expected);
	});

	test('a component that renders what it is given is passed through', () => {
		const matchIn = (role: string) => {
			const el = _(`<div role="${role}"><span><li></li></span></div>`, 'li');
			markElementAsComponent(el.closest('span')!, 'pass-through');
			return mayMatchContextRole(el, ['list'], specs, '1.3');
		};
		expect([matchIn('list'), matchIn('group')]).toStrictEqual([true, false]);
	});
});
