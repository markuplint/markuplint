import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

const MATH_IN_HEAD = `<!doctype html>
<head>
<meta charset=utf-8>
<title>math in head</title>
<math><mi>x</mi></math>
</head>
<body></body>
`;

test('[no-stray-head-or-body-tag-001] disallowed head content leaves a stray end tag and a duplicate body start tag', async () => {
	expect((await mlRuleTest(rule, MATH_IN_HEAD)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 6,
			col: 1,
			raw: '</head>',
			message: 'A stray "head" end tag detected',
		},
		{
			severity: 'error',
			line: 7,
			col: 1,
			raw: '<body>',
			message: 'A duplicate "body" start tag detected',
		},
	]);
});

test('[no-stray-head-or-body-tag-002] a normal document has no stray tags', async () => {
	expect(
		(await mlRuleTest(rule, '<!doctype html><head><title>ok</title></head><body><p>hi</p></body>')).violations,
	).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-003] tag-shaped text inside xmp is not flagged', async () => {
	const code = '<!doctype html><head><title>t</title></head><body><xmp></head></xmp></body>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-004] tag-shaped text inside iframe is not flagged', async () => {
	const code = '<!doctype html><head><title>t</title></head><body><iframe><body></iframe></body>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-005] tag-shaped text inside script/style/title is not flagged', async () => {
	const code = `<!doctype html><head><title><body></title><script>const s = '<body>';</script></head><body></body>`;
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-006] the messages are translated into Japanese', async () => {
	const { violations } = await mlRuleTest(rule, MATH_IN_HEAD, undefined, false, 'ja');
	expect(violations.map(v => v.message)).toStrictEqual([
		'迷子の「head」終了タグが検出されました',
		'重複した「body」開始タグが検出されました',
	]);
});

test('[no-stray-head-or-body-tag-007] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div>x</div></head>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: '迷子の「head」終了タグが検出されました',
			raw: '</head>',
		},
	]);
});

test('[no-stray-head-or-body-tag-008] tag-shaped text inside plaintext is not flagged', async () => {
	const code = '<!doctype html><head><title>t</title></head><body><plaintext><body></head>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-009] every duplicate `body` start tag is reported at its place', async () => {
	const code = '<html><body><p>a</p><body class="b">c<BODY\nid="d"></body></html>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'A duplicate "body" start tag detected',
			raw: '<body class="b">',
		},
		{
			severity: 'error',
			line: 1,
			col: 38,
			message: 'A duplicate "body" start tag detected',
			raw: '<BODY\nid="d">',
		},
	]);
});

test('[no-stray-head-or-body-tag-010] a `body` start tag that the file ends in is no duplicate', async () => {
	expect((await mlRuleTest(rule, '<head><title>a</title></head><body class="b')).violations).toStrictEqual([]);
});

test('[no-stray-head-or-body-tag-011] in the branches of a template language', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	expect(
		await lint(
			'<html><head></head><% if (a) { %><body class="a"><% } else { %><body class="b"><% } %></body></html>',
		),
	).toStrictEqual([]);
	expect(await lint('<html><head></head><body><p>a</p><body class="b"><% c %></body></html>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 34,
			message: 'A duplicate "body" start tag detected',
			raw: '<body class="b">',
		},
	]);
});

test('[no-stray-head-or-body-tag-012] the setting of the element that the tag is written in', async () => {
	const { violations } = await mlRuleTest(rule, '<div>a<body></div><section>a<body></section>', {
		rule: true,
		nodeRule: [{ selector: 'div', rule: false }],
	});
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 29, message: 'A duplicate "body" start tag detected', raw: '<body>' },
	]);
});

test('[no-stray-head-or-body-tag-013] a `body` tag in each branch of a template language', async () => {
	const lint = async (code: string) =>
		(
			await mlRuleTest(rule, `<!doctype html><html><head></head>${code}</body></html>`, {
				parser: { '.*': '@markuplint/ejs-parser' },
			})
		).violations;
	const branches = '<% if (a) { %><body class="b"><% } else { %><body><% } %>';
	expect(await lint(`${branches}c`)).toStrictEqual([]);
	expect(await lint(`${branches}c<body>`)).toStrictEqual([
		{ severity: 'error', line: 1, col: 93, message: 'A duplicate "body" start tag detected', raw: '<body>' },
	]);
});

test.each([
	['<html><% if (a) { %><p>b<% } else { %><body><% } %></body></html>', [[39, '<body>']]],
	[
		'<html><head></head><body><% if (a) { %><body class="b"><% } else { %><body class="c"><% } %></body></html>',
		[
			[40, '<body class="b">'],
			[70, '<body class="c">'],
		],
	],
	[
		'<html><head></head><% if (a) { %><body class="b"><body class="c"><% } else { %><body class="d"><body class="e"><% } %></body></html>',
		[
			[50, '<body class="c">'],
			[96, '<body class="e">'],
		],
	],
] as const)('[no-stray-head-or-body-tag-014] a branch that has a `body` before the tag: %s', async (code, reports) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(
		reports.map(([col, raw]) => ({
			severity: 'error',
			line: 1,
			col,
			message: 'A duplicate "body" start tag detected',
			raw,
		})),
	);
});

test.each(['html', 'head', 'body', 'div'])(
	'[no-stray-head-or-body-tag-015] a component in a branch is where it is written, though it stands for a `%s`',
	async as => {
		const { violations } = await mlRuleTest(
			rule,
			'<% if (a) { %><x-a><% } %><% if (a) { %><body><% } %>b</body></x-a>',
			{
				parser: { '.*': '@markuplint/ejs-parser' },
				pretenders: { data: [{ selector: 'x-a', as }] },
			},
		);
		expect(violations).toStrictEqual([]);
	},
);

test.each(['html', 'body', 'template'])(
	'[no-stray-head-or-body-tag-016] a tag that is ignored in a component is reported, though it stands for a `%s`',
	async as => {
		const lint = async (code: string) =>
			(
				await mlRuleTest(rule, code, {
					parser: { '.*': '@markuplint/ejs-parser' },
					pretenders: { data: [{ selector: 'x-a', as }] },
				})
			).violations;
		const duplicate = {
			severity: 'error',
			message: 'A duplicate "body" start tag detected',
			line: 1,
			raw: '<body>',
		};
		expect(await lint('<x-a><body>a</body></x-a>')).toStrictEqual([{ ...duplicate, col: 6 }]);
		// The component is not the `body` of the other branch
		expect(await lint('<div><% if (a) { %><x-a>1</x-a><% } else { %><p><body></p><% } %>c</div>')).toStrictEqual([
			{ ...duplicate, col: 49 },
		]);
	},
);

test.each([
	['div', true],
	['table', true],
	['template', true],
	['svg', true],
	['html', false],
])(
	'[no-stray-head-or-body-tag-017] a `body` in a tag of a template language that renders a `%s`: reported: %s',
	async (as, isReported) => {
		const { violations } = await mlRuleTest(rule, '<div><foobar><body>a</foobar></div>', {
			pretenders: { data: [{ selector: 'foobar', as }] },
		});
		expect(violations).toStrictEqual(
			isReported
				? [
						{
							severity: 'error',
							line: 1,
							col: 14,
							message: 'A duplicate "body" start tag detected',
							raw: '<body>',
						},
					]
				: [],
		);
	},
);
