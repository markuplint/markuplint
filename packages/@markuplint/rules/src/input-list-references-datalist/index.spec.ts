import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[input-list-references-datalist-001] list attribute references actual datalist element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input type="text" list="colors"><datalist id="colors"><option value="Red"></option></datalist>',
	);
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-002] no list attribute on input', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text">');
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-003] list attribute on non-input element ignored', async () => {
	// `<div list="x">` is not a valid target for this rule; `no-unknown-attr` handles it.
	const { violations } = await mlRuleTest(rule, '<div list="anything">x</div>');
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-004] missing target id is left to no-refer-to-non-existent-id', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" list="missing">');
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-005] list attribute references non-datalist element (following div)', async () => {
	// Mirrors tests/external/validator/tests/html/elements/input/list-not-datalist-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<input type="text" list="notdatalist"><div id="notdatalist">Not a datalist</div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'notdatalist',
		},
	]);
});

test('[input-list-references-datalist-006] list attribute references non-datalist element (preceding div)', async () => {
	// Mirrors tests/external/validator/tests/html/elements/input/list-references-nondatalist-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<div id="target-1">Not a datalist</div><input type="text" list="target-1">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 65,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'target-1',
		},
	]);
});

test('[input-list-references-datalist-007] list attribute references span element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input type="text" list="target"><span id="target">not datalist</span>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'target',
		},
	]);
});

test('[input-list-references-datalist-008] fires independently for each input sharing a non-datalist target', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div id="notdatalist"></div><input type="text" list="notdatalist"><input type="text" list="notdatalist">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 54,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'notdatalist',
		},
		{
			severity: 'error',
			line: 1,
			col: 92,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'notdatalist',
		},
	]);
});

test('[input-list-references-datalist-009] list on input[type=hidden] still requires a datalist target', async () => {
	// HTML LS §4.10.5.2 states the value MUST be a datalist ID whenever the attribute is present.
	// The "list attribute does not apply if type is Hidden, Password, ..." note removes the runtime
	// effect but does not override the value-shape MUST.
	const { violations } = await mlRuleTest(
		rule,
		'<input type="hidden" list="notdatalist"><div id="notdatalist"></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'notdatalist',
		},
	]);
});

test('[input-list-references-datalist-010] list on input[type=hidden] pointing at a datalist is accepted', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input type="hidden" list="colors"><datalist id="colors"><option value="Red"></option></datalist>',
	);
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-011] Vue dynamic :list binding is skipped', async () => {
	// The `isDynamicValue` guard prevents false positives on framework-parsed attributes whose
	// value is a template expression rather than a static ID reference.
	const { violations } = await mlRuleTest(rule, '<input type="text" :list="listId"><div id="listId">x</div>', {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-012] the target is looked for in the tree of the input', async () => {
	const { violations } = await mlRuleTest(rule, '<template><div id="x"></div><input list="x"></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			raw: 'x',
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
		},
	]);
});

test('[input-list-references-datalist-013] an id in another tree is not the target', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><template><input list="x"></template>');
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-014] the name of the attribute is shown as written (`list` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><input list="x">', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: '「input」要素の「list」属性は、「datalist」要素を参照するべきです',
			raw: 'x',
		},
	]);
});

test('[input-list-references-datalist-015] a reference to a host whose shadow root has a reference target is forwarded: not reported', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<input list="n"><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="d"><datalist id="d"></datalist></template></x-a>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[input-list-references-datalist-016] a reference to a host whose shadow root has no reference target is still checked', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<input list="n"><x-a id="n"><template shadowrootmode="open"><datalist id="d"></datalist></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'n',
		},
	]);
});

test('[input-list-references-datalist-017] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html lang="en"><head><title>t</title></head><body><div id="d"></div><x-input as="input" list="d"></x-input></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 111,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'd',
		},
	]);
});

test('[input-list-references-datalist-018] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><Input as="input" list="d" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-019] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="d"></div><x-input list="d"></x-input>', {
		pretenders: [{ selector: 'x-input', as: { element: 'input', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 34,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'd',
		},
	]);
});

test('[input-list-references-datalist-020] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><input list="d" {...props} /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[input-list-references-datalist-021] an id is looked for in the component of the input first, and in the others of the file when it has none', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const other = 'const A = () => <div id="d" />;';
	expect(
		(await mlRuleTest(rule, `${other} const B = () => <p><input list="d" /><datalist id="d" /></p>;`, jsx))
			.violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, `${other} const B = () => <input list="d" />;`, jsx)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 62,
			message: 'The "list" attribute of the "input" element must reference a "datalist" element',
			raw: 'd',
		},
	]);
});

test.each([
	['svelte', '<input list="x" /><svelte:element this={tag} id="x" />'],
	['pug', 'input(list="x")\n+options(id="x")'],
	['jsx', '<><input list="x" /><Options id="x" /></>'],
])(
	'[input-list-references-datalist-022] an element or a component whose element is not told may be a datalist: %s: %s',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual([]);
	},
);
