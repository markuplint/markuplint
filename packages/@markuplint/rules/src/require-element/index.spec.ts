import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('static', () => {
	test('[require-element-001] specifies to global rule', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head></head></html>', {
			rule: ['meta[charset="UTF-8"]'],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-002] specifies to node rule', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head></head></html>', {
			nodeRule: [
				{
					selector: 'head',
					rule: ['meta[charset="UTF-8"]'],
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});
});

describe('dynamic', () => {
	test('[require-element-003] specifies to global rule', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head>{variable}</head></html>', {
			rule: ['meta[charset="UTF-8"]'],
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
		});
		expect(violations.length).toBe(0);
	});

	test('[require-element-004] specifies to node rule: a head with dynamic content is not checked', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head>{variable}</head></html>', {
			nodeRule: [
				{
					selector: 'head',
					rule: ['meta[charset="UTF-8"]'],
				},
			],
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('React', () => {
	test('[require-element-005] native element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><title>Title</title></head></html>', {
			nodeRule: [
				{
					selector: 'head',
					rule: ['meta[charset="UTF-8"]'],
				},
			],
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-006] custom element (Component)', async () => {
		const { violations } = await mlRuleTest(rule, '<><Head><title>Title</title></Head></>', {
			nodeRule: [
				{
					selector: 'head',
					rule: ['meta[charset="UTF-8"]'],
				},
			],
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('ghost/omitted elements', () => {
	test('[require-element-007] ignoreOmittedElements: true — ghost tbody does not satisfy the requirement', async () => {
		const { violations } = await mlRuleTest(rule, '<table><tr><th>Heading</th><td>Text</td></tr></table>', {
			nodeRule: [
				{
					selector: 'table',
					rule: { value: ['tbody'], options: { ignoreOmittedElements: true } },
				},
			],
		});
		expect(violations.length).toBe(1);
		expect(violations[0]!.message).toBe('Require the "tbody" element');
	});

	test('[require-element-008] ignoreOmittedElements: true — explicit tbody satisfies the requirement', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<table><tbody><tr><th>Heading</th><td>Text</td></tr></tbody></table>',
			{
				nodeRule: [
					{
						selector: 'table',
						rule: { value: ['tbody'], options: { ignoreOmittedElements: true } },
					},
				],
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-009] ignoreOmittedElements: false — ghost tbody satisfies the requirement', async () => {
		const { violations } = await mlRuleTest(rule, '<table><tr><th>Heading</th><td>Text</td></tr></table>', {
			nodeRule: [
				{
					selector: 'table',
					rule: { value: ['tbody'], options: { ignoreOmittedElements: false } },
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-010] no option (default) — ghost tbody does not satisfy the requirement', async () => {
		const { violations } = await mlRuleTest(rule, '<table><tr><th>Heading</th><td>Text</td></tr></table>', {
			nodeRule: [
				{
					selector: 'table',
					rule: ['tbody'],
				},
			],
		});
		expect(violations.length).toBe(1);
	});

	test('[require-element-011] global rule: ghost tbody ignored with option', async () => {
		const { violations } = await mlRuleTest(rule, '<table><tr><td>Text</td></tr></table>', {
			rule: { value: ['tbody'], options: { ignoreOmittedElements: true } },
		});
		expect(violations.length).toBe(1);
	});
});

describe('Pretenders Option', () => {
	test('[require-element-012] Outer', async () => {
		const { violations } = await mlRuleTest(rule, '<html><Head><title>Title</title></Head></html>', {
			nodeRule: [
				{
					selector: 'head',
					rule: ['meta[charset="UTF-8"]'],
				},
			],
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
			pretenders: [
				{
					selector: 'Head',
					as: 'head',
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<Head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-013] Outer', async () => {
		expect(
			(
				await mlRuleTest(rule, '<html><head><title>Title</title><Charset /></head></html>', {
					nodeRule: [
						{
							selector: 'head',
							rule: ['meta[charset="UTF-8"]'],
						},
					],
					parser: {
						'.*': '@markuplint/jsx-parser',
					},
				})
			).violations,
		).toStrictEqual([]);
		expect(
			(
				await mlRuleTest(rule, '<html><head><title>Title</title><Charset /></head></html>', {
					nodeRule: [
						{
							selector: 'head',
							rule: ['meta[charset="UTF-8"]'],
						},
					],
					parser: {
						'.*': '@markuplint/jsx-parser',
					},
					pretenders: [
						{
							selector: 'Charset',
							as: {
								element: 'meta',
								attrs: [
									{
										name: 'charset',
										value: 'UTF-8',
									},
								],
							},
						},
					],
				})
			).violations,
		).toStrictEqual([]);
	});

	test('[require-element-014] The `as` attribute', async () => {
		const { violations } = await mlRuleTest(rule, '<x-div as="div"><span>Text</span></x-div>', {
			nodeRule: [
				{
					selector: 'div',
					rule: ['a'],
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require the "a" element',
				raw: '<x-div as="div">',
			},
		]);
	});
});

/**
 * A component that no pretender resolved renders something that is not known: it may render
 * the required element.
 */
describe('A component that no pretender resolved', () => {
	const jsx = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};
	const charset = 'meta[charset="UTF-8"]';

	test('[require-element-015] the only child of the element may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><Meta /></head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-016] ignoreHasMutableContents: false reports the missing element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><Meta /></head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: { value: [charset], options: { ignoreHasMutableContents: false } } }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-017] a component that a pretender resolved is the element that it renders', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><Meta /></head></html>', {
			...jsx,
			pretenders: [{ selector: 'Meta', as: 'meta' }],
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-018] an expression in a descendant is not a child of the element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><noscript>{css}</noscript></head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-019] a component in a descendant is not a child of the element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><noscript><Css /></noscript></head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<head>',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-020] a global rule: a component may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><Meta /></head></html>', {
			...jsx,
			rule: [charset],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-021] a global rule: ignoreHasMutableContents: false reports the missing element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><Meta /></head></html>', {
			...jsx,
			rule: { value: [charset], options: { ignoreHasMutableContents: false } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-022] a global rule: an expression somewhere is skipped only when the option is true', async () => {
		const code = '<html><head></head><body>{content}</body></html>';
		expect((await mlRuleTest(rule, code, { ...jsx, rule: [charset] })).violations).toStrictEqual([]);
		expect(
			(
				await mlRuleTest(rule, code, {
					...jsx,
					rule: { value: [charset], options: { ignoreHasMutableContents: false } },
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<',
				message: 'Require the "meta[charset="UTF-8"]" element',
			},
		]);
	});

	test('[require-element-023] an expression that is a child may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head>{meta}</head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-024] a slot may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><slot /></head></html>', {
			...jsx,
			nodeRule: [{ selector: 'head', rule: [charset] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-025] a global rule: a component anywhere may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head></head><body><div><Meta /></div></body></html>', {
			...jsx,
			rule: [charset],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('an expression or a branch that may render the required element', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[require-element-026] an expression in a branch of a conditional block renders a text, not the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<main>{#if a}{content}{/if}</main>', {
			...svelte,
			rule: ['h1'],
		});
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, raw: '<', message: 'Require the "h1" element' },
		]);
	});

	test('[require-element-027] a branch that renders only static content leaves the required element missing', async () => {
		const { violations } = await mlRuleTest(rule, '<main>{#if a}<p>a</p>{/if}</main>', {
			...svelte,
			rule: ['h1'],
		});
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, raw: '<', message: 'Require the "h1" element' },
		]);
	});
});

test('[require-element-028] an element whose attribute is known only when it is rendered may be the required element', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(
			await mlRuleTest(rule, '<html><head><meta charset={c} /></head></html>', {
				...jsx,
				rule: ['meta[charset="UTF-8"]'],
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<html><head><meta charset="UTF-16" /></head></html>', {
				...jsx,
				rule: ['meta[charset="UTF-8"]'],
			})
		).violations,
	).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, raw: '<', message: 'Require the "meta[charset="UTF-8"]" element' },
	]);
});

