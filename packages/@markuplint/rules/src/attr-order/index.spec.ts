import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('alphabetical order (value: true)', () => {
	test('[attr-order-001] no violation - already sorted', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b" style="c"></div>');
		expect(violations.length).toBe(0);
	});

	test('[attr-order-002] violation - not sorted', async () => {
		const { violations } = await mlRuleTest(rule, '<div style="x" class="a"></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'class',
				message: '"class" should be before "style"',
			},
		]);
	});

	test('[attr-order-003] no violation - single attribute', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a"></div>');
		expect(violations.length).toBe(0);
	});

	test('[attr-order-004] no violation - no attributes', async () => {
		const { violations } = await mlRuleTest(rule, '<div></div>');
		expect(violations.length).toBe(0);
	});

	test('[attr-order-005] no violation - boolean attributes sorted', async () => {
		const { violations } = await mlRuleTest(rule, '<input disabled readonly />');
		expect(violations.length).toBe(0);
	});

	test('[attr-order-006] violation - boolean attributes not sorted', async () => {
		const { violations } = await mlRuleTest(rule, '<input readonly disabled />');
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'disabled',
				message: '"disabled" should be before "readonly"',
			},
		]);
	});
});

describe('priority list', () => {
	test('[attr-order-007] no violation - matches priority order', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="a" class="b" style="c"></div>', {
			rule: { value: ['id', 'class', 'style'] },
		});
		expect(violations.length).toBe(0);
	});

	test('[attr-order-008] violation - class before id', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: ['id', 'class'] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'id',
				message: '"id" should be before "class"',
			},
		]);
	});

	test('[attr-order-009] unmatched attributes go to the end alphabetically', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="a" data-z="z" class="b" data-a="a"></div>', {
			rule: { value: ['id', 'class'] },
		});
		expect(violations.length).toBe(1);
	});

	test('[attr-order-010] unmatched attributes preserve source order when alphabetical: false', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="a" data-z="z" class="b" data-a="a"></div>', {
			rule: { value: ['id', 'class'], options: { alphabetical: false } },
		});
		// id → class → data-z → data-a (source order for unmatched)
		expect(violations.length).toBe(1);
	});
});

describe('group matching', () => {
	test('[attr-order-011] global group - class and id should precede data-x', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-x="1" class="a" id="b"></div>', {
			rule: { value: [{ group: 'global' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'class',
				message: '"class" should be before "data-x"',
			},
		]);
	});

	test('[attr-order-012] global → aria order', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-label="x" class="a"></div>', {
			rule: { value: [{ group: 'global' }, { group: 'aria' }] },
		});
		expect(violations.length).toBe(1);
	});

	test('[attr-order-013] no violation - global → aria → data correct order', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b" aria-label="x" data-x="1"></div>', {
			rule: { value: [{ group: 'global' }, { group: 'aria' }, { group: 'data' }] },
		});
		expect(violations.length).toBe(0);
	});

	test('[attr-order-014] event group', async () => {
		const { violations } = await mlRuleTest(rule, '<div onclick="x" class="a"></div>', {
			rule: { value: [{ group: 'global' }, { group: 'event' }] },
		});
		expect(violations.length).toBe(1);
	});

	test('[attr-order-015] data group', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-a="1" class="a"></div>', {
			rule: { value: [{ group: 'global' }, { group: 'data' }] },
		});
		expect(violations.length).toBe(1);
	});
});

describe('role group', () => {
	test('[attr-order-016] role group - role should be before aria group', async () => {
		const { violations } = await mlRuleTest(rule, '<ul aria-label="x" role="radiogroup"></ul>', {
			rule: { value: [{ group: 'global' }, { group: 'role' }, { group: 'aria' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 20,
				raw: 'role',
				message: '"role" should be before "aria-label"',
			},
		]);
	});

	test('[attr-order-017] no violation - role before aria matches configured order', async () => {
		const { violations } = await mlRuleTest(rule, '<ul role="radiogroup" aria-label="x"></ul>', {
			rule: { value: [{ group: 'global' }, { group: 'role' }, { group: 'aria' }] },
		});
		expect(violations.length).toBe(0);
	});

	test('[attr-order-018] no violation - aria before role matches configured order', async () => {
		const { violations } = await mlRuleTest(rule, '<ul aria-label="x" role="radiogroup"></ul>', {
			rule: { value: [{ group: 'aria' }, { group: 'role' }] },
		});
		expect(violations.length).toBe(0);
	});

	test('[attr-order-019] role group does not match aria-* attributes with similar names', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-roledescription="x" role="y"></div>', {
			rule: { value: [{ group: 'aria' }, { group: 'role' }] },
		});
		// "aria-roledescription" must stay matched by the aria group (entry 0), not "role" (entry 1)
		expect(violations.length).toBe(0);
	});

	test('[attr-order-020] fix: role group placed before aria group', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<ul aria-label="x" role="radiogroup"></ul>',
			{ rule: { value: [{ group: 'role' }, { group: 'aria' }] } },
			true,
		);
		expect(fixedCode).toBe('<ul role="radiogroup" aria-label="x"></ul>');
	});

	test('[attr-order-021] role placed before aria-* via an explicit role group', async () => {
		const { violations } = await mlRuleTest(rule, '<ul role="radiogroup" aria-label="XXX"></ul>', {
			rule: {
				value: [
					{ group: 'global', order: 'source-order' },
					{ group: 'role', order: 'source-order' },
					{ group: 'aria', order: 'source-order' },
				],
			},
		});
		expect(violations.length).toBe(0);
	});
});

