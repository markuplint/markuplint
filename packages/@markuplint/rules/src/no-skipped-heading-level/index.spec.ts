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
