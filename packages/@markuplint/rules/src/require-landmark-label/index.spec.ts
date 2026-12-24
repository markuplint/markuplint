import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[require-landmark-label-001] Duplicated area: has-label', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav aria-label="main"></nav>
	<main>
		<header></header>
		<nav aria-label="sub"></nav>
		<footer></footer>
	</main>
	<footer></footer>
</body>
</html>
`,
	);

	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-002] a landmark in the content of a template is not counted with the ones of the document', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><nav></nav><template><nav></nav></template></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-003] the landmarks in the content of a template are counted by themselves', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><template><nav></nav><nav></nav></template></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 23,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 34,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
	]);
});

test('[require-landmark-label-004] the landmarks in a declarative shadow root are counted by themselves', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><nav></nav><div><template shadowrootmode="open"><nav></nav><nav></nav></template></div></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 61,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 72,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
	]);
});

test('[require-landmark-label-005] the landmarks in a template in a template are counted by themselves', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><template><nav></nav><template><nav></nav><nav></nav></template></template></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 44,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 55,
			message: 'Require unique accessible name',
			raw: '<nav>',
		},
	]);
});

test('[require-landmark-label-006] a single banner with an explicit role is not duplicated', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><header role="banner"></header></body></html>');
	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-007] a single contentinfo with an explicit role is not duplicated', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><footer role="contentinfo"></footer></body></html>');
	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-008] Duplicated area: no-label', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<nav></nav>
		<footer></footer>
	</main>
	<footer></footer>
</body>
</html>
`,
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 5,
			col: 2,
			raw: '<nav>',
			message: 'Require unique accessible name',
		},
		{
			severity: 'warning',
			line: 8,
			col: 3,
			raw: '<nav>',
			message: 'Require unique accessible name',
		},
	]);
});

test('[require-landmark-label-009] role=heading descendant with aria-labelledby labels duplicated landmarks', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<html><body>
<nav aria-labelledby="a"><div role="heading" id="a">A</div></nav>
<nav aria-labelledby="b"><div role="heading" id="b">B</div></nav>
</body></html>`,
	);
	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-010] duplicated navs without a heading or label still warn', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><nav aria-labelledby="missing"></nav><nav aria-labelledby="also-missing"></nav></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 13,
			message: 'Require unique accessible name',
			raw: '<nav aria-labelledby="missing">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 50,
			message: 'Require unique accessible name',
			raw: '<nav aria-labelledby="also-missing">',
		},
	]);
});

test('[require-landmark-label-011] a label that is known only when it is rendered may be there', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<html><body><nav {...props}></nav><nav {...props}></nav></body></html>', jsx))
			.violations,
	).toStrictEqual([]);
});

test('[require-landmark-label-012] the heading that names the landmark has a name that a template language gives', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	expect(
		await lint(
			'<!doctype html><html><head></head><body><nav aria-labelledby="a"><h<%= n %> id="a">c</h<%= n %>></nav><nav aria-labelledby="b"><h<%= n %> id="b">c</h<%= n %>></nav></body></html>',
		),
	).toStrictEqual([]);
	expect(
		await lint(
			'<!doctype html><html><head></head><body><nav aria-labelledby="a"><p id="a">c</p></nav><nav aria-labelledby="b"><p id="b">c</p></nav></body></html>',
		),
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 41,
			message: 'Require unique accessible name',
			raw: '<nav aria-labelledby="a">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 87,
			message: 'Require unique accessible name',
			raw: '<nav aria-labelledby="b">',
		},
	]);
});

test.each([
	['ejs', '<!doctype html><body><% if (a) { %><main>b</main><% } else { %><main>c</main><% } %></body>'],
	['ejs', '<!doctype html><body><% if (a) { %><header class="b"><% } else { %><header><% } %>c</header></body>'],
	['liquid', '<!doctype html><body>{% if a %}<nav>b</nav>{% else %}<nav>c</nav>{% endif %}</body>'],
])('[require-landmark-label-013] the landmarks of two branches are never in one page: %s %s', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
	expect(violations).toStrictEqual([]);
});

test('[require-landmark-label-014] a landmark after the branches is in the page of each of them', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html><body><% if (a) { %><nav class="a">b</nav><% } else { %><main>c</main><% } %><nav>d</nav></body></html>',
		{ parser: { '.*': '@markuplint/ejs-parser' } },
	);
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 42, message: 'Require unique accessible name', raw: '<nav class="a">' },
		{ severity: 'warning', line: 1, col: 99, message: 'Require unique accessible name', raw: '<nav>' },
	]);
});
