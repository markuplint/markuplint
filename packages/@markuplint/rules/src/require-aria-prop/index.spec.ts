import { mlRuleTest } from 'markuplint';
import { expect, test } from 'vitest';

import rule from './index.js';

test('[require-aria-prop-001] no role, no required props', async () => {
	expect((await mlRuleTest(rule, '<div></div>')).violations).toStrictEqual([]);
});

test('[require-aria-prop-002] role with required props present', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="slider" aria-valuenow="50" aria-valuemin="0" aria-valuemax="100"></div>'))
			.violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-003] role missing required prop', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="slider"></div>');
	expect(violations.length).toBeGreaterThanOrEqual(1);
	expect(violations[0]!.severity).toBe('error');
});

test('[require-aria-prop-004] non-focusable separator does not require aria-valuenow', async () => {
	expect((await mlRuleTest(rule, '<div role="separator"></div>')).violations).toStrictEqual([]);
});

test('[require-aria-prop-005] separator with tabindex="0" requires aria-valuenow', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="0"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "separator" role',
			raw: '<div role="separator" tabindex="0">',
		},
	]);
});

test('[require-aria-prop-006] focusable separator with aria-valuenow is valid', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="separator" tabindex="0" aria-valuenow="50"></div>')).violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-007] button with role="separator" requires aria-valuenow (button is interactive)', async () => {
	const { violations } = await mlRuleTest(rule, '<button role="separator">Drag</button>');
	expect(violations.length).toBeGreaterThanOrEqual(1);
	expect(violations[0]!.message).toContain('aria-valuenow');
});

test('[require-aria-prop-008] separator with tabindex="-1" still requires aria-valuenow', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="-1"></div>');
	expect(violations.length).toBeGreaterThanOrEqual(1);
	expect(violations[0]!.message).toContain('aria-valuenow');
});

test('[require-aria-prop-009] hr with explicit role="separator" is valid (not focusable)', async () => {
	expect((await mlRuleTest(rule, '<hr role="separator">')).violations).toStrictEqual([]);
});

test('[require-aria-prop-010] non-focusable separator is valid pinned to ARIA 1.2', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator"></div>', {
		rule: { options: { version: '1.2' } },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-aria-prop-011] focusable separator pinned to ARIA 1.2 reports missing aria-valuenow', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="0"></div>', {
		rule: { options: { version: '1.2' } },
	});
	expect(violations.length).toBeGreaterThanOrEqual(1);
	expect(violations.some(v => v.message.includes('aria-valuenow'))).toBe(true);
});

test('[require-aria-prop-012] separator with contenteditable requires aria-valuenow', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" contenteditable>x</div>');
	expect(violations.length).toBeGreaterThanOrEqual(1);
	expect(violations[0]!.message).toContain('aria-valuenow');
});

test('[require-aria-prop-013] upper-case required props satisfy the requirement like lower-case ones', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="slider" ARIA-VALUENOW="50" ARIA-VALUEMIN="0" ARIA-VALUEMAX="100"></div>'))
			.violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-014] a missing required prop is reported with an upper-case unrelated aria-*', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="slider" ARIA-LABEL="x"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "slider" role',
			raw: '<div role="slider" ARIA-LABEL="x">',
		},
	]);
});

test('[require-aria-prop-015] JSX: an upper-case required prop on an HTML element satisfies the requirement', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, '<div role="separator" tabindex="0" ARIA-VALUENOW="50" />', { parser })).violations,
	).toStrictEqual([]);

	// Control: without the prop the same element is reported
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="0" />', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "separator" role',
			raw: '<div role="separator" tabindex="0" />',
		},
	]);
});

test('[require-aria-prop-016] JSX: an upper-case required prop on an svg element does not satisfy the requirement', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<svg role="separator" tabindex="0" ARIA-VALUENOW="50" />', {
		parser,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "separator" role',
			raw: '<svg role="separator" tabindex="0" ARIA-VALUENOW="50" />',
		},
	]);

	// Control: the lower-case name satisfies it on the same element
	const control = await mlRuleTest(rule, '<svg role="separator" tabindex="0" aria-valuenow="50" />', { parser });
	expect(control.violations).toStrictEqual([]);
});

