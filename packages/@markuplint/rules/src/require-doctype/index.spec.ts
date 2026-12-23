import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[require-doctype-001] valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<!doctype html>
		<html></html>
		`,
	);
	expect(violations.length).toBe(0);
});

test('[require-doctype-002] missing doctype', async () => {
	const { violations } = await mlRuleTest(rule, '<html></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'Require doctype',
			line: 1,
			col: 1,
			raw: '',
		},
	]);
});

test('[require-doctype-003] document fragment', async () => {
	const { violations } = await mlRuleTest(rule, '<div></div>');
	expect(violations.length).toBe(0);
});

test('[require-doctype-004] an obsolete doctype still counts as present', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
		<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">
		<div></div>
		`,
	);
	expect(violations.length).toBe(0);
});

test.each([
	[
		'<html><body></body></html>',
		{ rule: true, nodeRule: [{ selector: 'html', rule: false }] },
		[{ severity: 'error', message: 'Require doctype', line: 1, col: 1, raw: '' }],
	],
	['<html><body></body></html>', { rule: false, nodeRule: [{ selector: 'html', rule: true }] }, []],
])(
	'[require-doctype-005] the setting of the document decides, not that of an element: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);
