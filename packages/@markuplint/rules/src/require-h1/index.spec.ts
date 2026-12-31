import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[require-h1-001] h1', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body>text</body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'Require a heading of level 1',
			line: 1,
			col: 1,
			raw: '<',
		},
	]);
});

test('[require-h1-002] an h1 in the content of a template does not satisfy the document', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><template><h1>text</h1></template></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'Require a heading of level 1',
			line: 1,
			col: 1,
			raw: '<',
		},
	]);
});

test('[require-h1-003] an h1 in the document is enough when a template has none', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><h1>text</h1><template><p>text</p></template></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[require-h1-004] h1', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><h1>text</h1></body></html>');
	expect(violations.length).toBe(0);
});

test('[require-h1-005] h1', async () => {
	const { violations } = await mlRuleTest(rule, '<div><h2>text</h2></div>');
	expect(violations.length).toBe(0);
});

test('[require-h1-006] enable option "in-document-fragment"', async () => {
	const { violations } = await mlRuleTest(rule, '<div><h2>text</h2></div>', {
		rule: {
			options: {
				'in-document-fragment': true,
			},
		},
	});
	expect(violations.length).toBe(1);
});

test('[require-h1-007] The `as` attribute', async () => {
	expect((await mlRuleTest(rule, '<html><body><x-h1 as="h1">text</x-h1></body></html>')).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, '<html><body><x-h2 as="h2">text</x-h2></body></html>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'Require a heading of level 1',
			raw: '<',
		},
	]);
});

test('[require-h1-008] Issue #57', async () => {
	const { violations } = await mlRuleTest(rule, '');
	expect(violations.length).toBe(0);
});

test('[require-h1-009] role=heading with aria-level=1 satisfies the document', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><div role="heading" aria-level="1">x</div></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[require-h1-010] an offset h1 still satisfies via accessibility level 1', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><section headingoffset="1"><h1>x</h1></section></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[require-h1-011] an h1 whose HTML level is 2 or more for every dynamic offset is not a top heading', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <section headingoffset="1"><div headingoffset={n}><h1 aria-level="2">x</h1></div></section>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'Require a heading of level 1',
			line: 1,
			col: 1,
			raw: '<',
		},
	]);
});

test('[require-h1-012] an h1 whose HTML level may be 1 under a dynamic headingreset satisfies the document', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'const A = () => <section headingoffset="1"><div headingreset={c}><h1 aria-level="2">x</h1></div></section>;',
		{ parser: { '.*': '@markuplint/jsx-parser' }, rule: { options: { 'in-document-fragment': true } } },
	);
	expect(violations).toStrictEqual([]);
});

test('[require-h1-013] a heading under a spread attribute that may give an offset is not a level-1 heading when it cannot be level 1', async () => {
	const { violations } = await mlRuleTest(rule, 'const A = () => <section {...p}><h2>x</h2></section>;', {
		parser: { '.*': '@markuplint/jsx-parser' },
		rule: { options: { 'in-document-fragment': true } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'Require a heading of level 1',
			line: 1,
			col: 1,
			raw: '<',
		},
	]);
});

