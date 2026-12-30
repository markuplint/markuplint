import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('Trees', () => {
	test('[require-adjacent-popover-001] a trigger and a popover in the same template', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><button popovertarget="foo">Trigger</button><p>Paragraph</p><div id="foo" popover>Popover</div></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 58,
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				raw: 'Paragraph',
			},
		]);
	});

	test('[require-adjacent-popover-002] what is in the content of a template is not between the trigger and the popover', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button popovertarget="foo">Trigger</button><template><p>Paragraph</p></template><div id="foo" popover>Popover</div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-adjacent-popover-003] a popover in another tree is not the target', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button popovertarget="foo">Trigger</button><p>Paragraph</p><template><div id="foo" popover>Popover</div></template>',
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('Basic', () => {
	test('[require-adjacent-popover-004] Correct', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button popovertarget="foo">Trigger</button>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-005] Incorrect', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button popovertarget="foo">Trigger</button>
<p>Paragraph</p>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'warning',
				line: 3,
				col: 4,
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				raw: 'Paragraph',
			},
		]);
	});
});

describe('Complex', () => {
	test('[require-adjacent-popover-006] Correct', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
</div>

<div>
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-007] Correct 2', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
</div>

<div>
  <div>
    <img src="image.png" alt=""><!-- Image has no accname -->
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-008] Incorrect', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
</div>

<div>
  <h2>Title</h2>
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-adjacent-popover-009] Incorrect 2', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
</div>

<div>
  <img src="image.png" alt="Image">
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-adjacent-popover-010] Incorrect 3', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
  <input type="text" />
</div>

<div>
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-adjacent-popover-011] Incorrect 4', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button popovertarget="foo">Trigger</button>
</div>

<div tabindex="0">
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});
});

