import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[form-attr-references-form-001] form attribute references actual form element', async () => {
	const { violations } = await mlRuleTest(rule, '<form id="form1"></form><input type="text" form="form1">');
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-002] no form attribute on form-associated element', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text">');
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-003] form attribute on non form-associated element ignored', async () => {
	// `<div form="x">` is not a form-associated element; the attribute is non-conforming
	// per the HTML spec but that is no-unknown-attr's concern, not this rule's.
	const { violations } = await mlRuleTest(rule, '<div form="anything">x</div>');
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-004] missing target id is left to no-refer-to-non-existent-id', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" form="missing">');
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-005] form attribute references non-form element', async () => {
	// Mirrors tests/external/validator/tests/html/attributes/form-not-referencing-form-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<div id="notaform">Not a form</div><input type="text" form="notaform">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 61,
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
			raw: 'notaform',
		},
	]);
});

test('[form-attr-references-form-006] applies to all form-associated elements', async () => {
	const cases: [string, string][] = [
		['button', '<div id="x">x</div><button form="x">b</button>'],
		['fieldset', '<div id="x">x</div><fieldset form="x"></fieldset>'],
		['select', '<div id="x">x</div><select form="x"><option>a</option></select>'],
		['textarea', '<div id="x">x</div><textarea form="x"></textarea>'],
		['output', '<div id="x">x</div><output form="x"></output>'],
		['meter', '<div id="x">x</div><meter form="x" value="0.5"></meter>'],
		['progress', '<div id="x">x</div><progress form="x" value="0.5"></progress>'],
	];
	for (const [name, src] of cases) {
		const { violations } = await mlRuleTest(rule, src);
		expect(violations.length, `${name}: should fire`).toBeGreaterThan(0);
	}
});

test('[form-attr-references-form-007] the target is looked for in the tree of the element', async () => {
	const { violations } = await mlRuleTest(rule, '<template><div id="x"></div><input form="x"></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			raw: 'x',
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
		},
	]);
});

test('[form-attr-references-form-008] an id in another tree is not the target', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><template><input form="x"></template>');
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-009] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><input form="x">', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'フォーム関連要素の「form」属性は、「form」要素を参照するべきです',
			raw: 'x',
		},
	]);
});

test('[form-attr-references-form-010] a reference to a host whose shadow root has a reference target is forwarded: not reported', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<input form="n"><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="f"><form id="f"></form></template></x-a>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[form-attr-references-form-011] a reference to a host whose shadow root has no reference target is still checked', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<input form="n"><x-a id="n"><template shadowrootmode="open"><form id="f"></form></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
			raw: 'n',
		},
	]);
});

test('[form-attr-references-form-012] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html lang="en"><head><title>t</title></head><body><div id="d"></div><x-input as="input" form="d"></x-input></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 111,
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
			raw: 'd',
		},
	]);
});

test('[form-attr-references-form-013] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><Input as="input" form="d" /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-014] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="d"></div><x-input form="d"></x-input>', {
		pretenders: [{ selector: 'x-input', as: { element: 'input', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 34,
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
			raw: 'd',
		},
	]);
});

test('[form-attr-references-form-015] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><input form="d" {...props} /></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[form-attr-references-form-016] an id is looked for in the component of the element first, and in the others of the file when it has none', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const other = 'const A = () => <div id="d" />;';
	expect(
		(await mlRuleTest(rule, `${other} const B = () => <p><input form="d" /><form id="d" /></p>;`, jsx)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, `${other} const B = () => <input form="d" />;`, jsx)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 62,
			message: 'The "form" attribute on a form-associated element must reference a "form" element',
			raw: 'd',
		},
	]);
});

test.each([
	['svelte', '<svelte:element this={tag} id="x"></svelte:element><input form="x" />'],
	['pug', '+form(id="x")\ninput(form="x")'],
	['jsx', '<><Form id="x" /><input form="x" /></>'],
])(
	'[form-attr-references-form-017] an element or a component whose element is not told may be a form: %s: %s',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual([]);
	},
);
