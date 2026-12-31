import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('No violations (single source)', () => {
	test('[no-redundant-accessible-name-001] label only (explicit)', async () => {
		const { violations } = await mlRuleTest(rule, '<input id="x" type="text"><label for="x">Label</label>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-002] content only (button)', async () => {
		const { violations } = await mlRuleTest(rule, '<button>Click</button>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-003] alt only (img)', async () => {
		const { violations } = await mlRuleTest(rule, '<img alt="Photo">');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-004] aria-label only', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="text" aria-label="X">');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-005] aria-labelledby only', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="text" aria-labelledby="y"><span id="y">Y</span>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-006] hidden input is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="hidden">');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-007] aria-hidden element is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<div aria-hidden="true" aria-label="X">Text</div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-008] no accessible name at all', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="text">');
		expect(violations).toStrictEqual([]);
	});
});

describe('Violations (override detected)', () => {
	test('[no-redundant-accessible-name-009] aria-labelledby + explicit label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" aria-labelledby="y"><label for="x">L</label><span id="y">Y</span>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.severity).toBe('warning');
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('label');
	});

	test('[no-redundant-accessible-name-010] aria-labelledby + implicit label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<label><input type="text" aria-labelledby="y">L</label><span id="y">Y</span>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('label');
	});

	test('[no-redundant-accessible-name-011] aria-label + explicit label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" aria-label="X"><label for="x">L</label>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('label');
	});

	test('[no-redundant-accessible-name-012] aria-label + implicit label', async () => {
		const { violations } = await mlRuleTest(rule, '<label><input type="text" aria-label="X">L</label>');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('label');
	});

	test('[no-redundant-accessible-name-013] aria-label + content (button) — full match', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label="X">Click</button>');
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<button aria-label="X">',
				message: 'The accessible name from "aria-label" overrides "content"',
			},
		]);
	});

	test('[no-redundant-accessible-name-014] aria-labelledby + content (button)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button aria-labelledby="y">Click</button><span id="y">Y</span>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('content');
	});

	test('[no-redundant-accessible-name-015] aria-label + alt (img)', async () => {
		const { violations } = await mlRuleTest(rule, '<img alt="Photo" aria-label="X">');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('alt');
	});

	test('[no-redundant-accessible-name-016] aria-labelledby + alt (img)', async () => {
		const { violations } = await mlRuleTest(rule, '<img alt="Photo" aria-labelledby="y"><span id="y">Y</span>');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('alt');
	});

	test('[no-redundant-accessible-name-017] aria-labelledby + aria-label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input type="text" aria-labelledby="y" aria-label="X"><span id="y">Y</span>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('aria-label');
	});

	test('[no-redundant-accessible-name-018] aria-labelledby + aria-label + content (3 sources)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button aria-labelledby="y" aria-label="X">Click</button><span id="y">Y</span>',
		);
		expect(violations.length).toBe(2);
	});

	test('[no-redundant-accessible-name-019] aria-label + legend (fieldset)', async () => {
		const { violations } = await mlRuleTest(rule, '<fieldset aria-label="X"><legend>Group</legend></fieldset>');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('legend');
	});

	test('[no-redundant-accessible-name-020] aria-label + caption (table)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table aria-label="X"><caption>Title</caption><tr><td>Data</td></tr></table>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('caption');
	});

	test('[no-redundant-accessible-name-021] aria-label + value (input[type=submit])', async () => {
		const { violations } = await mlRuleTest(rule, '<input type="submit" value="Go" aria-label="X">');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('value');
	});

	test('[no-redundant-accessible-name-022] aria-labelledby self-reference + content (heading)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<h2 id="h" aria-labelledby="h foo">Meeting</h2><span id="foo">Notes</span>',
		);
		// accname 2B is skipped on self-reference, so the node's own content is
		// composed into the name rather than overridden.
		// expect(violations.length).toBe(1);
		// expect(violations[0]?.message).toContain('aria-labelledby');
		// expect(violations[0]?.message).toContain('content');
		expect(violations.length).toBe(0);
	});

	test('[no-redundant-accessible-name-023] aria-labelledby referencing label ID + extra context', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<label for="x" id="lbl">Name</label><input id="x" aria-labelledby="lbl extra"><span id="extra">(required)</span>',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-labelledby');
		expect(violations[0]?.message).toContain('label');
	});

	test('[no-redundant-accessible-name-024] summary + aria-label', async () => {
		const { violations } = await mlRuleTest(rule, '<details><summary aria-label="X">Details</summary></details>');
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('aria-label');
		expect(violations[0]?.message).toContain('content');
	});
});

