import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-skipped-heading-level-001] No skipped', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<h1>...</h1>
<p>...</p>
<h2>...</h2>
<p>...</p>
<h3>...</h3>
<p>...</p>
<h2>...</h2>
<p>...</p>
<h3>...</h3>
<p>...</p>
<h4>...</h4>
<p>...</p>
<h2>...</h2>
<p>...</p>
`,
	);
	expect(violations.length).toBe(0);
});

test('[no-skipped-heading-level-002] First heading at h3 (no preceding heading lead)', async () => {
	// HTML LS §4.3.11 only constrains a heading "following another heading lead".
	// A document whose first heading is h3 has no lead, so it must not fire.
	const { violations } = await mlRuleTest(
		rule,
		`
<h3>...</h3>
<p>...</p>
<h4>...</h4>
`,
	);
	expect(violations.length).toBe(0);
});

test('[no-skipped-heading-level-003] First heading at h6 (no preceding heading lead)', async () => {
	// Confirms the relaxation extends to every level, not only h3.
	const { violations } = await mlRuleTest(rule, '<h6>...</h6>');
	expect(violations.length).toBe(0);
});

test('[no-skipped-heading-level-004] a heading in the content of a template is not in the sequence of the document', async () => {
	const { violations } = await mlRuleTest(rule, '<h1>a</h1><template><h3>b</h3></template><h2>c</h2>');
	expect(violations).toStrictEqual([]);
});

test('[no-skipped-heading-level-005] the headings in the content of a template are a sequence of their own', async () => {
	const { violations } = await mlRuleTest(rule, '<h1>a</h1><template><h1>b</h1><h3>c</h3></template>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'Heading levels must not be skipped',
			raw: '<h3>',
		},
	]);
});

test('[no-skipped-heading-level-006] the headings of a declarative shadow root are a sequence of their own', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<h1>a</h1><div><template shadowrootmode="open"><h2>b</h2><h4>c</h4></template></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 58,
			message: 'Heading levels must not be skipped',
			raw: '<h4>',
		},
	]);
});

test('[no-skipped-heading-level-007] Skipped', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<h1>...</h1>
<p>...</p>
<h2>...</h2>
<p>...</p>
<h4>...</h4>
<p>...</p>
<h2>...</h2>
<p>...</p>
<h5>...</h5>
<p>...</p>
`,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 6,
			col: 1,
			message: 'Heading levels must not be skipped',
			raw: '<h4>',
		},
		{
			severity: 'error',
			line: 10,
			col: 1,
			message: 'Heading levels must not be skipped',
			raw: '<h5>',
		},
	]);
});

test('[no-skipped-heading-level-008] First h3 then h5 still fires on h5', async () => {
	// Once the rule has a real previous heading lead (h3), a subsequent h5 is a
	// real skip (3+1=4 < 5) and must fire — proving the relaxation does not
	// suppress legitimate skips.
	const { violations } = await mlRuleTest(
		rule,
		`
<h3>...</h3>
<p>...</p>
<h5>...</h5>
`,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 4,
			col: 1,
			message: 'Heading levels must not be skipped',
			raw: '<h5>',
		},
	]);
});

test('[no-skipped-heading-level-009] Descending then ascending fires only on the skip', async () => {
	// Descents (h6 -> h3) are unconstrained. After h3 sets the new lead,
	// jumping to h5 (3+1=4 < 5) is a real skip and must fire on h5 only.
	const { violations } = await mlRuleTest(
		rule,
		`
<h6>...</h6>
<h3>...</h3>
<h5>...</h5>
`,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 4,
			col: 1,
			message: 'Heading levels must not be skipped',
			raw: '<h5>',
		},
	]);
});

test('[no-skipped-heading-level-018] headingoffset that skips a computed level is reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<h1>Title</h1><section headingoffset="2"><h1>Section</h1></section>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'Heading levels must not be skipped',
			raw: '<h1>',
		},
	]);
});

