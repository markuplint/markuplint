import type { Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[label-no-multiple-controls-001] empty label', async () => {
	const { violations } = await mlRuleTest(rule, '<label>Name</label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-002] one input', async () => {
	const { violations } = await mlRuleTest(rule, '<label>Name <input type="text"></label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-003] meter alone', async () => {
	const { violations } = await mlRuleTest(rule, '<label>Score <meter value="3" max="10">3</meter></label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-004] two inputs', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label>Name: <input type="text" name="first"> <input type="text" name="last"></label>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw: '<input type="text" name="last">',
		},
	]);
});

test('[label-no-multiple-controls-005] mixed control types', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label>Score <progress value="50" max="100">50</progress> <input type="number"></label>',
	);
	expect(violations.length).toBe(1);
	expect(violations[0]?.line).toBe(1);
	// `<input type="number">` follows the closing </progress>; pin position so a future
	// scope/serialisation change is caught here rather than only on the bench.
	expect(violations[0]?.col).toBe(59);
});

test('[label-no-multiple-controls-006] three controls reports two excess', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<label><input> <select><option>x</option></select> <textarea></textarea></label>',
	);
	expect(violations.length).toBe(2);
	expect(violations.map(v => v.col)).toStrictEqual([16, 52]);
});

test('[label-no-multiple-controls-007] for references external labelable, no descendant control', async () => {
	const { violations } = await mlRuleTest(rule, '<input id="x"><label for="x">Name</label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-008] for external labelable with descendant control', async () => {
	const { violations } = await mlRuleTest(rule, '<input id="x"><label for="x"><input></label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 30,
			message:
				'The "label" element must not contain a form-control descendant when the "for" attribute references an external labelable element',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-009] for external labelable with multiple descendant controls reports all', async () => {
	const { violations } = await mlRuleTest(rule, '<input id="x"><label for="x"><input><textarea></textarea></label>');
	expect(violations.length).toBe(2);
	expect(violations.map(v => v.raw)).toStrictEqual(['<input>', '<textarea>']);
});

test('[label-no-multiple-controls-010] for target is non-labelable falls back to internal rule', async () => {
	// `for` points at a non-labelable element (`<div>`), so the label is not bound to an
	// external labeled control. The single descendant is permitted; `label-for-references-labelable`
	// separately reports the non-labelable target.
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><label for="x"><input></label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-011] for target is missing falls back to internal rule', async () => {
	// Missing target is reported by `no-refer-to-non-existent-id`; the single descendant
	// remains valid under this rule.
	const { violations } = await mlRuleTest(rule, '<label for="missing"><input></label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-012] for target is a descendant with matching id', async () => {
	// Same-tree lookup finds the descendant itself as the labeled control, so no violation.
	const { violations } = await mlRuleTest(rule, '<label for="x"><input id="x"></label>');
	expect(violations.length).toBe(0);
});

test('[label-no-multiple-controls-013] Vue dynamic :for binding is skipped for the external-target branch', async () => {
	// A dynamic `:for` cannot be resolved statically; the rule must not decide "external
	// labeled control" on a template expression. The label is treated as if `for` were
	// absent, and the single descendant is permitted.
	const { violations } = await mlRuleTest(rule, '<input id="x"><label :for="labelId"><input></label>', {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-no-multiple-controls-014] unresolved JSX pretender label is skipped', async () => {
	// A JSX component named like an HTML tag but without an `as` prop is an unresolved pretender —
	// its localName does not become `label`, so the rule's localName check short-circuits. Mirrors
	// the sibling `[label-for-references-labelable-020]` fixture.
	const { violations } = await mlRuleTest(rule, '<div><input id="x"/><Label htmlFor="x"><input/></Label></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-no-multiple-controls-015] an id in another tree is not the labeled control of a label', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input id="x"><template><label for="x"><input><input></label></template>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			raw: '<input>',
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
		},
	]);
});

test('[label-no-multiple-controls-016] a control in the content of a template under the label is not its descendant', async () => {
	const { violations } = await mlRuleTest(rule, '<label><input><template><input></template></label>');
	expect(violations).toStrictEqual([]);
});

test('[label-no-multiple-controls-017] more than one control is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<label><input><input></label>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message:
				'「label」要素に含められるフォームコントロールの子孫は1つまでです(button, input, meter, output, progress, select, textarea)',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-018] an external control is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input id="x"><label for="x"><input></label>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 30,
			message:
				'「for」属性が外部のラベル付け可能な要素を参照している場合、「label」要素はフォームコントロールの子孫を含むべきではありません',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-019] a label of a host whose shadow root forwards the reference is for the element that the reference target names', async () => {
	// The reference is forwarded to the input of the shadow root, which is a labelable element outside the label
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n">F<input></label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i"></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message:
				'The "label" element must not contain a form-control descendant when the "for" attribute references an external labelable element',
			raw: '<input>',
		},
	]);
	// The element that it names is not in the shadow root: whether the label has an external control is not known, and
	// the second control is one too many either way
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n"><input><input></label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="nothere"><input id="i"></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-020] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-label as="label"><input><input></x-label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-021] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<><input id="x" /><Label as="label" for="x"><input /></Label></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-no-multiple-controls-022] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<x-label><input><input></x-label>', {
		pretenders: [{ selector: 'x-label', as: { element: 'label', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw: '<input>',
		},
	]);
});