describe('pattern matching', () => {
	test('[attr-order-022] data- pattern first', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" data-x="1"></div>', {
			rule: { value: [{ pattern: '^data-' }] },
		});
		// data-x matches pattern → should be first
		expect(violations.length).toBe(1);
	});

	test('[attr-order-023] no violation - data- pattern first, already sorted', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-x="1" class="a"></div>', {
			rule: { value: [{ pattern: '^data-' }] },
		});
		expect(violations.length).toBe(0);
	});
});

describe('conflict resolution (first-match-wins)', () => {
	test('[attr-order-024] explicit name vs global group - explicit wins', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
			rule: { value: ['id', { group: 'global' }] },
		});
		// id matches "id" (entry 0), class matches global (entry 1)
		// id → class is correct order
		expect(violations.length).toBe(0);
	});

	test('[attr-order-025] explicit name vs global group - id should come before class', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: ['id', { group: 'global' }] },
		});
		// class → global (entry 1), id → "id" (entry 0)
		// Expected: id, class → violation
		expect(violations.length).toBe(1);
	});

	test('[attr-order-026] overlapping patterns - first pattern wins', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-bar="2" data-foo="1" class="a"></div>', {
			rule: { value: [{ pattern: '^d' }, { pattern: '^data-' }] },
		});
		// Both data-bar and data-foo match first pattern "^d"
		// Within group: alphabetical → data-bar, data-foo (already correct)
		// class is unmatched → goes to end
		expect(violations.length).toBe(0);
	});

	test('[attr-order-027] aria pattern vs aria group - first match wins', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-label="x" aria-hidden="y"></div>', {
			rule: { value: [{ pattern: '^aria-label' }, { group: 'aria' }] },
		});
		// aria-label → pattern (entry 0), aria-hidden → aria group (entry 1)
		// aria-label, aria-hidden is correct order
		expect(violations.length).toBe(0);
	});
});

describe('group-internal order', () => {
	test('[attr-order-028] alphabetical order within group (default)', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
			rule: { value: [{ group: 'global', order: 'alphabetical' }] },
		});
		// class < id alphabetically
		expect(violations.length).toBe(1);
	});

	test('[attr-order-029] source-order within group', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
			rule: { value: [{ group: 'global', order: 'source-order' }] },
		});
		// source order is maintained → no violation
		expect(violations.length).toBe(0);
	});

	test('[attr-order-030] fixed order array within group', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-describedby="x" aria-label="y"></div>', {
			rule: { value: [{ group: 'aria', order: ['aria-label', 'aria-describedby'] }] },
		});
		// aria-label should be first
		expect(violations.length).toBe(1);
	});

	test('[attr-order-031] no violation - fixed order array correct', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-label="y" aria-describedby="x"></div>', {
			rule: { value: [{ group: 'aria', order: ['aria-label', 'aria-describedby'] }] },
		});
		expect(violations.length).toBe(0);
	});
});