test('[no-skipped-heading-level-019] own headingoffset that fills the step is not reported', async () => {
	const { violations } = await mlRuleTest(rule, '<h1 headingoffset="1">Title</h1><h3>Section</h3>');
	expect(violations).toStrictEqual([]);
});

test('[no-skipped-heading-level-020] without headingreset an outer offset that skips is reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<h1>a</h1><div headingoffset="3"><section><h2>b</h2></section></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 43,
			message: 'Heading levels must not be skipped',
			raw: '<h2>',
		},
	]);
});

test('[no-skipped-heading-level-021] headingreset stops an outer offset from causing a skip', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<h1>a</h1><div headingoffset="3"><section headingreset><h2>b</h2></section></div>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-skipped-heading-level-022] headingoffset inside a declarative shadow root is used in that tree', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div><template shadowrootmode="open"><h1>a</h1><section headingoffset="2"><h1>b</h1></section></template></div>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 75,
			message: 'Heading levels must not be skipped',
			raw: '<h1>',
		},
	]);
});

test('[no-skipped-heading-level-023] aria-level does not change the compared level', async () => {
	const { violations } = await mlRuleTest(rule, '<h1>a</h1><h3 aria-level="2">b</h3>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'Heading levels must not be skipped',
			raw: '<h3 aria-level="2">',
		},
	]);
});

