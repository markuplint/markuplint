import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

// A behavior test of a rule starts with an ID unique within the rule: see the Test ID Convention of
// packages/@markuplint/rules/CLAUDE.md
test('[__ruleName__-001] It is test', async () => {
	const { violations } = await mlRuleTest(rule, '<x-foo></x-foo>');
	expect(violations.length).toBe(1);
	// expect(violations).toStrictEqual([
	// 	{
	// 		severity: '__severity__',
	// 		line: 1,
	// 		col: 1,
	// 		raw: '',
	// 		message: 'It is issue',
	// 	},
	// ]);
});