test('[require-element-029] a child whose attribute is known only when it is rendered may be the required child', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const nodeRule = [{ selector: 'head', rule: ['meta[charset="UTF-8"]'] }];
	expect(
		(await mlRuleTest(rule, '<html><head><meta charset={c} /></head></html>', { ...options, nodeRule })).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<html><head><meta charset="UTF-16" /></head></html>', { ...options, nodeRule }))
			.violations,
	).toStrictEqual([
		{ severity: 'error', line: 1, col: 7, raw: '<head>', message: 'Require the "meta[charset="UTF-8"]" element' },
	]);
});

test('[require-element-030] a severity alone gives the rule that is off its default value, which requires no element', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head></head><body></body></html>', {
		rule: false,
		nodeRule: [{ selector: 'head', rule: { severity: 'info' } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-element-031] a sibling of a child of the document', async () => {
	const { violations } = await mlRuleTest(rule, '<h1></h1><p></p>', { rule: [':scope > h1 + p', ':scope > p + h1'] });
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, raw: '<', message: 'Require the ":scope > p + h1" element' },
	]);
});

describe('the required child of an element and the branches of a conditional block', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };
	const pug = { parser: { '.*': '@markuplint/pug-parser' } };
	const nodeRule = [{ selector: 'main', rule: ['h1'] }];
	const requiresH1 = {
		severity: 'error',
		message: 'Require the "h1" element',
		line: 1,
		col: 1,
		raw: '<main>',
	};

	test.each([
		['<main>{#if a}<h1>a</h1>{:else}<h1>b</h1>{/if}</main>', svelte, []],
		['<main>{#if a}{#if b}<h1>a</h1>{/if}{/if}</main>', svelte, []],
		['<main>{#if a}{content}{/if}</main>', svelte, [requiresH1]],
		['<main>{#each a as b}<h1>a</h1>{/each}</main>', svelte, []],
		['<main>{#each a as b}{#if b}{@render c()}{/if}{/each}</main>', svelte, []],
		['main\n  case a\n    when 1\n      p a\n    default\n      h1 b', pug, []],
		['main\n  case a\n    when 1\n      p a\n    default\n      include b', pug, []],
		['<template><main><template v-if="a"><h1>a</h1></template></main></template>', vue, []],
	])(
		'[require-element-032] what a branch may render is not missing, and a text that it renders is no element: %s',
		async (code, config, expected) => {
			const { violations } = await mlRuleTest(rule, code, { ...config, nodeRule });
			expect(violations).toStrictEqual(expected);
		},
	);

	test.each([
		['<main>{#if a}<p>a</p>{/if}</main>', svelte, 1, '<main>'],
		['<main>{#if a}<div><h1>a</h1></div>{/if}</main>', svelte, 1, '<main>'],
		['<main>{#each a as b}{#if b}<p>a</p>{/if}{/each}</main>', svelte, 1, '<main>'],
		['<template><main><template v-if="a"><p>a</p></template></main></template>', vue, 11, '<main>'],
		['main\n  case a\n    when 1\n      p a\n    default\n      p b', pug, 1, 'main'],
	])('[require-element-033] no branch renders it: %s', async (code, config, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { ...config, nodeRule });
		expect(violations).toStrictEqual([
			{ severity: 'error', message: 'Require the "h1" element', line: 1, col, raw },
		]);
	});
});