describe('a heading offset that is known only at run time', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[no-skipped-heading-level-024] a heading after one whose level is not known is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section headingoffset={n}><h2>b</h2></section><h4>c</h4></>;',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-025] a skip that holds for every offset is reported', async () => {
		// The `h3` is of level 3 or more whatever `n` is, and it follows a heading of level 1
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section headingoffset={n}><h3>b</h3></section></>;',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 56,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-026] a dynamic offset on the heading itself', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><h2 headingoffset={n}>b</h2><h4>c</h4></>;',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-027] a dynamic headingreset gives the levels with and without the reset', async () => {
		// The `h2` is of level 2 or 3, so the `h5` after it skips a level either way
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section headingoffset="1"><div headingreset={c}><h2>b</h2></div></section><h5>c</h5></>;',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 104,
				message: 'Heading levels must not be skipped',
				raw: '<h5>',
			},
		]);
	});

	test('[no-skipped-heading-level-028] an offset written as a literal is known', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section headingoffset={1}><h1>b</h1></section><div headingreset={true}><h2>c</h2></div><div headingreset={false}><h4>d</h4></div></>;',
			jsx,
		);
		// The `h1` in `headingoffset={1}` is of level 2, and the `h2` under the reset of level 2; `headingreset={false}`
		// is not output, so the `h4` is of level 4 after a heading of level 2
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 143,
				message: 'Heading levels must not be skipped',
				raw: '<h4>',
			},
		]);
	});

	test('[no-skipped-heading-level-029] the highest level that a dynamic headingreset may give is the heading lead', async () => {
		// The `h2` is of level 2 or 3, so the `h4` after it may follow a heading of level 3
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section headingoffset="1"><div headingreset={c}><h2>b</h2></div></section><h4>c</h4></>;',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-030] a dynamic headingoffset of Svelte', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<h1>a</h1><section headingoffset={n}><h2>b</h2></section><h4>c</h4>',
			{ parser: { '.*': '@markuplint/svelte-parser' } },
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-031] a dynamic headingoffset of Vue', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><h1>a</h1><section :headingoffset="n"><h2>b</h2></section><h4>c</h4></template>',
			{ parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('Markdown parser', () => {
	test('[no-skipped-heading-level-010] HTML headings in Markdown: h1 then h3 skips h2', async () => {
		const { violations } = await mlRuleTest(rule, '<h1>Heading 1</h1>\n\n<h3>Heading 3</h3>\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-011] HTML headings in Markdown: no skip', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<h1>Heading 1</h1>\n\n<h2>Heading 2</h2>\n\n<h3>Heading 3</h3>\n',
			{
				parser: {
					'.*': '@markuplint/markdown-parser',
				},
			},
		);
		expect(violations.length).toBe(0);
	});

	test('[no-skipped-heading-level-012] Markdown syntax headings: h1 then h3 skips h2', async () => {
		// Markdown headings are now converted to HTML heading elements.
		// Therefore no-skipped-heading-level rule detects h1 → h3 skip.
		const { violations } = await mlRuleTest(rule, '# Heading 1\n\n### Heading 3\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '### Heading 3',
			},
		]);
	});

	test('[no-skipped-heading-level-013] Mixed Markdown + HTML headings: h1 Markdown then h3 HTML skips h2', async () => {
		const { violations } = await mlRuleTest(rule, '# Heading 1\n\n<h3>Heading 3</h3>\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});
});

describe('Markdown parser - multiple heading skip', () => {
	test('[no-skipped-heading-level-014] h1 then h2 then h4 skips h3', async () => {
		const { violations } = await mlRuleTest(rule, '# Heading 1\n\n## Heading 2\n\n#### Heading 4\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '#### Heading 4',
			},
		]);
	});
});

describe('MDX parser', () => {
	test('[no-skipped-heading-level-015] HTML headings in MDX: h1 then h3 skips h2', async () => {
		const { violations } = await mlRuleTest(rule, '<h1>Heading 1</h1>\n\n<h3>Heading 3</h3>\n', {
			parser: {
				'.*': '@markuplint/mdx-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-016] HTML headings in MDX: no skip', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<h1>Heading 1</h1>\n\n<h2>Heading 2</h2>\n\n<h3>Heading 3</h3>\n',
			{
				parser: {
					'.*': '@markuplint/mdx-parser',
				},
			},
		);
		expect(violations.length).toBe(0);
	});

	test('[no-skipped-heading-level-017] Markdown syntax headings in MDX: h1 then h3 skips h2', async () => {
		// Markdown headings are now converted to HTML heading elements in MDX too.
		const { violations } = await mlRuleTest(rule, '# Heading 1\n\n### Heading 3\n', {
			parser: {
				'.*': '@markuplint/mdx-parser',
			},
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'Heading levels must not be skipped',
				raw: '### Heading 3',
			},
		]);
	});
});

describe('an offset that the markup does not tell', () => {
	test('[no-skipped-heading-level-032] two headings under the same spread attribute skip a level whatever it gives', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <section {...p}><h1>a</h1><h3>b</h3></section>;',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 43,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-033] a heading under a spread attribute that may set headingreset is not reported in a fragment, as the heading before it has the offset of the usage site', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><h1>a</h1><section {...p}><h3>b</h3></section></>;',
			{
				parser: { '.*': '@markuplint/jsx-parser' },
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-034] a heading after one under a spread attribute is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <><section {...p}><h1>a</h1></section><h4>b</h4></>;',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-035] two headings under the same component that no pretender resolved skip a level', async () => {
		const { violations } = await mlRuleTest(rule, 'const A = () => <Section><h1>a</h1><h3>b</h3></Section>;', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 36,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-036] two headings of a fragment skip a level whatever the usage site gives', async () => {
		const { violations } = await mlRuleTest(rule, 'const A = () => <><h1>a</h1><h3>b</h3></>;', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 29,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-037] two headings under the same dynamic offset skip a level', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'const A = () => <section headingoffset={n}><h1>a</h1><h3>b</h3></section>;',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 54,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-038] two headings under the same spread attribute of a document skip a level', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<!doctype html><html><body><section x-bind="o"><h1>a</h1><h3>b</h3></section></body></html>',
			{ parser: { '.*': '@markuplint/alpine-parser' }, specs: { '.*': '@markuplint/alpine-spec' } },
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 58,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-039] a heading after one under a spread attribute of a document is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<!doctype html><html><body><h1>a</h1><section x-bind="o"><h2>b</h2></section><h4>c</h4></body></html>',
			{ parser: { '.*': '@markuplint/alpine-parser' }, specs: { '.*': '@markuplint/alpine-spec' } },
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-040] a heading under a spread attribute of a document is of level 3 or more', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<!doctype html><html><body><h1>a</h1><section x-bind="o"><h3>b</h3></section></body></html>',
			{ parser: { '.*': '@markuplint/alpine-parser' }, specs: { '.*': '@markuplint/alpine-spec' } },
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 58,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});

	test('[no-skipped-heading-level-041] two headings in the content of a template skip a level whatever the place of the template gives', async () => {
		const { violations } = await mlRuleTest(rule, '<template><h1>a</h1><h3>b</h3></template>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 21,
				message: 'Heading levels must not be skipped',
				raw: '<h3>',
			},
		]);
	});
});

