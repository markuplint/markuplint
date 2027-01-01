import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-contradictory-aria-prop-001] no contradictory prop conflict', async () => {
	expect((await mlRuleTest(rule, '<div role="button" aria-pressed="true"></div>')).violations).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-002] redundant (same value) is not contradictory', async () => {
	expect((await mlRuleTest(rule, '<input type="checkbox" aria-checked="true" checked />')).violations).toStrictEqual(
		[],
	);
});

test('[no-contradictory-aria-prop-003] aria-checked contradicts native checked attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" checked aria-checked="false" />');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-checked" ARIA state contradicts the current "checked" attribute',
			raw: 'aria-checked="false"',
		},
	]);
});

test('[no-contradictory-aria-prop-004] an upper-case aria-* is reported like the lower-case one', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" checked ARIA-CHECKED="false" />');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "ARIA-CHECKED" ARIA state contradicts the current "checked" attribute',
			raw: 'ARIA-CHECKED="false"',
		},
	]);
});

test('[no-contradictory-aria-prop-005] JSX: an upper-case aria-* on an HTML element is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" checked ARIA-CHECKED="false" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "ARIA-CHECKED" ARIA state contradicts the current "checked" attribute',
			raw: 'ARIA-CHECKED="false"',
		},
	]);
});

test('[no-contradictory-aria-prop-006] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<input required aria-required="false">', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'ARIAプロパティ「aria-required」は現在の属性「required」と矛盾しています',
			raw: 'aria-required="false"',
		},
	]);
});

/**
 * ARIA in HTML §4.2 lets an author use `aria-required`, `aria-disabled` and `aria-readonly`
 * in place of their native attributes; only the value `"false"` beside the native attribute is
 * forbidden for them. `aria-checked` is the exception: the checkedness of the element can be in
 * opposition to it.
 *
 * @see https://www.w3.org/TR/html-aria/#docconformance-attr
 */
test.each([
	'<input type="text" aria-required="true">',
	'<input type="text" aria-readonly="true">',
	'<input type="text" aria-disabled="true">',
	'<button type="button" aria-disabled="true">Save</button>',
])(
	'[no-contradictory-aria-prop-008] aria-required/-readonly/-disabled="true" without the native attribute is allowed: %s',
	async markup => {
		expect((await mlRuleTest(rule, markup)).violations).toStrictEqual([]);
	},
);

test.each(['<textarea aria-readonly="true"></textarea>', '<select aria-required="true"></select>'])(
	'[no-contradictory-aria-prop-009] aria-readonly/-required="true" without the native attribute is allowed on textarea and select: %s',
	async markup => {
		expect((await mlRuleTest(rule, markup)).violations).toStrictEqual([]);
	},
);

test('[no-contradictory-aria-prop-010] JSX: aria-required={true} without required is allowed', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" aria-required={true} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-011] JSX: aria-required={false} beside required is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" required aria-required={false} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "aria-required" ARIA property contradicts the current "required" attribute',
			raw: 'aria-required={false}',
		},
	]);
});

test('[no-contradictory-aria-prop-012] aria-checked="true" without checked still contradicts the implicit checkedness', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" aria-checked="true" />');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "aria-checked" ARIA state contradicts the implicit "checked" attribute',
			raw: 'aria-checked="true"',
		},
	]);
});

test.each(['<input type="text" aria-required="false">', '<input type="checkbox" aria-checked="false">'])(
	'[no-contradictory-aria-prop-013] a "false" value without the native attribute is not reported: %s',
	async markup => {
		expect((await mlRuleTest(rule, markup)).violations).toStrictEqual([]);
	},
);

test('[no-contradictory-aria-prop-014] aria-hidden="true" without the hidden attribute is allowed', async () => {
	expect((await mlRuleTest(rule, '<div aria-hidden="true"></div>')).violations).toStrictEqual([]);
});

