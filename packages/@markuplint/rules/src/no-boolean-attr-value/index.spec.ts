import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[no-boolean-attr-value-001] input[required]', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input type="text" required /><input type="text" required="required" />',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 58,
			message: 'The "required" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="required"',
		},
	]);
});

test('[no-boolean-attr-value-002] input[disabled] (Mutable)', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><input type="text" disabled /><input type="text" disabled={disabled} /></>',
		{
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
		},
	);

	expect(violations).toStrictEqual([]);
});

test('[no-boolean-attr-value-003] Updated the hidden attribute type to Enum form Boolean', async () => {
	expect((await mlRuleTest(rule, '<div hidden></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden=""></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="hidden"></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="until-found"></div>')).violations.length).toBe(0);
});

test('[no-boolean-attr-value-004] The `as` attribute', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<x-input as="input" type="text" required /><x-input as="input" type="text" required="required" />',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 84,
			message: 'The "required" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="required"',
		},
	]);
});

describe('fix', () => {
	test('[no-boolean-attr-value-005] remove value from boolean attribute', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<input type="text" required="required" />', undefined, true);
		expect(fixedCode).toBe('<input type="text" required />');
	});

	test('[no-boolean-attr-value-006] multiple boolean attributes', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<input disabled="disabled" required="required" />',
			undefined,
			true,
		);
		expect(fixedCode).toBe('<input disabled required />');
	});

	test('[no-boolean-attr-value-007] spaces around equals', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<input required = "required" />', undefined, true);
		expect(fixedCode).toBe('<input required />');
	});

	test('[no-boolean-attr-value-008] single-quoted value', async () => {
		const { fixedCode } = await mlRuleTest(rule, "<input required='required' />", undefined, true);
		expect(fixedCode).toBe('<input required />');
	});

	test('[no-boolean-attr-value-009] unquoted value', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<input required=required />', undefined, true);
		expect(fixedCode).toBe('<input required />');
	});
});

describe('fix with parsers', () => {
	test('[no-boolean-attr-value-010] fix: Pug is not fixed, its value is code', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'input(disabled="disabled")',
			{ parser: { '.*': '@markuplint/pug-parser' } },
			true,
		);
		expect(fixedCode).toBe('input(disabled="disabled")');
	});

	test('[no-boolean-attr-value-011] fix: JSX remove boolean attr value', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<><input disabled="disabled" /></>',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
			true,
		);
		expect(fixedCode).toBe('<><input disabled /></>');
	});

	test('[no-boolean-attr-value-012] fix: Vue remove boolean attr value', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<template><input disabled="disabled" /></template>',
			{ parser: { '.*': '@markuplint/vue-parser' } },
			true,
		);
		expect(fixedCode).toBe('<template><input disabled /></template>');
	});

	test('[no-boolean-attr-value-013] fix: Markdown raw HTML remove boolean attr value', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'Some text\n\n<input disabled="disabled" />\n',
			{ parser: { '.*': '@markuplint/markdown-parser' } },
			true,
		);
		expect(fixedCode).toBe('Some text\n\n<input disabled />\n');
	});
});

test('[no-boolean-attr-value-014] an upper-case name is the boolean attribute in HTML', async () => {
	const { violations } = await mlRuleTest(rule, '<input REQUIRED="required">');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '="required"',
			message: 'The "REQUIRED" attribute is a boolean attribute. It doesn\'t need the value',
		},
	]);
});

test('[no-boolean-attr-value-015] an HTML element in JSX folds the name', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const upper = await mlRuleTest(rule, '<input REQUIRED="required" />', options);
	expect(upper.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '="required"',
			message: 'The "REQUIRED" attribute is a boolean attribute. It doesn\'t need the value',
		},
	]);
	const lower = await mlRuleTest(rule, '<input required="required" />', options);
	expect(lower.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '="required"',
			message: 'The "required" attribute is a boolean attribute. It doesn\'t need the value',
		},
	]);
});

// Attributes that a specification besides the HTML Standard defines, or that the HTML Standard defines for the image
// only (`controls`), were typed `Any` and are `Boolean` now.
test('[no-boolean-attr-value-016] video: disablepictureinpicture takes no value', async () => {
	// https://w3c.github.io/picture-in-picture/#disable-pip
	const { violations } = await mlRuleTest(rule, '<video disablepictureinpicture="true"></video>');
	expect(violations.map(v => v.raw)).toStrictEqual(['="true"']);
});