test.each([
	[
		'<h1>a</h1><h3 class="x">b</h3><h5>c</h5>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 31, raw: '<h5>' }],
	],
	['<h1>a</h1><h2 class="x">b</h2><h3>c</h3>', { rule: true, nodeRule: [{ selector: '.x', rule: false }] }, []],
	[
		'<h1>a</h1><h3>b</h3>',
		{ rule: false, nodeRule: [{ selector: 'h3', rule: { severity: 'info' as const } }] },
		[{ severity: 'info', message: 'Heading levels must not be skipped', line: 1, col: 11, raw: '<h3>' }],
	],
])(
	'[no-skipped-heading-level-042] nodeRules turn the rule off for a heading, which is still a lead: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['{#if a}<h1>a</h1>{:else}<h3>b</h3>{/if}', { rule: true, parser: { '.*': '@markuplint/svelte-parser' } }, []],
	[
		'<h1>a</h1>{#if a}<h2>b</h2>{:else}<h3>c</h3>{/if}',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 35, raw: '<h3>' }],
	],
	['<h1>a</h1>{#if a}<h2>b</h2>{/if}<h3>c</h3>', { rule: true, parser: { '.*': '@markuplint/svelte-parser' } }, []],
	[
		'{#if a}<h1>a</h1>{:else}<h2>b</h2>{/if}<h4>c</h4>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 40, raw: '<h4>' }],
	],
	[
		'{#if a}<h2>a</h2>{:else}<h1>b</h1>{/if}<h3>c</h3>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[],
	],
	[
		'<h3>a</h3>{#if a}<h1>a</h1>{:else}<h1>b</h1>{/if}<h3>c</h3>',
		{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 50, raw: '<h3>' }],
	],
	[
		'<template><h1>a</h1><h2 v-if="a">b</h2><h3 v-else>c</h3></template>',
		{ rule: true, parser: { '.*': '@markuplint/vue-parser' } },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 40, raw: '<h3 v-else>' }],
	],
	[
		'<div><h1>a</h1>{a ? <h2>b</h2> : <h3>c</h3>}</div>',
		{ rule: true, parser: { '.*': '@markuplint/jsx-parser' } },
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 34, raw: '<h3>' }],
	],
])(
	'[no-skipped-heading-level-043] the lead of each branch of a conditional block: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<h1>a</h1><h<%= n %>>b</h<%= n %>><h4>c</h4>', []],
	['<h1>a</h1><<%= tag %>>b</<%= tag %>><h4>c</h4>', []],
	[
		'<h1>a</h1><div<%= attrs %>>b</div><h4>c</h4>',
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 35, raw: '<h4>' }],
	],
	[
		'<h1>a</h1><h<%= n %>>b</h<%= n %>><h2>c</h2><h4>d</h4>',
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 45, raw: '<h4>' }],
	],
])(
	'[no-skipped-heading-level-044] a heading after an element that may be one by the name that a template language gives it: %s',
	async (code, reports) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
		expect(violations).toStrictEqual(reports);
	},
);

