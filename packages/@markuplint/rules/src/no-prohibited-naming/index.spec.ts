import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-prohibited-naming-001] non-naming-prohibited element with aria-label is allowed', async () => {
	expect((await mlRuleTest(rule, '<div aria-label="x">y</div>')).violations).toStrictEqual([]);
});

// Naming prohibition on elements without role
test('[no-prohibited-naming-002] aria-label on cite is prohibited', async () => {
	const { violations } = await mlRuleTest(rule, '<cite aria-label="x">y</cite>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "aria-label" ARIA property is prohibited on the "cite" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[no-prohibited-naming-003] aria-labelledby on abbr is prohibited', async () => {
	const { violations } = await mlRuleTest(rule, '<abbr aria-labelledby="x">y</abbr>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "aria-labelledby" ARIA property is prohibited on the "abbr" element',
			raw: 'aria-labelledby="x"',
		},
	]);
});

test('[no-prohibited-naming-004] aria-braillelabel on figcaption is prohibited', async () => {
	const { violations } = await mlRuleTest(rule, '<figcaption aria-braillelabel="x">y</figcaption>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "aria-braillelabel" ARIA property is prohibited on the "figcaption" element',
			raw: 'aria-braillelabel="x"',
		},
	]);
});

test('[no-prohibited-naming-005] aria-label on cite with explicit role is allowed', async () => {
	// When an explicit role that supports naming is set, prohibition does not apply
	expect((await mlRuleTest(rule, '<cite role="button" aria-label="x">y</cite>')).violations).toStrictEqual([]);
});

test('[no-prohibited-naming-006] aria-hidden on cite is allowed (not a naming attribute)', async () => {
	// aria-hidden is not a naming attribute; naming prohibition does not affect it
	expect((await mlRuleTest(rule, '<cite aria-hidden="true">y</cite>')).violations).toStrictEqual([]);
});

// All 9 elements with implicitRole=false + namingProhibited=true should be
// detected consistently. Confirms the spec-data assumption holds across elements.
test('[no-prohibited-naming-007] all namingProhibited elements detect aria-label', async () => {
	for (const el of ['abbr', 'cite', 'figcaption', 'kbd', 'label', 'legend', 'mark', 'rt', 'var']) {
		const { violations } = await mlRuleTest(rule, `<${el} aria-label="x">y</${el}>`);
		expect(violations, `element: ${el}`).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: el.length + 3,
				message: `The "aria-label" ARIA property is prohibited on the "${el}" element`,
				raw: 'aria-label="x"',
			},
		]);
	}
});