test.each([
	['<main><% if (a) { %><h1>b</h1><% } else { %><p>c</p><% } %></main>', []],
	['<main><% if (a) { %><p>b</p><% } else { %><p>c</p><% } %></main>', [[1, '<main>']]],
	['<% if (a) { %><main class="b"><% } else { %><main><% } %><h1>c</h1></main>', []],
	['<% if (a) { %><main class="b"><% } else { %><main><% } %><p>c</p></main>', [[45, '<main>']]],
] as const)('[require-element-034] the branches of a template language: %s', async (code, reports) => {
	const { violations } = await mlRuleTest(rule, code, {
		nodeRule: [{ selector: 'main', rule: ['h1'] }],
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual(
		reports.map(([col, raw]) => ({ severity: 'error', message: 'Require the "h1" element', line: 1, col, raw })),
	);
});

describe('what a component renders by itself', () => {
	const pretenders = [
		{
			selector: 'Player',
			as: { element: 'video', contents: [{ element: 'track' }, { slot: true as const }] },
		},
		{
			selector: 'Plain',
			as: { element: 'video', contents: [{ element: 'source' }, { slot: true as const }] },
		},
		{
			selector: 'Unknown',
			as: { element: 'video', contents: [{ dynamic: true as const }, { slot: true as const }] },
		},
		{ selector: 'Tracks', as: { element: '#fragment', contents: [{ element: 'track' }] } },
		{ selector: 'Any', as: { element: '#fragment', contents: [{ dynamic: true as const }] } },
	];
	const nodeRule = [{ selector: 'video', rule: ['track'] }];
	const message = 'Require the "track" element';

	test.each([
		'<Player />',
		'<Unknown />',
		'<Plain><track /></Plain>',
		'<video><Tracks /></video>',
		'<video><Any /></video>',
	])('[require-element-035] is among the children of the element (%s)', async source => {
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders,
			nodeRule,
		});
		expect(violations).toStrictEqual([]);
	});

	test.each(['<Plain />', '<Plain><source /></Plain>'])(
		'[require-element-036] is reported when it has no required child, and none is given (%s)',
		async source => {
			const { violations } = await mlRuleTest(rule, source, {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders,
				nodeRule,
			});
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 1, message, raw: source.slice(0, source.indexOf('>') + 1) },
			]);
		},
	);

	test('[require-element-037] is an element of the document', async () => {
		const page = (body: string) => `<!doctype html><html lang="en"><body>${body}</body></html>`;
		const options = {
			rule: ['h1'],
			pretenders: [
				{ selector: 'x-hero', as: { element: 'header', contents: [{ element: 'h1' }] } },
				{ selector: 'x-title', as: { element: 'header', contents: [{ element: 'h2', contents: [] }] } },
				{ selector: 'x-any', as: { element: 'header', contents: [{ dynamic: true as const }] } },
			],
		};
		expect((await mlRuleTest(rule, page('<x-hero></x-hero>'), options)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, page('<x-any></x-any>'), options)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, page('<x-title></x-title>'), options)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message: 'Require the "h1" element', raw: '<' },
		]);
	});
});

