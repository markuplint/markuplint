import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-nested-top-level-landmark-001] No warning', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<footer></footer>
	</main>
	<aside></aside>
	<footer></footer>
</body>
</html>
`,
	);

	expect(violations).toStrictEqual([]);
});

test('[no-nested-top-level-landmark-002] Top level landmarks', async () => {
	// `complementary` is deliberately not one of this rule's checked top-level roles (see the
	// module JSDoc), so a nested `<aside>` here is not reported.
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<footer></footer>
		<aside></aside>
	</main>
	<footer></footer>
</body>
</html>
`,
	);

	expect(violations).toStrictEqual([]);
});

test('[no-nested-top-level-landmark-003] Top level landmarks: disabled', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<footer></footer>
		<aside></aside>
	</main>
	<footer></footer>
</body>
</html>
`,
		{
			nodeRule: [
				{
					selector: 'aside',
					rule: false,
				},
			],
		},
	);

	expect(violations).toStrictEqual([]);
});

test('[no-nested-top-level-landmark-004] Top level landmarks: ignoreRoles option', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<footer></footer>
		<aside></aside>
	</main>
	<footer></footer>
</body>
</html>
`,
		{
			rule: {
				options: {
					ignoreRoles: ['complementary'],
				},
			},
		},
	);

	expect(violations).toStrictEqual([]);
});

test('[no-nested-top-level-landmark-005] a landmark outside of a template does not make what is in its content nested', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><main><template><main></main></template></main></body></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-nested-top-level-landmark-006] a landmark in the content of a template makes what is in the same content nested', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<html><body><template><main><main></main></main></template></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 29,
			message: 'The "main" role should be top level',
			raw: '<main>',
		},
	]);
});

test('[no-nested-top-level-landmark-007] nested main is flagged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`
<html>
<body>
	<header></header>
	<nav></nav>
	<main>
		<header></header>
		<footer></footer>
		<main></main>
	</main>
</body>
</html>
`,
	);

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 9,
			col: 3,
			message: 'The "main" role should be top level',
			raw: '<main>',
		},
	]);
});

test('[no-nested-top-level-landmark-008] The `as` attribute', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`
<html>
<body>
	<main>
		<x-aside as="aside"></x-aside>
	</main>
</body>
</html>
`,
			)
		).violations,
	).toStrictEqual([]);
});

describe('a landmark that a component renders by itself', () => {
	const pretenders = [
		{
			selector: 'x-layout',
			as: { element: 'div', contents: [{ element: 'main', contents: [{ slot: true as const }] }] },
		},
	];
	const page = (body: string) => `<!doctype html><html lang="en"><body>${body}</body></html>`;

	test('[no-nested-top-level-landmark-009] is reported on the component when a landmark is around it', async () => {
		const { violations } = await mlRuleTest(rule, page('<nav><x-layout></x-layout></nav>'), { pretenders });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 43,
				message: 'The "main" role should be top level',
				raw: '<x-layout>',
			},
		]);
	});

	test('[no-nested-top-level-landmark-010] is reported on the component when the component renders the landmark around it', async () => {
		const { violations } = await mlRuleTest(rule, page('<x-app></x-app>'), {
			pretenders: [{ selector: 'x-app', as: { element: 'nav', contents: [{ element: 'main' }] } }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 38,
				message: 'The "main" role should be top level',
				raw: '<x-app>',
			},
		]);
	});

	test('[no-nested-top-level-landmark-011] has the options and the setting of the rule of the component', async () => {
		const source = page('<nav><x-layout></x-layout></nav>');
		expect(
			(await mlRuleTest(rule, source, { pretenders, nodeRule: [{ selector: 'x-layout', rule: false }] }))
				.violations,
		).toStrictEqual([]);
		expect(
			(
				await mlRuleTest(rule, source, {
					pretenders,
					nodeRule: [{ selector: 'x-layout', rule: { options: { ignoreRoles: ['main'] } } }],
				})
			).violations,
		).toStrictEqual([]);
	});
});

test('[no-nested-top-level-landmark-012] a landmark that a component renders on a condition is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<html><body><nav><x-layout></x-layout></nav></body></html>', {
		pretenders: [{ selector: 'x-layout', as: { element: 'div', contents: [{ element: 'main', optional: true }] } }],
	});
	expect(violations).toStrictEqual([]);
});