describe('aria-labelledby self-reference (accname 2B is skipped for the node itself)', () => {
	test('[no-redundant-accessible-name-025] self + other reference with aria-label does not report aria-labelledby overriding aria-label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="label-target">Delete</span><button id="button1" aria-label="Item 1" aria-labelledby="button1 label-target"></button>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-026] self + other reference on a button still reports aria-label overriding content', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="label-target">Delete</span><button id="button1" aria-label="Item 1" aria-labelledby="button1 label-target">×</button>',
		);
		// aria-label (2D) still wins over content (2F) inside the
		// self-referencing traversal, the same as on a button without aria-labelledby.
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 38,
				raw: '<button id="button1" aria-label="Item 1" aria-labelledby="button1 label-target">',
				message: 'The accessible name from "aria-label" overrides "content"',
			},
		]);
	});

	test('[no-redundant-accessible-name-027] self-reference composes content with another reference, nothing is overridden', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<h2 id="heading" aria-labelledby="heading note">Meeting</h2><span id="note">Notes</span>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-028] other-only reference with aria-label is still reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="label-target">Delete</span><input id="field" type="text" aria-label="Item 1" aria-labelledby="label-target">',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 38,
				raw: '<input id="field" type="text" aria-label="Item 1" aria-labelledby="label-target">',
				message: 'The accessible name from "aria-labelledby" overrides "aria-label"',
			},
		]);
	});

	test('[no-redundant-accessible-name-029] duplicate id: a reference resolving to another element is not a self-reference', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="dup1">Delete</span><input id="dup1" type="text" aria-label="Item 1" aria-labelledby="dup1">',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 30,
				raw: '<input id="dup1" type="text" aria-label="Item 1" aria-labelledby="dup1">',
				message: 'The accessible name from "aria-labelledby" overrides "aria-label"',
			},
		]);
	});

	test('[no-redundant-accessible-name-030] self-reference only (no other id) does not report against content', async () => {
		const { violations } = await mlRuleTest(rule, '<h2 id="heading" aria-labelledby="heading">Meeting</h2>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-031] self-reference with aria-label and explicit label reports aria-label overriding label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="note">Note</span><input id="field" type="checkbox" aria-label="Item 1" aria-labelledby="field note"><label for="field">Label</label>',
		);
		// Same reason as [no-redundant-accessible-name-026]: aria-label (2D) still wins over content (2F).
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 28,
				raw: '<input id="field" type="checkbox" aria-label="Item 1" aria-labelledby="field note">',
				message: 'The accessible name from "aria-label" overrides "label"',
			},
		]);
	});

	test('[no-redundant-accessible-name-032] self-reference only with aria-label and content reports aria-label overriding content', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button id="button1" aria-label="Item 1" aria-labelledby="button1">×</button>',
		);
		// A bare self-reference must not silence the warning that
		// `<button aria-label="Item 1">×</button>` gets.
		// expect(violations).toStrictEqual([]);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<button id="button1" aria-label="Item 1" aria-labelledby="button1">',
				message: 'The accessible name from "aria-label" overrides "content"',
			},
		]);
	});
});

describe('Options: checkTitleFallback / checkPlaceholderFallback', () => {
	test('[no-redundant-accessible-name-033] title + label, option false (default) — no violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" title="Hint"><label for="x">L</label>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-034] title + label, option true — violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" title="Hint"><label for="x">L</label>',
			{
				rule: { options: { checkTitleFallback: true } },
			},
		);
		expect(violations.length).toBe(1);
	});

	test('[no-redundant-accessible-name-035] placeholder + label, option false (default) — no violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" placeholder="Hint"><label for="x">L</label>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-036] placeholder + label, option true — violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<input id="x" type="text" placeholder="Hint"><label for="x">L</label>',
			{
				rule: { options: { checkPlaceholderFallback: true } },
			},
		);
		expect(violations.length).toBe(1);
	});
});