test('[require-aria-prop-017] a role that ARIA in HTML does not permit still requires its props, as user agents expose it', async () => {
	const { violations } = await mlRuleTest(rule, '<h1 role="checkbox">Agree</h1>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-checked" ARIA state on the "checkbox" role',
			raw: '<h1 role="checkbox">',
		},
	]);
});

test('[require-aria-prop-018] an attribute that the framework does not output is not the required property', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="checkbox" aria-checked={null}></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-checked" ARIA state on the "checkbox" role',
			raw: '<div role="checkbox" aria-checked={null}>',
		},
	]);
});

test('[require-aria-prop-019] code that is not a literal may be the property', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="checkbox" aria-checked={cond}></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-aria-prop-020] of two `role` attributes, the one that the element has is checked', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	// The later `role` is the role in JSX: `button` requires no state
	expect((await mlRuleTest(rule, '<div role="checkbox" role="button" />', { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div role="button" role="checkbox" />', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-checked" ARIA state on the "checkbox" role',
			raw: '<div role="button" role="checkbox" />',
		},
	]);
});

test('[require-aria-prop-021] an explicit role that is the implicit role requires no property', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="number" role="spinbutton" max="10" min="0">', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<div role="menuitemradio" tabindex="0">a</div>',
		'1.2',
		'Require the "aria-checked" ARIA state on the "menuitemradio" role',
		'<div role="menuitemradio" tabindex="0">',
	],
	[
		'<div role="menuitemcheckbox" tabindex="0">a</div>',
		'1.1',
		'Require the "aria-checked" ARIA state on the "menuitemcheckbox" role',
		'<div role="menuitemcheckbox" tabindex="0">',
	],
])(
	'[require-aria-prop-022] a subclass role requires what its superclass requires: %s (ARIA %s)',
	async (code, version, message, raw) => {
		const options = { version: version as '1.1' | '1.2' };
		expect((await mlRuleTest(rule, code, { rule: { value: true, options } })).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message, raw },
		]);
	},
);

test('[require-aria-prop-023] a condition of the superclass goes with the property it requires', async () => {
	expect((await mlRuleTest(rule, '<hr role="doc-pagebreak" aria-label="page 1">')).violations).toStrictEqual([]);
});

test('[require-aria-prop-024] a treeitem requires aria-selected in ARIA 1.2, as its superclass option does', async () => {
	const { violations } = await mlRuleTest(rule, '<ul role="tree"><li role="treeitem" tabindex="0">a</li></ul>', {
		rule: { value: true, options: { version: '1.2' } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'Require the "aria-selected" ARIA state on the "treeitem" role',
			raw: '<li role="treeitem" tabindex="0">',
		},
	]);
});

test('[require-aria-prop-025] a non-focusable separator requires no property in ARIA 1.1', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator"></div>', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-aria-prop-026] a focusable separator requires aria-valuenow but not aria-valuemin / aria-valuemax in ARIA 1.1', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="0"></div>', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "separator" role',
			raw: '<div role="separator" tabindex="0">',
		},
	]);
});

test('[require-aria-prop-027] a focusable separator with aria-valuenow is valid in ARIA 1.1', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="separator" tabindex="0" aria-valuenow="5"></div>', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-aria-prop-028] a button with role="separator" requires only aria-valuenow in ARIA 1.1 (button is interactive)', async () => {
	const { violations } = await mlRuleTest(rule, '<button role="separator">Drag</button>', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-valuenow" ARIA property on the "separator" role',
			raw: '<button role="separator">',
		},
	]);
});

test.each(['1.1', '1.3'] as const)(
	'[require-aria-prop-029] a focusable hr, whose implicit role is separator, requires no property (ARIA %s)',
	async version => {
		const { violations } = await mlRuleTest(rule, '<hr tabindex="0">', { rule: { options: { version } } });
		expect(violations).toStrictEqual([]);
	},
);

test('[require-aria-prop-030] a command with no aria-expanded mapping does not stand for the aria-expanded of a combobox button', async () => {
	expect(
		(await mlRuleTest(rule, '<button role="combobox" commandfor="m" command="show-modal">x</button>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-expanded" ARIA state on the "combobox" role',
			raw: '<button role="combobox" commandfor="m" command="show-modal">',
		},
	]);
});