test('[no-prohibited-naming-008] label with aria-label is prohibited (no role)', async () => {
	// <label> has labelable-element semantics but no implicit ARIA role;
	// naming prohibition applies the same way as other 8 elements
	const { violations } = await mlRuleTest(rule, '<label aria-label="x">text</label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "aria-label" ARIA property is prohibited on the "label" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[no-prohibited-naming-009] cite with invalid role attribute still prohibited', async () => {
	// Invalid role → computed role falls back to null (cite has no implicit role)
	// → naming prohibition still applies
	const { violations } = await mlRuleTest(rule, '<cite role="invalid-role" aria-label="x">y</cite>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "aria-label" ARIA property is prohibited on the "cite" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[no-prohibited-naming-010] cite with empty role attribute still prohibited', async () => {
	// Empty role value → treated as no role → naming prohibition still applies
	const { violations } = await mlRuleTest(rule, '<cite role="" aria-label="x">y</cite>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "aria-label" ARIA property is prohibited on the "cite" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[no-prohibited-naming-011] autonomous custom element with aria-label is prohibited', async () => {
	// Mirrors html-aria/misc/aria-label-autonomous-custom-element-novalid.html
	// Per ARIA in HTML §4.4 / §6.4, autonomous custom elements have no implicit role.
	// Naming attrs (aria-label / aria-labelledby / aria-braillelabel) are prohibited
	// unless the author assigns an explicit role that supports naming. nu-validator
	// fires on this; markuplint now mirrors that policy.
	const { violations } = await mlRuleTest(rule, '<my-widget aria-label="x">y</my-widget>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "aria-label" ARIA property is prohibited on the "my-widget" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[no-prohibited-naming-012] autonomous custom element with role + aria-label is allowed', async () => {
	// Mirrors html-aria/misc/aria-label-autonomous-custom-element-novalid.html (positive case)
	// Setting an explicit role that supports naming lifts the prohibition.
	const { violations } = await mlRuleTest(rule, '<my-widget role="button" aria-label="x">y</my-widget>');
	expect(violations).toStrictEqual([]);
});

test('[no-prohibited-naming-013] autonomous custom element with non-naming aria attr is allowed', async () => {
	// aria-hidden is not a naming attribute; the prohibition does not apply.
	expect((await mlRuleTest(rule, '<my-widget aria-hidden="true">y</my-widget>')).violations).toStrictEqual([]);
});

test('[no-prohibited-naming-014] custom element role="presentation" + aria-label currently allowed', async () => {
	// `getComputedRole` cannot validate `role=` on unknown elements, so the
	// branch reads the raw attribute and treats any non-empty value as "an
	// explicit role is set". This is permissive — `role="presentation"` /
	// `role="none"` do not actually support naming, but the rule does not
	// reject the combination today. Pin the permissive behaviour explicitly
	// so a future tightening (e.g. validating against namingProhibited roles)
	// surfaces with a clear test failure.
	const { violations } = await mlRuleTest(rule, '<my-widget role="presentation" aria-label="x">y</my-widget>');
	expect(violations).toStrictEqual([]);
});

test('[no-prohibited-naming-015] customised-built-in (`<button is="x-y">`) is unaffected', async () => {
	// `is=` makes the element a customised built-in; the spec.<el>.jsonc path
	// drives the check (here: `<button>` supports aria-label). The
	// autonomous-custom-element branch must skip this case.
	expect((await mlRuleTest(rule, '<button is="x-y" aria-label="x">y</button>')).violations).toStrictEqual([]);
});

test('[no-prohibited-naming-016] custom element + non-naming aria does NOT double-fire with aria-prop-requires-role', async () => {
	// Boundary check: no-prohibited-naming handles autonomous custom elements
	// only for naming attrs. Non-naming aria-* on a custom element without role
	// goes to neither rule (aria-prop-requires-role early-returns when no
	// spec.<el>.jsonc entry exists). Pin this so a future expansion of either
	// rule's web-component coverage surfaces the responsibility split.
	const { mlTest } = await import('markuplint');
	const r = await mlTest('<my-widget aria-controls="x">y</my-widget>', {
		rules: {
			'no-prohibited-naming': true,
			'aria-prop-requires-role': true,
		},
	});
	expect(r.violations).toStrictEqual([]);
});

test('[no-prohibited-naming-017] an upper-case aria-label on cite is prohibited like the lower-case one', async () => {
	const { violations } = await mlRuleTest(rule, '<cite ARIA-LABEL="x">y</cite>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "ARIA-LABEL" ARIA property is prohibited on the "cite" element',
			raw: 'ARIA-LABEL="x"',
		},
	]);
});

test('[no-prohibited-naming-018] an upper-case aria-hidden on cite is allowed (not a naming attribute)', async () => {
	expect((await mlRuleTest(rule, '<cite ARIA-HIDDEN="true">y</cite>')).violations).toStrictEqual([]);
});

test('[no-prohibited-naming-019] JSX: an upper-case aria-label on an HTML element is prohibited', async () => {
	const { violations } = await mlRuleTest(rule, '<cite ARIA-LABEL="x">y</cite>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "ARIA-LABEL" ARIA property is prohibited on the "cite" element',
			raw: 'ARIA-LABEL="x"',
		},
	]);
});

test('[no-prohibited-naming-020] JSX: an upper-case aria-label on an autonomous custom element is checked as the lower-case one', async () => {
	const { violations } = await mlRuleTest(rule, '<my-widget ARIA-LABEL="x">y</my-widget>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "ARIA-LABEL" ARIA property is prohibited on the "my-widget" element',
			raw: 'ARIA-LABEL="x"',
		},
	]);
});

test('[no-prohibited-naming-021] JSX: an element whose role is not known until it is rendered may have a role that can be named', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const source = [
		'<>',
		'<abbr role={props.role} aria-label="x">a</abbr>',
		'<abbr {...props} aria-label="x">b</abbr>',
		// `foo` is no role, so the element has none unless the spread after it brings one
		'<abbr role="foo" {...props} aria-label="x">c</abbr>',
		'</>',
	].join('\n');
	expect((await mlRuleTest(rule, source, { parser })).violations).toStrictEqual([]);

	// Controls: an element that has no role is judged, also where the spread is before the `role` attribute
	const message = 'The "aria-label" ARIA property is prohibited on the "abbr" element';
	expect((await mlRuleTest(rule, '<abbr aria-label="x">a</abbr>', { parser })).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 7, message, raw: 'aria-label="x"' },
	]);
	expect(
		(await mlRuleTest(rule, '<abbr {...props} role="foo" aria-label="x">a</abbr>', { parser })).violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 29, message, raw: 'aria-label="x"' }]);
});

test('[no-prohibited-naming-023] the role of an autonomous custom element is a set of tokens split on ASCII white space: U+00A0 is a character of one', async () => {
	// A value of U+00A0 is a token, as `foo` is, so an explicit role is set
	expect((await mlRuleTest(rule, '<my-widget role="\u00A0" aria-label="x">y</my-widget>')).violations).toStrictEqual(
		[],
	);

	// Control: a value of ASCII white space has no token, so the element has no role
	expect((await mlRuleTest(rule, '<my-widget role=" \t" aria-label="x">y</my-widget>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message: 'The "aria-label" ARIA property is prohibited on the "my-widget" element',
			raw: 'aria-label="x"',
		},
	]);
});

test.each([
	{ name: 'HTML', code: '<svg aria-label="x"></svg>', options: {} },
	{ name: 'JSX', code: '<svg aria-label="x" />', options: { parser: { '.*': '@markuplint/jsx-parser' } } },
])(
	'[no-prohibited-naming-024] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('naming-prohibited-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'error',
				line: 1,
				col: 6,
				message: 'The "aria-label" ARIA property is prohibited on the "svg" element',
				raw: 'aria-label="x"',
			},
		];

		// The bundled spec data gives the rule nothing to report on this element
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);

		// The spec of its own, passed after that run, is the one in effect, each time it is passed
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);

		// A run without `specs` after them is back to the bundled spec
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);
	},
);

// > role=group
// @see https://www.w3.org/TR/html-aria/#el-hgroup
test.each(['<hgroup aria-label="x"><h1>t</h1></hgroup>', '<address aria-label="x">t</address>'])(
	'[no-prohibited-naming-025] an element that maps to the group role takes a name: %s',
	async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	},
);

// > Naming Prohibited
// @see https://www.w3.org/TR/html-aria/#el-rp
test('[no-prohibited-naming-026] rp does not take a name', async () => {
	const { violations } = await mlRuleTest(rule, '<ruby>a<rp aria-label="x">(</rp><rt>b</rt><rp>)</rp></ruby>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "aria-label" ARIA property is prohibited on the "rp" element',
			raw: 'aria-label="x"',
		},
	]);
});