describe('a child in a branch of a condition', () => {
	const options = {
		parser: { '.*': '@markuplint/svelte-parser' },
		nodeRule: [{ selector: 'video', rule: ['track'] }],
	};

	test.each([
		'<video>{#if a}<track>{/if}</video>',
		'<video>{#if a}<Unknown />{/if}</video>',
		'<video>{#if a}{@render tracks()}{/if}</video>',
	])('[require-element-038] is or may be the required one (%s)', async source => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});

	test('[require-element-039] is not the required one', async () => {
		const { violations } = await mlRuleTest(rule, '<video>{#if a}<source>{/if}</video>', options);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message: 'Require the "track" element', raw: '<video>' },
		]);
	});
});

test('[require-element-040] an expression that is known to render no element does not stand for the required child', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		nodeRule: [{ selector: 'video', rule: ['track'] }],
	};
	expect((await mlRuleTest(rule, '<video>{tracks}</video>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<video>{/* tracks */}</video>', options)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, message: 'Require the "track" element', raw: '<video>' },
	]);
});

describe('an expression that holds elements', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		nodeRule: [{ selector: 'head', rule: ['meta[charset]'] }],
	};

	test.each([
		'<head>{a ? <meta charset="utf-8" /> : null}</head>',
		'<head>{a ? <meta name="description" /> : tags}</head>',
		'<head>{tags.map(tag => (tag.a ? <meta name="description" /> : tag.b))}</head>',
		'<head>{render(<meta name="description" />)}</head>',
		'<head>{tags.map(tag => { return <meta charset="utf-8" />; })}</head>',
	])('[require-element-041] renders or may render the required one (%s)', async source => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		'<head>{a && <meta name="description" />}</head>',
		'<head>{a ? <meta name="description" /> : <script />}</head>',
		'<head>{tags.map(tag => <meta name="description" />)}</head>',
	])('[require-element-042] does not render the required one (%s)', async source => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message: 'Require the "meta[charset]" element', raw: '<head>' },
		]);
	});
});

