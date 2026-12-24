import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

/** The violation of an end tag */
const orphan = (line: number, col: number, raw: string) => ({
	severity: 'error',
	line,
	col,
	message: 'Orphaned end tag detected',
	raw,
});

test('[no-orphaned-end-tag-001] It is test', async () => {
	const { violations } = await mlRuleTest(rule, '<div></p></br><p></span></p></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			raw: '</p>',
			message: 'Orphaned end tag detected',
		},
		{
			severity: 'error',
			line: 1,
			col: 10,
			raw: '</br>',
			message: 'Orphaned end tag detected',
		},
		{
			severity: 'error',
			line: 1,
			col: 18,
			raw: '</span>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-002] an orphaned end tag after a newline is reported at its own line and column', async () => {
	const { violations } = await mlRuleTest(rule, '<div>\n  </p>\n</div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 3,
			raw: '</p>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-003] the end tag of html in a frameset document is not orphaned', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html lang="en"><head><title>t</title></head><frameset cols=""><frame src=""></frameset></html>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-orphaned-end-tag-004] `</html>` before the outermost frameset is closed is orphaned', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html><head></head><frameset><frameset></frameset></html></frameset></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 66,
			raw: '</html>',
			message: 'Orphaned end tag detected',
		},
	]);
});

describe('fix', () => {
	test('[no-orphaned-end-tag-005] remove orphaned end tag', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div></div></span>', undefined, true);
		expect(fixedCode).toBe('<div></div>');
	});

	test('[no-orphaned-end-tag-006] remove multiple orphaned end tags', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<div></p></br><p></span></p></div>', undefined, true);
		expect(fixedCode).toBe('<div><p></p></div>');
	});
});

test.each([
	'<!doctype html><head></head><body></body></html>',
	'<!doctype html><html><title>t</title></head><body></body></html>',
	'<!doctype html><html><head></head><p>x</p></body></html>',
	'<!doctype html><table><tr><td>x</td></tr></tbody></table>',
	'<!doctype html><table><col></colgroup><tr><td>x</td></tr></table>',
	'<!doctype html><frameset></frameset></html>',
])('[no-orphaned-end-tag-007] the end tag of an element whose start tag is omitted is not orphaned: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test.each([
	'<!doctype html><body><iframe></p></iframe></body>',
	'<!doctype html><body><noembed></p></noembed></body>',
	'<!doctype html><body><noframes></p></noframes></body>',
	'<!doctype html><body><textarea></p></textarea></body>',
	'<!doctype html><body><title></p></title></body>',
	'<!doctype html><body><plaintext></p></body>',
	'<!doctype html><body><TEXTAREA></P></TEXTAREA></body>',
	'<!doctype html><body><Title></P></Title></body>',
])(
	'[no-orphaned-end-tag-008] an end tag in the text of an element whose content is text is not orphaned: %s',
	async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	},
);

test('[no-orphaned-end-tag-009] an end tag that closes nothing is orphaned although the html, head and body around it have no start tag in the source', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><p>x</p></p></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			raw: '</p>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-010] an end tag in the text of `title` in `<svg>` is orphaned, because its content is markup', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><body><svg><title></p></title></svg></body>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 34,
			raw: '</p>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-011] the fix leaves the end tag of an element whose start tag is omitted', async () => {
	const code = '<!doctype html><head></head><body></body></html>';
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(code);
});

test('[no-orphaned-end-tag-012] the end tag of `tr`, whose start tag the Standard does not let be omitted, is orphaned', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><table><td>x</td></tr></table>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: '</tr>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-013] of two end tags of `body`, the second one is orphaned', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<!doctype html><html><head></head><body><p>x</p></body></body></html>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 56,
			raw: '</body>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-014] of two end tags of `html`, the second one is orphaned', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><html><head></head><body></body></html></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 55,
			raw: '</html>',
			message: 'Orphaned end tag detected',
		},
	]);
});

test('[no-orphaned-end-tag-015] the fix removes the second end tag of `body` and keeps the first', async () => {
	const { fixedCode } = await mlRuleTest(
		rule,
		'<!doctype html><html><head></head><body><p>x</p></body>y</body></html>',
		undefined,
		true,
	);
	expect(fixedCode).toBe('<!doctype html><html><head></head><body><p>x</p></body>y</html>');
});

test('[no-orphaned-end-tag-016] the fix removes the second end tag of `html` and keeps the first', async () => {
	const { fixedCode } = await mlRuleTest(
		rule,
		'<!doctype html><html><head></head><body></body></html></html>',
		undefined,
		true,
	);
	expect(fixedCode).toBe('<!doctype html><html><head></head><body></body></html>');
});

