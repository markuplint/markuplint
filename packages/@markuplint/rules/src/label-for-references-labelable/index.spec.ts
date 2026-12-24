import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[label-for-references-labelable-001] for attribute references input element', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="u">Username</label><input type="text" id="u">');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-002] no for attribute on label', async () => {
	const { violations } = await mlRuleTest(rule, '<label>Text<input type="text"></label>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-003] for attribute on non-label element ignored', async () => {
	const { violations } = await mlRuleTest(rule, '<output for="x">x</output><input id="x">');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-004] missing target id is left to no-refer-to-non-existent-id', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="missing">Label</label>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-005] labelable target: button', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><button id="a"></button>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-006] labelable target: input (default type)', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><input id="a">');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-007] labelable target: meter', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><meter id="a" value="0"></meter>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-008] labelable target: output', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><output id="a"></output>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-009] labelable target: progress', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><progress id="a"></progress>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-010] labelable target: select', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><select id="a"><option>x</option></select>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-011] labelable target: textarea', async () => {
	const { violations } = await mlRuleTest(rule, '<label for="a">a</label><textarea id="a"></textarea>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-012] duplicate id, first tree-order element is labelable', async () => {
	// Per HTML LS §4.10.4: "the first such element in tree order is the label element's labeled control".
	// The trailing non-labelable element must NOT trigger the rule.
	const { violations } = await mlRuleTest(
		rule,
		'<input id="x"><div id="x">not labelable</div><label for="x">Label</label>',
	);
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-013] for attribute references non-labelable element (preceding div)', async () => {
	// Mirrors tests/external/validator/tests/html/elements/label/for-non-form-control-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<div id="notaformcontrol">Just a div</div><label for="notaformcontrol">Label for non-form-control</label>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 55,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'notaformcontrol',
		},
	]);
});

test('[label-for-references-labelable-014] for attribute references non-labelable element (following div)', async () => {
	// Mirrors tests/external/validator/tests/html/elements/label/for-references-non-labelable-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<label for="target-1">Label</label><div id="target-1">Not a labelable element</div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'target-1',
		},
	]);
});

test('[label-for-references-labelable-015] for attribute references input[type=hidden]', async () => {
	// HTML LS §4.10.2: input is a labelable element only when its type is not in the Hidden state.
	const { violations } = await mlRuleTest(rule, '<label for="h">Label</label><input type="hidden" id="h">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'h',
		},
	]);
});

test('[label-for-references-labelable-016] fires independently for each label sharing a non-labelable target', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="t"></div><label for="t">1</label><label for="t">2</label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 't',
		},
		{
			severity: 'error',
			line: 1,
			col: 55,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 't',
		},
	]);
});

test('[label-for-references-labelable-017] duplicate id, first tree-order element is non-labelable', async () => {
	// Per HTML LS §4.10.4: "the first such element in tree order is the label element's labeled control".
	// A trailing labelable element does NOT rescue the reference; the div wins by tree order.
	const { violations } = await mlRuleTest(
		rule,
		'<div id="x">not labelable</div><input id="x"><label for="x">Label</label>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 58,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'x',
		},
	]);
});

test('[label-for-references-labelable-018] input[TYPE="Hidden"] treated as hidden (ASCII case-insensitive)', async () => {
	// Pins the `[type="hidden" i]` selector: a future refactor dropping the `i` flag or switching
	// to case-sensitive matching would let this test catch it.
	const { violations } = await mlRuleTest(rule, '<label for="h">Label</label><input TYPE="Hidden" id="h">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'h',
		},
	]);
});

test('[label-for-references-labelable-019] Vue dynamic :for binding is skipped', async () => {
	// The `isDynamicValue` guard prevents false positives on framework-parsed attributes whose
	// value is a template expression rather than a static ID reference.
	const { violations } = await mlRuleTest(rule, '<label :for="labelId">x</label><div id="labelId">y</div>', {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-020] unresolved JSX pretender label is skipped', async () => {
	// A JSX component named like an HTML tag but without an `as` prop is an unresolved pretender —
	// its localName does not become `label`, so the rule's localName check short-circuits. This
	// test pins that behavior against future changes to pretender resolution or the localName guard.
	const { violations } = await mlRuleTest(
		rule,
		'<div><Label for="x">Label</Label><div id="x">not labelable</div></div>',
		{
			parser: { '.*': '@markuplint/jsx-parser' },
		},
	);
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-021] the target is looked for in the tree of the label', async () => {
	const { violations } = await mlRuleTest(rule, '<template><label for="a"></label><div id="a"></div></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			raw: 'a',
			message: 'The "for" attribute of the "label" element must reference a labelable element',
		},
	]);
});

test('[label-for-references-labelable-022] an id in another tree is not the target', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"></div><template><label for="a"></label></template>');
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-023] the id is compared after the character references are resolved', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="&#97;"></div><label for="a"></label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			raw: 'a',
			message: 'The "for" attribute of the "label" element must reference a labelable element',
		},
	]);
});

test('[label-for-references-labelable-024] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="x"></div><label for="x">a</label>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: '「label」要素の「for」属性は、ラベル付け可能な要素を参照するべきです',
			raw: 'x',
		},
	]);
});