describe('Edge cases', () => {
	test('[no-redundant-accessible-name-037] empty aria-label="" does not count as a source', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label="">Click</button>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-038] empty aria-labelledby="" does not count as a source', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-labelledby="">Click</button>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-039] aria-labelledby referencing non-existent ID does not count', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-labelledby="nonexistent">Click</button>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-040] mutable attribute (JSX) is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label={label}>Click</button>', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-041] mutable attribute (Vue) is skipped', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><button :aria-label="label">Click</button></template>',
			{
				parser: { '.*': '@markuplint/vue-parser' },
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-042] mutable attribute (Svelte) is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label={label}>Click</button>', {
			parser: { '.*': '@markuplint/svelte-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-043] nameFrom prohibited role (generic) is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="generic" aria-label="X">Text</div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-044] nameFrom prohibited role (presentation) is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="presentation" aria-label="X">Text</div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-045] nameFrom prohibited role (none) is skipped', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="none" aria-label="X">Text</div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-046] nested fieldset — legend belongs to inner fieldset, not outer', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<fieldset aria-label="X"><fieldset><legend>Inner</legend></fieldset></fieldset>',
		);
		// Only aria-label on outer fieldset, no legend as direct child → 0 violations
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-047] a comment is not content that aria-label overrides', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label="Close"><!-- Close --></button>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-048] nested table — caption belongs to inner table, not outer', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table aria-label="X"><tr><td><table><caption>Inner</caption><tr><td>D</td></tr></table></td></tr></table>',
		);
		// Only aria-label on outer table, no caption as direct child → 0 violations
		expect(violations).toStrictEqual([]);
	});
});

describe('the sources are looked for in the tree of the element', () => {
	test('[no-redundant-accessible-name-049] aria-labelledby that refers to an element of the same template is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><input type="text" aria-label="X" aria-labelledby="y"><span id="y">Y</span></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 11,
				raw: '<input type="text" aria-label="X" aria-labelledby="y">',
				message: 'The accessible name from "aria-labelledby" overrides "aria-label"',
			},
		]);
	});

	test('[no-redundant-accessible-name-050] aria-labelledby that refers to an element of another tree is not a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="y">Y</span><template><input type="text" aria-label="X" aria-labelledby="y"></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-051] a label of another tree is not a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<label for="x">L</label><template><input id="x" type="text" aria-label="X"></template>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-052] a label of the same template is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><label for="x">L</label><input id="x" type="text" aria-label="X"></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 35,
				raw: '<input id="x" type="text" aria-label="X">',
				message: 'The accessible name from "aria-label" overrides "label"',
			},
		]);
	});

	test('[no-redundant-accessible-name-053] a value written as code has no character reference to resolve', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<><label htmlFor={"a&b"}>L</label><input id={"a&amp;b"} type="text" aria-label="X" /></>',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('the ancestors are those of the tree of the element', () => {
	const violation = (col: number) => ({
		severity: 'warning',
		line: 1,
		col,
		raw: '<input type="text" aria-label="X">',
		message: 'The accessible name from "aria-label" overrides "label"',
	});

	test('[no-redundant-accessible-name-054] a label that wraps a template is not a source of a control in its content', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<label>L<template><input type="text" aria-label="X"></template></label>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-055] a label that wraps a control in the same template is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><label>L<input type="text" aria-label="X"></label></template>',
		);
		expect(violations).toStrictEqual([violation(19)]);
	});

	test('[no-redundant-accessible-name-056] aria-hidden outside of the content of a template does not hide the control in it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div aria-hidden="true"><template><label>L<input type="text" aria-label="X"></label></template></div>',
		);
		expect(violations).toStrictEqual([violation(43)]);
	});

	test('[no-redundant-accessible-name-057] hidden outside of the content of a template does not hide the control in it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div hidden><template><label>L<input type="text" aria-label="X"></label></template></div>',
		);
		expect(violations).toStrictEqual([violation(31)]);
	});

	test('[no-redundant-accessible-name-058] aria-hidden of the host hides the control in a declarative shadow root', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div aria-hidden="true"><template shadowrootmode="open"><label>L<input type="text" aria-label="X"></label></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});
});

test('[no-redundant-accessible-name-059] the content is a word and is translated, the attribute is shown as written with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="button" aria-label="X"><template shadowrootmode="open"><slot></slot></template>Save</div>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: '「aria-label」によるアクセシブルネームが「内容」を上書きします',
			raw: '<div role="button" aria-label="X">',
		},
	]);
});

