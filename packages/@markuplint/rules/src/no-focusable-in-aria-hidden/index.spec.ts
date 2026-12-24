import type { PretenderContent } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-focusable-in-aria-hidden-001] no aria-hidden', async () => {
	expect((await mlRuleTest(rule, '<button>click</button>')).violations).toStrictEqual([]);
});

test('[no-focusable-in-aria-hidden-002] non-interactive in hidden', async () => {
	expect((await mlRuleTest(rule, '<div aria-hidden="true"><span>text</span></div>')).violations).toStrictEqual([]);
});

test('[no-focusable-in-aria-hidden-003] an upper-case ARIA-HIDDEN attribute name is matched', async () => {
	const { violations } = await mlRuleTest(rule, '<div ARIA-HIDDEN="true"><button>click</button></div>');
	expect(violations.length).toBe(1);
	expect(violations[0]!.severity).toBe('warning');
});

describe('aria-hidden is looked for in the tree of the element', () => {
	const message = 'It may be focusable in spite of it has the ancestor that has aria-hidden=true';

	test('[no-focusable-in-aria-hidden-004] aria-hidden outside of the content of a template is not an ancestor', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div aria-hidden="true"><template><button>x</button></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-focusable-in-aria-hidden-005] aria-hidden in the content of a template is an ancestor', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><div aria-hidden="true"><button>x</button></div></template>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 35,
				raw: '<button>',
				message,
			},
		]);
	});

	test('[no-focusable-in-aria-hidden-006] aria-hidden of the host is an ancestor of a declarative shadow root', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div aria-hidden="true"><template shadowrootmode="open"><button>x</button></template></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 57,
				raw: '<button>',
				message,
			},
		]);
	});

	test('[no-focusable-in-aria-hidden-007] aria-hidden of an ancestor of the host is an ancestor of a declarative shadow root', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<section aria-hidden="true"><div><template shadowrootmode="open"><button>x</button></template></div></section>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 66,
				raw: '<button>',
				message,
			},
		]);
	});
});

test('[no-focusable-in-aria-hidden-008] focusable in hidden', async () => {
	const { violations } = await mlRuleTest(rule, '<div aria-hidden="true"><button>click</button></div>');
	expect(violations.length).toBe(1);
	expect(violations[0]!.severity).toBe('warning');
});

test('[no-focusable-in-aria-hidden-009] the message for aria-hidden on the element itself is translated into Japanese', async () => {
	const { violations } = await mlRuleTest(rule, '<button aria-hidden="true">click</button>', undefined, false, 'ja');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			raw: '<button aria-hidden="true">',
			message: 'aria-hidden=trueを持っていますが、フォーカスできてしまうかもしれません',
		},
	]);
});

test('[no-focusable-in-aria-hidden-010] the message for aria-hidden on an ancestor is translated into Japanese', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div aria-hidden="true"><button>click</button></div>',
		undefined,
		false,
		'ja',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			raw: '<button>',
			message: '先祖がaria-hidden=trueを持っていますが、フォーカスできてしまうかもしれません',
		},
	]);
});

test.each([
	[
		'TRUE',
		[
			{
				severity: 'warning',
				line: 1,
				col: 25,
				message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
				raw: '<button>',
			},
		],
	],
	[' true ', []],
	['true\u00A0', []],
])('[no-focusable-in-aria-hidden-011] aria-hidden is true as browsers read it: %j', async (value, expected) => {
	const { violations } = await mlRuleTest(rule, `<div aria-hidden="${value}"><button>a</button></div>`);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<div aria-hidden="true"><span contenteditable="bogus">a</span></div>', []],
	[
		'<div aria-hidden="true"><span contenteditable="plaintext-only">a</span></div>',
		[
			{
				severity: 'warning',
				line: 1,
				col: 25,
				message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
				raw: '<span contenteditable="plaintext-only">',
			},
		],
	],
])(
	'[no-focusable-in-aria-hidden-012] only an editing host is focusable by contenteditable: %s',
	async (code, expected) => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual(expected);
	},
);

// > The default value for the global tabindex content attribute on the element is 0.
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
// > The camera element belongs to the flow content, phrasing content, interactive content, and palpable content
// > categories.
// @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
test('[no-focusable-in-aria-hidden-013] the capability elements are interactive content', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div aria-hidden="true"><camera></camera><geolocation></geolocation><microphone></microphone><usermedia></usermedia></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<camera>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 42,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<geolocation>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 69,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<microphone>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 94,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<usermedia>',
		},
	]);
});

/**
 * @see https://wicg.github.io/install-element/#internal-state-and-lifecycle
 * > The default value of the tabindex content attribute for <install> is 0.
 */
test('[no-focusable-in-aria-hidden-014] the install element is focusable', async () => {
	expect((await mlRuleTest(rule, '<div aria-hidden="true"><install></install></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<install>',
		},
	]);
});

/**
 * The model element is interactive content in the orbit stage mode only.
 * @see https://immersive-web.github.io/model-element/#the-model-element
 * > If the element’s stagemode attribute is in the orbit state: interactive content.
 */
test('[no-focusable-in-aria-hidden-015] the model element in the orbit stage mode is interactive content', async () => {
	expect(
		(await mlRuleTest(rule, '<div aria-hidden="true"><model stagemode="orbit"></model></div>')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<model stagemode="orbit">',
		},
	]);
	expect((await mlRuleTest(rule, '<div aria-hidden="true"><model></model></div>')).violations).toStrictEqual([]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Categories: Flow content. Phrasing content. Embedded content. Interactive content. Palpable content.
 */
test('[no-focusable-in-aria-hidden-016] the fencedframe element is interactive content', async () => {
	expect(
		(await mlRuleTest(rule, '<div aria-hidden="true"><fencedframe></fencedframe></div>')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<fencedframe>',
		},
	]);
});

test('[no-focusable-in-aria-hidden-017] a component is focusable by the attributes that it passes on', async () => {
	const jsx = '<div aria-hidden="true"><Button tabindex="0"></Button></div>';
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, jsx, { parser, pretenders: [{ selector: 'Button', as: 'div' }] })).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, jsx, {
				parser,
				pretenders: [{ selector: 'Button', as: { element: 'div', inheritAttrs: true } }],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 25,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<Button tabindex="0">',
		},
	]);
});

test('[no-focusable-in-aria-hidden-018] a component that has `aria-hidden` itself is told apart from one in a hidden element', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-b aria-hidden="true" tabindex="0"></x-b>', {
				pretenders: [{ selector: 'x-b', as: { element: 'button', inheritAttrs: true } }],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'It may be focusable in spite of it has aria-hidden=true',
			raw: '<x-b aria-hidden="true" tabindex="0">',
		},
	]);
});

test('[no-focusable-in-aria-hidden-019] an element given to a component is in the elements that the component renders it in', async () => {
	const hidden = [{ name: 'aria-hidden', value: 'true' }];
	const violations = async (contents: readonly PretenderContent[]) =>
		(
			await mlRuleTest(rule, '<Box><button>a</button></Box>', {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders: [{ selector: 'Box', as: { element: 'div', contents } }],
			})
		).violations;
	expect(await violations([{ element: 'div', attrs: hidden, contents: [{ slot: true }] }])).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'It may be focusable in spite of it has the ancestor that has aria-hidden=true',
			raw: '<button>',
		},
	]);
	expect(
		await violations([
			{ element: 'div', attrs: hidden, contents: [] },
			{ element: 'div', contents: [{ slot: true }] },
		]),
	).toStrictEqual([]);
});
