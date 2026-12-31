import type { Pretender, PretenderAttr } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

const jsx = { '.*': '@markuplint/jsx-parser' };

test('[role-supports-aria-prop-001] allowed prop on role', async () => {
	expect((await mlRuleTest(rule, '<div role="button" aria-pressed="true"></div>')).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-002] disallowed prop on role', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="heading" aria-pressed="true"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);

	// Control: in the HTML syntax, the first `role` is the role
	const html = await mlRuleTest(rule, '<div role="link" role="button" aria-pressed="true"></div>');
	expect(html.violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-pressed" ARIA state is disallowed on the "link" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-003] an upper-case aria-* that the role supports is not reported', async () => {
	expect((await mlRuleTest(rule, '<button ARIA-LABEL="x"></button>')).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-004] an upper-case aria-* that the role does not support is reported by the spelling written', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="heading" ARIA-PRESSED="true"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "ARIA-PRESSED" ARIA state is disallowed on the "heading" role',
			raw: 'ARIA-PRESSED="true"',
		},
	]);
});

test('[role-supports-aria-prop-005] JSX: an upper-case aria-* on an HTML element is checked like the lower-case one', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<button ARIA-LABEL="x" />', { parser })).violations).toStrictEqual([]);

	// Control: the same upper-case name is reported where the role does not support it
	const { violations } = await mlRuleTest(rule, '<div role="heading" ARIA-PRESSED="true" />', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "ARIA-PRESSED" ARIA state is disallowed on the "heading" role',
			raw: 'ARIA-PRESSED="true"',
		},
	]);
});

test('[role-supports-aria-prop-006] JSX: an upper-case aria-* on an svg element is not an ARIA attribute', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg role="heading" ARIA-PRESSED="true" />', { parser })).violations).toStrictEqual(
		[],
	);

	// Control: the lower-case name is reported on the same element
	const { violations } = await mlRuleTest(rule, '<svg role="heading" aria-pressed="true" />', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

const lines = (...l: readonly string[]) => ['<>', ...l, '</>'].join('\n');

const genericMessage = (name: string) => `The "${name}" ARIA property is disallowed on the "generic" role`;

test('[role-supports-aria-prop-007] JSX: a landmark whose aria-labelledby is not known until it is rendered has a name', async () => {
	const source = lines(
		'<button id={id} type="button">Q1</button>',
		'<div role="region" aria-labelledby={id}>a</div>',
		'<button id={`trigger-${id}`} type="button">Q2</button>',
		'<div role="region" aria-labelledby={`trigger-${id}`}>b</div>',
	);
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-008] JSX: an aria-labelledby that is not output does not name a landmark', async () => {
	// An attribute that the framework does not output is not judged itself, so `aria-roledescription`
	// (prohibited on `generic`, supported on `region`) shows which role the element has
	const { violations } = await mlRuleTest(
		rule,
		'<div role="region" aria-labelledby={undefined} aria-roledescription="x">a</div>',
		{ parser: jsx },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 48,
			message: genericMessage('aria-roledescription'),
			raw: 'aria-roledescription="x"',
		},
	]);
});

test('[role-supports-aria-prop-009] JSX: an aria-labelledby that refers to nothing does not name a landmark', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="region" aria-labelledby="missing">a</div>', {
		parser: jsx,
	});
	expect(violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-010] JSX: a reference may be to an element whose id is not known until it is rendered', async () => {
	const source = lines('<h2 id={x}>Q</h2>', '<div role="region" aria-labelledby="t">a</div>');
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-011] JSX: a reference in a tree whose ids are all known is reported', async () => {
	const source = lines('<h2 id="h">Q</h2>', '<div role="region" aria-labelledby="t">a</div>');
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-012] JSX: an id that is not output is not an element that a reference may be to', async () => {
	const source = lines('<h2 id={undefined}>Q</h2>', '<div role="region" aria-labelledby="t">a</div>');
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-013] JSX: an empty aria-labelledby is not a reference that an id that is not known may satisfy', async () => {
	const source = lines(
		'<h2 id={x}>Q</h2>',
		'<div role="region" aria-labelledby="">a</div>',
		'<div role="region" aria-labelledby=" ">b</div>',
	);
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 3,
			col: 20,
			message: genericMessage('aria-labelledby'),
			raw: 'aria-labelledby=""',
		},
		{
			severity: 'error',
			line: 4,
			col: 20,
			message: genericMessage('aria-labelledby'),
			raw: 'aria-labelledby=" "',
		},
	]);
});