test('[no-redundant-accessible-name-060] the names of two attributes are shown as written with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div id="a">A</div><div role="button" aria-labelledby="a" aria-label="X">Save</div>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 20,
			message: '「aria-labelledby」によるアクセシブルネームが「aria-label」を上書きします',
			raw: '<div role="button" aria-labelledby="a" aria-label="X">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 20,
			message: '「aria-labelledby」によるアクセシブルネームが「内容」を上書きします',
			raw: '<div role="button" aria-labelledby="a" aria-label="X">',
		},
	]);
});

test('[no-redundant-accessible-name-061] a component that no pretender resolved renders what is not known', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label><input type="checkbox" aria-label="Notifications" /><Chip label="Notifications" /></label>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-redundant-accessible-name-062] the same text in an element that is known is reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label><input type="checkbox" aria-label="Notifications" /><span>Notifications</span></label>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations.map(violation => violation.message)).toStrictEqual([
		'The accessible name from "aria-label" overrides "label"',
	]);
});

test('[no-redundant-accessible-name-063] the nodes that a slot of a shadow root takes are the content that aria-label overrides', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div role="button" aria-label="X"><template shadowrootmode="open"><slot></slot></template>Save</div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<div role="button" aria-label="X">',
			message: 'The accessible name from "aria-label" overrides "content"',
		},
	]);
});

test('[no-redundant-accessible-name-064] a slot that is not in a shadow root may render anything, so the element is not reported', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="button" aria-label="X"><slot></slot></div>');
	expect(violations).toStrictEqual([]);
});

describe('the content in a branch of a conditional block', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[no-redundant-accessible-name-065] the text in a branch of a conditional block is content that aria-label overrides', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="button" aria-label="X">{#if a}Save{/if}</div>',
			svelte,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<div role="button" aria-label="X">',
				message: 'The accessible name from "aria-label" overrides "content"',
			},
		]);
	});

	test('[no-redundant-accessible-name-066] no branch has content, so aria-label overrides nothing', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="button" aria-label="X">{#if a}<span></span>{/if}</div>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-067] a legend in a branch of a conditional block is a name that aria-label overrides', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<fieldset aria-label="X">{#if a}<legend>Name</legend>{/if}</fieldset>',
			svelte,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<fieldset aria-label="X">',
				message: 'The accessible name from "aria-label" overrides "legend"',
			},
		]);
	});

	test('[no-redundant-accessible-name-068] a caption in a branch of a conditional block is a name that aria-label overrides', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table aria-label="X">{#if a}<caption>Name</caption>{/if}</table>',
			svelte,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				raw: '<table aria-label="X">',
				message: 'The accessible name from "aria-label" overrides "caption"',
			},
		]);
	});
});

describe('an element that a pretender declares', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const heading = {
		selector: 'Heading',
		as: { element: 'div', contents: [{ element: 'h2', attrs: [{ name: 'id', value: 't' }] }] },
	};

	test('[no-redundant-accessible-name-069] whether a reference to what a component renders gives a name is not known, so it is not a source', async () => {
		const declared = await mlRuleTest(
			rule,
			'<><Heading /><button aria-label="Save" aria-labelledby="t" type="button" /></>',
			{
				...jsx,
				pretenders: [heading],
			},
		);
		expect(declared.violations).toStrictEqual([]);
		const written = await mlRuleTest(
			rule,
			'<><h2 id="t">Save</h2><button aria-label="Save" aria-labelledby="t" type="button" /></>',
			jsx,
		);
		expect(written.violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});
});

describe('an aria-labelledby that gives no text', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[no-redundant-accessible-name-070] a reference to an element with no text is not a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="t"></span><button aria-label="Save" aria-labelledby="t" type="button"></button>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-071] one reference that gives text among the ones that give none is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="t"></span><span id="u">Name</span><button aria-label="Save" aria-labelledby="t u" type="button"></button>',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});

	test('[no-redundant-accessible-name-072] a reference to an element whose text is not known is not a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<><span id="t">{x}</span><button aria-label="Save" aria-labelledby="t" type="button" /></>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-073] an id that holds U+00A0 is one token', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="a\u00A0b">Name</span><button aria-label="Save" aria-labelledby="a\u00A0b" type="button"></button>',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});
});

