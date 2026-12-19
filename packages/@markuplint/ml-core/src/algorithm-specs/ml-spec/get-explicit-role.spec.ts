import specs from '@markuplint/html-spec';
import { describe, test, expect } from 'vitest';

import { asWholeDocument, elementOf } from '../element-of.js';

import { getExplicitRole } from '@markuplint/ml-spec';

async function region(html: string) {
	return asWholeDocument(
		elementOf(`<div id="container">${html}</div>`, '[role=region]', {
			parser: (await import('@markuplint/jsx-parser')).parser,
		}),
	);
}

describe('a landmark role that requires a name', () => {
	test('[get-explicit-role-landmark-001] is not exposed when aria-labelledby refers to no element', async () => {
		const el = await region('<h2 id="h"></h2><div role="region" aria-labelledby="t"></div>');
		expect(getExplicitRole(specs, el, '1.2')).toStrictEqual({ el, role: null, errorType: 'INVALID_LANDMARK' });
	});

	test('[get-explicit-role-landmark-002] is exposed when the value of aria-labelledby is not known', async () => {
		const el = await region('<div role="region" aria-labelledby={t}></div>');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('region');
	});

	test('[get-explicit-role-landmark-003] is exposed when the tree has an element whose id is not known', async () => {
		const el = await region('<h2 id={x}></h2><div role="region" aria-labelledby="t"></div>');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('region');
	});

	test('[get-explicit-role-landmark-004] is not exposed when the element whose id is not known is in another tree', async () => {
		const el = await region('<template><h2 id={x}></h2></template><div role="region" aria-labelledby="t"></div>');
		expect(getExplicitRole(specs, el, '1.2').errorType).toBe('INVALID_LANDMARK');
	});

	test('[get-explicit-role-landmark-005] is exposed when aria-labelledby refers to an element that is known', async () => {
		const el = await region('<h2 id="t"></h2><div role="region" aria-labelledby="t"></div>');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('region');
	});

	test('[get-explicit-role-landmark-006] is not exposed by an empty aria-labelledby next to an element whose id is not known', async () => {
		const el = await region('<h2 id={x}></h2><div role="region" aria-labelledby=""></div>');
		expect(getExplicitRole(specs, el, '1.2').errorType).toBe('INVALID_LANDMARK');
	});

	test('[get-explicit-role-landmark-007] is not exposed by a white-space-only aria-labelledby next to an element whose id is not known', async () => {
		const el = await region('<h2 id={x}></h2><div role="region" aria-labelledby="  "></div>');
		expect(getExplicitRole(specs, el, '1.2').errorType).toBe('INVALID_LANDMARK');
	});

	test('[get-explicit-role-landmark-008] is exposed by an aria-labelledby whose one token holds U+00A0', async () => {
		const el = await region('<h2 id="a\u00A0b">T</h2><div role="region" aria-labelledby="a\u00A0b"></div>');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('region');
	});
});

describe('the tokens of the role attribute', () => {
	const nbsp = String.fromCodePoint(160);
	const kelvin = String.fromCodePoint(8490);

	test('[get-explicit-role-tokens-001] are split on ASCII white space', () => {
		const el = elementOf('<div><div role=" foo\tbutton"></div></div>', '[role]');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('button');
	});

	test('[get-explicit-role-tokens-002] fold only the ASCII letters: U+212A KELVIN SIGN is not a K', () => {
		const el = elementOf(`<div><div role="lin${kelvin}"></div></div>`, '[role]');
		expect(getExplicitRole(specs, el, '1.2').role).toBeNull();
	});

	test('[get-explicit-role-tokens-003] are matched ASCII case-insensitively', () => {
		const el = elementOf('<div><div role="LINK"></div></div>', '[role]');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('link');
	});

	test('[get-explicit-role-tokens-004] none is a role attribute that names no role', () => {
		const el = elementOf('<div><div role=" "></div></div>', '[role]');
		expect(getExplicitRole(specs, el, '1.2').errorType).toBe('ROLE_NO_EXISTS');
	});

	test('[get-explicit-role-tokens-005] are not split on U+00A0', () => {
		const el = elementOf(`<div><div role="button${nbsp}link"></div></div>`, '[role]');
		expect(getExplicitRole(specs, el, '1.2').role).toBeNull();
	});
});

describe('a role that is not permitted on a hidden input', () => {
	test.each(['hidden', 'HIDDEN'])('is not exposed, as the input is never rendered: type=%j', type => {
		const el = elementOf(`<div><input type="${type}" role="button"></div>`, 'input');
		expect(getExplicitRole(specs, el, '1.2').role).toBeNull();
	});

	test.each([' hidden', 'hidden\u00A0'])('is exposed on an input whose type is not the keyword: type=%j', type => {
		const el = elementOf(`<div><input type="${type}" role="button"></div>`, 'input');
		expect(getExplicitRole(specs, el, '1.2').role?.name).toBe('button');
	});
});
