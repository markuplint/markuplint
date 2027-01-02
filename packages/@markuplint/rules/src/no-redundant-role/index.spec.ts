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
				rule: { options: { version: '1.1' } },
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

test('[no-redundant-role-009] a role that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="nav" role="navigation" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-010] a role that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<nav role="navigation" {...p} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-011] an attribute that decides the implicit role and that a component may take for itself leaves the implicit role not known', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="a" href="x" role="link" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-012] an attribute that decides the implicit role and that a component whose `as` attribute names the element may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="input" role="textbox" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-013] an implicit role that a type known only when it is rendered decides is not known', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={t} role="textbox" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-014] an implicit role that a type a spread may set decides is not known', async () => {
	const { violations } = await mlRuleTest(rule, '<input {...p} role="textbox" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-role-015] JSX: the role of an img whose alt is not known is not taken for its implicit one', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<img src="a.png" alt={x} role="img" />', { parser })).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<img src="a.png" alt="a" role="img" />', { parser })).violations.map(v => v.raw),
	).toStrictEqual(['img']);
});

// > role=group
// @see https://www.w3.org/TR/html-aria/#el-hgroup
test('[no-redundant-role-016] the implicit role of hgroup is group', async () => {
	const { violations } = await mlRuleTest(rule, '<hgroup role="group"><h1>t</h1></hgroup>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: 'The "group" role is the implicit role of the "hgroup" element',
			raw: 'group',
		},
	]);
});

// > No corresponding role
// @see https://www.w3.org/TR/html-aria/#el-input-datetime-local
test('[no-redundant-role-017] input[type=datetime-local] has no implicit role', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="datetime-local" role="textbox" />');
	expect(violations).toStrictEqual([]);
});

// > No corresponding role
// @see https://www.w3.org/TR/html-aria/#el-input-datetime-local
test('[no-redundant-role-018] input[type=datetime-local] has no implicit role in WAI-ARIA 1.1', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="datetime-local" role="textbox" />', {
		ruleCommonSettings: { ariaVersion: '1.1' },
	});
	expect(violations).toStrictEqual([]);
});