test('[label-no-multiple-controls-023] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><input id="x" /><label for="x" {...props}><input /></label></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-no-multiple-controls-024] a control that the pretender declares in the contents of the label is one of its controls', async () => {
	const { violations } = await mlRuleTest(rule, '<Field><select /></Field>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Field',
				as: { element: 'label', inheritAttrs: true, contents: [{ element: 'input' }, { slot: true }] },
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw: '<select />',
		},
	]);
});

test.each([
	[
		'<label><input><input class="x"><input></label>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'error',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 32,
				raw: '<input>',
			},
		],
	],
	['<label><input><input></label>', { rule: true, nodeRule: [{ selector: 'label', rule: false }] }, []],
	[
		'<label><input><input></label>',
		{ rule: false, nodeRule: [{ selector: 'label', rule: { severity: 'info' as const } }] },
		[
			{
				severity: 'info',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 15,
				raw: '<input>',
			},
		],
	],
	[
		'<input id="a"><label for="a"><input class="x"><input></label>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'error',
				message:
					'The "label" element must not contain a form-control descendant when the "for" attribute references an external labelable element',
				line: 1,
				col: 47,
				raw: '<input>',
			},
		],
	],
])(
	'[label-no-multiple-controls-025] nodeRules turn the rule off for a control or the label: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<label>{#if a}<input>{:else}<select></select>{/if}</label>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	['<label>{a ? <input /> : <select />}</label>', { rule: true, parser: { '.*': '@markuplint/jsx-parser' } }, []],
	[
		'<label>{#if a}<input>{/if}<select></select></label>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[
			{
				severity: 'error',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 27,
				raw: '<select>',
			},
		],
	],
])(
	'[label-no-multiple-controls-026] controls of different branches are not rendered together: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<label>a<input type="hidden"><input></label>', { rule: true }, []],
	['<label>a<svg><button></button></svg><input></label>', { rule: true }, []],
	[
		'<label><input><svg><button></button></svg><input></label>',
		{ rule: true },
		[
			{
				severity: 'error',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 43,
				raw: '<input>',
			},
		],
	],
])('[label-no-multiple-controls-027] what is not labelable is not counted: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<label>a <% if (a) { %><input name="b"><% } else { %><input name="c"><% } %></label>', []],
	[
		'<label>a <% if (a) { %><input name="b"><% } %><input></label>',
		[
			{
				severity: 'error',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 47,
				raw: '<input>',
			},
		],
	],
	[
		'<% if (a) { %><label class="b"><% } else { %><label><% } %>c <input name="d"><input></label>',
		[
			{
				severity: 'error',
				message:
					'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
				line: 1,
				col: 78,
				raw: '<input>',
			},
		],
	],
])('[label-no-multiple-controls-028] controls in the branches of a template language: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(expected);
});