test.each([
	['<!doctype html><html><body></body></html>\n</html>', 2, 1],
	['<!doctype html><html><body></body></html>x</html>', 1, 43],
])('[no-orphaned-end-tag-017] the second end tag of `html` after text: %j', async (code, line, col) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line,
			col,
			message: 'Orphaned end tag detected',
			raw: '</html>',
		},
	]);
});

test('[no-orphaned-end-tag-018] the end tag of an element that the parser makes again for a misnested formatting element', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><html><body><b><i>x</b> y</i></body></html>');
	expect(violations).toStrictEqual([]);
});

test('[no-orphaned-end-tag-019] an end tag after the one that closes the element made again is orphaned', async () => {
	const { violations } = await mlRuleTest(rule, '<!doctype html><html><body><b><i>x</b> y</i> z</i></body></html>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'Orphaned end tag detected',
			raw: '</i>',
		},
	]);
});

test.each([
	['<!doctype html><html><body><div></p></div></body></html>', '</p>'],
	['<!doctype html><html><body><div></br></div></body></html>', '</br>'],
])(
	'[no-orphaned-end-tag-020] the end tag that makes an element is not the end tag of that element: %j',
	async (code, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 33,
				message: 'Orphaned end tag detected',
				raw,
			},
		]);
	},
);

test.each([
	// The characters of a tag that the source ends in, which `no-stray-start-tag-or-doctype` reports
	['<div><b class="c</div>', [], '<div><b class="c</div>'],
	['<p><a href="b>c</a></p>', [], '<p><a href="b>c</a></p>'],
	// An element that `select` can have since the Standard changed its parser, which parse5 does not have yet
	['<select><option><span>a</span></option></select>', [], '<select><option><span>a</span></option></select>'],
	[
		'<select><option><span>a</span></b></option></select>',
		[orphan(1, 31, '</b>')],
		'<select><option><span>a</span></option></select>',
	],
])('[no-orphaned-end-tag-021] an end tag of what the parser makes no element of: %j', async (code, orphans, fixed) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual(orphans);
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(fixed);
});

test('[no-orphaned-end-tag-022] an end tag that the file ends in is not orphaned, and is not fixed', async () => {
	const code = '<div>a</div';
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'An unclosed "div" end tag detected',
			raw: '</div',
		},
	]);
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(code);
	const ja = await mlRuleTest(rule, code, undefined, false, 'ja');
	expect(ja.violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: '「>」で閉じられていない「div」終了タグが検出されました',
			raw: '</div',
		},
	]);
});

test.each([
	['<div><% t() %><tr><td>a</td></tr></div>', []],
	['<form><% if (a) { %></form><% } %><form>a</form></form>', [orphan(1, 49, '</form>')]],
	['<div><td>a</td></div>', [orphan(1, 11, '</td>')]],
	['<div><% t() %><td>a</tr></div>', [orphan(1, 20, '</tr>')]],
	['<div><% t() %><td>a</td>b</td></div>', [orphan(1, 26, '</td>')]],
])(
	'[no-orphaned-end-tag-023] the end tag of a start tag that may be in the page of a template language: %j',
	async (code, reports) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
		expect(violations).toStrictEqual(reports);
	},
);

test.each([
	['<p></p></b><style></style>', orphan(1, 8, '</b>'), '<p></p><style></style>'],
	['</i>', orphan(1, 1, '</i>'), ''],
	['a</>b', orphan(1, 2, '</>'), 'ab'],
	['<div>a</b><table>b</table></div>', orphan(1, 7, '</b>'), '<div>a<table>b</table></div>'],
	['<div><p></p></b></div>', orphan(1, 13, '</b>'), '<div><p></p></div>'],
])('[no-orphaned-end-tag-024] wherever it is: %j', async (code, report, fixed) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([report]);
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(fixed);
});

test('[no-orphaned-end-tag-025] the setting of the element that the end tag is written in', async () => {
	const { violations } = await mlRuleTest(rule, '<div><p></p></b></div><section><p></p></b></section>', {
		rule: true,
		nodeRule: [{ selector: 'div', rule: false }],
	});
	expect(violations).toStrictEqual([orphan(1, 39, '</b>')]);
});

test('[no-orphaned-end-tag-026] a name with a block of a template language', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	expect(await lint('<h<%= n %> id="a">b</h<%= n %>>')).toStrictEqual([]);
	expect(await lint('<<%= a %>>b</<%= a %>>')).toStrictEqual([]);
	expect(await lint('<li<% a %>>b</li>')).toStrictEqual([]);
	expect(await lint('<h<%= n %>>b</h<%= n %>></p>')).toStrictEqual([orphan(1, 25, '</p>')]);
});