describe('an aria-labelledby with references that give a text by other means', () => {
	test('[no-redundant-accessible-name-074] a reference to an element named by its aria-label is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="t" aria-label="Name" role="img"></span><button aria-label="Save" aria-labelledby="t" type="button"></button>',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});

	test('[no-redundant-accessible-name-075] a reference to a hidden element that has text is a source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="t" hidden>Name</span><button aria-label="Save" aria-labelledby="t" type="button"></button>',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});

	test('[no-redundant-accessible-name-076] a value of U+00A0 only is one id that refers to no element', async () => {
		const nbsp = String.fromCodePoint(160);
		const { violations } = await mlRuleTest(
			rule,
			`<button aria-label="Save" aria-labelledby="${nbsp}" type="button"></button>`,
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('a text that holds non-ASCII white space only is a text', () => {
	test('[no-redundant-accessible-name-077] an aria-labelledby that refers to a text of U+00A0 only overrides aria-label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="t">\u00A0</span> <button aria-label="Save" aria-labelledby="t" type="button"></button>',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-labelledby" overrides "aria-label"',
		]);
	});

	test('[no-redundant-accessible-name-078] an aria-label of U+00A0 only is a source beside the content', async () => {
		const { violations } = await mlRuleTest(rule, '<button aria-label="\u00A0" type="button">Save</button>');
		expect(violations.map(v => v.message)).toStrictEqual([
			'The accessible name from "aria-label" overrides "content"',
		]);
	});
});

describe('every source of U+00A0 only is a source', () => {
	test.each([
		['content', '<button aria-label="Save" type="button">\u00A0</button>'],
		['alt', '<img aria-label="Save" alt="\u00A0">'],
		['value', '<input aria-label="Save" type="button" value="\u00A0">'],
		['title', '<button aria-label="Save" type="button" title="\u00A0"></button>'],
		['placeholder', '<input aria-label="Save" type="text" placeholder="\u00A0">'],
		['legend', '<fieldset aria-label="Save"><legend>\u00A0</legend></fieldset>'],
		['caption', '<table aria-label="Save"><caption>\u00A0</caption></table>'],
	])('[no-redundant-accessible-name-079] %s', async (source, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			rule: { options: { checkTitleFallback: true, checkPlaceholderFallback: true } },
		});
		expect(violations.map(v => v.message)).toStrictEqual([
			`The accessible name from "aria-label" overrides "${source}"`,
		]);
	});
});

/**
 * @see https://wicg.github.io/install-element/#accessibility
 * > Its accessible name comes from user-agent-controlled localized content, not from untrusted author fallback content.
 */
test('[no-redundant-accessible-name-080] the fallback content of install is not a name that aria-label overrides', async () => {
	expect(
		(await mlRuleTest(rule, '<install aria-label="Install app">Get the app</install>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<install role="link" aria-label="Install app">Get the app</install>')).violations,
	).toStrictEqual([]);
});

test('[no-redundant-accessible-name-081] a label of the host names the element that the reference target of its shadow root forwards to', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n">Name</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i" aria-label="Name"></template></x-a>',
			)
		).violations.map(v => v.message),
	).toStrictEqual(['The accessible name from "aria-label" overrides "label"']);
});

test('[no-redundant-accessible-name-082] aria-label + legend (toolbar, whose first child legend names it)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<toolbar aria-label="Main"><legend>Formatting</legend><button>Bold</button></toolbar>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The accessible name from "aria-label" overrides "legend"',
			raw: '<toolbar aria-label="Main">',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<toolbar aria-label="Main"><button>Bold</button></toolbar>')).violations,
	).toStrictEqual([]);
});

// HTML-AAM names a fieldset from its first legend child, and the explainer a toolbar from its first child legend: a later
// legend does not take over an empty first one, unless a conditional block may leave the first one out
test.each([
	'<fieldset aria-label="X"><legend></legend><legend>Name</legend></fieldset>',
	'<toolbar aria-label="X"><legend></legend><legend>Name</legend></toolbar>',
])('[no-redundant-accessible-name-083] an empty first legend is the legend that names the element: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-redundant-accessible-name-084] a legend in the other branch of a conditional block still takes over from an empty one', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<fieldset aria-label="X">{#if a}<legend></legend>{:else}<legend>Name</legend>{/if}</fieldset>',
				{ parser: { '.*': '@markuplint/svelte-parser' } },
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<fieldset aria-label="X">',
			message: 'The accessible name from "aria-label" overrides "legend"',
		},
	]);
});