describe('Invoker Commands API (commandfor + command)', () => {
	test('[require-adjacent-popover-012] Correct: toggle-popover', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="toggle-popover" commandfor="foo">Trigger</button>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-013] Correct: show-popover', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="show-popover" commandfor="foo">Trigger</button>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-014] Correct: hide-popover', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="hide-popover" commandfor="foo">Trigger</button>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-015] Incorrect: perceptible content between trigger and target', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="toggle-popover" commandfor="foo">Trigger</button>
<p>Paragraph</p>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'warning',
				line: 3,
				col: 4,
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				raw: 'Paragraph',
			},
		]);
	});

	test('[require-adjacent-popover-016] Correct: non-popover command is ignored', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="close" commandfor="foo">Trigger</button>
<p>Paragraph</p>
<dialog id="foo">Dialog</dialog>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-017] Correct: commandfor without command is ignored', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button commandfor="foo">Trigger</button>
<p>Paragraph</p>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(0);
	});

	test('[require-adjacent-popover-018] Case-insensitive command value', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<button command="TOGGLE-POPOVER" commandfor="foo">Trigger</button>
<p>Paragraph</p>
<div id="foo" popover>Popover</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});

	test('[require-adjacent-popover-019] Incorrect: complex nested case', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<div>
  <button command="toggle-popover" commandfor="foo">Trigger</button>
</div>

<div>
  <h2>Title</h2>
  <div>
    <div id="foo" popover>Popover</div>
  </div>
</div>
  `,
				)
			).violations.length,
		).toBe(1);
	});
});

describe('a branch of a conditional block between the trigger and the popover', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[require-adjacent-popover-020] the text in a branch of a conditional block between the trigger and the popover is reported itself', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button popovertarget="foo">Trigger</button><div role="img">{#if a}<span role="none">Name</span>{/if}</div><div id="foo" popover>Popover</div>',
			svelte,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 86,
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				raw: 'Name',
			},
		]);
	});

	test('[require-adjacent-popover-021] a branch that has no perceptible node between the trigger and the popover is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button popovertarget="foo">Trigger</button><div role="img">{#if a}<span></span>{/if}</div><div id="foo" popover>Popover</div>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('an element that a pretender declares', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const pop = (selector: string) => ({
		selector,
		as: {
			element: 'div',
			contents: [
				{
					element: 'div',
					attrs: [{ name: 'id', value: 'foo' }, { name: 'popover' }],
				},
				{ slot: true as const },
			],
		},
	});

	test('[require-adjacent-popover-022] adjacency is not decided against a popover that a component renders', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<><button popovertarget="foo">Trigger</button><Pop>Text</Pop></>',
			{
				...jsx,
				pretenders: [pop('Pop')],
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-adjacent-popover-023] a popover that is written before the component with the same id is still the target', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<><button popovertarget="foo">Trigger</button><p>Text</p><div id="foo" popover>Popover</div><Pop /></>',
			{
				...jsx,
				pretenders: [pop('Pop')],
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 50,
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				raw: 'Text',
			},
		]);
	});
});

test('[require-adjacent-popover-024] a popovertarget prop that a component whose `as` attribute names the trigger may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><B as="button" popoverTarget="x" /><button>z</button><div id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-025] a popovertarget that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button popoverTarget="x" {...props} /><button>z</button><div id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-026] command and commandfor props that a component whose `as` attribute names the trigger may take for itself are not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><B as="button" command="show-popover" commandFor="x" /><button>z</button><div id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-027] command and commandfor that a spread after them may override are not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button command="show-popover" commandFor="x" {...props} /><button>z</button><div id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-028] a popovertarget that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button {...props} command="show-popover" commandFor="x" /><button>z</button><div id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-029] a popover prop that a component whose `as` attribute names the target may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button popoverTarget="x" /><button>z</button><D as="div" id="x" popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-030] the id of a target that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button popoverTarget="x" /><button>z</button><div id="x" {...props} popover="" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-adjacent-popover-031] a popover attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><button popoverTarget="x" /><button>z</button><div popover="" {...props} id="x" /></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<button popovertarget="a">a</button><p class="x">b</p><div id="a" popover>c</div>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[],
	],
	[
		'<button popovertarget="a">a</button><p class="x">b</p><p>c</p><div id="a" popover>c</div>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'warning',
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				line: 1,
				col: 58,
				raw: 'c',
			},
		],
	],
	[
		'<button popovertarget="a">a</button><p>b</p><div id="a" popover>c</div>',
		{ rule: true, nodeRule: [{ selector: 'button', rule: false }] },
		[],
	],
	[
		'<button popovertarget="a">a</button><p>b</p><div id="a" popover>c</div>',
		{ rule: false, nodeRule: [{ selector: 'button', rule: { severity: 'error' as const } }] },
		[
			{
				severity: 'error',
				message: 'Detected perceptible nodes between the trigger and corresponding target',
				line: 1,
				col: 40,
				raw: 'b',
			},
		],
	],
])(
	'[require-adjacent-popover-032] nodeRules turn the rule off for what is between, or the trigger: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test('[require-adjacent-popover-033] the target is the popover of the component of the trigger, not that of another one of the file', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const popover = '<div popover="auto" id="p">a</div>';
	const other = `const A = () => ${popover};`;
	expect(
		(await mlRuleTest(rule, `${other} const B = () => <p><button popoverTarget="p">b</button>${popover}</p>;`, jsx))
			.violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				`${other} const B = () => <p><button popoverTarget="p">b</button><i>c</i>${popover}</p>;`,
				jsx,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 111,
			message: 'Detected perceptible nodes between the trigger and corresponding target',
			raw: 'c',
		},
	]);
});

test('[require-adjacent-popover-034] a tag that the HTML parser ignores renders nothing', async () => {
	const code = '<div><button popovertarget="z">w</button></i><tr><div id="z" popover>p</div></div>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, code.replace('</i>', 'a'))).violations).toHaveLength(1);
});

test.each<[string, string[]]>([
	[
		'<button popovertarget="p">a</button><template x-teleport="body"><p>b</p></template><div popover id="p">c</div>',
		[],
	],
	['<button popovertarget="p">a</button>b<template x-teleport="body"><div popover id="p">c</div></template>', []],
	[
		'<template x-teleport="body"><div><button popovertarget="p">a</button>b<div popover id="p">c</div></div></template>',
		['b'],
	],
	[
		'<button popovertarget="p">a</button><template x-teleport="body"><p>b</p></template>d<div popover id="p">c</div>',
		['d'],
	],
])(
	'[require-adjacent-popover-035] what `x-teleport` renders is not between the trigger and the popover: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, string[]]>([
	[
		'const A = () => <p><button popovertarget="x">a</button>{pop()}b</p>; function pop() { return <div popover id="x">c</div>; }',
		[],
	],
	[
		'const A = () => <p><button popovertarget="x">a</button>b{pop()}</p>; function pop() { return <div popover id="x">c</div>; }',
		['b'],
	],
	[
		'const A = () => { const pop = <div popover id="x">c</div>; return <p><button popovertarget="x">a</button>b{pop}</p>; };',
		['b'],
	],
])(
	'[require-adjacent-popover-036] what is between the two is told by where a popover is rendered, not written: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, string[]]>([
	[
		'<button popovertarget="x">a</button>{(() => { const b = <i>c</i>; return <div popover id="x">{b}</div>; })()}',
		[],
	],
	['<button popovertarget="x">a</button>{a.map(({ b = <i>c</i> }) => <div popover id="x">{b}</div>)}', []],
	[
		'{(() => { const b = <button popovertarget="x">a</button>; return <p><i>c</i>{b}<b popover id="x">d</b></p>; })()}',
		[],
	],
	[
		'<button popovertarget="x">a</button>{(() => { const b = <i>c</i>; return <b>{b}</b>; })()}<div popover id="x">d</div>',
		['c'],
	],
	[
		'<button popovertarget="x">a</button>{(() => { const b = <i>c</i>; return <p>d<b popover id="x">{b}</b></p>; })()}',
		['d'],
	],
	[
		'{(() => { const b = <p><button popovertarget="x">a</button>c<b popover id="x">d</b></p>; return <div>{b}</div>; })()}',
		['c'],
	],
])(
	'[require-adjacent-popover-037] Astro: the place of an element that another part of the expression renders is not known in it: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);