describe('fix', () => {
	test('[attr-order-032] fix: alphabetical sort', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div style="x" class="a"></div>', undefined, true);
		expect(fixedCode).toBe('<div class="a" style="x"></div>');
	});

	test('[attr-order-033] fix: three attributes alphabetical', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div style="x" class="a" id="b"></div>', undefined, true);
		expect(fixedCode).toBe('<div class="a" id="b" style="x"></div>');
	});

	test('[attr-order-034] fix: priority list', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div class="a" id="b"></div>',
			{ rule: { value: ['id', 'class'] } },
			true,
		);
		expect(fixedCode).toBe('<div id="b" class="a"></div>');
	});

	test('[attr-order-035] fix: multiline attributes preserve spacing', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div\n  style="x"\n  class="a"\n></div>', undefined, true);
		expect(fixedCode).toBe('<div\n  class="a"\n  style="x"\n></div>');
	});

	test('[attr-order-036] fix: boolean attributes', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<input readonly disabled />', undefined, true);
		expect(fixedCode).toBe('<input disabled readonly />');
	});

	test('[attr-order-037] fix: group order', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div data-x="1" class="a" id="b"></div>',
			{ rule: { value: [{ group: 'global' }, { group: 'data' }] } },
			true,
		);
		expect(fixedCode).toBe('<div class="a" id="b" data-x="1"></div>');
	});

	test('[attr-order-038] fix: options.alphabetical false - unmatched preserve source order', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div data-z="z" id="b" data-a="a"></div>',
			{
				rule: { value: ['id'], options: { alphabetical: false } },
			},
			true,
		);
		// id first (matched), then data-z, data-a in source order
		expect(fixedCode).toBe('<div id="b" data-z="z" data-a="a"></div>');
	});
});

describe('fix with parsers', () => {
	test('[attr-order-039] fix: Vue', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<template><div style="x" class="a"></div></template>',
			{ parser: { '.*': '@markuplint/vue-parser' } },
			true,
		);
		expect(fixedCode).toBe('<template><div class="a" style="x"></div></template>');
	});

	test('[attr-order-040] fix: JSX', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div style="x" className="a"></div>',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
			true,
		);
		expect(fixedCode).toBe('<div className="a" style="x"></div>');
	});
});

describe('name property matching', () => {
	test('[attr-order-041] object form { name: "id" } works like string "id"', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: [{ name: 'id' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'id',
				message: '"id" should be before "class"',
			},
		]);
	});

	test('[attr-order-042] no violation - { name } form correct order', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
			rule: { value: [{ name: 'id' }, { name: 'class' }] },
		});
		expect(violations.length).toBe(0);
	});

	test('[attr-order-043] fix: { name } form', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div class="a" id="b"></div>',
			{ rule: { value: [{ name: 'id' }, { name: 'class' }] } },
			true,
		);
		expect(fixedCode).toBe('<div id="b" class="a"></div>');
	});
});

describe('spread group', () => {
	test('[attr-order-044] spread attributes placed after global group', async () => {
		const { violations } = await mlRuleTest(rule, '<div {...props} className="a"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			rule: { value: [{ group: 'global' }, { group: 'spread' }] },
		});
		// className is not a global attr in JSX context, but spread should be after global
		expect(violations.length).toBe(0);
	});

	test('[attr-order-045] violation - spread before named attrs', async () => {
		const { violations } = await mlRuleTest(rule, '<div {...props} id="a" className="b"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			rule: { value: ['id', 'className', { group: 'spread' }] },
		});
		expect(violations.length).toBe(1);
	});

	test('[attr-order-046] fix: spread to end - no-op when spread has no nameNode', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div {...props} id="a" className="b"></div>',
			{
				parser: { '.*': '@markuplint/jsx-parser' },
				rule: { value: ['id', 'className', { group: 'spread' }] },
			},
			true,
		);
		// Fix is a no-op because spread attributes lack standard tokens for range calculation
		expect(fixedCode).toBe('<div {...props} id="a" className="b"></div>');
	});

	test('[attr-order-047] spread group defaults to source-order', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="a" {...props} {...other}></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			rule: { value: ['id', { group: 'spread' }] },
		});
		// source-order is default for spread, so {...props} before {...other} is correct
		expect(violations.length).toBe(0);
	});
});

describe('invalid regex pattern', () => {
	test('[attr-order-048] invalid pattern does not crash', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: [{ pattern: '[invalid' }] },
		});
		// Invalid regex is skipped — attrs treated as unmatched, sorted alphabetically
		expect(violations.length).toBe(0);
	});
});

describe('fixed order array - unlisted attributes', () => {
	test('[attr-order-049] unlisted attributes within group fall back to alphabetical', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div aria-hidden="y" aria-describedby="x" aria-label="z"></div>',
			{
				rule: { value: [{ group: 'aria', order: ['aria-label'] }] },
			},
		);
		// aria-label (listed) should be first, then aria-describedby < aria-hidden alphabetically
		expect(violations.length).toBe(1);
	});

	test('[attr-order-050] fix: unlisted attributes within group sorted alphabetically', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div aria-hidden="y" aria-describedby="x" aria-label="z"></div>',
			{
				rule: { value: [{ group: 'aria', order: ['aria-label'] }] },
			},
			true,
		);
		expect(fixedCode).toBe('<div aria-label="z" aria-describedby="x" aria-hidden="y"></div>');
	});
});

