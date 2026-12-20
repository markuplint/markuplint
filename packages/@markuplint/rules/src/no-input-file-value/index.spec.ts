import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-input-file-value-001] no value attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file">');
	expect(violations.length).toBe(0);
});

test('[no-input-file-value-002] empty value attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file" value="">');
	expect(violations.length).toBe(0);
});

test('[no-input-file-value-003] non-file type with value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" value="anything">');
	expect(violations.length).toBe(0);
});

test('[no-input-file-value-004] non-empty value on type=file', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file" value="document.pdf">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "value" attribute on a "input" element with "type=file" must be the empty string',
			raw: 'document.pdf',
		},
	]);
});

test('[no-input-file-value-005] case-insensitive type matching', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="FILE" value="x">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.raw).toBe('x');
});

test('[no-input-file-value-006] the names of the attributes are shown as written (`type` and `value` are also keywords) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file" value="x">', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: '「type=file」の「input」要素の「value」属性は空文字列であるべきです',
			raw: 'x',
		},
	]);
});

test('[no-input-file-value-007] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-input as="input" type="file" value="a"></x-input>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 40,
			message: 'The "value" attribute on a "input" element with "type=file" must be the empty string',
			raw: 'a',
		},
	]);
});

test('[no-input-file-value-008] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<Input as="input" type="file" value="a" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-input-file-value-009] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<x-input type="file" value="a"></x-input>', {
		pretenders: [{ selector: 'x-input', as: { element: 'input', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "value" attribute on a "input" element with "type=file" must be the empty string',
			raw: 'a',
		},
	]);
});

test('[no-input-file-value-010] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file" value="a" {...props} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});