test('[label-for-references-labelable-025] the element that a pretender declares is judged by what it is declared as', async () => {
	const options = (element: string) => ({
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Field',
				as: { element: 'div', contents: [{ element, attrs: [{ name: 'id', value: 'x' }] }] },
			},
		],
	});
	const source = '<><Field /><label for="x">a</label></>';
	expect((await mlRuleTest(rule, source, options('textarea'))).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, source, options('div'))).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'x',
		},
	]);
});

test('[label-for-references-labelable-026] an input whose type is known only when it is rendered may be labelable', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<><input type={t} id="x" /><label for="x">a</label></>', jsx)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<><input type="hidden" id="x" /><label for="x">a</label></>', jsx)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 45,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'x',
		},
	]);
});

test.each(['open', 'closed'])(
	'[label-for-references-labelable-027] a reference to a host whose %s shadow root has a reference target is forwarded: not reported',
	async mode => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<label for="n">a</label><x-a id="n"><template shadowrootmode="${mode}" shadowrootreferencetarget="i"><input id="i"></template></x-a>`,
				)
			).violations,
		).toStrictEqual([]);
	},
);

test('[label-for-references-labelable-028] a reference to a host whose shadow root has no reference target is still checked', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n">a</label><x-a id="n"><template shadowrootmode="open"><input id="i"></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'n',
		},
	]);
});

test.each([
	'<label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget=""><input id="i"></template></x-a>',
	'<label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget><input id="i"></template></x-a>',
	'<label for="n">a</label><x-a id="n"><template shadowrootreferencetarget="i"><input id="i"></template></x-a>',
])(
	'[label-for-references-labelable-029] a reference to a host is not forwarded when its reference target is empty or its template attaches no shadow root: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 13,
				message: 'The "for" attribute of the "label" element must reference a labelable element',
				raw: 'n',
			},
		]);
	},
);

test('[label-for-references-labelable-030] a reference to a host is judged by the element that the reference target names', async () => {
	// A reference target that is an element in the shadow root, but not a labelable one
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="d"><div id="d"></div></template></x-a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'n',
		},
	]);
	// A chain of reference targets ends at the labelable element
	expect(
		(
			await mlRuleTest(
				rule,
				'<label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="m"><x-b id="m"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i"></template></x-b></template></x-a>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[label-for-references-labelable-031] a reference to a host whose reference target, or whose shadow root, is known only when it is rendered is not judged', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(
			await mlRuleTest(
				rule,
				'<><label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget={t}><input id="i" /></template></x-a></>',
				config,
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<><label for="n">a</label><x-a id="n"><template shadowrootmode={m} shadowrootreferencetarget="i"><input id="i" /></template></x-a></>',
				config,
			)
		).violations,
	).toStrictEqual([]);
	// The same markup with the mode written out is judged: the reference goes to the labelable input
	expect(
		(
			await mlRuleTest(
				rule,
				'<><label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i" /></template></x-a></>',
				config,
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<><label for="n">a</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget=""><input id="i" /></template></x-a></>',
				config,
			)
		).violations.length,
	).toBe(1);
});

test('[label-for-references-labelable-032] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="d"></div><x-label as="label" for="d">a</x-label>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'd',
		},
	]);
});

test('[label-for-references-labelable-033] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><Label as="label" for="d">a</Label></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[label-for-references-labelable-034] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="d"></div><x-label for="d">a</x-label>', {
		pretenders: [{ selector: 'x-label', as: { element: 'label', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'd',
		},
	]);
});

test('[label-for-references-labelable-035] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<><div id="d" /><label for="d" {...props}>a</label></>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<label for="a">b</label><svg><button id="a"></button></svg>',
		{ rule: true },
		[
			{
				severity: 'error',
				message: 'The "for" attribute of the "label" element must reference a labelable element',
				line: 1,
				col: 13,
				raw: 'a',
			},
		],
	],
	['<label for="a">b</label><button id="a"></button>', { rule: true }, []],
])(
	'[label-for-references-labelable-036] an element of SVG that has the name of a control is not labelable: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[label-for-references-labelable-037] an id is looked for in the component of the label first, and in the others of the file when it has none', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const other = 'const A = () => <div id="d" />;';
	expect(
		(await mlRuleTest(rule, `${other} const B = () => <p><label for="d">a</label><input id="d" /></p>;`, jsx))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, `${other} const B = () => <label for="d">a</label>;`, jsx)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 61,
			message: 'The "for" attribute of the "label" element must reference a labelable element',
			raw: 'd',
		},
	]);
});

test.each([
	['svelte', '<label for="x">a</label><svelte:element this={multiline ? "textarea" : "input"} id="x" />'],
	['svelte', '<label for="x">a</label><svelte:component this={Field} id="x" />'],
	['pug', 'label(for="x") a\n#{multiline ? "textarea" : "input"}#x'],
	['pug', 'label(for="x") a\n+field(id="x")'],
	['jsx', '<><label htmlFor="x">a</label><Field id="x" /></>'],
	['vue', '<template><label for="x">a</label><MyField id="x" /></template>'],
])(
	'[label-for-references-labelable-038] an element or a component whose element is not told may be a labelable one: %s: %s',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual([]);
	},
);