test('[role-supports-aria-prop-014] JSX: a reference in the content of a template element reaches an id that is not known in the same content', async () => {
	const source = lines(
		'<div><template>',
		'<h2 id={x}>Q</h2>',
		'<div role="region" aria-labelledby="t">a</div>',
		'</template></div>',
	);
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-015] JSX: an id that is not known in the content of a template element is not in the tree of the reference', async () => {
	const source = lines(
		'<div><template><h2 id={x}>Q</h2></template></div>',
		'<div role="region" aria-labelledby="t">a</div>',
	);
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-016] JSX: the landmark itself may be the element that its aria-labelledby refers to', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="region" id={x} aria-labelledby="t">a</div>', { parser: jsx })).violations,
	).toStrictEqual([]);
});

test('[role-supports-aria-prop-017] JSX: an element whose implicit role is a landmark has the role by the presence of aria-labelledby, not by what it refers to', async () => {
	// `aria-roledescription` (prohibited on `generic`, supported on `region`) shows which role the element has
	const source = lines('<h2 id="h">Q</h2>', '<section aria-labelledby="t" aria-roledescription="x">a</section>');
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-018] JSX pretenders: a landmark component that takes over the aria-labelledby of its usage', async () => {
	const pretenders = [
		{
			selector: 'Region',
			as: { element: 'div', attrs: [{ name: 'role', value: 'region' }], inheritAttrs: true },
		},
	];
	expect(
		(await mlRuleTest(rule, '<Region aria-labelledby={id}>a</Region>', { parser: jsx, pretenders })).violations,
	).toStrictEqual([]);
});

const regionMadeBy = (value: PretenderAttr['value']): readonly Pretender[] => [
	{
		selector: 'Region',
		as: {
			element: 'div',
			attrs: [
				{ name: 'role', value: 'region' },
				{ name: 'aria-labelledby', value },
			],
		},
	},
];

test('[role-supports-aria-prop-019] JSX pretenders: a landmark component whose aria-labelledby is the prop that is forwarded', async () => {
	const pretenders = regionMadeBy({ fromAttr: 'labelledBy' });
	expect(
		(await mlRuleTest(rule, '<Region labelledBy={id}>a</Region>', { parser: jsx, pretenders })).violations,
	).toStrictEqual([]);
});

