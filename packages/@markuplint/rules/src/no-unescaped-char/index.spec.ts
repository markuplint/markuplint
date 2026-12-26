import { mlRuleTest } from 'markuplint';
import { expect, test } from 'vitest';

import rule from './index.js';

test('[no-unescaped-char-001] a literal "<" is always flagged', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"> > < & " \' &amp;</div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'Illegal characters must escape in character reference',
			line: 1,
			col: 16,
			raw: '<',
		},
	]);
});

test('[no-unescaped-char-002] ">", a bare "&", and """ are conforming by default', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"> > & " \' &amp;</div>');
	expect(violations).toStrictEqual([]);
});

test('[no-unescaped-char-003] a bare "&" in an attribute value is conforming by default', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="path/to?a=b&c=d">');
	expect(violations).toStrictEqual([]);
});

test('[no-unescaped-char-004] strict flags ">", """, and a bare "&" too', async () => {
	const { violations } = await mlRuleTest(rule, '<div id="a"> > < & " \' &amp;</div>', {
		rule: { options: { strict: true } },
	});
	expect(violations.length).toBe(4);
	expect(violations[0]).toStrictEqual({
		severity: 'error',
		message: 'Illegal characters must escape in character reference',
		line: 1,
		col: 14,
		raw: '>',
	});
	expect(violations[1]?.col).toBe(16);
	expect(violations[1]?.raw).toBe('<');
	expect(violations[2]?.col).toBe(18);
	expect(violations[2]?.raw).toBe('&');
	expect(violations[3]?.col).toBe(20);
	expect(violations[3]?.raw).toBe('"');
});

test('[no-unescaped-char-005] strict flags a bare "&" in an attribute value', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="path/to?a=b&c=d">', {
		rule: { options: { strict: true } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'Illegal characters must escape in character reference',
			line: 1,
			col: 22,
			raw: '&',
		},
	]);
});

test('[no-unescaped-char-006] a well-formed numeric reference is exempt even in strict mode', async () => {
	// `&#9660;` / `&#x25BC;` are well-formed numeric references, exempt in
	// strict mode. `&x25BC;` (the missed-`#` typo) mixes a letter and digits,
	// so it doesn't match the entity-shape mask (letters-only or numeric) and
	// its bare `&` is still flagged here — the malformed-reference half
	// (`unknown-named-character-reference`) is
	// no-malformed-character-reference's concern, not this rule's.
	const { violations } = await mlRuleTest(rule, '<span>&#9660;</span><span>&#x25BC;</span><span>&x25BC;</span>', {
		rule: { options: { strict: true } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'Illegal characters must escape in character reference',
			line: 1,
			col: 48,
			raw: '&',
		},
	]);
});

test('[no-unescaped-char-007] script content is exempt', async () => {
	const { violations } = await mlRuleTest(rule, '<script>if (i < 0) console.log("<markuplint>");</script>', {
		rule: { options: { strict: true } },
	});
	expect(violations.length).toBe(0);
});

test('[no-unescaped-char-008] in Vue', async () => {
	const { violations } = await mlRuleTest(rule, '<template><div v-if="a < b"></div></template>', {
		parser: {
			'.*': '@markuplint/vue-parser',
		},
		specs: {
			'.*': '@markuplint/vue-spec',
		},
	});
	expect(violations.length).toBe(0);
});

test('[no-unescaped-char-009] in EJS', async () => {
	const { violations } = await mlRuleTest(rule, '<title><%- "title" _%></title>', {
		parser: {
			'.*': '@markuplint/ejs-parser',
		},
	});
	expect(violations.length).toBe(0);
});