test('[require-h1-014] an h1 under a component that no pretender resolved may be of level 1 and satisfies the document', async () => {
	const { violations } = await mlRuleTest(rule, 'const A = () => <Section><h1 aria-level="2">x</h1></Section>;', {
		parser: { '.*': '@markuplint/jsx-parser' },
		rule: { options: { 'in-document-fragment': true } },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<html><body><p>a</p></body></html>',
		{ rule: true, nodeRule: [{ selector: 'p', rule: false }] },
		[{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' }],
	],
	['<html><body><p>a</p></body></html>', { rule: false, nodeRule: [{ selector: 'p', rule: true }] }, []],
])(
	'[require-h1-015] the setting of the document decides, not that of an element: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<h<%= level %>>a</h<%= level %>>', []],
	['<<%= tag %>>a</<%= tag %>>', []],
	['<div><h1<%= a %>>a</h1<%= a %>></div>', []],
	[
		'<h2<%= a %>>a</h2<%= a %>>',
		[{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' }],
	],
	[
		'<x-<%= a %>>a</x-<%= a %>>',
		[{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' }],
	],
])(
	'[require-h1-016] an element that may be `h1` by the name that a template language gives it: %s',
	async (body, expected) => {
		const { violations } = await mlRuleTest(rule, `<!doctype html><html><head></head><body>${body}</body></html>`, {
			parser: { '.*': '@markuplint/ejs-parser' },
		});
		expect(violations).toStrictEqual(expected);
	},
);

test('[require-h1-017] a heading in a `template` is of another tree, whatever its name is', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html><head></head><body><template><h<%= a %>>b</h<%= a %>></template></body></html>',
		{ parser: { '.*': '@markuplint/ejs-parser' } },
	);
	expect(violations).toStrictEqual([
		{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' },
	]);
});

test('[require-h1-018] an h1 that a component renders by itself satisfies the document', async () => {
	const page = '<!doctype html><html lang="en"><body><x-hero></x-hero></body></html>';
	const hero = (level: 'h1' | 'h2') => ({
		pretenders: [{ selector: 'x-hero', as: { element: 'header', contents: [{ element: level }] } }],
	});
	expect((await mlRuleTest(rule, page, hero('h1'))).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, page, hero('h2'))).violations).toStrictEqual([
		{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' },
	]);
});

describe('a heading that the markup does not tell', () => {
	const lint = async (language: string, body: string, head = '') =>
		(
			await mlRuleTest(rule, `<!doctype html><html><head>${head}</head><body>${body}</body></html>`, {
				parser: { '.*': `@markuplint/${language}-parser` },
				rule: { options: { 'in-document-fragment': true } },
			})
		).violations;

	test.each([
		['erb', '<%= yield %>'],
		['erb', '<main><%= yield %></main>'],
		['astro', '<Hero />'],
		['astro', '<main><slot /></main>'],
	])('[require-h1-019] may be the one: %s: %s', async (language, body) => {
		expect(await lint(language, body)).toStrictEqual([]);
	});

	test.each([
		['erb', '<p><%= a %></p>', '<title><%= b %></title><%= c %>'],
		['erb', '<template><%= a %></template>', ''],
		['astro', '<p set:html={a} />', ''],
		['astro', '{a && <h2>b</h2>}', ''],
		['html', '<my-el></my-el>', ''],
	])('[require-h1-020] is not in the document: %s: %s', async (language, body, head) => {
		expect(await lint(language, body, head)).toStrictEqual([
			{ severity: 'warning', message: 'Require a heading of level 1', line: 1, col: 1, raw: '<' },
		]);
	});
});

describe('content that is known in part', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([['php', '<html><body><?php the_content(); ?></body></html>']])(
		'[require-h1-021] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'html',
			'<!doctype html><html><body><slot></slot></body></html>',
			[{ severity: 'warning', line: 1, col: 1, message: 'Require a heading of level 1', raw: '<' }],
		],
		[
			'erb',
			'<html><body><% x = 1 %><p>a</p></body></html>',
			[{ severity: 'warning', line: 1, col: 1, message: 'Require a heading of level 1', raw: '<' }],
		],
		[
			'php',
			'<html><body><?php $b = 1; ?></body></html>',
			[{ severity: 'warning', line: 1, col: 1, message: 'Require a heading of level 1', raw: '<' }],
		],
	])(
		'[require-h1-022] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

test.each(['<div><div role="heading" aria-level="1" {...props}>a</div></div>', '<div><h2 aria-level={a}>a</h2></div>'])(
	'[require-h1-023] a heading whose level code may make 1 is taken for a top heading: %s',
	async code => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/jsx-parser' },
			specs: { '.*': '@markuplint/react-spec' },
			rule: { options: { 'in-document-fragment': true } },
		});
		expect(violations).toStrictEqual([]);
	},
);