test.each([
	'<div role="textbox" aria-required="true"></div>',
	'<div role="checkbox" aria-checked="true"></div>',
	'<input type="text" aria-checked="true">',
])(
	'[no-contradictory-aria-prop-015] an element to which the native attribute does not apply is not reported: %s',
	async markup => {
		expect((await mlRuleTest(rule, markup)).violations).toStrictEqual([]);
	},
);

test('[no-contradictory-aria-prop-016] the value is not trimmed, as browsers read it: " TRUE " is not true', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" aria-checked=" TRUE " />');
	expect(violations).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-017] a value with white space around it is not the keyword, ASCII or U+00A0', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" checked aria-checked=" false " />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" checked aria-checked="false\u00A0" />')).violations,
	).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-018] aria-valuemax beside max and aria-placeholder beside placeholder are reported, whatever the number or the string', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="range" max="10.0" aria-valuemax="10" aria-label="b">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-valuemax" ARIA property contradicts the current "max" attribute',
			raw: 'aria-valuemax="10"',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<input type="range" max="11" aria-valuemax="10" aria-label="b">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 30,
			message: 'The "aria-valuemax" ARIA property contradicts the current "max" attribute',
			raw: 'aria-valuemax="10"',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<input placeholder="Name" aria-placeholder="name" aria-label="x">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "aria-placeholder" ARIA property contradicts the current "placeholder" attribute',
			raw: 'aria-placeholder="name"',
		},
	]);
});

test.each([
	['<div contenteditable="true" aria-readonly="true"></div>', 29, 'aria-readonly="true"'],
	['<div contenteditable="" aria-readonly="TRUE"></div>', 25, 'aria-readonly="TRUE"'],
	['<div contenteditable="plaintext-only" aria-readonly="true"></div>', 39, 'aria-readonly="true"'],
])('[no-contradictory-aria-prop-019] aria-readonly="true" on an editable element: %s', async (code, col, raw) => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col,
			message: 'The "aria-readonly" ARIA property contradicts the current "contenteditable" attribute',
			raw,
		},
	]);
});

test.each([
	'<div contenteditable="true"><p contenteditable="false" aria-readonly="true">a</p></div>',
	'<div contenteditable="bogus" aria-readonly="true"></div>',
	'<div contenteditable="true" aria-readonly="false"></div>',
	'<div aria-readonly="true"></div>',
])('[no-contradictory-aria-prop-020] aria-readonly on an element that is not editable, or not true: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test.each([
	'<div hidden aria-hidden=" true "></div>',
	'<div hidden aria-hidden="undefined"></div>',
	'<input type="range" max="10" aria-valuemax="" aria-label="x">',
	'<input type="range" max="10" aria-valuemax="10abc" aria-label="x">',
	'<table><tr><td colspan="0" aria-colspan="1">a</td></tr></table>',
	'<div contenteditable><template><p aria-readonly="true">a</p></template></div>',
])('[no-contradictory-aria-prop-021] a value that opposes nothing is not reported: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-022] only "false" contradicts a native attribute that stands for a keyword', async () => {
	expect((await mlRuleTest(rule, '<div hidden aria-hidden="false"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "aria-hidden" ARIA state contradicts the current "hidden" attribute',
			raw: 'aria-hidden="false"',
		},
	]);
});

test('[no-contradictory-aria-prop-023] aria-readonly on an editable custom element, and on a descendant of an editing host', async () => {
	expect((await mlRuleTest(rule, '<x-a contenteditable aria-readonly="true"></x-a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message: 'The "aria-readonly" ARIA property contradicts the current "contenteditable" attribute',
			raw: 'aria-readonly="true"',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<div contenteditable><p aria-readonly="true">a</p></div>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "aria-readonly" ARIA property contradicts the "contenteditable" attribute',
			raw: 'aria-readonly="true"',
		},
	]);
});