test('[no-redundant-accessible-name-085] a label is a source only for the control that it labels', async () => {
	expect((await mlRuleTest(rule, '<label>t<input aria-label="x"></label>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			raw: '<input aria-label="x">',
			message: 'The accessible name from "aria-label" overrides "label"',
		},
	]);
	for (const html of [
		'<label for="z">t<input aria-label="x"></label>',
		'<label>t<input><input aria-label="x"></label>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
	expect(
		(
			await mlRuleTest(rule, '<label htmlFor={id}>t<input aria-label="x" /></label>', {
				parser: { '.*': '@markuplint/jsx-parser' },
				specs: { '.*': '@markuplint/react-spec' },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-redundant-accessible-name-086] a label with no text but that of the control is not a source', async () => {
	for (const html of [
		'<label><input aria-label="x"></label>',
		'<label><button aria-label="x"></button></label>',
		'<label for="a"></label><input id="a" aria-label="x">',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
	// The alternative text of an image is a text of the label
	expect(
		(await mlRuleTest(rule, '<label><img src="a" alt="t"><input aria-label="x"></label>')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 29,
			raw: '<input aria-label="x">',
			message: 'The accessible name from "aria-label" overrides "label"',
		},
	]);
});

test('[no-redundant-accessible-name-087] the content that a component does not render is not a source', async () => {
	const pretenders = (slots?: null) => [
		{ selector: 'x-a', as: { element: 'button', inheritAttrs: true, ...(slots === null ? { slots } : {}) } },
	];
	expect(
		(await mlRuleTest(rule, '<x-a aria-label="a">a</x-a>', { pretenders: pretenders(null) })).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<x-a aria-label="a">a</x-a>', { pretenders: pretenders() })).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<x-a aria-label="a">',
			message: 'The accessible name from "aria-label" overrides "content"',
		},
	]);
});

test('[no-redundant-accessible-name-088] `placeholder` is a source only for a control that it applies to', async () => {
	const options = { rule: { options: { checkPlaceholderFallback: true } } };
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" aria-label="a" placeholder="b">', options)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input aria-label="a" placeholder="b">', options)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<input aria-label="a" placeholder="b">',
			message: 'The accessible name from "aria-label" overrides "placeholder"',
		},
	]);
});

test.each([
	['ejs', '<label><% if (a) { %>text<% } else { %><button type="submit">b</button><% } %></label>'],
	[
		'ejs',
		'<label><% if (a) { %><button type="button">On</button><% } else { %><button type="button">Off</button><% } %></label>',
	],
	['ejs', '<label><% if (a) { %><img src="a" alt="b"><% } else { %><button type="button">c</button><% } %></label>'],
	['svelte', '<label>{#if a}text{:else}<button type="submit">b</button>{/if}</label>'],
	['vue', '<template><label><b v-if="a">text</b><button v-else type="submit">b</button></label></template>'],
	['jsx', '<label>{a ? <b>text</b> : <button type="submit">b</button>}</label>'],
])(
	'[no-redundant-accessible-name-089] what is in another branch than the control does not name it: %s %s',
	async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
		expect(violations).toStrictEqual([]);
	},
);

test('[no-redundant-accessible-name-090] what is in the branch of the control names it', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label><% if (a) { %>text<button type="button">b</button><% } else { %>c<% } %></label>',
		{ parser: { '.*': '@markuplint/ejs-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 26,
			raw: '<button type="button">',
			message: 'The accessible name from "label" overrides "content"',
		},
	]);
});