test.each([
	['<h1>a</h1><% if (a) { %><h2>b</h2><% } else { %><h2>c</h2><% } %><h3>d</h3>', []],
	[
		'<h1>a</h1><% if (a) { %><h2>b</h2><% } else { %><h3>c</h3><% } %>',
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 49, raw: '<h3>' }],
	],
	['<h1>a</h1><% if (a) { %><h2>b</h2><% } else { %><p>c</p><% } %><h3>d</h3>', []],
	['<h1>a</h1><% if (a) { %><h2 class="b"><% } else { %><h2><% } %>c</h2><h3>d</h3>', []],
	[
		'<% if (a) { %><h1>b</h1><% } else { %><h2>c</h2><% } %><h4>d</h4>',
		[{ severity: 'error', message: 'Heading levels must not be skipped', line: 1, col: 56, raw: '<h4>' }],
	],
])('[no-skipped-heading-level-045] headings in the branches of a template language: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(expected);
});

describe('headings that a component renders by itself', () => {
	const jsx = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Section', as: { element: 'section', contents: [{ element: 'h2' }, { slot: true as const }] } },
			{ selector: 'Aside', as: { element: 'aside', contents: [{ element: 'h3' }] } },
			{ selector: 'Article', as: { element: 'article', contents: [{ element: 'h1' }, { element: 'h3' }] } },
		],
	};

	test('[no-skipped-heading-level-046] one before the children given to the component is their heading lead', async () => {
		const { violations } = await mlRuleTest(rule, '<><h1>a</h1><Section><h3>b</h3></Section></>', jsx);
		expect(violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-047] one that skips a level is reported on the component', async () => {
		const { violations } = await mlRuleTest(rule, '<><h1>a</h1><Aside /></>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 13,
				message: 'Heading levels must not be skipped',
				raw: '<Aside />',
			},
		]);
	});

	test('[no-skipped-heading-level-048] two that one component renders are not judged where it is used', async () => {
		expect((await mlRuleTest(rule, '<Article />', jsx)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<><Article /><h5>a</h5></>', jsx)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				message: 'Heading levels must not be skipped',
				raw: '<h5>',
			},
		]);
	});
});

describe('headings of which the markup does not tell whether a render has both', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const skipped = (col: number, raw: string) => [
		{ severity: 'error', line: 1, col, message: 'Heading levels must not be skipped', raw },
	];

	test.each([
		'const A = () => <h2>a</h2>; const B = () => <h4>b</h4>;',
		'const A = () => { if (a) { return <h2>a</h2>; } return <h4>b</h4>; };',
		'<>{a ? <h2>a</h2> : <h4>b</h4>}</>',
	])('[no-skipped-heading-level-049] the one is not the heading lead of the other (%s)', async code => {
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});

	test('[no-skipped-heading-level-050] the heading lead before both is that of each', async () => {
		const { violations } = await mlRuleTest(rule, '<><h1>a</h1>{a ? <h2>b</h2> : <h4>c</h4>}</>', jsx);
		expect(violations).toStrictEqual(skipped(31, '<h4>'));
	});

	test('[no-skipped-heading-level-051] a heading that every render has after one in a condition follows it', async () => {
		const { violations } = await mlRuleTest(rule, '<>{a && <h2>b</h2>}<h4>c</h4></>', jsx);
		expect(violations).toStrictEqual(skipped(20, '<h4>'));
	});

	test('[no-skipped-heading-level-052] each component of a file is a sequence of its own', async () => {
		const code = 'const A = () => <h1>a</h1>; const B = () => <><h2>b</h2><h4>c</h4></>;';
		const { violations } = await mlRuleTest(rule, code, jsx);
		expect(violations).toStrictEqual(skipped(57, '<h4>'));
	});
});

test('[no-skipped-heading-level-053] a heading that a component renders on a condition may be the heading lead, and is not reported', async () => {
	const slot = { slot: true as const };
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Section',
				as: { element: 'div', contents: [{ element: 'h3', optional: true, contents: [{ text: 'a' }] }, slot] },
			},
			{
				selector: 'Page',
				as: { element: 'div', contents: [{ element: 'h1', optional: true, contents: [{ text: 'a' }] }, slot] },
			},
		],
	};
	expect((await mlRuleTest(rule, '<><h1>a</h1><Section>b</Section></>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<><h1>a</h1><Section><h3>b</h3></Section></>', options)).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, '<><h1>a</h1><Page><h3>b</h3></Page></>', options)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 19, message: 'Heading levels must not be skipped', raw: '<h3>' },
	]);
});