test('[no-contradictory-aria-prop-024] aria-readonly on an SVG element in an editing host is not compared with isContentEditable', async () => {
	const code = '<div contenteditable><svg role="textbox" aria-readonly="true"></svg></div>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-contradictory-aria-prop-025] a prop of a component that no pretender resolves is no contenteditable attribute', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, '<Editor contenteditable aria-readonly="true" />', { parser })).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<Wrapper contenteditable><div aria-readonly="true">x</div></Wrapper>', { parser }))
			.violations,
	).toStrictEqual([]);
});

test.each([
	'<div role="textbox" contenteditable aria-readonly="false"></div>',
	'<div role="textbox" contenteditable="" aria-readonly="false"></div>',
	'<div role="textbox" contenteditable="false" aria-readonly="false"></div>',
	'<div role="textbox" contenteditable="bogus" aria-readonly="false"></div>',
	'<div contenteditable><p role="textbox" aria-readonly="false">a</p></div>',
])(
	'[no-contradictory-aria-prop-026] aria-readonly="false" is the value of an editable element, and the contenteditable attribute does not oppose it: %s',
	async code => {
		// > Element with contenteditable=true or element without contenteditable attribute whose closest ancestor with a contenteditable attribute has contenteditable="true". […] aria-readonly="false"
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	},
);

test.each([
	[
		'<input type="text" placeholder="Enter text" aria-placeholder="Enter text">',
		45,
		'aria-placeholder="Enter text"',
		'aria-placeholder',
		'placeholder',
	],
	[
		'<input type="range" max="10" aria-valuemax="10" aria-label="x">',
		30,
		'aria-valuemax="10"',
		'aria-valuemax',
		'max',
	],
	['<input type="range" min="1" aria-valuemin="1" aria-label="x">', 29, 'aria-valuemin="1"', 'aria-valuemin', 'min'],
	['<meter max="10" aria-valuemax="10"></meter>', 17, 'aria-valuemax="10"', 'aria-valuemax', 'max'],
])(
	'[no-contradictory-aria-prop-027] aria-placeholder, aria-valuemax and aria-valuemin are forbidden beside their native attribute, whatever the value: %s',
	async (code, col, raw, ariaName, nativeName) => {
		// > Authors MUST NOT use the aria-placeholder attribute on any element which also has a placeholder attribute.
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		//
		// > Authors MUST NOT use aria-valuemax on any element which also has a max attribute.
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		//
		// > Authors MUST NOT use aria-valuemin on any element which also has a min attribute.
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: `The "${ariaName}" ARIA property contradicts the current "${nativeName}" attribute`,
				raw,
			},
		]);
	},
);

test.each([
	'<table><tr><td colspan="2" aria-colspan="2">a</td></tr></table>',
	'<table><tr><td rowspan="2" aria-rowspan="2">a</td></tr></table>',
])(
	'[no-contradictory-aria-prop-028] aria-colspan and aria-rowspan are forbidden beside their native attribute only when the values do not match: %s',
	async code => {
		// > Authors MUST NOT use aria-colspan on any element which also has a colspan attribute, and the values of each attribute do not match.
		// @see https://www.w3.org/TR/html-aria/#docconformance-attr
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	},
);

test.each([
	{ name: 'HTML', code: '<svg checked aria-checked="false"></svg>', options: {} },
	{
		name: 'JSX',
		code: '<svg checked aria-checked="false" />',
		options: { parser: { '.*': '@markuplint/jsx-parser' } },
	},
])(
	'[no-contradictory-aria-prop-029] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('checked-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'error',
				line: 1,
				col: 14,
				message: 'The "aria-checked" ARIA state contradicts the current "checked" attribute',
				raw: 'aria-checked="false"',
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

test('[no-contradictory-aria-prop-030] an element whose type is known only when it is rendered has no implicit property to contradict', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" checked aria-checked="false" />', config)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-checked" ARIA state contradicts the current "checked" attribute',
			raw: 'aria-checked="false"',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<input type={t} checked aria-checked="false" />', config)).violations,
	).toStrictEqual([]);
});

