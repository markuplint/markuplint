import type { Pretender, PretenderContent } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[placeholder-label-option-001] Valid placeholder', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<select required>
					<option value="">Placeholder</option>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(
				rule,
				`<select required multiple>
					<option value="placeholder">Placeholder</option>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(
				rule,
				`<select required size="2">
					<option value="placeholder">Placeholder</option>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[placeholder-label-option-002] a select in the content of a template is checked', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><select required><option value="x">Placeholder</option><option value="a">A</option></select></template>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			raw: '<select required>',
			message: 'Need the placeholder label option',
		},
	]);
});

test("[placeholder-label-option-003] Invalid: first option element's value is not empty", async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<select required>
					<option value="placeholder">Placeholder</option>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<select required>',
			message: 'Need the placeholder label option',
		},
	]);

	expect(
		(
			await mlRuleTest(
				rule,
				`<select required size="1">
					<option value="placeholder">Placeholder</option>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<select required size="1">',
			message: 'Need the placeholder label option',
		},
	]);
});

test("[placeholder-label-option-004] Invalid: Invalid: first option element's parent is optgroup", async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<select required>
					<optgroup label="Group">
						<option value="">Placeholder</option>
					</optgroup>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</select>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<select required>',
			message: 'Need the placeholder label option',
		},
	]);
});

test('[placeholder-label-option-005] The `as` attribute', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<x-select as="select" required>
					<optgroup label="Group">
						<option value="">Placeholder</option>
					</optgroup>
					<option value="option1">Option 1</option>
					<option value="option2">Option 2</option>
				</x-select>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-select as="select" required>',
			message: 'Need the placeholder label option',
		},
	]);
});

test('[placeholder-label-option-006] Invalid: empty select without any option', async () => {
	expect((await mlRuleTest(rule, '<select required></select>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<select required>',
			message: 'Need the placeholder label option',
		},
	]);
});

test('[placeholder-label-option-007] Invalid: required select with only non-option children', async () => {
	expect((await mlRuleTest(rule, '<select required><script></script></select>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<select required>',
			message: 'Need the placeholder label option',
		},
	]);
});

const needPlaceholder = (raw: string) => ({
	severity: 'error',
	line: 1,
	col: 1,
	raw,
	message: 'Need the placeholder label option',
});

// The HTML parser drops a `div` inside a `select` while it builds the tree, so a wrapper can only be written
// in a language that keeps the elements as written, such as JSX.
const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

// https://html.spec.whatwg.org/multipage/form-elements.html#placeholder-label-option
// > ... and that option element does not have an ancestor optgroup in between itself and the select element ...
test('[placeholder-label-option-008] Invalid: first option element has an optgroup ancestor, not only an optgroup parent', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<select required><optgroup label="Group"><div><option value="">Placeholder</option></div></optgroup><option value="a">A</option></select>',
				jsx,
			)
		).violations,
	).toStrictEqual([needPlaceholder('<select required>')]);
});

// https://html.spec.whatwg.org/multipage/form-elements.html#attr-option-value
// > The value of an option element is the value of the value content attribute, if there is one, or, if there is not,
// > the result of get HTML-aware text content given this and false.
test('[placeholder-label-option-009] Invalid: first option element without a value attribute has its text as its value', async () => {
	for (const html of [
		'<select required><option>Choose</option><option>A</option></select>',
		'<select required><option>  Choose   one  </option><option>A</option></select>',
		'<select required><option>&nbsp;</option><option>A</option></select>',
		'<select required><option><b>Choose</b></option><option>A</option></select>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([needPlaceholder('<select required>')]);
	}
});

// https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size
// > If applying those rules to the attribute's value is not successful, or if the size attribute is absent, then the element's
// > display size is 4 if the element's multiple content attribute is present, and 1 otherwise.
test('[placeholder-label-option-010] Invalid: a size that parses to 1, or does not parse, is a display size of 1', async () => {
	for (const size of ['01', '+1', ' 1 ', '1abc', '', 'abc', '-1', '1.5']) {
		const html = `<select required size="${size}"><option value="a">A</option></select>`;
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([
			needPlaceholder(`<select required size="${size}">`),
		]);
	}
});

// U+00A0, a no-break space, is not ASCII whitespace, so it stays in the value: the option is not empty.
const NBSP = String.fromCodePoint(160);

test('[placeholder-label-option-011] Invalid: a no-break space is text, not whitespace to strip', async () => {
	expect(
		(await mlRuleTest(rule, `<select required><option>${NBSP}</option><option>A</option></select>`)).violations,
	).toStrictEqual([needPlaceholder('<select required>')]);
});

test('[placeholder-label-option-012] Valid: a first option element whose value is the empty string', async () => {
	for (const html of [
		'<select required><option></option><option>A</option></select>',
		'<select required><option> </option><option>A</option></select>',
		'<select required><option>\n\t</option><option>A</option></select>',
		'<select required><option value>Placeholder</option><option>A</option></select>',
		'<select required><option value="">Placeholder</option><option>A</option></select>',
		'<select required><option>&#32;</option><option>A</option></select>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

// https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list
test('[placeholder-label-option-013] Valid: the first option element is found through wrappers and past what the list of options skips', async () => {
	for (const html of [
		'<select required><div><option value="">Placeholder</option></div><option>A</option></select>',
		'<select required><hr /><option value="">Placeholder</option></select>',
		'<select required><datalist><option value="x">x</option></datalist><option value="">Placeholder</option></select>',
		'<select required><select><option value="x">x</option></select><option value="">Placeholder</option></select>',
		'<select required><optgroup label="G"><optgroup label="H"><option value="x">x</option></optgroup></optgroup><option value="">P</option></select>',
	]) {
		expect((await mlRuleTest(rule, html, jsx)).violations, html).toStrictEqual([]);
	}
});

test('[placeholder-label-option-014] Valid: a display size other than 1 needs no placeholder label option', async () => {
	for (const size of ['0', '2', '3abc', ' 4']) {
		const html = `<select required size="${size}"><option value="a">A</option></select>`;
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

test('[placeholder-label-option-015] Vue: an option whose text is an interpolation is not known to be non-empty', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><select required><option>{{ label }}</option><option value="a">A</option></select></template>',
		{
			parser: {
				'.*': '@markuplint/vue-parser',
			},
			specs: {
				'.*': '@markuplint/vue-spec',
			},
		},
	);
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-016] Vue and JSX: a size that is an expression is not known to be 1', async () => {
	const viaVue = await mlRuleTest(
		rule,
		'<template><select required :size="n"><option value="a">A</option></select></template>',
		{
			parser: {
				'.*': '@markuplint/vue-parser',
			},
			specs: {
				'.*': '@markuplint/vue-spec',
			},
		},
	);
	expect(viaVue.violations).toStrictEqual([]);
	const viaJsx = await mlRuleTest(rule, '<select required size={n}><option value="a">A</option></select>', jsx);
	expect(viaJsx.violations).toStrictEqual([]);
});

test('[placeholder-label-option-017] Vue and JSX: a value that is an expression is not known to be non-empty', async () => {
	const viaVue = await mlRuleTest(
		rule,
		'<template><select required><option :value="v">A</option><option value="b">B</option></select></template>',
		{
			parser: {
				'.*': '@markuplint/vue-parser',
			},
			specs: {
				'.*': '@markuplint/vue-spec',
			},
		},
	);
	expect(viaVue.violations).toStrictEqual([]);
	const viaJsx = await mlRuleTest(
		rule,
		'<select required><option value={v}>A</option><option value="b">B</option></select>',
		jsx,
	);
	expect(viaJsx.violations).toStrictEqual([]);
});

// https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list
// > node is a selectedcontent element
test('[placeholder-label-option-018] the list of options skips the subtree of a selectedcontent element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select required><button><selectedcontent><option value="a">A</option></selectedcontent></button><option value="">Choose</option><option value="b">B</option></select>',
		jsx,
	);
	expect(violations).toStrictEqual([]);
});

// https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list
// > node is a selectedcontent element
test('[placeholder-label-option-019] an empty option inside selectedcontent is not the placeholder label option', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select required><button><selectedcontent><option value="">Choose</option></selectedcontent></button><option value="b">B</option></select>',
		jsx,
	);
	expect(violations).toStrictEqual([needPlaceholder('<select required>')]);
});

test('[placeholder-label-option-020] a multiple attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<select {...props} required><option>a</option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-021] a select whose `as` component may set its multiple attribute is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<S as="select" required><option>a</option></S>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-022] a value prop that a component whose `as` attribute names the option may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<select required><O as="option" value="a"></O></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-023] an option value that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<select required><option value="a" {...props}></option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-024] an option value that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<select required><option {...props}>a</option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-025] a required that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<select required {...p}><option value="a">A</option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-026] a size that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<select {...p} required><option value="a">A</option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-027] a size that a spread may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select required size="1" {...p}><option value="a">A</option></select>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[placeholder-label-option-028] nodeRules turn the rule off for a select', async () => {
	const { violations } = await mlRuleTest(rule, '<select required class="x"></select><select required></select>', {
		rule: true,
		nodeRule: [{ selector: '.x', rule: false }],
	});
	expect(violations).toStrictEqual([
		{ severity: 'error', message: 'Need the placeholder label option', line: 1, col: 37, raw: '<select required>' },
	]);
});

test.each([
	[
		'<select required>{#if a}<option value="">a</option>{/if}<option value="b">b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<select required>{#if a}<option value="a">a</option>{/if}<option value="">b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<template><select required><option v-if="a" value="a">a</option><option value="">b</option></select></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<select required>{#if a}<option value="a">a</option>{/if}<option value="b">b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
	[
		'<select required><option value="a">a</option>{#if a}<option value="">b</option>{/if}</select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
	[
		'<select required>{#if a}<optgroup label="a"><option value="">a</option></optgroup>{/if}<option value="b">b</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
])(
	'[placeholder-label-option-029] the first option in a conditional block may not be rendered: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<select required>{options}</select>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	['<select required><Options /></select>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	[
		'<select required>{options}<option value="a">a</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[],
	],
	[
		'<template><select required><slot></slot><option value="a">a</option></select></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[],
	],
	[
		'<select required><option value="a">a</option>{options}</select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
	[
		'<select required><optgroup label="a">{options}</optgroup><option value="a">a</option></select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
	[
		'<select required>{list.map(a => <option value="a">a</option>)}</select>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
])(
	'[placeholder-label-option-030] what may render the first option is not known: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<select required><% if (a) { %><option value="">b</option><% } %><option value="1">c</option></select>', []],
	['<select required><% if (a) { %><option value="1">b</option><% } %><option value="">c</option></select>', []],
	[
		'<select required><% if (a) { %><option value="">b</option><% } else { %><option value="">c</option><% } %></select>',
		[],
	],
	[
		'<select required><% if (a) { %><option value="1">b</option><% } else { %><option value="2">c</option><% } %></select>',
		[
			{
				severity: 'error',
				message: 'Need the placeholder label option',
				line: 1,
				col: 1,
				raw: '<select required>',
			},
		],
	],
])(
	'[placeholder-label-option-031] the first option is in a branch of a template language: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
		expect(violations).toStrictEqual(expected);
	},
);

const MISSING = {
	severity: 'error',
	message: 'Need the placeholder label option',
	line: 1,
	raw: '<select required>',
};

test.each([
	[
		'ejs',
		'<select required><% if (c) { %><option value="b">b</option><option value="">a</option><% } %></select>',
		[{ ...MISSING, col: 1 }],
	],
	[
		'ejs',
		'<select required><% if (c) { %><option value="b">b</option><% } else { %><option value="c">c</option><% } %><option value="">a</option></select>',
		[{ ...MISSING, col: 1 }],
	],
	[
		'ejs',
		'<select required><% if (c) { %><option value="b">b</option><% } else if (d) { %><option value="c">c</option><% } %><option value="">a</option></select>',
		[],
	],
	[
		'ejs',
		'<select required><% for (const a of b) { %><option value="b">b</option><% } %><option value="">a</option></select>',
		[],
	],
	[
		'svelte',
		'<select required>{#if c}<option value="b">b</option><option value="">a</option>{/if}</select>',
		[{ ...MISSING, col: 1 }],
	],
	[
		'svelte',
		'<select required>{#if c}<option value="b">b</option>{@render options()}{/if}</select>',
		[{ ...MISSING, col: 1 }],
	],
	['svelte', '<select required>{#if c}<option value="b">b</option>{/if}{@render options()}</select>', []],
	[
		'svelte',
		'<select required>{#if c}<option value="b">b</option>{/if}{#if d}<option value="">a</option>{/if}</select>',
		[],
	],
	[
		'vue',
		'<template><select required><template v-if="a"><option value="b">b</option><option value="">a</option></template></select></template>',
		[{ ...MISSING, col: 11 }],
	],
	['jsx', '<select required>{c ? <option value="b">b</option> : <option value="">a</option>}</select>', []],
	['jsx', '<select required>{c && <option value="b">b</option>}<option value="">a</option></select>', []],
	[
		'jsx',
		'<select required>{c && <><option value="b">b</option><option value="">a</option></>}</select>',
		[{ ...MISSING, col: 1 }],
	],
])(
	'[placeholder-label-option-032] an option that is always after another one is not the first: %s: %s',
	async (language, code, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual(expected);
	},
);

const needsPlaceholder = (raw = '<select required>', col = 1) => [
	{ severity: 'error', line: 1, col, message: 'Need the placeholder label option', raw },
];

test.each([
	['jsx', '<select required>{a}<option value="a">a</option></select>'],
	['jsx', '<select required><Unknown /><option value="a">a</option></select>'],
	['jsx', '<select required>{a ? <option value="a">a</option> : b}</select>'],
	['svelte', '<select required>{@render a()}<option value="a">a</option></select>'],
	['vue', '<template><select required><slot></slot><option value="a">a</option></select></template>'],
	['erb', '<select required><%= a %><option value="a">a</option></select>'],
])(
	'[placeholder-label-option-033] what is given by code before the first option may be the placeholder (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test.each([
	['jsx', '<select required>{/* a */}<option value="a">a</option></select>'],
	['jsx', '<select required><><option value="a">a</option></></select>'],
	['jsx', '<select required>{a.map(b => <option value="a">{b}</option>)}</select>'],
	['erb', '<select required><%# a %><option value="a">a</option></select>'],
	['svelte', '<select required>{#if a}<option value="a">a</option>{:else}<option value="b">b</option>{/if}</select>'],
	['svelte', '<select required>{#if a}<option value="a">a</option>{/if}<option value="b">b</option></select>'],
])(
	'[placeholder-label-option-034] no render has a first option that is the placeholder (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsPlaceholder());
	},
);

test('[placeholder-label-option-035] a branch of v-if and v-else may be the placeholder', async () => {
	const code = (one: string, other: string) =>
		`<template><select required><option v-if="a" value="${one}">a</option><option v-else value="${other}">b</option></select></template>`;
	const parser = { '.*': '@markuplint/vue-parser' };
	expect((await mlRuleTest(rule, code('', ''), { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, code('', 'b'), { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, code('a', 'b'), { parser })).violations).toStrictEqual(
		needsPlaceholder('<select required>', 11),
	);
});

test('[placeholder-label-option-036] the options that a component renders by itself, and those given to it', async () => {
	const placeholder = { element: 'option', attrs: [{ name: 'value', value: '' }], contents: [{ text: 'a' }] };
	const select = (contents: readonly PretenderContent[]) => ({
		element: 'select',
		attrs: [{ name: 'required' }],
		contents,
	});
	const violations = async (
		as: Exclude<Pretender['as'], string>,
		nodeRule?: { readonly selector: string; readonly rule: boolean }[],
	) =>
		(
			await mlRuleTest(rule, '<Sel><option value="a">a</option></Sel>', {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders: [{ selector: 'Sel', as }],
				nodeRule,
			})
		).violations;
	expect(await violations(select([{ slot: true }]))).toStrictEqual(needsPlaceholder('<Sel>'));
	expect(await violations(select([placeholder, { slot: true }]))).toStrictEqual([]);
	expect(await violations(select([{ dynamic: true }, { slot: true }]))).toStrictEqual([]);
	const wrapped = { element: 'div', contents: [select([{ slot: true }])] };
	expect(await violations(wrapped)).toStrictEqual(needsPlaceholder('<Sel>'));
	expect(await violations(wrapped, [{ selector: 'Sel', rule: false }])).toStrictEqual([]);
});

test('[placeholder-label-option-037] a component that stands for the placeholder is one', async () => {
	const { violations } = await mlRuleTest(rule, '<select required><Opt /><option value="a">a</option></select>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Opt',
				as: { element: 'option', attrs: [{ name: 'value', value: '' }], contents: [{ text: 'a' }] },
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	['jsx', '<select required>{a && <option value="b">b</option>}<option value="">a</option></select>'],
	['jsx', '<select required>{a ? <option value="b">b</option> : null}<option value="">a</option></select>'],
	['jsx', '<select required>{a ? <option value="b">b</option> : <option value="">a</option>}</select>'],
	['jsx', '<select required>{a.map(b => <option value="b">{b}</option>)}<option value="">a</option></select>'],
	['astro', '<select required>{a && <option value="b">b</option>}<option value="">a</option></select>'],
	[
		'svelte',
		'<select required>{#each a as b}<option value="b">b</option>{/each}<option value="">a</option></select>',
	],
	[
		'vue',
		'<template><select required><option v-for="b in a" value="b">b</option><option value="">a</option></select></template>',
	],
])(
	'[placeholder-label-option-038] an option that may not be rendered leaves the next one to be the first (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test('[placeholder-label-option-039] a block that always renders what is in it has the first option', async () => {
	const code = '<select required>{#key a}<option value="b">b</option>{/key}<option value="">a</option></select>';
	const parser = { '.*': '@markuplint/svelte-parser' };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsPlaceholder());
});

test.each([
	['jsx', '<select required>{a && <><option value="b">b</option><option value="">a</option></>}</select>'],
	['astro', '<select required>{a && <><option value="b">b</option><option value="">a</option></>}</select>'],
	['svelte', '<select required>{#if a}<option value="b">b</option><option value="">a</option>{/if}</select>'],
])(
	'[placeholder-label-option-040] an option after another of the same branch is never the first (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsPlaceholder());
	},
);

test.each([
	['jsx', '<select required><option>Choose {a}</option></select>'],
	['jsx', '<select required><option>Choose{a && <b>b</b>}</option></select>'],
	['jsx', '<select required><option><b>Choose</b>{a}</option></select>'],
	['svelte', '<select required><option>Choose {a}</option></select>'],
])(
	'[placeholder-label-option-041] a text beside code makes the value one that is not empty (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsPlaceholder());
	},
);

test.each([
	['jsx', '<select required><option> {a}</option></select>'],
	['jsx', '<select required><option>{a && <b>b</b>}</option></select>'],
	['jsx', '<select required><option><Text>b</Text></option></select>'],
	['jsx', '<select required><option value={a}>Choose {b}</option></select>'],
	['jsx', '<select required><option {...a}>Choose {b}</option></select>'],
	['svelte', '<select required><option>{#if a}b{/if}</option></select>'],
])(
	'[placeholder-label-option-042] the value may be empty when no text is in every render (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

describe('content that is known in part', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([['vue', '<template><select required v-html="a"></select></template>']])(
		'[placeholder-label-option-043] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);
});