test.each([
	['svelte', '<h1>a</h1><svelte:element this={tag}>b</svelte:element><h3>c</h3>'],
	['pug', 'h1 a\n#{tag} b\nh3 c'],
])(
	'[no-skipped-heading-level-054] an element whose name code gives may be the heading between: %s %s',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
		expect(violations).toStrictEqual([]);
	},
);

test('[no-skipped-heading-level-055] a heading that a callback of `map` returns comes after those before the expression', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<><h1>a</h1>{b.map(c => { return <h3>{c}</h3>; })}</>', { parser });
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 34, message: 'Heading levels must not be skipped', raw: '<h3>' },
	]);
});

test('[no-skipped-heading-level-056] every branch of a `case` of Pug has a heading that comes before the next one', async () => {
	const parser = { '.*': '@markuplint/pug-parser' };
	const after = (other: string) => `h2 a\ncase b\n  when 1\n    h1 c\n  default\n    ${other} d\nh3 e`;
	expect((await mlRuleTest(rule, after('h1'), { parser })).violations).toStrictEqual([
		{ severity: 'error', line: 7, col: 1, message: 'Heading levels must not be skipped', raw: 'h3' },
	]);
	expect((await mlRuleTest(rule, after('p'), { parser })).violations).toStrictEqual([]);
});

