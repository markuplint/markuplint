import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-redundant-role-001] different from implicit role', async () => {
	expect((await mlRuleTest(rule, '<nav role="menu"></nav>')).violations).toStrictEqual([]);
});

test('[no-redundant-role-002] same as implicit role', async () => {
	expect((await mlRuleTest(rule, '<nav role="navigation"></nav>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 12,
			message: 'The "navigation" role is the implicit role of the "nav" element',
			raw: 'navigation',
		},
	]);
});

// S2 regression: this standalone rule must still fire for elements where the implicit role and
// the element's permittedRoles combination could mask the duplication (the implicit-vs-permitted
// interaction of wai-aria).
test('[no-redundant-role-003] html with role=document is implicit in ARIA 1.1', async () => {
	expect(
		(
			await mlRuleTest(rule, '<html role="document"><head></head><body></body></html>', {
				ruleCommonSettings: { ariaVersion: '1.1' },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 13,
			message: 'The "document" role is the implicit role of the "html" element',
			raw: 'document',
		},
	]);
});

test('[no-redundant-role-004] of two `role` attributes, the one that the element has is checked', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<button role="link" role="button" />', { parser })).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 27,
			message: 'The "button" role is the implicit role of the "button" element',
			raw: 'button',
		},
	]);
	expect((await mlRuleTest(rule, '<button role="button" role="link"></button>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: 'The "button" role is the implicit role of the "button" element',
			raw: 'button',
		},
	]);
});

test('[no-redundant-role-005] an input whose type has the Kelvin sign is not a checkbox', async () => {
	expect((await mlRuleTest(rule, '<input type="chec\u212Abox" role="checkbox">')).violations).toStrictEqual([]);
});

/**
 * @see https://wicg.github.io/install-element/#accessibility
 * > A supporting <install> element maps to the accessibility semantics of a button.
 */
test('[no-redundant-role-006] the implicit role of install is button', async () => {
	expect((await mlRuleTest(rule, '<install role="button"></install>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			message: 'The "button" role is the implicit role of the "install" element',
			raw: 'button',
		},
	]);
});

test('[no-redundant-role-007] toolbar is the implicit role of the toolbar element', async () => {
	expect(
		(await mlRuleTest(rule, '<div><toolbar role="toolbar"><button>a</button></toolbar></div>')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 21,
			message: 'The "toolbar" role is the implicit role of the "toolbar" element',
			raw: 'toolbar',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<div><toolbar role="group"><button>a</button></toolbar></div>')).violations,
	).toStrictEqual([]);
});

test('[no-redundant-role-008] the implicit roles of the menu elements are redundant', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar role="menubar"><menuitem role="menuitem">A</menuitem><menuitemcheckbox role="menuitemcheckbox" aria-checked="true">B</menuitemcheckbox><menuitemradio role="menuitemradio" aria-checked="true">C</menuitemradio><menulist role="menu"></menulist><submenu role="generic"></submenu></menubar></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 21,
			message: 'The "menubar" role is the implicit role of the "menubar" element',
			raw: 'menubar',
		},
		{
			severity: 'warning',
			line: 1,
			col: 46,
			message: 'The "menuitem" role is the implicit role of the "menuitem" element',
			raw: 'menuitem',
		},
		{
			severity: 'warning',
			line: 1,
			col: 92,
			message: 'The "menuitemcheckbox" role is the implicit role of the "menuitemcheckbox" element',
			raw: 'menuitemcheckbox',
		},
		{
			severity: 'warning',
			line: 1,
			col: 171,
			message: 'The "menuitemradio" role is the implicit role of the "menuitemradio" element',
			raw: 'menuitemradio',
		},
		{
			severity: 'warning',
			line: 1,
			col: 239,
			message: 'The "menu" role is the implicit role of the "menulist" element',
			raw: 'menu',
		},
		{
			severity: 'warning',
			line: 1,
			col: 271,
			message: 'The "generic" role is the implicit role of the "submenu" element',
			raw: 'generic',
		},
	]);
});