describe('edge cases', () => {
	test('[attr-order-051] value: true with single element', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="text" />');
		expect(violations.length).toBe(0);
	});

	test('[attr-order-052] mixed case attribute names', async () => {
		const { violations } = await mlRuleTest(rule, '<div Style="x" Class="a"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		// JSX: attribute names are case-sensitive
		// C < S alphabetically
		expect(violations.length).toBe(1);
	});

	test('[attr-order-053] empty value array treated as alphabetical', async () => {
		const { violations } = await mlRuleTest(rule, '<div style="x" class="a"></div>', { rule: { value: [] } });
		// empty value → alphabetical
		expect(violations.length).toBe(1);
	});

	test('[attr-order-054] empty value with alphabetical: false is a no-op', async () => {
		const { violations } = await mlRuleTest(rule, '<div style="x" class="a"></div>', {
			rule: { value: [], options: { alphabetical: false } },
		});
		// No sorting at all — no violation
		expect(violations.length).toBe(0);
	});

	test('[attr-order-055] multiple elements sorted independently', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" id="b"></div><span style="x" class="y"></span>');
		// div: class < id → OK. span: style > class → violation
		expect(violations.length).toBe(1);
	});

	test('[attr-order-056] severity error uses "must" in message', async () => {
		const { violations } = await mlRuleTest(rule, '<div style="x" class="a"></div>', {
			rule: { severity: 'error' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 16,
				raw: 'class',
				message: '"class" must be before "style"',
			},
		]);
	});
});