describe('what may be the required element, in the whole document or in an element', () => {
	const optionsOf = (language: string) => ({
		parser: { '.*': `@markuplint/${language}-parser` },
		...(language === 'vue' ? { specs: { '.*': '@markuplint/vue-spec' } } : {}),
	});

	test.each([
		['svelte', '<main>{content}</main>', '<main>'],
		['ejs', '<main><%= content %></main>', '<main>'],
		['ejs', '<main><% const a = 1; %></main>', '<main>'],
	])('[require-element-043] is no code that renders only a text or nothing (%s: %s)', async (language, code, raw) => {
		const violation = { severity: 'error', line: 1, col: 1, message: 'Require the "h1" element' };
		const inDocument = await mlRuleTest(rule, code, { ...optionsOf(language), rule: ['h1'] });
		expect(inDocument.violations).toStrictEqual([{ ...violation, raw: '<' }]);
		const inElement = await mlRuleTest(rule, code, {
			...optionsOf(language),
			nodeRule: [{ selector: 'main', rule: ['h1'] }],
		});
		expect(inElement.violations).toStrictEqual([{ ...violation, raw }]);
	});

	test.each([
		['svelte', '<main>{@html content}</main>'],
		['ejs', '<main><%- content %></main>'],
		['vue', '<template><main v-html="content"></main></template>'],
		['astro', '<main><Fragment set:html={content} /></main>'],
	])('[require-element-044] is code that may render an element (%s: %s)', async (language, code) => {
		const inDocument = await mlRuleTest(rule, code, { ...optionsOf(language), rule: ['h1'] });
		expect(inDocument.violations).toStrictEqual([]);
		const inElement = await mlRuleTest(rule, code, {
			...optionsOf(language),
			nodeRule: [{ selector: 'main', rule: ['h1'] }],
		});
		expect(inElement.violations).toStrictEqual([]);
	});
});

test.each<[string, string[]]>([
	['<head>{a.map(({ b = <i /> }) => <title>{b}</title>)}</head>', ['<head>']],
	['<head>{(() => { const b = <i />; return <title>{b}</title>; })()}</head>', ['<head>']],
	['<head>{(() => { const b = <meta />; return <title>{b}</title>; })()}</head>', ['<head>']],
	['<head>{(() => { const b = <meta />; return b; })()}</head>', []],
	['<head>{(() => { const b = <i />; return c(<title>{b}</title>); })()}</head>', []],
	['<head>{c(<i />)}</head>', []],
])(
	'[require-element-045] Astro: an element that another part of the expression renders is none of the element around it: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/astro-parser' },
			nodeRule: [{ selector: 'head', rule: ['meta'] }],
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, number]>([
	['{a.map(({ b = <i>c</i> }) => <title>d</title>)}', 1],
	['<div>{(() => { const b = <i />; return <p>c</p>; })()}</div>', 1],
	['<div>{(() => { const b = <meta />; return <p>{b}</p>; })()}</div>', 0],
	['<div>{c(<i />)}</div>', 0],
])(
	'[require-element-046] Astro: an element that another part of the expression renders is nothing unknown in the document: %s',
	async (code, count) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/astro-parser' },
			rule: ['meta'],
		});
		expect(violations).toHaveLength(count);
	},
);