describe('a heading that the markup does not tell', () => {
	const lint = async (language: string, code: string) =>
		(
			await mlRuleTest(rule, code, {
				parser: { '.*': `@markuplint/${language}-parser` },
				...(language === 'vue' ? { specs: { '.*': '@markuplint/vue-spec' } } : {}),
			})
		).violations;

	test.each([
		['jsx', '<><h1>a</h1>{x}<h3>b</h3></>'],
		['jsx', '<><h1>a</h1><X /><h3>b</h3></>'],
		['jsx', '<><h1>a</h1><ul>{x}</ul><h3>b</h3></>'],
		['erb', '<h1>a</h1><%= b %><h3>c</h3>'],
		['ejs', '<h1>a</h1><%- b %><h3>c</h3>'],
		['php', '<h1>a</h1><?php b(); ?><h3>c</h3>'],
		['nunjucks', "<h1>a</h1>{% include 'b' %}<h3>c</h3>"],
		['astro', '<h1>a</h1><Fragment set:html={b} /><h3>c</h3>'],
		['svelte', '<h1>a</h1>{@html b}<h3>c</h3>'],
		['vue', '<template><h1>a</h1><slot /><h3>b</h3></template>'],
		['vue', '<template><h1>a</h1><div v-html="b"></div><h3>c</h3></template>'],
		// The component may render it after what it is given, or before
		['jsx', '<><X><h1>a</h1></X><h3>b</h3></>'],
		['jsx', '<><h1>a</h1><X><h3>b</h3></X></>'],
		['svelte', '{#if a}<h1>a</h1>{:else}<h1>b</h1><X />{/if}<h3>c</h3>'],
	])('[no-skipped-heading-level-057] may come between: %s: %s', async (language, code) => {
		expect(await lint(language, code)).toStrictEqual([]);
	});

	test.each([
		// It is not between them
		['jsx', '<><X /><h1>a</h1><h3>b</h3><X /></>', 18],
		['jsx', '<X><h1>a</h1><h3>b</h3></X>', 14],
		['svelte', '{#if a}<h1>a</h1>{:else}<X /><h1>b</h1>{/if}<h3>c</h3>', 45],
		['svelte', '<h1>a</h1>{#if a}<X />{:else}<h3>c</h3>{/if}', 30],
		// The element that it is in has no heading
		['jsx', '<><h1>{a}<X /></h1><h3>b</h3></>', 20],
		['jsx', '<><h1>a</h1><p>{b}</p><h3>c</h3></>', 23],
		// It renders no element that is not written
		['jsx', '<><h1>a</h1>{"b"}<h3>c</h3></>', 18],
		['jsx', '<><h1>a</h1>{a && <p>b</p>}<h3>c</h3></>', 28],
		['svelte', '<h1>a</h1>{b}<h3>c</h3>', 14],
		['svelte', '<h1>a</h1>{@debug b}<h3>c</h3>', 21],
		['ejs', '<h1>a</h1><%= b %><h3>c</h3>', 19],
		// It renders nothing
		['ejs', '<h1>a</h1><% const b = 1; %><h3>c</h3>', 29],
		['php', '<h1>a</h1><?php $b = 1; ?><h3>c</h3>', 27],
		['nunjucks', '<h1>a</h1>{% set b = 1 %}<h3>c</h3>', 26],
		['vue', '<template><h1>a</h1>{{ b }}<h3>c</h3></template>', 28],
		['vue', '<template><h1>a</h1><div v-text="b"></div><h3>c</h3></template>', 43],
		['html', '<h1>a</h1><my-el></my-el><h3>c</h3>', 26],
	])('[no-skipped-heading-level-058] does not come between: %s: %s', async (language, code, col) => {
		expect(await lint(language, code)).toStrictEqual([
			{ severity: 'error', line: 1, col, message: 'Heading levels must not be skipped', raw: '<h3>' },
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

	test.each([
		['vue', '<template><h1>a</h1><div :innerHTML="a"/><h3>b</h3></template>'],
		['jsx', '<><h1>a</h1><div children={x}/><h3>b</h3></>'],
		['svelte', '<h1>a</h1><svg>{@html y}</svg><h3>c</h3>'],
		['html', '<h1>a</h1><slot></slot><h3>c</h3>'],
	])(
		'[no-skipped-heading-level-059] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'erb',
			'<h1>a</h1><% x = 1 %><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 22, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'ejs',
			'<h1>a</h1><% const x = 1 %><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 28, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'svelte',
			'<h1>a</h1>{#each a as b}{b}{/each}<h3>c</h3>',
			[{ severity: 'error', line: 1, col: 35, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'svelte',
			'<h1>a</h1>{#key a}{b}{/key}<h3>c</h3>',
			[{ severity: 'error', line: 1, col: 28, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'vue',
			'<template><h1>a</h1><template v-for="a in b">{{ a }}</template><h3>c</h3></template>',
			[{ severity: 'error', line: 1, col: 64, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'pug',
			'h1 a\neach b in c\n  = b\nh3 c',
			[{ severity: 'error', line: 4, col: 1, message: 'Heading levels must not be skipped', raw: 'h3' }],
		],
		[
			'svelte',
			'<h1>a</h1><iframe title="a">{x}</iframe><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 41, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'svelte',
			'<h1>a</h1><select><option>{x}</option></select><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 48, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'astro',
			'<h1>a</h1><Fragment set:text={b} /><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 36, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'html',
			'<!doctype html><html><body><h1>a</h1><slot></slot><h3>c</h3></body></html>',
			[{ severity: 'error', line: 1, col: 51, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'svelte',
			'<h1>a</h1><svg>{y}</svg><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 25, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
		[
			'svelte',
			'<h1>a</h1><math>{y}</math><h3>c</h3>',
			[{ severity: 'error', line: 1, col: 27, message: 'Heading levels must not be skipped', raw: '<h3>' }],
		],
	])(
		'[no-skipped-heading-level-060] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

describe('the order of the tree', () => {
	const raws = async (code: string, parser = 'html') =>
		(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } })).violations.map(
			({ raw }) => raw,
		);

	test('[no-skipped-heading-level-061] a heading that is moved out of a table is before those in it', async () => {
		expect(await raws('<h1>a</h1><table><tr><td><h3>c</h3></td></tr><h2>b</h2></table>')).toStrictEqual([]);
		expect(await raws('<h1>a</h1><table><tr><td><h2>b</h2></td></tr><h3>c</h3></table>')).toStrictEqual(['<h3>']);
	});

	test('[no-skipped-heading-level-062] a block may render the heading between two when it is there in the tree', async () => {
		// The block is after the `h1` that is moved, and before the `h3`
		expect(await raws('<table><tr><td><%- x %><h3>c</h3></td></tr><h1>a</h1></table>', 'ejs')).toStrictEqual([]);
		// The block is after both
		expect(await raws('<table><h1>a</h1><tr><td><%- x %></td></tr><h3>c</h3></table>', 'ejs')).toStrictEqual([
			'<h3>',
		]);
	});

	test('[no-skipped-heading-level-063] what a block renders directly in a table is moved with the headings', async () => {
		expect(await raws('<table><h1>a</h1><%- x %><h3>c</h3></table>', 'ejs')).toStrictEqual([]);
		expect(await raws('<table><h1>a</h1><tr><%- x %></tr><h3>c</h3></table>', 'ejs')).toStrictEqual([]);
		expect(await raws('<table><%- x %><h1>a</h1><h3>c</h3></table>', 'ejs')).toStrictEqual(['<h3>']);
	});

	test('[no-skipped-heading-level-064] what a block renders in a table in a cell stays in the cell', async () => {
		expect(
			await raws('<table><h1>a</h1><tr><td><table><%- x %></table></td></tr><h3>c</h3></table>', 'ejs'),
		).toStrictEqual(['<h3>']);
	});

	test('[no-skipped-heading-level-065] what a block renders after a moved heading is before a heading in a cell', async () => {
		const cell = '<tr><td><h3>c</h3></td></tr>';
		expect(await raws(`<table>${cell}<h1>a</h1><%- x %></table>`, 'ejs')).toStrictEqual([]);
		expect(await raws(`<table>${cell}<%- x %><h1>a</h1></table>`, 'ejs')).toStrictEqual(['<h3>']);
		// Neither is moved, so nothing tells that the block renders more than rows
		expect(await raws(`<h1>a</h1><table>${cell}<%- x %><p>b</p></table>`, 'ejs')).toStrictEqual(['<h3>']);
	});
});

test.each<[string, string[]]>([
	['<h1>a</h1><template x-teleport="body"><h3>b</h3></template>', []],
	['<h1>a</h1><template x-teleport="body"><h2>b</h2></template><h3>c</h3>', ['<h3>']],
	['<template x-teleport="body"><div><h1>a</h1><h3>b</h3></div></template>', ['<h3>']],
	// What is above the two is not known, and is the same for both
	['<template x-teleport="body"><h1>a</h1><h3>b</h3></template>', ['<h3>']],
])(
	'[no-skipped-heading-level-066] a heading that `x-teleport` renders is not after the one that it is written after: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, string[]]>([
	['const f = () => { const a = <h3>b</h3>; return <><h1>a</h1>{a}</>; };', ['<h3>']],
	['const f = () => { const a = <h3>b</h3>; return <><h1>a</h1><h2>c</h2>{a}</>; };', []],
	['const f = () => { const a = <h2>b</h2>; return <><h1>a</h1>{a}<h3>c</h3></>; };', []],
	['const f = () => <><h1>a</h1>{createPortal(<h3>b</h3>, c)}</>;', []],
])('[no-skipped-heading-level-067] JSX: a heading comes where it is rendered: %s', async (code, raws) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
});

test.each([
	'const A = () => <div><h1>a</h1>{h()}<table>{rows}</table></div>; function h() { return <h3>c</h3>; }',
	'function h() { return <h3>c</h3>; } const A = () => <div><h1>a</h1>{h()}<table>{rows}</table></div>;',
])(
	'[no-skipped-heading-level-068] JSX: the code in a table is not before what is rendered before it: %s',
	async code => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(['<h3>']);
	},
);