describe('attribute name case', () => {
	test('[attr-order-057] HTML: alphabetical order compares the names as the DOM gives them', async () => {
		// `class` < `id` by key, though `I` sorts before `c` as written
		const { violations } = await mlRuleTest(rule, '<div class="b" ID="a"></div>');
		expect(violations).toStrictEqual([]);
		const reversed = await mlRuleTest(rule, '<div ID="a" class="b"></div>');
		expect(reversed.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				raw: 'class',
				message: '"class" should be before "ID"',
			},
		]);
		const control = await mlRuleTest(rule, '<div style="a" CLASS="b"></div>');
		expect(control.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'CLASS',
				message: '"CLASS" should be before "style"',
			},
		]);
	});

	test('[attr-order-058] HTML: upper-case names belong to the predefined groups', async () => {
		const { violations } = await mlRuleTest(rule, '<div ARIA-LABEL="x" ID="a"></div>', {
			rule: { value: [{ group: 'global' }, { group: 'aria' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 21,
				raw: 'ID',
				message: '"ID" should be before "ARIA-LABEL"',
			},
		]);
	});

	test('[attr-order-059] HTML: upper-case names belong to the event, role and data groups', async () => {
		const { violations } = await mlRuleTest(rule, '<div DATA-X="1" ROLE="button" ONCLICK="f()"></div>', {
			rule: { value: [{ group: 'event' }, { group: 'role' }, { group: 'data' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 31,
				raw: 'ONCLICK',
				message: '"ONCLICK" should be before "DATA-X"',
			},
		]);
	});

	test('[attr-order-060] HTML: a name entry matches in either spelling, on either side', async () => {
		const sourceUpper = await mlRuleTest(rule, '<div CLASS="a" ID="b"></div>', {
			rule: { value: ['id', { name: 'class' }] },
		});
		expect(sourceUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'ID',
				message: '"ID" should be before "CLASS"',
			},
		]);
		const configUpper = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: ['ID', { name: 'CLASS' }] },
		});
		expect(configUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'id',
				message: '"id" should be before "class"',
			},
		]);
	});

	test('[attr-order-061] HTML: an order array matches in either spelling, on either side', async () => {
		const sourceUpper = await mlRuleTest(rule, '<div CLASS="a" ID="b"></div>', {
			rule: { value: [{ group: 'global', order: ['id', 'class'] }] },
		});
		expect(sourceUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'ID',
				message: '"ID" should be before "CLASS"',
			},
		]);
		const configUpper = await mlRuleTest(rule, '<div class="a" id="b"></div>', {
			rule: { value: [{ group: 'global', order: ['ID', 'CLASS'] }] },
		});
		expect(configUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'id',
				message: '"id" should be before "class"',
			},
		]);
	});

	test('[attr-order-062] HTML: names with equal keys keep their source order', async () => {
		const plain = await mlRuleTest(rule, '<div id="a" ID="b"></div>');
		expect(plain.violations).toStrictEqual([]);
		const grouped = await mlRuleTest(rule, '<div A-FOO="c" ID="a" id="b"></div>', {
			rule: { value: [{ group: 'global' }] },
		});
		expect(grouped.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'ID',
				message: '"ID" should be before "A-FOO"',
			},
		]);
	});

	test('[attr-order-063] HTML: a pattern entry matches the name as written', async () => {
		const exact = await mlRuleTest(rule, '<div ID="a" class="b"></div>', {
			rule: { value: [{ pattern: '^id$' }, { pattern: '^class$' }] },
		});
		expect(exact.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				raw: 'class',
				message: '"class" should be before "ID"',
			},
		]);
		const both = await mlRuleTest(rule, '<div CLASS="a" ID="b"></div>', {
			rule: { value: [{ pattern: '^[Ii][Dd]$' }, { pattern: '^[Cc][Ll][Aa][Ss][Ss]$' }] },
		});
		expect(both.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				raw: 'ID',
				message: '"ID" should be before "CLASS"',
			},
		]);
	});

	test('[attr-order-064] HTML: fix keeps the spelling of the names', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'<div ARIA-LABEL="x" ID="a"></div>',
			{
				rule: { value: [{ group: 'global' }, { group: 'aria' }] },
			},
			true,
		);
		expect(fixedCode).toBe('<div ID="a" ARIA-LABEL="x"></div>');
	});

	test('[attr-order-065] JSX: an HTML element folds the names', async () => {
		const folded = await mlRuleTest(rule, '<div className="a" ID="b"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(folded.violations).toStrictEqual([]);
		const control = await mlRuleTest(rule, '<div ID="a" className="b"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(control.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				raw: 'className',
				message: '"className" should be before "ID"',
			},
		]);
		const group = await mlRuleTest(rule, '<div DATA-X="1" ROLE="button"></div>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			rule: { value: [{ group: 'role' }, { group: 'data' }] },
		});
		expect(group.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'ROLE',
				message: '"ROLE" should be before "DATA-X"',
			},
		]);
	});

	test('[attr-order-066] JSX: an SVG element keeps the names as written', async () => {
		const exact = await mlRuleTest(rule, '<svg id="a" ID="b"></svg>', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(exact.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				raw: 'ID',
				message: '"ID" should be before "id"',
			},
		]);
		const html = await mlRuleTest(rule, '<svg id="a" ID="b"></svg>');
		expect(html.violations).toStrictEqual([]);
	});

	test('[attr-order-067] Vue: the props of a component are sorted by the name as written', async () => {
		// `aA` would come first by the camelized name of `a-b` (`aB`), and `a-b` comes first as written
		const { violations } = await mlRuleTest(rule, '<template><MyComp aA="1" a-b="2" /></template>', {
			parser: { '.*': '@markuplint/vue-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 26,
				raw: 'a-b',
				message: '"a-b" should be before "aA"',
			},
		]);
	});

	test('[attr-order-068] Vue: the props of a component belong to the groups as written', async () => {
		const options = {
			parser: { '.*': '@markuplint/vue-parser' },
			rule: { value: [{ group: 'data' }, { group: 'aria' }, { group: 'global' }] },
		} as const;
		const { violations } = await mlRuleTest(
			rule,
			'<template><MyComp id="a" aria-label="b" data-x="1" /></template>',
			options,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 41,
				raw: 'data-x',
				message: '"data-x" should be before "id"',
			},
		]);
	});

	test('[attr-order-071] React: ref from #extends is not an HTML global for the global group', async () => {
		// The `global` group is HTML global attributes only. If `ref` were still folded into
		// `#HTMLGlobalAttrs`, `data-x` before `ref` would violate global → data.
		const { violations } = await mlRuleTest(rule, '<div data-x="1" ref={r} />', {
			parser: { '.*': '@markuplint/jsx-parser' },
			specs: { '.*': '@markuplint/react-spec' },
			rule: { value: [{ group: 'global' }, { group: 'data' }] },
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('attributes that a pretender makes or takes over', () => {
	const config = {
		parser: { '.*': '@markuplint/jsx-parser' },
		rule: { options: { order: ['id', 'class', 'type'] }, severity: 'warning' },
		pretenders: [
			{
				selector: 'Btn',
				as: {
					element: 'button',
					attrs: [
						{ name: 'type', value: 'button' },
						{ name: 'id', value: 'a' },
					],
				},
			},
		],
	} as any;

	test('[attr-order-069] attributes that a pretender made are not in the source, so their order is not checked', async () => {
		const { violations } = await mlRuleTest(rule, '<Btn />', config);
		expect(violations).toStrictEqual([]);
	});

	test('[attr-order-070] attributes that a pretender takes over from the source are still checked', async () => {
		const { violations } = await mlRuleTest(rule, '<Btn type="button" id="b" />', {
			...config,
			pretenders: [{ selector: 'Btn', as: { element: 'button', inheritAttrs: true } }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 20,
				message: '"id" should be before "type"',
				raw: 'id',
			},
		]);
	});
});

describe('pattern in the form of a regular expression literal', () => {
	test('[attr-order-072] /pattern/i matches the name in every case', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" ID="b"></div>', {
			rule: { value: [{ pattern: '/^id$/i' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 16,
				message: '"ID" should be before "class"',
				raw: 'ID',
			},
		]);
	});

	test('[attr-order-073] a plain string pattern matches the name as written', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" ID="b"></div>', {
			rule: { value: [{ pattern: '^id$' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[attr-order-074] /pattern/ without a flag is case-sensitive', async () => {
		const { violations } = await mlRuleTest(rule, '<div class="a" ID="b"></div>', {
			rule: { value: [{ pattern: '/^id$/' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[attr-order-075] the g flag does not carry a match position from one attribute to the next', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-a="1" data-b="2" data-c="3" class="c"></div>', {
			rule: { value: [{ pattern: '/^data-/g' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([]);
	});

	test.each(['/[class/i', '/^class$/gg'])(
		// The engine reports an error of a rule as the one violation of the file (its message has the stack)
		'[attr-order-076] an invalid /pattern/flags %j is an error of the file, not an entry that matches nothing',
		async pattern => {
			const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
				rule: { value: [{ pattern }, { name: 'id' }] },
			});
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 0,
					col: 0,
					message: expect.stringContaining(`Invalid regular expression literal "${pattern}"`),
					raw: '',
				},
			]);
		},
	);

	test('[attr-order-079] a valid /pattern/flags puts its attribute first', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" class="a"></div>', {
			rule: { value: [{ pattern: '/^class$/i' }, { name: 'id' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				message: '"class" should be before "id"',
				raw: 'class',
			},
		]);
	});

	test('[attr-order-077] the u and s flags are read', async () => {
		const { violations } = await mlRuleTest(rule, '<div id="b" data-a="1"></div>', {
			rule: { value: [{ pattern: String.raw`/^data-\p{Ll}$/u` }, { name: 'id' }] },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 13,
				message: '"data-a" should be before "id"',
				raw: 'data-a',
			},
		]);
	});

	test('[attr-order-078] the y flag does not carry a match position from one attribute to the next', async () => {
		const { violations } = await mlRuleTest(rule, '<div data-a="1" data-b="2" data-c="3" class="c"></div>', {
			rule: { value: [{ pattern: '/^data-/y' }, { name: 'class' }] },
		});
		expect(violations).toStrictEqual([]);
	});
});

test('[attr-order-080] a member of a family of global attributes (msg-*) is in the global group, the key itself is not', async () => {
	const value = [{ group: 'global' as const }, { group: 'data' as const }];
	expect(
		(await mlRuleTest(rule, '<h1 data-x="1" msg-username="John"></h1>', { rule: { value } })).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			message: '"msg-username" should be before "data-x"',
			raw: 'msg-username',
		},
	]);
	expect((await mlRuleTest(rule, '<h1 data-x="1" msg-*="a"></h1>', { rule: { value } })).violations).toStrictEqual(
		[],
	);
});

test('[attr-order-081] a member of a family of global attributes sorts among them by name', async () => {
	const { violations } = await mlRuleTest(rule, '<h1 msg-username="John" id="a"></h1>', {
		rule: { value: [{ group: 'global', order: 'alphabetical' }] },
	});
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 25, message: '"id" should be before "msg-username"', raw: 'id' },
	]);
});

test('[attr-order-082] the prop that names the element of a component is not one of its attributes', async () => {
	for (const attr of [`:as="'button'"`, 'as="button"']) {
		expect(
			(
				await mlRuleTest(rule, `<template><Btn ${attr} type="button" /></template>`, {
					rule: { value: ['type', 'as'] },
					parser: { '.*': '@markuplint/vue-parser' },
					specs: { '.*': '@markuplint/vue-spec' },
					pretenders: [
						{ selector: 'Btn', as: { element: 'div', elementFromAttr: 'as', inheritAttrs: true } },
					],
				})
			).violations,
			attr,
		).toStrictEqual([]);
	}
});

describe('what is between the attributes', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const ejs = { parser: { '.*': '@markuplint/ejs-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const fix = async (code: string, config: object) =>
		(await mlRuleTest(rule, code, { rule: true, ...config }, true)).fixedCode;

	test.each([
		['<a title="t" {...props} id="x" className="y" />', '<a title="t" {...props} className="y" id="x" />', jsx],
		['<a title="t" id="i" {...props} className="y" />', '<a id="i" title="t" {...props} className="y" />', jsx],
		['<a title="t" {...props} id="x" />', '<a title="t" {...props} id="x" />', jsx],
		[
			'<template><a title="t" id="i" v-bind="props" class="y"></a></template>',
			'<template><a id="i" title="t" v-bind="props" class="y"></a></template>',
			vue,
		],
		['<a title="t" <%- attrs %> id="x" class="y"></a>', '<a title="t" <%- attrs %> class="y" id="x"></a>', ejs],
	])('[attr-order-083] a fix moves no attribute over a spread attribute: %s', async (code, fixed, config) => {
		expect(await fix(code, config)).toBe(fixed);
	});

	test.each([
		['<a <% if (a) { %> id="x" <% } %> class="y"></a>', '<a <% if (a) { %> id="x" <% } %> class="y"></a>'],
		[
			'<a <% if (a) { %> title="t" id="x" <% } %> class="y"></a>',
			'<a <% if (a) { %> id="x" title="t" <% } %> class="y"></a>',
		],
		[
			'<a title="t" <% if (a) { %> id="x" <% } else { %> lang="z" <% } %> class="y"></a>',
			'<a class="y" <% if (a) { %> id="x" <% } else { %> lang="z" <% } %> title="t"></a>',
		],
	])('[attr-order-084] a fix moves no attribute into or out of a branch: %s', async (code, fixed) => {
		expect(await fix(code, ejs)).toBe(fixed);
	});

	test('[attr-order-085] a fix keeps the white space and the comments', async () => {
		expect(await fix('<a\n\ttitle="t"\n\t/* a */\n\tid = "x"   className="y"\n/>', jsx)).toBe(
			'<a\n\tclassName="y"\n\t/* a */\n\tid = "x"   title="t"\n/>',
		);
	});

	test('[attr-order-086] attributes of two branches are in no order', async () => {
		const code = '<a <% if (a) { %> id="x" <% } else { %> class="y" <% } %>></a>';
		expect((await mlRuleTest(rule, code, { rule: true, ...ejs })).violations).toStrictEqual([]);
	});

	test('[attr-order-087] attributes of a branch are in one order with the ones around it', async () => {
		const code = '<a <% if (a) { %> id="x" <% } %> class="y"></a>';
		expect((await mlRuleTest(rule, code, { rule: true, ...ejs })).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col: 34, message: '"class" should be before "id"', raw: 'class' },
		]);
	});

	test('[attr-order-088] a spread attribute has a place only when the configuration has the group of them', async () => {
		const code = '<a id="x" {...props} title="t" />';
		const lint = async (value: true | (string | { group: 'spread' })[]) =>
			(await mlRuleTest(rule, code, { rule: value, ...jsx })).violations;
		expect(await lint(true)).toStrictEqual([]);
		expect(await lint(['id', 'title'])).toStrictEqual([]);
		expect(await lint([{ group: 'spread' }, 'id', 'title'])).toStrictEqual([
			{ severity: 'warning', line: 1, col: 11, message: '"#spread" should be before "id"', raw: '{...props}' },
		]);
	});

	test.each([
		[
			'<a title="t" <% if (a) { %> id="x" <% } %> id="y" class="z"></a>',
			'<a class="z" <% if (a) { %> id="x" <% } %> id="y" title="t"></a>',
		],
		[
			'<a title="t" id="y" <% if (a) { %> lang="z" id="x" <% } %> class="z"></a>',
			'<a class="z" id="y" <% if (a) { %> lang="z" id="x" <% } %> title="t"></a>',
		],
	])('[attr-order-089] a fix keeps the order of two attributes of one name: %s', async (code, fixed) => {
		expect(await fix(code, ejs)).toBe(fixed);
	});

	test('[attr-order-090] a fix does not move an attribute that holds the tag of a condition', async () => {
		const code = '<a title="t" id=x<% if (a) { %> lang="z" <% } %> class="y"></a>';
		expect(await fix(code, ejs)).toBe('<a class="y" id=x<% if (a) { %> lang="z" <% } %> title="t"></a>');
	});

	test.each([
		['<a title="t"class=x id=i></a>', '<a class=x id=i title="t"></a>'],
		['<input type="a"disabled required>', '<input disabled required type="a">'],
		['<img src=a alt="b"/>', '<img alt="b" src=a />'],
		['<a title="t"class="x"></a>', '<a class="x"title="t"></a>'],
	])('[attr-order-091] a fix does not join an attribute with what is after it: %s', async (code, fixed) => {
		expect(await fix(code, {})).toBe(fixed);
	});

	test('[attr-order-092] a fix keeps the commas and the parentheses of Pug', async () => {
		const pug = { parser: { '.*': '@markuplint/pug-parser' } };
		expect(await fix('input(type=a,disabled)', pug)).toBe('input(disabled,type=a)');
	});

	test('[attr-order-093] a fix moves an attribute over a spread that overrides it wherever it is written', async () => {
		const alpine = { specs: { '.*': '@markuplint/alpine-spec' } };
		expect(await fix('<a title="t" x-bind="props" id="x"></a>', alpine)).toBe(
			'<a id="x" title="t" x-bind="props"></a>',
		);
	});
});

describe('an attribute that has another name in the DOM', () => {
	const lint = async (value: any[], code: string, config = {}) =>
		(
			await mlRuleTest(rule, code, { rule: { value }, specs: { '.*': '@markuplint/htmx-spec' }, ...config })
		).violations.map(({ raw }) => raw);
	const HTMX = '<b class="a" data-hx-on:click="b">x</b>';

	test('[attr-order-094] is of a pattern by either name', async () => {
		expect(await lint([{ pattern: '/^data-hx-on:/' }, 'class'], HTMX)).toHaveLength(1);
		expect(await lint([{ pattern: '/^on/' }, 'class'], HTMX)).toHaveLength(1);
		expect(await lint([{ pattern: '/^hx-/' }, 'class'], HTMX)).toStrictEqual([]);
	});

	test('[attr-order-095] is not of a pattern that leaves out its name in the DOM, when another entry has that name', async () => {
		const order = [{ pattern: '/^(?!on)/' }, 'onclick'];
		expect(await lint(order, '<b hx-on:click="a" title="t">x</b>')).toHaveLength(1);
		expect(await lint(order, '<b title="t" hx-on:click="a">x</b>')).toStrictEqual([]);
	});

	test('[attr-order-096] is of the group of its name in the DOM, and of data when no entry has that name', async () => {
		const data = { group: 'data' };
		const event = { group: 'event' };
		const first = '<b data-hx-on:click="b" class="a">x</b>';
		expect(await lint([data, 'class', event], HTMX)).toStrictEqual([]);
		expect(await lint([data, 'class', event], first)).toHaveLength(1);
		expect(await lint([data, 'class'], HTMX)).toHaveLength(1);
		expect(await lint([data, 'class'], first)).toStrictEqual([]);
		expect(await lint([data, 'class'], '<b class="a" data-hx-on::load="b">x</b>')).toHaveLength(1);
	});

	test('[attr-order-097] is of the entry that is its written name, before the one that is its name in the DOM', async () => {
		const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
		const order = ['title', 'class', ':title'];
		expect(await lint(order, '<template><b title="t" class="c" :title="a">x</b></template>', vue)).toStrictEqual(
			[],
		);
		expect(await lint(order, '<template><b class="c" title="t">x</b></template>', vue)).toHaveLength(1);
	});

	test('[attr-order-098] is named in the message as the entry names it', async () => {
		const messages = async (value: any[]) =>
			(
				await mlRuleTest(rule, HTMX, { rule: { value }, specs: { '.*': '@markuplint/htmx-spec' } })
			).violations.map(({ message }) => message);
		expect(await messages(['data-hx-on:click', 'class'])).toStrictEqual([
			'"data-hx-on:click" should be before "class"',
		]);
		expect(await messages(['onclick', 'class'])).toStrictEqual(['"onclick" should be before "class"']);
	});

	test('[attr-order-099] is of a pattern by the name of the prop that React writes it with', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
		expect(await lint([{ pattern: '/^className$/' }, 'id'], '<b id="a" className="b">x</b>', jsx)).toHaveLength(1);
		expect(await lint([{ pattern: '/^class$/' }, 'id'], '<b id="a" className="b">x</b>', jsx)).toHaveLength(1);
	});

	test('[attr-order-100] has the place of its written name in an order array', async () => {
		const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
		const value = [{ pattern: '/^(title|class)$/', order: ['title', 'class', ':title'] }];
		expect(await lint(value, '<template><b class="c" :title="a">x</b></template>', vue)).toStrictEqual([]);
		expect(await lint(value, '<template><b class="c" title="a">x</b></template>', vue)).toHaveLength(1);
	});

	test('[attr-order-101] is sorted by the name by which it is of the group', async () => {
		const data = [{ group: 'data' }];
		expect(await lint(data, '<b data-a="a" data-hx-on:click="a" data-z="b">x</b>')).toStrictEqual([]);
		expect(await lint(data, '<b data-z="b" data-hx-on:click="a">x</b>')).toHaveLength(1);
		const event = [{ group: 'event' }];
		expect(await lint(event, '<b onblur="a" data-hx-on:click="a" ondrop="b">x</b>')).toStrictEqual([]);
	});
});
