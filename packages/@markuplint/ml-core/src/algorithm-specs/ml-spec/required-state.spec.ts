import type { ARIARoleOwnedProperties } from '@markuplint/ml-spec';

import specs from '@markuplint/html-spec';
import { describe, expect, test } from 'vitest';

import { elementOf } from '../element-of.js';

import { getARIARequiredStates } from '@markuplint/ml-spec';

function _(html: string) {
	// A `col` is parsed only in a table
	const [code, selector] = html.startsWith('<col') ? [`<table><colgroup>${html}</colgroup></table>`, 'col'] : [html];
	return elementOf(code, selector);
}

async function jsx(html: string) {
	return elementOf(html, undefined, { parser: (await import('@markuplint/jsx-parser')).parser });
}

const OPTIONAL: ARIARoleOwnedProperties = { name: 'aria-valuetext' };
const REQUIRED: ARIARoleOwnedProperties = { name: 'aria-valuemax', required: true };
const WHEN_FOCUSABLE: ARIARoleOwnedProperties = {
	name: 'aria-valuenow',
	required: true,
	requiredCondition: 'focusable',
};
const CHECKED: ARIARoleOwnedProperties = { name: 'aria-checked', required: true };

describe('getARIARequiredStates', () => {
	test.each([
		// Not required
		['<div></div>', OPTIONAL, false, { required: false, satisfiedByElement: false }],
		['<div></div>', OPTIONAL, true, { required: false, satisfiedByElement: false }],
		// Required without a condition
		['<div></div>', REQUIRED, false, { required: true, satisfiedByElement: false }],
		// Required only when the element may be focusable
		['<div></div>', WHEN_FOCUSABLE, false, { required: false, satisfiedByElement: false }],
		['<div tabindex="0"></div>', WHEN_FOCUSABLE, false, { required: true, satisfiedByElement: false }],
		// An implicit role is satisfied by the element
		['<div tabindex="0"></div>', WHEN_FOCUSABLE, true, { required: true, satisfiedByElement: true }],
		['<div></div>', WHEN_FOCUSABLE, true, { required: false, satisfiedByElement: false }],
		// A native attribute in its place (`properties.without[].alt` of `input[type=checkbox]`)
		['<input type="checkbox" checked>', CHECKED, false, { required: true, satisfiedByElement: true }],
		['<input type="checkbox">', CHECKED, false, { required: true, satisfiedByElement: false }],
		// An element whose ARIA spec allows no property (`properties: false`) has no attribute in its place
		['<col tabindex="0">', WHEN_FOCUSABLE, false, { required: true, satisfiedByElement: false }],
	] as const)('%s %j (implicit: %s)', (html, ownedProp, isImplicit, expected) => {
		const states = getARIARequiredStates(
			specs,
			_(html),
			{ name: 'role', ownedProperties: [ownedProp], isImplicit },
			'1.3',
		);
		expect(states.get(ownedProp.name)).toStrictEqual(expected);
	});

	test('resolves every owned property', () => {
		const states = getARIARequiredStates(
			specs,
			_('<div tabindex="0"></div>'),
			{ name: 'role', ownedProperties: [OPTIONAL, REQUIRED, WHEN_FOCUSABLE] },
			'1.3',
		);
		expect([...states]).toStrictEqual([
			['aria-valuetext', { required: false, satisfiedByElement: false }],
			['aria-valuemax', { required: true, satisfiedByElement: false }],
			['aria-valuenow', { required: true, satisfiedByElement: false }],
		]);
	});

	test('an attribute that an undecided condition may give stands for the property', async () => {
		// The value of `command` is known only at run time, so `[command=...]` is undecided
		const el = await jsx('<button role="combobox" commandfor="m" command={cmd}></button>');
		const states = getARIARequiredStates(
			specs,
			el,
			{ name: 'combobox', ownedProperties: [{ name: 'aria-expanded', required: true }] },
			'1.3',
		);
		expect(states.get('aria-expanded')).toStrictEqual({ required: true, satisfiedByElement: true });
	});

	test('each undecided condition gives its alternative on its own: a later one does not hide it', async () => {
		// The value of `type` is known only at run time, so `[type=...]` is undecided
		const el = await jsx('<input role="switch" checked type={t} />');
		const states = getARIARequiredStates(
			specs,
			el,
			{ name: 'switch', ownedProperties: [{ name: 'aria-checked', required: true }] },
			'1.3',
		);
		expect(states.get('aria-checked')).toStrictEqual({ required: true, satisfiedByElement: true });
	});
});