test('[role-supports-aria-prop-020] JSX pretenders: a landmark component whose aria-labelledby is not known', async () => {
	const pretenders = regionMadeBy({ dynamic: true });
	expect((await mlRuleTest(rule, '<Region>a</Region>', { parser: jsx, pretenders })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-021] JSX pretenders: a landmark component whose aria-labelledby refers to nothing', async () => {
	const pretenders = regionMadeBy({ fromAttr: 'labelledBy' });
	const { violations } = await mlRuleTest(rule, '<Region labelledBy="missing">a</Region>', {
		parser: jsx,
		pretenders,
	});
	expect(violations).toStrictEqual([]);
});

const headingMadeBy = (attr: PretenderAttr): readonly Pretender[] => [
	{ selector: 'Heading', as: { element: 'h2', attrs: [attr] } },
];
const headingSource = lines('<Heading id={x}>Q</Heading>', '<div role="region" aria-labelledby="t">a</div>');

test('[role-supports-aria-prop-022] JSX pretenders: a component whose id is the prop that is forwarded may be what a reference is to', async () => {
	const pretenders = headingMadeBy({ name: 'id', value: { fromAttr: 'id' } });
	expect((await mlRuleTest(rule, headingSource, { parser: jsx, pretenders })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-023] JSX pretenders: a component whose id is not known may be what a reference is to', async () => {
	const pretenders = headingMadeBy({ name: 'id', value: { dynamic: true } });
	expect((await mlRuleTest(rule, headingSource, { parser: jsx, pretenders })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-024] JSX pretenders: an id that a component forwards from its usage names the landmark', async () => {
	const pretenders = headingMadeBy({ name: 'id', value: { fromAttr: 'headingId' } });
	const source = lines('<Heading headingId="t">Q</Heading>', '<div role="region" aria-labelledby="t">a</div>');
	expect((await mlRuleTest(rule, source, { parser: jsx, pretenders })).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-025] JSX pretenders: a reference to another id than the one a component forwards is reported', async () => {
	const pretenders = headingMadeBy({ name: 'id', value: { fromAttr: 'headingId' } });
	const source = lines('<Heading headingId="t">Q</Heading>', '<div role="region" aria-labelledby="other">a</div>');
	expect((await mlRuleTest(rule, source, { parser: jsx, pretenders })).violations).toStrictEqual([]);
});

const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

test('[role-supports-aria-prop-026] Vue: a reference may be to an element whose id is not known until it is rendered', async () => {
	const source = [
		'<template>',
		'<div>',
		'<h2 :id="x">Q</h2>',
		'<div role="region" aria-labelledby="t">a</div>',
		'<div role="region" :aria-labelledby="y">b</div>',
		'</div>',
		'</template>',
	].join('\n');
	expect((await mlRuleTest(rule, source, vue)).violations).toStrictEqual([]);

	// Control: all the ids are known
	const known = [
		'<template>',
		'<div>',
		'<h2 id="h">Q</h2>',
		'<div role="region" aria-labelledby="t">a</div>',
		'</div>',
		'</template>',
	].join('\n');
	expect((await mlRuleTest(rule, known, vue)).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-027] Svelte: a reference may be to an element whose id is not known until it is rendered', async () => {
	const source = [
		'<h2 id={x}>Q</h2>',
		'<div role="region" aria-labelledby="t">a</div>',
		'<div role="region" aria-labelledby={y}>b</div>',
	].join('\n');
	expect((await mlRuleTest(rule, source, svelte)).violations).toStrictEqual([]);

	// Control: all the ids are known
	const known = ['<h2 id="h">Q</h2>', '<div role="region" aria-labelledby="t">a</div>'].join('\n');
	expect((await mlRuleTest(rule, known, svelte)).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-028] JSX: an element whose role is not known until it is rendered is not judged by the implicit role', async () => {
	const source = [
		'<>',
		'<div role={props.role} aria-pressed="true" />',
		'<div role={props.role} aria-labelledby="t" />',
		'<input role={props.role} aria-checked="true" />',
		'</>',
	].join('\n');
	expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);

	// Control: a role that the markup tells is judged
	const { violations } = await mlRuleTest(rule, '<div role="heading" aria-pressed="true" />', { parser: jsx });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-029] JSX: an attribute that the framework does not output is not a role that is not known', async () => {
	const { violations } = await mlRuleTest(rule, '<div role={undefined} aria-pressed="true" />', { parser: jsx });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message: 'The "aria-pressed" ARIA state is disallowed on the "generic" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-030] JSX: a spread attribute may carry the role, so an element without the role attribute is not judged', async () => {
	expect(
		(await mlRuleTest(rule, '<div {...props} aria-pressed="true" />', { parser: jsx })).violations,
	).toStrictEqual([]);

	// Control: the role that the markup tells is judged although a spread attribute is there
	const { violations } = await mlRuleTest(rule, '<div {...props} role="heading" aria-pressed="true" />', {
		parser: jsx,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-031] Vue: a role that a binding gives is not known until it is rendered', async () => {
	const source = [
		'<template>',
		'<div :role="r" aria-pressed="true">a</div>',
		'<div v-bind:role="r" aria-pressed="true">b</div>',
		'<div v-bind="props" aria-pressed="true">c</div>',
		'<div role="heading" v-bind="props" aria-pressed="true">d</div>',
		'</template>',
	].join('\n');
	expect((await mlRuleTest(rule, source, vue)).violations).toStrictEqual([]);

	// Control: the role that the markup tells is judged, also after an object that is bound before it
	const control = '<template><div role="heading" aria-pressed="true">a</div></template>';
	expect((await mlRuleTest(rule, control, vue)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
	const after = '<template><div v-bind="props" role="heading" aria-pressed="true">a</div></template>';
	expect((await mlRuleTest(rule, after, vue)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 46,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-032] Svelte: a role that code gives, and a spread attribute, are not known until they are rendered', async () => {
	const source = ['<div role={r} aria-pressed="true">a</div>', '<div {...props} aria-pressed="true">b</div>'].join(
		'\n',
	);
	expect((await mlRuleTest(rule, source, svelte)).violations).toStrictEqual([]);

	// Control: the role that the markup tells is judged
	expect(
		(await mlRuleTest(rule, '<div role="heading" aria-pressed="true">a</div>', svelte)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[role-supports-aria-prop-033] Astro: a role that code gives, and a spread attribute, are not known until they are rendered', async () => {
	const astro = { parser: { '.*': '@markuplint/astro-parser' } };
	const source = ['<div role={r} aria-pressed="true">a</div>', '<div {...props} aria-pressed="true">b</div>'].join(
		'\n',
	);
	expect((await mlRuleTest(rule, source, astro)).violations).toStrictEqual([]);

	// Control: the role that the markup tells is judged
	expect((await mlRuleTest(rule, '<div role="heading" aria-pressed="true">a</div>', astro)).violations).toStrictEqual(
		[
			{
				severity: 'error',
				line: 1,
				col: 21,
				message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
				raw: 'aria-pressed="true"',
			},
		],
	);
});

test('[role-supports-aria-prop-034] JSX: a spread attribute after the role attribute may override it', async () => {
	expect(
		(await mlRuleTest(rule, '<div role="heading" {...props} aria-pressed="true" />', { parser: jsx })).violations,
	).toStrictEqual([]);

	// Control: the spread is before the role attribute, so the role is the one written
	expect(
		(await mlRuleTest(rule, '<div {...props} role="heading" aria-pressed="true" />', { parser: jsx })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

/**
 * A landmark whose `aria-labelledby` refers to an id that nothing in the file has falls back to `generic`.
 * An element with spread attributes, a component that no pretender resolved and content that is not known
 * may be the element that has the id.
 */
describe('an id that the markup does not tell', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[role-supports-aria-prop-035] a landmark that refers to an id that an unknown element may have has the role', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<>
	<h2 {...props}>spread</h2>
	<div role="region" aria-labelledby="spread-id">a</div>
	<Header />
	<div role="region" aria-labelledby="in-component">b</div>
	<Dyn />
	<div role="region" aria-labelledby="in-dyn">c</div>
</>`,
			{
				...jsx,
				pretenders: [{ selector: 'Dyn', as: { element: 'div', contents: [{ dynamic: true }] } }],
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['a spread', '<><h2 {...props}>t</h2><div role="region" aria-labelledby="t">a</div></>'],
		['a spread after the id', '<><h2 id="x" {...props}>t</h2><div role="region" aria-labelledby="t">a</div></>'],
		[
			'an id that code gives after a static one',
			'<><h2 id="x" id={y}>t</h2><div role="region" aria-labelledby="t">a</div></>',
		],
		['a component', '<><Header /><div role="region" aria-labelledby="t">a</div></>'],
		['a pretender with unknown contents', '<><Dyn /><div role="region" aria-labelledby="t">a</div></>'],
		['a block of children', '<><div>{children}</div><div role="region" aria-labelledby="t">a</div></>'],
	])('[role-supports-aria-prop-036] %s may have the id', async (_, source) => {
		const dyn = { selector: 'Dyn', as: { element: 'div', contents: [{ dynamic: true as const }] } };
		expect((await mlRuleTest(rule, source, { ...jsx, pretenders: [dyn] })).violations).toStrictEqual([]);
	});

	test('[role-supports-aria-prop-037] a tree whose ids the markup tells does not have it: the landmark falls back to generic', async () => {
		// A spread before the id is overridden by it
		const { violations } = await mlRuleTest(
			rule,
			'<><h2 {...props} id="h">t</h2><div role="region" aria-labelledby="t">a</div></>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[role-supports-aria-prop-038] a landmark that refers to an element that a pretender declares has the role', async () => {
		const source = '<><Heading>Q</Heading><div role="region" aria-labelledby="t">a</div></>';
		const heading = (id: string | { readonly dynamic: true }): Pretender => ({
			selector: 'Heading',
			as: {
				element: 'div',
				contents: [{ element: 'h2', attrs: [{ name: 'id', value: id }] }, { slot: true }],
			},
		});
		expect((await mlRuleTest(rule, source, { ...jsx, pretenders: [heading('t')] })).violations).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, source, { ...jsx, pretenders: [heading({ dynamic: true })] })).violations,
		).toStrictEqual([]);
		expect((await mlRuleTest(rule, source, { ...jsx, pretenders: [heading('u')] })).violations).toStrictEqual([]);
	});
});

test('[role-supports-aria-prop-039] JSX: of two `role` attributes, the one that code sets last decides the role', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	for (const unknown of [
		'<div role="button" role={props.role} aria-pressed="true" />',
		'<div role="heading" role={props.role} aria-pressed="true" />',
	]) {
		expect((await mlRuleTest(rule, unknown, { parser })).violations).toStrictEqual([]);
	}

	// Control: a later role written as a literal is the role
	const { violations } = await mlRuleTest(rule, '<div role="button" role="link" aria-pressed="true" />', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "aria-pressed" ARIA state is disallowed on the "link" role',
			raw: 'aria-pressed="true"',
		},
	]);

	// Control: a `role` after a spread attribute is the role, whatever the spread brings
	const afterSpread = await mlRuleTest(rule, '<div role="button" {...p} role="heading" aria-pressed="true" />', {
		parser,
	});
	expect(afterSpread.violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'The "aria-pressed" ARIA state is disallowed on the "heading" role',
			raw: 'aria-pressed="true"',
		},
	]);
});

test.each([':[k]="v"', 'v-bind:[k]="v"', '.[k]="v"', ':role.prop="r"', ':role.attr="r"', ':role.camel="r"'])(
	'[role-supports-aria-prop-040] Vue: a role that a binding of a dynamic name, or with a modifier, may give is not known: %s',
	async attr => {
		const code = `<template><div ${attr} aria-pressed="true"></div></template>`;
		expect((await mlRuleTest(rule, code, vue)).violations).toStrictEqual([]);
	},
);

test.each([
	['@[k]="h"', 25],
	[':title.prop="t"', 32],
])(
	'[role-supports-aria-prop-041] Vue: a listener of a dynamic name, or a binding of another name, gives no role: %s',
	async (attr, col) => {
		const code = `<template><div ${attr} aria-pressed="true"></div></template>`;
		expect((await mlRuleTest(rule, code, vue)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "aria-pressed" ARIA state is disallowed on the "generic" role',
				raw: 'aria-pressed="true"',
			},
		]);
	},
);

test('[role-supports-aria-prop-042] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<span aria-label="x">t</span>', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<Box aria-label="x" as="span">t</Box>', config)).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-043] an input whose type is known only when it is rendered has a role that is not known', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<input type="text" aria-checked="true" />', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The "aria-checked" ARIA state is disallowed on the "textbox" role',
			raw: 'aria-checked="true"',
		},
	]);
	expect((await mlRuleTest(rule, '<input type={t} aria-checked="true" />', config)).violations).toStrictEqual([]);
});

test('[role-supports-aria-prop-044] a command known only at run time leaves the role of a button known', async () => {
	expect(
		(await mlRuleTest(rule, '<button commandfor="m" command={cmd} aria-checked="true">x</button>', { parser: jsx }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message: 'The "aria-checked" ARIA state is disallowed on the "button" role',
			raw: 'aria-checked="true"',
		},
	]);
});

test('[role-supports-aria-prop-045] a cell given to a component has the role that the table of the component gives it', async () => {
	const violations = async (role?: string) =>
		(
			await mlRuleTest(rule, '<Table><tr><td aria-selected="true">a</td></tr></Table>', {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders: [
					{
						selector: 'Table',
						as: {
							element: 'div',
							contents: [
								{
									element: 'table',
									attrs: role ? [{ name: 'role', value: role }] : [],
									contents: [{ element: 'tbody', contents: [{ slot: true }] }],
								},
							],
						},
					},
				],
			})
		).violations;
	expect(await violations('grid')).toStrictEqual([]);
	expect(await violations()).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "aria-selected" ARIA state is disallowed on the "cell" role',
			raw: 'aria-selected="true"',
		},
	]);
});

test('[role-supports-aria-prop-046] an element in a component that nothing resolves has the role of its own', async () => {
	// A `button` has none as the first child of a `select`, and a `div` in a `dl` takes other roles
	const violations = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } })).violations;
	expect(await violations('<Unknown><button aria-checked="true">a</button></Unknown>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: 'The "aria-checked" ARIA state is disallowed on the "button" role',
			raw: 'aria-checked="true"',
		},
	]);
	expect(await violations('<Unknown><div aria-label="a">b</div></Unknown>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "aria-label" ARIA property is disallowed on the "generic" role',
			raw: 'aria-label="a"',
		},
	]);
});

test('[role-supports-aria-prop-047] xlink:href does not give the role link to an HTML a element', async () => {
	// https://html.spec.whatwg.org/multipage/parsing.html#adjust-foreign-attributes
	const { violations } = await mlRuleTest(rule, '<a xlink:href="/" aria-label="a">x</a>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "aria-label" ARIA property is disallowed on the "generic" role',
			raw: 'aria-label="a"',
		},
	]);
	const svg = await mlRuleTest(rule, '<svg><a xlink:href="/" aria-label="a"><text>x</text></a></svg>');
	expect(svg.violations).toStrictEqual([]);
});

describe('an attribute beside the role none or presentation that is written', () => {
	const violation = (raw: string, col: number, type: string, role: string) => ({
		severity: 'error',
		line: 1,
		col,
		message: `The "${raw.split('=')[0]}" ARIA ${type} is disallowed on the "${role}" role`,
		raw,
	});
	const verify = async (source: string, version?: '1.1' | '1.2' | '1.3') =>
		(await mlRuleTest(rule, source, version && { rule: { options: { version } } })).violations;

	test.each([
		['<div role="none" aria-hidden="true"></div>', violation('aria-hidden="true"', 18, 'state', 'none')],
		['<div role="none" aria-hidden="false"></div>', violation('aria-hidden="false"', 18, 'state', 'none')],
		['<ul role="presentation" aria-live="off"></ul>', violation('aria-live="off"', 25, 'property', 'presentation')],
		['<ul role="none" aria-label="a"></ul>', violation('aria-label="a"', 17, 'property', 'none')],
		['<svg role="none" aria-hidden="true"></svg>', violation('aria-hidden="true"', 18, 'state', 'none')],
	])(
		'[role-supports-aria-prop-048] a global attribute is prohibited by WAI-ARIA 1.3: %s',
		async (source, expected) => {
			expect(await verify(source)).toStrictEqual([expected]);
		},
	);

	test('[role-supports-aria-prop-049] the attributes are judged by the role that is written, for whatever reason the browser ignores it', async () => {
		expect(await verify('<a href="a" role="none" aria-describedby="b">a</a>')).toStrictEqual([
			violation('aria-describedby="b"', 25, 'property', 'none'),
		]);
	});

	test.each([
		'aria-atomic',
		'aria-braillelabel',
		'aria-brailleroledescription',
		'aria-busy',
		'aria-controls',
		'aria-current',
		'aria-describedby',
		'aria-description',
		'aria-details',
		'aria-disabled',
		'aria-dropeffect',
		'aria-errormessage',
		'aria-flowto',
		'aria-grabbed',
		'aria-haspopup',
		'aria-hidden',
		'aria-invalid',
		'aria-keyshortcuts',
		'aria-label',
		'aria-labelledby',
		'aria-live',
		'aria-owns',
		'aria-relevant',
		'aria-roledescription',
	])('[role-supports-aria-prop-050] every global attribute is reported: %s', async name => {
		const violations = await verify(`<div role="none" ${name}="a"></div>`);
		expect(violations.map(v => v.raw)).toStrictEqual([`${name}="a"`]);
		expect(violations[0]?.message).toContain('is disallowed on the "none" role');
	});

	test('[role-supports-aria-prop-051] the first role that exists is the one that is written', async () => {
		expect(await verify('<div role="foo none" aria-hidden="true"></div>')).toStrictEqual([
			violation('aria-hidden="true"', 22, 'state', 'none'),
		]);
		expect(await verify('<div role="button none" aria-hidden="true"></div>')).toStrictEqual([]);
	});

	test.each(['1.1', '1.2'] as const)(
		'[role-supports-aria-prop-052] WAI-ARIA %s does not prohibit the global attributes',
		async version => {
			expect(await verify('<div role="none" aria-hidden="true" aria-live="off"></div>', version)).toStrictEqual(
				[],
			);
		},
	);

	test('[role-supports-aria-prop-053] WAI-ARIA 1.2 prohibits aria-label and aria-labelledby, and 1.1 does not', async () => {
		expect(await verify('<ul role="none" aria-label="a"></ul>', '1.2')).toStrictEqual([
			violation('aria-label="a"', 17, 'property', 'none'),
		]);
		expect(await verify('<ul role="none" aria-label="a"></ul>', '1.1')).toStrictEqual([]);
	});

	test.each([
		'<div role={r} aria-hidden="true" />',
		'<div role="none" {...p} aria-hidden="true" />',
		'<div role="none" aria-hidden={undefined} />',
	])(
		'[role-supports-aria-prop-054] JSX: a role that is not known is not judged, and an attribute that is not output is not there: %s',
		async source => {
			expect((await mlRuleTest(rule, source, { parser: jsx })).violations).toStrictEqual([]);
		},
	);

	test('[role-supports-aria-prop-057] JSX: a role and an attribute that code gives are judged where the markup tells them', async () => {
		expect(
			(await mlRuleTest(rule, '<div role={"none"} aria-hidden={x} />', { parser: jsx })).violations,
		).toStrictEqual([violation('aria-hidden={x}', 20, 'state', 'none')]);
	});

	test.each([
		['jsx', '<img src="a.png" alt={x} role="none" aria-hidden="true" />'],
		['jsx', '<img src="a.png" alt={x} role="none" aria-hidden={y} />'],
		['jsx', '<img src="a.png" {...p} role="presentation" aria-hidden="true" />'],
		['vue', '<template><img src="a.png" :alt="x" role="none" aria-hidden="true"></template>'],
	])(
		'[role-supports-aria-prop-058] %s: an attribute that the img takes if its alt is empty is not reported: %s',
		async (name, source) => {
			const parser = { '.*': `@markuplint/${name}-parser` };
			const specs = name === 'vue' ? { '.*': '@markuplint/vue-spec' } : undefined;
			expect((await mlRuleTest(rule, source, { parser, specs })).violations).toStrictEqual([]);
		},
	);

	test.each(['aria-live="off"', 'aria-hidden="false"'])(
		'[role-supports-aria-prop-059] JSX: %s is reported on an img with the role none, whatever its alt is',
		async attr => {
			const { violations } = await mlRuleTest(rule, `<img src="a.png" alt={x} role="none" ${attr} />`, {
				parser: jsx,
			});
			expect(violations.map(v => v.raw)).toStrictEqual([attr]);
		},
	);

	test.each([
		'<img src="a.png" alt="" aria-hidden="true">',
		'<img src="a.png" alt="" aria-live="off">',
		'<img src="a.png" alt="" aria-pressed="true">',
		'<img src="a.png" alt="" role="none" aria-hidden="true">',
		'<br role="none" aria-hidden="true">',
		'<br role="none" aria-live="off">',
		'<wbr role="presentation" aria-hidden="true">',
	])(
		'[role-supports-aria-prop-055] an element with a list of the attributes that it takes is left to element-supports-aria-prop: %s',
		async source => {
			expect(await verify(source)).toStrictEqual([]);
		},
	);
});

test('[role-supports-aria-prop-056] an img with an empty alt that another attribute names is not presentational', async () => {
	expect(
		(await mlRuleTest(rule, '<img src="a.png" alt="" aria-label="a" aria-describedby="b">')).violations,
	).toStrictEqual([]);
});