describe('a label is a source when it gives the element a text', () => {
	const OVERRIDDEN = 'The accessible name from "aria-label" overrides "label"';

	test('[no-redundant-accessible-name-091] a label whose text is hidden is not a source', async () => {
		const code = '<label><span aria-hidden="true">*</span><input aria-label="n"></label>';
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	});

	test.each([
		'<input id="x"><label for="x">a<input aria-label="n"></label>',
		'<label for="x">a</label><input id="x"><input id="x" aria-label="n">',
	])('[no-redundant-accessible-name-092] a label that names another control is not a source: %s', async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-093] a text that a branch of a conditional block gives the label is a source', async () => {
		expect(
			(
				await mlRuleTest(rule, '<label>{#if a}Name{/if}<input aria-label="n"></label>', {
					parser: { '.*': '@markuplint/svelte-parser' },
				})
			).violations,
		).toStrictEqual([
			{ severity: 'warning', line: 1, col: 24, message: OVERRIDDEN, raw: '<input aria-label="n">' },
		]);
	});

	test('[no-redundant-accessible-name-094] a label names the control of each branch, and may not name one after a branch', async () => {
		const parser = { '.*': '@markuplint/svelte-parser' };
		const { violations } = await mlRuleTest(
			rule,
			'<label>a{#if b}<input aria-label="x">{:else}<input aria-label="y">{/if}</label>',
			{ parser },
		);
		expect(violations).toStrictEqual([
			{ severity: 'warning', line: 1, col: 16, message: OVERRIDDEN, raw: '<input aria-label="x">' },
			{ severity: 'warning', line: 1, col: 45, message: OVERRIDDEN, raw: '<input aria-label="y">' },
		]);
		expect(
			(
				await mlRuleTest(rule, '<label>a{#if b}<input type="checkbox">{/if}<input aria-label="y"></label>', {
					parser,
				})
			).violations,
		).toStrictEqual([]);
	});

	test('[no-redundant-accessible-name-095] the text of a label around the control is a source beside an empty label that refers to it', async () => {
		expect(
			(await mlRuleTest(rule, '<label for="x"></label><label>a<input id="x" aria-label="n"></label>')).violations,
		).toStrictEqual([
			{ severity: 'warning', line: 1, col: 32, message: OVERRIDDEN, raw: '<input id="x" aria-label="n">' },
		]);
	});

	test.each([
		['a', [{ severity: 'warning', line: 1, col: 52, message: OVERRIDDEN, raw: '<input id="x" aria-label="n">' }]],
		['', []],
	])(
		'[no-redundant-accessible-name-096] of two labels, only the one that is known to name the control is a source, when it has a text: "%s"',
		async (text, expected) => {
			const { violations } = await mlRuleTest(
				rule,
				`<label for="x">${text}</label><label>b{#if c}<input>{/if}<input id="x" aria-label="n"></label>`,
				{ parser: { '.*': '@markuplint/svelte-parser' } },
			);
			expect(violations).toStrictEqual(expected);
		},
	);
});

describe('the `label` of an option and of a group of options', () => {
	const overrides = (winner: string, loser: string) => `The accessible name from "${winner}" overrides "${loser}"`;

	test.each([
		['<select><option aria-label="a" label="b">c</option></select>', 9, [overrides('aria-label', 'label')]],
		['<select><option aria-label="a">c</option></select>', 9, [overrides('aria-label', 'content')]],
		// The content is the value of the option, and no name once it has a `label`
		['<select><option label="Japan">JP</option></select>', 9, []],
		['<select><optgroup aria-label="a" label="b"></optgroup></select>', 9, [overrides('aria-label', 'label')]],
		['<optgroup label="a"><legend>b</legend></optgroup>', 1, [overrides('legend', 'label')]],
	])('[no-redundant-accessible-name-097] %s', async (code, col, messages) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations.map(({ col, message }) => ({ col, message }))).toStrictEqual(
			messages.map(message => ({ col, message })),
		);
	});
});

describe('a text that is not rendered is no source', () => {
	const violation = (raw: string, col: number, winner: string, loser: string) => ({
		severity: 'warning',
		line: 1,
		col,
		message: `The accessible name from "${winner}" overrides "${loser}"`,
		raw,
	});

	test.each([
		'<button aria-label="A"><i aria-hidden="true">y</i></button>',
		'<button aria-label="A"><i hidden>y</i></button>',
		'<button aria-label="A"><i style="display:none">y</i></button>',
		'<button aria-label="A"><i style="visibility:hidden">y<b></b></i></button>',
		'<button aria-label="A"><dialog>y</dialog></button>',
		'<button aria-label="A"><details><summary></summary>y</details></button>',
		'<a href="/" aria-label="A"><svg><style>.a{}</style></svg></a>',
		'<fieldset aria-label="A"><legend><i hidden>y</i></legend></fieldset>',
		'<table aria-label="A"><caption><i hidden>y</i></caption></table>',
		'<button aria-label="A"><template>y</template></button>',
		'<button aria-label="A"><svg><desc>y</desc></svg></button>',
		'<button aria-label="A"><svg><filter id="a"><title>y</title></filter></svg></button>',
	])('[no-redundant-accessible-name-098] %s', async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	});

	test.each([
		['<button aria-label="A">x<i hidden>y</i></button>', '<button aria-label="A">', 1, 'content'],
		['<button aria-label="A"><dialog open>y</dialog></button>', '<button aria-label="A">', 1, 'content'],
		// All of what names the element is read when it is hidden itself
		[
			'<fieldset aria-label="A"><legend style="visibility:hidden">x<b style="visibility:visible"></b></legend></fieldset>',
			'<fieldset aria-label="A">',
			1,
			'legend',
		],
		[
			'<fieldset aria-label="A"><legend hidden><b hidden>x</b></legend></fieldset>',
			'<fieldset aria-label="A">',
			1,
			'legend',
		],
		['<label><dialog>x <input aria-label="A"></dialog></label>', '<input aria-label="A">', 18, 'label'],
	])(
		'[no-redundant-accessible-name-099] a text that is rendered beside it is one: %s',
		async (code, raw, col, loser) => {
			expect((await mlRuleTest(rule, code)).violations).toStrictEqual([violation(raw, col, 'aria-label', loser)]);
		},
	);

	test('[no-redundant-accessible-name-100] what is hidden in a referenced element is no source for an element that is closed with it', async () => {
		const code =
			'<details><summary>S</summary><p id="d"><b hidden>B</b></p><button aria-labelledby="d" aria-label="A"></button></details>';
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
		const outside = '<dialog id="d"><b hidden>B</b></dialog><button aria-labelledby="d" aria-label="A"></button>';
		expect((await mlRuleTest(rule, outside)).violations).toStrictEqual([
			violation('<button aria-labelledby="d" aria-label="A">', 40, 'aria-labelledby', 'aria-label'),
		]);
	});

	test('[no-redundant-accessible-name-101] a text beside the control in a label of a component is one', async () => {
		const code = '<div><label htmlFor={x}>z</label><label><dialog>x <input aria-label="A"/></dialog></label></div>';
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual([violation('<input aria-label="A"/>', 51, 'aria-label', 'label')]);
	});
});