test('[no-orphaned-end-tag-027] a "</" that the file ends in is an end tag that is not closed', async () => {
	const unclosed = (line: number, col: number) => [
		{ severity: 'error', line, col, message: 'An unclosed end tag detected', raw: '</' },
	];
	const code = '<p>a\nb</';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual(unclosed(2, 2));
	expect((await mlRuleTest(rule, code, undefined, true)).fixedCode).toBe(code);
	expect((await mlRuleTest(rule, '</')).violations).toStrictEqual(unclosed(1, 1));
	expect((await mlRuleTest(rule, '<p>a</p></')).violations).toStrictEqual(unclosed(1, 9));
	expect((await mlRuleTest(rule, '<textarea>a</')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<script>a</')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<!-- </')).violations).toStrictEqual([]);
	const { violations } = await mlRuleTest(rule, '<div>a</', {
		rule: true,
		nodeRule: [{ selector: 'div', rule: false }],
	});
	expect(violations).toStrictEqual([]);
});

const template = (name: string) => ({ parser: { '.*': `@markuplint/${name}-parser` } });

test.each([
	['<p>a <</b>img src="c"> d</p>', undefined, [orphan(1, 7, '</b>')]],
	['<</b>script>a<</b>/script>', undefined, [orphan(1, 2, '</b>'), orphan(1, 15, '</b>')]],
	['a <</b></i>img src="c">', undefined, [orphan(1, 4, '</b>'), orphan(1, 8, '</i>')]],
	['<p><</b>!-- a</p>', undefined, [orphan(1, 5, '</b>')]],
	['<p><</b>% a %></p>', template('ejs'), [orphan(1, 5, '</b>')]],
	['<p><</b>?php a ?></p>', template('php'), [orphan(1, 5, '</b>')]],
	['<p>{</b>{ a }}</p>', template('mustache'), [orphan(1, 5, '</b>')]],
	['p #</b>[b c]', template('pug'), [orphan(1, 4, '</b>')]],
	['p #</b>{c}', template('pug'), [orphan(1, 4, '</b>')]],
	['<p>&</b>lt;</p>', undefined, [orphan(1, 5, '</b>')]],
	['<p>&#6</b>0;</p>', undefined, [orphan(1, 7, '</b>')]],
])(
	'[no-orphaned-end-tag-028] no fix when the text around it would become markup: %j',
	async (code, config, orphans) => {
		const { violations, fixedCode } = await mlRuleTest(rule, code, config, true);
		expect(fixedCode).toBe(code);
		expect(violations).toStrictEqual(orphans);
	},
);

test.each([
	['<p>a < </b>c</p>', '<p>a < c</p>'],
	['<p>a<</b></p>', '<p>a<</p>'],
	['<p>a!</b>c</p>', '<p>a!c</p>'],
	['<p>a & b</b>c</p>', '<p>a & bc</p>'],
	['<p>a</b></i>c</p>', '<p>ac</p>'],
])('[no-orphaned-end-tag-029] a fix when it is a text without the tag as well: %j', async (code, fixed) => {
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(fixed);
});

test.each([
	['<!doctype html><html><head><title>a</title><p>b</p></head><body>c</body></html>', [orphan(1, 52, '</head>')]],
	['<h1><td></td></h1>', [orphan(1, 9, '</td>')]],
	['<form>a<form>b</form></form>', [orphan(1, 22, '</form>')]],
	['<div><table></div>', [orphan(1, 13, '</div>')]],
	['<h1>a<h2>b</h2></h1>', [orphan(1, 16, '</h1>')]],
	['<div><button>a<button>b</button></button></div>', [orphan(1, 33, '</button>')]],
	['<a href="a">b<a href="c">d</a></a>', [orphan(1, 31, '</a>')]],
	['<p>a<div>b</div></p>', [orphan(1, 17, '</p>')]],
])('[no-orphaned-end-tag-030] no fix when its start tag is in the source: %j', async (code, violationsOfCode) => {
	const { violations, fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(violations).toStrictEqual(violationsOfCode);
	expect(fixedCode).toBe(code);
});

test('[no-orphaned-end-tag-031] a fix for the second end tag of an element', async () => {
	const code = '<!doctype html><html><head></head><body><div>a</div></div></head></body></html>';
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe('<!doctype html><html><head></head><body><div>a</div></body></html>');
});

test.each([
	['<div><br>a</br></div>', '<div><br>a</div>'],
	['<div><img src="a" alt="b"></img></div>', '<div><img src="a" alt="b"></div>'],
	['<svg><path d="M0,0"/></path></svg>', '<svg><path d="M0,0"/></svg>'],
	['<div><i>a</i></i></div>', '<div><i>a</i></div>'],
	// The start tags without an end tag are not where it could have closed them
	['<ul><li>a<li>b</ul><div>c</li></div>', '<ul><li>a<li>b</ul><div>c</div>'],
])('[no-orphaned-end-tag-032] a fix when no start tag lacks it: %j', async (code, fixed) => {
	expect((await mlRuleTest(rule, code, undefined, true)).fixedCode).toBe(fixed);
});