test('[require-aria-prop-031] a popover command stands for the aria-expanded of a combobox button', async () => {
	expect(
		(await mlRuleTest(rule, '<button role="combobox" commandfor="m" command="toggle-popover">x</button>'))
			.violations,
	).toStrictEqual([]);
});

test.each([
	'<button role="combobox" commandfor="m" command={cmd}>x</button>',
	'<button role="combobox" {...p} commandfor="m">x</button>',
])(
	'[require-aria-prop-032] a command known only at run time may stand for the aria-expanded of a combobox button: %s',
	async html => {
		expect((await mlRuleTest(rule, html, { parser: { '.*': '@markuplint/jsx-parser' } })).violations).toStrictEqual(
			[],
		);
	},
);

test('[require-aria-prop-033] a type known only at run time may make checked stand for the aria-checked of a switch', async () => {
	expect(
		(
			await mlRuleTest(rule, '<input type={t} role="switch" checked />', {
				parser: { '.*': '@markuplint/jsx-parser' },
			})
		).violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-034] defaultindeterminate, a proposal, gives the aria-checked of a menuitemcheckbox', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" role="menuitemcheckbox" defaultindeterminate>')).violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-035] a switch with defaultindeterminate is unchecked without checked, which gives its aria-checked', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" role="switch" defaultindeterminate>')).violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-036] a menuitemcheckbox element gives its aria-checked whether its role is written or not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitemcheckbox role="menuitemcheckbox">A</menuitemcheckbox><menuitemcheckbox>B</menuitemcheckbox><menuitemradio role="menuitemradio" aria-checked="true">C</menuitemradio></menubar></div>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[require-aria-prop-037] a required state that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<div {...props} role="checkbox" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-aria-prop-038] a required state that a component whose `as` attribute names the element may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="div" role="checkbox" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	'<input type="checkbox" role="switch">',
	'<input type="checkbox" role="switch" aria-checked="false">',
	'<input type="checkbox" role="menuitemcheckbox">',
	'<input type="radio" role="menuitemradio">',
	'<input type="checkbox" role="checkbox">',
	'<input type="radio" role="radio">',
	'<h1 role="heading">a</h1>',
	'<select role="combobox"><option>a</option></select>',
	'<input type="range" role="slider">',
	// A radio button is unchecked as well, though ARIA in HTML lets `checked` stand for the state of a `menuitemradio` alone
	'<input type="radio" role="switch">',
])('[require-aria-prop-039] a state that the element gives itself is not required to be written: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<div role="switch"></div>', 'aria-checked', 'state', 'switch'],
	['<div role="heading"></div>', 'aria-level', 'property', 'heading'],
	['<input type="text" role="switch">', 'aria-checked', 'state', 'switch'],
	['<input type="checkbox" role="slider">', 'aria-valuenow', 'property', 'slider'],
])('[require-aria-prop-040] a state that the element does not give is required: %s', async (html, name, type, role) => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: `Require the "${name}" ARIA ${type} on the "${role}" role`,
			raw: html.slice(0, html.indexOf('>') + 1),
		},
	]);
});

test.each(['<input type={t} role="switch" />', '<input type={t} role="slider" />'])(
	'[require-aria-prop-041] a type known only at run time may give the state: %s',
	async html => {
		expect((await mlRuleTest(rule, html, { parser: { '.*': '@markuplint/jsx-parser' } })).violations).toStrictEqual(
			[],
		);
	},
);

test('[require-aria-prop-042] a property that a native attribute gives does not hide another that is missing', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="range" role="scrollbar" value="5">', {
		rule: { options: { version: '1.2' } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require the "aria-controls" ARIA property on the "scrollbar" role',
			raw: '<input type="range" role="scrollbar" value="5">',
		},
	]);
});

test.each([
	['@markuplint/jsx-parser', '@markuplint/react-spec', '<input type="checkbox" role="switch" defaultChecked />'],
	[
		'@markuplint/vue-parser',
		'@markuplint/vue-spec',
		'<template><input type="checkbox" role="switch" v-model="a"></template>',
	],
	['@markuplint/svelte-parser', '@markuplint/svelte-spec', '<input type="checkbox" role="switch" bind:group={a} />'],
])(
	'[require-aria-prop-043] checked gives the state where code decides the checkedness: %s',
	async (parser, specs, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser }, specs: { '.*': specs } });
		expect(violations).toStrictEqual([]);
	},
);