describe('what is not rendered in an element is no source', () => {
	test.each([
		'<button aria-label="A"><video src="a.mp4">x</video></button>',
		'<button aria-label="A"><audio src="a.mp3"><p>x</p></audio></button>',
		'<button aria-label="A"><iframe src="a.html">x</iframe></button>',
		'<button aria-label="A"><meter value="1">x</meter></button>',
		'<button aria-label="A"><progress value="1">x</progress></button>',
		'<button aria-label="A"><object data="a.svg">x</object></button>',
		'<fieldset aria-label="A"><legend><video src="a.mp4">x</video></legend></fieldset>',
	])('[no-redundant-accessible-name-102] %s', async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	});

	test.each([
		'<video src="a.mp4">x</video>y',
		'<canvas>x</canvas>',
		'<object>x</object>',
		'<object data="">x</object>',
	])('[no-redundant-accessible-name-103] but what is rendered is one: %s', async content => {
		const code = `<button aria-label="A">${content}</button>`;
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 1,
				message: 'The accessible name from "aria-label" overrides "content"',
				raw: '<button aria-label="A">',
			},
		]);
	});

	test('[no-redundant-accessible-name-104] nor is what a shadow tree does not render, or renders in such an element', async () => {
		const violations = async (shadowTree: string) => {
			const code = `<button aria-label="A"><x-v><template shadowrootmode="open">${shadowTree}</template>x</x-v></button>`;
			return (await mlRuleTest(rule, code)).violations.map(({ message }) => message);
		};
		expect(await violations('<video><slot></slot></video>')).toStrictEqual([]);
		expect(await violations('<b hidden><slot></slot></b>')).toStrictEqual([]);
		expect(await violations('<b></b>')).toStrictEqual([]);
		const reported = ['The accessible name from "aria-label" overrides "content"'];
		expect(await violations('<b><slot></slot></b>')).toStrictEqual(reported);
		expect(await violations('<b>y</b>')).toStrictEqual(reported);
	});
});

test.each<[string, string[]]>([
	['<button aria-label="A" disabled={a}>B</button>', ['<button aria-label="A" disabled={a}>']],
	['<a href={a} aria-label="A">B</a>', ['<a href={a} aria-label="A">']],
	['<button aria-label="A"><b inert={a}>B</b></button>', []],
	['<button aria-label="A"><b hidden={a}>B</b></button>', []],
	['<button aria-label="A" id={a} aria-pressed={b}>B</button>', ['<button aria-label="A" id={a} aria-pressed={b}>']],
	['<button aria-label={a}>B</button>', []],
	['<button aria-label="A" hidden={a}><b hidden={a}>B</b></button>', []],
])(
	'[no-redundant-accessible-name-105] an attribute that gives no name does not stop the rule when its value is code: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/jsx-parser' },
			specs: { '.*': '@markuplint/react-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);