test('[no-boolean-attr-value-017] audio: disableremoteplayback takes no value', async () => {
	// https://w3c.github.io/remote-playback/#the-disableremoteplayback-attribute
	const { violations } = await mlRuleTest(rule, '<audio disableremoteplayback="disableremoteplayback"></audio>');
	expect(violations.map(v => v.raw)).toStrictEqual(['="disableremoteplayback"']);
});

test('[no-boolean-attr-value-018] input: webkitdirectory takes no value', async () => {
	// https://wicg.github.io/entries-api/#html-forms
	const { violations } = await mlRuleTest(rule, '<input type="file" webkitdirectory="true">');
	expect(violations.map(v => v.raw)).toStrictEqual(['="true"']);
});

test('[no-boolean-attr-value-019] img: controls takes no value', async () => {
	// https://html.spec.whatwg.org/multipage/embedded-content.html#attr-img-controls
	const { violations } = await mlRuleTest(rule, '<img src="a.png" alt="photo" controls="true">');
	expect(violations.map(v => v.raw)).toStrictEqual(['="true"']);
});

test('[no-boolean-attr-value-020] a boolean that is written as code is not a value of the attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<button disabled={false}></button>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-boolean-attr-value-021] a single expression in quotes of Svelte is an expression', async () => {
	const { violations } = await mlRuleTest(rule, '<button disabled="{false}"></button>', {
		parser: { '.*': '@markuplint/svelte-parser' },
		specs: { '.*': '@markuplint/svelte-spec' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-boolean-attr-value-022] a boolean attribute that is written with a value is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<button disabled="disabled"></button>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 17,
			message: 'The "disabled" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="disabled"',
		},
	]);
});

test.each([
	{ name: 'HTML', code: '<svg flag="flag"></svg>', options: {} },
	{ name: 'JSX', code: '<svg flag="flag" />', options: { parser: { '.*': '@markuplint/jsx-parser' } } },
])(
	'[no-boolean-attr-value-024] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('boolean-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'warning',
				line: 1,
				col: 10,
				message: 'The "flag" attribute is a boolean attribute. It doesn\'t need the value',
				raw: '="flag"',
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

test('[no-boolean-attr-value-025] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<input type="text" required="required" />', config)).violations.length).toBe(1);
	expect(
		(await mlRuleTest(rule, '<Input type="text" required="required" as="input" />', config)).violations,
	).toStrictEqual([]);
});

test('[no-boolean-attr-value-026] drawable of HTML-in-Canvas is a boolean attribute', async () => {
	expect((await mlRuleTest(rule, '<div drawable="drawable"></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 14,
			message: 'The "drawable" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="drawable"',
		},
	]);
});

test('[no-boolean-attr-value-027] defaultindeterminate is a boolean attribute', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" defaultindeterminate="defaultindeterminate">')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 44,
			message: 'The "defaultindeterminate" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="defaultindeterminate"',
		},
	]);
});

test.each([
	'<time format="date" hour12>t</time>',
	'<time format="date" hour12="">t</time>',
	'<time format="date" hour12="true">t</time>',
	'<time format="date" hour12="false">t</time>',
])(
	'[no-boolean-attr-value-028] hour12 of the time proposal is not a boolean attribute while true and false are its values: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-boolean-attr-value-029] disabled and defaultchecked of the menu items are boolean attributes', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitem disabled="false">a</menuitem><menuitemradio defaultchecked="defaultchecked">b</menuitemradio></menubar></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 33,
			message: 'The "disabled" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="false"',
		},
		{
			severity: 'warning',
			line: 1,
			col: 83,
			message: 'The "defaultchecked" attribute is a boolean attribute. It doesn\'t need the value',
			raw: '="defaultchecked"',
		},
	]);
});

test.each([
	['<input disabled="disabled"class="a">', '<input disabled class="a">'],
	['<input disabled="disabled"/>', '<input disabled/>'],
	['<input disabled="disabled",class="a">', '<input disabled ,class="a">'],
])('[no-boolean-attr-value-030] a fix does not join the name and what is after the value: %s', async (code, fixed) => {
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(fixed);
});

test('[no-boolean-attr-value-031] an attribute of htmx that takes "true" is not a boolean attribute', async () => {
	const code = '<div id="a" hx-boost="true" hx-validate="true" hx-preserve="true" hx-disable="true"></div>';
	const { violations } = await mlRuleTest(rule, code, { specs: { '.*': '@markuplint/htmx-spec' } });
	expect(violations).toStrictEqual([]);
});
