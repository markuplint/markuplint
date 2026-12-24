import specs from '@markuplint/html-spec';
import { getComputedRole, getComputedRoleForName } from '@markuplint/ml-spec';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { createSelector } from './create-selector.js';

/**
 * An element of a host in which a component stands for an element: it has what `written` has, except while `asRendered`
 * runs, when it has what `rendered` has (`SelectorElement#asRendered`).
 */
function component(written: string, rendered: string): Element {
	const [asWritten, asRendered] = [createJSDOMElement(written), createJSDOMElement(rendered)];
	let shown = asWritten;
	const own: Record<PropertyKey, unknown> = {
		asRendered: (read: () => unknown) => {
			const before = shown;
			shown = asRendered;
			try {
				return read();
			} finally {
				shown = before;
			}
		},
		getAccessibleName: () => shown.textContent,
	};
	return new Proxy(asWritten, {
		has: (_, name) => name in own || name in shown,
		get(_, name) {
			const value: unknown = own[name] ?? Reflect.get(shown, name, shown);
			return typeof value === 'function' ? value.bind(shown) : value;
		},
	});
}

const button = () => component('<my-button></my-button>', '<button type="button">n</button>');

describe('a pseudo-class that asks what the element is, asks it of the element that is rendered', () => {
	test.each<readonly [string, () => Element, boolean]>([
		['my-button:role(button)', button, true],
		['my-button:role(link)', button, false],
		['my-button:not(:role(button))', button, false],
		['my-button:is(:role(link), :role(button))', button, true],
		['my-button:aria(has name)', button, true],
		['my-button:aria(has no name)', button, false],
		['my-button:model(interactive)', button, true],
		['my-button:model(heading)', button, false],
		['my-title:heading', () => component('<my-title></my-title>', '<h2>n</h2>'), true],
		['my-title:heading(1)', () => component('<my-title></my-title>', '<h2>n</h2>'), false],
		['my-list:display-size(> 1)', () => component('<my-list></my-list>', '<select size="2"></select>'), true],
		['my-list:display-size(> 2)', () => component('<my-list></my-list>', '<select size="2"></select>'), false],
	])('%s', (selector, create, expected) => {
		expect(createSelector(selector, specs).match(create()) !== false).toBe(expected);
	});

	test('its name and its attributes are those that are written', () => {
		expect(createSelector('button:role(button)', specs).match(button())).toBe(false);
		expect(createSelector('my-button[type]:role(button)', specs).match(button())).toBe(false);
	});
});

test('a condition on the name of an element is not decided while a name is computed', () => {
	const results = new Set<boolean | 'unknown'>();
	const section = createJSDOMElement('<section aria-label="n"></section>', 'section', function (selector) {
		const result = createSelector(selector, specs).matchWithUnknown(this);
		const isUnknown = result !== false && 'unknown' in result;
		if (selector === ':aria(has name)') {
			results.add(isUnknown ? 'unknown' : result !== false);
		}
		return result !== false && !isUnknown;
	});
	const ask = (getRole: typeof getComputedRole) => {
		results.clear();
		return [getRole(specs, section, '1.3').role?.name, ...results];
	};
	expect(ask(getComputedRoleForName)).toStrictEqual([undefined, 'unknown']);
	expect(ask(getComputedRole)).toStrictEqual(['region', true]);
});