test('[label-no-multiple-controls-029] a hidden input is not a control that a label names', async () => {
	for (const code of [
		'<label>a<input type="hidden" name="a"><input type="checkbox" name="a"></label>',
		'<label>a<input type="checkbox" name="a"><input type="HIDDEN" name="a"></label>',
		'<input id="x"><label for="x">a<input type="hidden" name="a"></label>',
	]) {
		expect((await mlRuleTest(rule, code)).violations, code).toStrictEqual([]);
	}
});

test.each([
	['svelte', '<label>{#if a}<input>{:else}<select></select>{/if}</label>'],
	['svelte', '<label>{#await a}<input>{:then b}<select></select>{/await}</label>'],
	['vue', '<template><label><input v-if="a"><select v-else></select></label></template>'],
	['jsx', '<label>{a ? <input /> : <select />}</label>'],
	['jsx', '<label>{a && <input />}{!a && <select />}</label>'],
	['astro', '<label>{a ? <input /> : <select />}</label>'],
	['pug', 'label\n  if a\n    input\n  else\n    select'],
	['erb', '<label><% if a %><input><% else %><select></select><% end %></label>'],
	['php', '<label><?php if ($a): ?><input><?php else: ?><select></select><?php endif; ?></label>'],
])(
	'[label-no-multiple-controls-030] two controls of which one or the other may be rendered (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test.each([
	['svelte', '<label>{#if a}<input>{/if}<select></select></label>', '<select>'],
	['svelte', '<label>{#if a}<input>{/if}{#if b}<select></select>{/if}</label>', '<select>'],
	['svelte', '<label><select></select>{#if a}<input>{/if}</label>', '<input>'],
	['svelte', '<label>{#if a}<input><select></select>{/if}</label>', '<select>'],
	['svelte', '<label>{#each as as a}<input><select></select>{/each}</label>', '<select>'],
	['vue', '<template><label><input v-if="a"><select></select></label></template>', '<select>'],
	['jsx', '<label>{a && <input />}<select></select></label>', '<select>'],
	['jsx', '<label>{a && <><input /><select></select></>}</label>', '<select>'],
	['erb', '<label><% if a %><input><% end %><select></select></label>', '<select>'],
	['erb', '<label><%= a %><input><%= a %><select></select><%= a %></label>', '<select>'],
])('[label-no-multiple-controls-031] two controls that a render has together (%s: %s)', async (language, code, raw) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	const { violations } = await mlRuleTest(rule, code, { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: code.indexOf(raw) + 1,
			message:
				'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)',
			raw,
		},
	]);
});

test('[label-no-multiple-controls-032] the controls in the label that a component renders its children in are counted', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Field', as: { element: 'div', contents: [{ element: 'label', contents: [{ slot: true }] }] } },
			{
				selector: 'Check',
				as: {
					element: 'label',
					inheritAttrs: true,
					contents: [{ element: 'input' }, { element: 'span', contents: [{ slot: true }] }],
				},
			},
		] satisfies Pretender[],
	};
	const message =
		'The "label" element may contain at most one form-control descendant (button, input, meter, output, progress, select, or textarea)';
	expect((await mlRuleTest(rule, '<Field><input /></Field>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Field><input /><select /></Field>', options)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 17, message, raw: '<select />' },
	]);
	expect((await mlRuleTest(rule, '<Check>Name</Check>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Check><select /></Check>', options)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 8, message, raw: '<select />' },
	]);
	const nodeRule = [{ selector: 'Check', rule: false }];
	expect((await mlRuleTest(rule, '<Check><select /></Check>', { ...options, nodeRule })).violations).toStrictEqual(
		[],
	);
});