test('[no-unescaped-char-010] an orphaned end tag is not reported as an unescaped character', async () => {
	const { violations } = await mlRuleTest(rule, '<div></p></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-unescaped-char-011] a literal in {…} is code, in which a character is not escaped as markup', async () => {
	const { violations } = await mlRuleTest(rule, '<div title={"a < b & c"}></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<p>😀 < b</p>',
		[
			{
				severity: 'error',
				message: 'Illegal characters must escape in character reference',
				line: 1,
				col: 7,
				raw: '<',
			},
		],
	],
	[
		'<p>a\n😀😀 < b < 😀 < c</p>',
		[
			{
				severity: 'error',
				message: 'Illegal characters must escape in character reference',
				line: 2,
				col: 6,
				raw: '<',
			},
			{
				severity: 'error',
				message: 'Illegal characters must escape in character reference',
				line: 2,
				col: 10,
				raw: '<',
			},
			{
				severity: 'error',
				message: 'Illegal characters must escape in character reference',
				line: 2,
				col: 15,
				raw: '<',
			},
		],
	],
	[
		'<p title="😀 < b">a</p>',
		[
			{
				severity: 'error',
				message: 'Illegal characters must escape in character reference',
				line: 1,
				col: 14,
				raw: '<',
			},
		],
	],
])('[no-unescaped-char-012] the column counts UTF-16 code units: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { rule: true });
	expect(violations).toStrictEqual(expected);
});

test.each([
	'<style><b>',
	'<style>a < b</style>',
	'<xmp>a < b & c</xmp>',
	'<iframe>a < b</iframe>',
	'<noembed>a < b</noembed>',
	'<noframes>a < b</noframes>',
	'<plaintext>a < b',
])('[no-unescaped-char-013] a character reference is none in the content of the element: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, code, { rule: { options: { strict: true } } })).violations).toStrictEqual([]);
});

test.each(['title', 'textarea'])('[no-unescaped-char-014] a "<" is a character as any other in: %s', async name => {
	const code = `<${name}>a < b <i>c</i></${name}>`;
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	const { violations } = await mlRuleTest(rule, `<${name}>a < b</${name}>`, { rule: { options: { strict: true } } });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: name.length + 5,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
	]);
});

test('[no-unescaped-char-015] the elements of SVG with those names have markup', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><title>a < b</title><style>c < d</style></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
		{
			severity: 'error',
			line: 1,
			col: 35,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
	]);
});

test.each([
	'<div>a<td>b</div>',
	'<form>a<form>b</form></form>',
	'<p>a<!doctype html>b</p>',
	'<p>a<b class="c',
	'<div>a</b><table>b</table></div>',
	'a</>b',
])('[no-unescaped-char-016] a tag that the parser ignores is not a "<" of the text: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-unescaped-char-017] a "<" before a block of a template language', async () => {
	const { violations } = await mlRuleTest(rule, '<p>Under <<%= price %>px</p>', {
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
	]);
});

test('[no-unescaped-char-018] a "</" that the file ends in is an end tag that is not finished', async () => {
	expect((await mlRuleTest(rule, '<p>a</')).violations).toStrictEqual([]);
	const { violations } = await mlRuleTest(rule, '<p>a < b</');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
	]);
});

test.each([
	'<select><button><selectedcontent></selectedcontent></button><option>b</option></select>',
	'<select><option><span>a</span><img src="a" alt=""></option></select>',
	'<select><div><option>a</option></div></select>',
])('[no-unescaped-char-019] a tag that `select` can have is not text: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-unescaped-char-020] a CDATA section of foreign content has its characters as they are', async () => {
	const strict = { rule: { options: { strict: true } } };
	const code = '<svg><style><![CDATA[a > b { c: "<" }]]></style><text><![CDATA[a\n<b>]]>c</text></svg>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, code, strict)).violations).toStrictEqual([]);
	// The text around it, and a section that is not closed
	const { violations } = await mlRuleTest(rule, '<svg><text>a<<![CDATA[\n<]]> <<![CDATA[<</text></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
		{
			severity: 'error',
			line: 2,
			col: 6,
			message: 'Illegal characters must escape in character reference',
			raw: '<',
		},
	]);
});

test('[no-unescaped-char-021] a string that names the element is read as any string', async () => {
	const { violations } = await mlRuleTest(rule, '<template><component is="a<b">c</component></template>', {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations.map(({ raw }) => raw)).toStrictEqual(['<']);
});