test.each([
	[
		'@markuplint/jsx-parser',
		'@markuplint/react-spec',
		'<input type="checkbox" defaultChecked aria-checked="true" />',
	],
	['@markuplint/jsx-parser', '@markuplint/react-spec', '<input type="radio" {...p} aria-checked="true" />'],
	[
		'@markuplint/vue-parser',
		'@markuplint/vue-spec',
		'<template><input type="checkbox" v-model="a" aria-checked="true"></template>',
	],
	[
		'@markuplint/svelte-parser',
		'@markuplint/svelte-spec',
		'<input type="checkbox" bind:group={a} aria-checked="true" />',
	],
	['@markuplint/jsx-parser', '@markuplint/react-spec', '<input type="checkbox" ref={r} aria-checked="true" />'],
	['@markuplint/jsx-parser', '@markuplint/react-spec', '<input type="checkbox" ref={r} aria-checked="mixed" />'],
	// `prop:` of Solid sets the property
	[
		'@markuplint/jsx-parser',
		'@markuplint/react-spec',
		'<input type="checkbox" prop:indeterminate={a} aria-checked="mixed" />',
	],
	[
		'@markuplint/jsx-parser',
		'@markuplint/react-spec',
		'<input type="checkbox" defaultindeterminate={a} aria-checked="mixed" />',
	],
])(
	'[no-contradictory-aria-prop-031] code that may decide the checkedness has no implicit property to contradict: %s',
	async (parser, specs, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser }, specs: { '.*': specs } });
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	['<input type="checkbox" aria-checked="mixed">', 24, 'the implicit "checked" attribute'],
	['<input type="checkbox" checked aria-checked="mixed">', 32, 'the current "checked" attribute'],
	['<input type="checkbox" indeterminate aria-checked="true">', 38, 'the implicit "checked" attribute'],
	['<input type="checkbox" defaultchecked aria-checked="true">', 39, 'the implicit "checked" attribute'],
])(
	'[no-contradictory-aria-prop-032] a value that the checkedness cannot have contradicts it: %s',
	async (code, col, against) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: `The "aria-checked" ARIA state contradicts ${against}`,
				raw: `aria-checked="${code.includes('mixed') ? 'mixed' : 'true'}"`,
			},
		]);
	},
);

test.each([
	'<button disabled={a} aria-disabled="false">b</button>',
	'<input type="checkbox" checked={a} aria-checked="false" />',
	'<table><tbody><tr><td colSpan={a} aria-colspan="2">b</td></tr></tbody></table>',
	'<input type="text" readOnly aria-readonly="false" {...props} />',
])(
	'[no-contradictory-aria-prop-033] a native attribute that is known only at run time contradicts nothing: %s',
	async code => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/jsx-parser' },
			specs: { '.*': '@markuplint/react-spec' },
		});
		expect(violations).toStrictEqual([]);
	},
);

test('[no-contradictory-aria-prop-034] an event handler does not decide the checkedness', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" onClick={f} aria-checked="true" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
		specs: { '.*': '@markuplint/react-spec' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message: 'The "aria-checked" ARIA state contradicts the implicit "checked" attribute',
			raw: 'aria-checked="true"',
		},
	]);
});

test.each(['<input type="radio" aria-checked="mixed">', '<input type="checkbox" role="switch" aria-checked="mixed">'])(
	'[no-contradictory-aria-prop-035] a value that the role does not take opposes nothing: %s',
	async code => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([]);
	},
);

test('[no-contradictory-aria-prop-036] Vue: a checkbox with indeterminate may be mixed', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><input type="checkbox" indeterminate aria-checked="mixed"></template>',
		{
			parser: { '.*': '@markuplint/vue-parser' },
			specs: { '.*': '@markuplint/vue-spec' },
		},
	);
	expect(violations).toStrictEqual([]);
});
