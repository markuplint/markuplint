import type { Pattern } from './types.js';

import { test, expect } from 'vitest';

import { check } from './check.js';

test('Any', () => {
	expect(check('', 'Any').matched).toBe(true);
	expect(check(' ', 'Any').matched).toBe(true);
	expect(check('a', 'Any').matched).toBe(true);
});

test('NoEmptyAny', () => {
	expect(check('', 'NoEmptyAny').matched).toBe(false);
	expect(check(' ', 'NoEmptyAny').matched).toBe(true);
	expect(check('a', 'NoEmptyAny').matched).toBe(true);
});

test('OneLineAny', () => {
	expect(check('', 'OneLineAny').matched).toBe(true);
	expect(check(' ', 'OneLineAny').matched).toBe(true);
	expect(check('a', 'OneLineAny').matched).toBe(true);
	expect(check('a ', 'OneLineAny').matched).toBe(true);
	expect(check('a b', 'OneLineAny').matched).toBe(true);
	expect(check('a\n', 'OneLineAny').matched).toBe(false);
	expect(check('a\nb', 'OneLineAny').matched).toBe(false);
	expect(check('a\r\nb', 'OneLineAny').matched).toBe(false);
	expect(check('a\rb', 'OneLineAny').matched).toBe(false);
});

/**
 * @see https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-name
 *
 * > If the attribute is specified, its value must not be the empty string or isindex.
 */
test('FormControlName', () => {
	expect(check('', 'FormControlName').matched).toBe(false);
	expect(check('isindex', 'FormControlName').matched).toBe(false);
	expect(check('Isindex', 'FormControlName').matched).toBe(true);
	expect(check('isindex ', 'FormControlName').matched).toBe(true);
	expect(check('isindexes', 'FormControlName').matched).toBe(true);
	expect(check(' ', 'FormControlName').matched).toBe(true);
	expect(check('username', 'FormControlName').matched).toBe(true);
	// Only the empty string and `isindex` are excluded: a value that starts with a line terminator is a name.
	expect(check('\nfoo', 'FormControlName').matched).toBe(true);
	expect(check('\u2028', 'FormControlName').matched).toBe(true);
});

test('FormControlName (reason)', () => {
	expect(check('', 'FormControlName')).toMatchObject({ matched: false, reason: 'empty-token' });
	expect(check('isindex', 'FormControlName')).toMatchObject({ matched: false, reason: 'unexpected-token' });
});

test('Pattern (keyword)', () => {
	expect(check('.*', 'Pattern').matched).toBe(true);
	expect(check('[a-z]+', 'Pattern').matched).toBe(true);
	expect(check(']//[()?!+*', 'Pattern').matched).toBe(false);
});

/**
 * The HTML Standard compiles the value of the `pattern` attribute with the `v` flag.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression
 */
test('Pattern (keyword, compiled with the v flag)', () => {
	// valid only with the `v` flag: set operations in a character class
	expect(check(String.raw`[\p{L}--[a-z]]`, 'Pattern').matched).toBe(true);
	// invalid only with the `v` flag: a syntax character that is not escaped in a class, a lone brace,
	// an identity escape of `-` outside a class, a range-like trailing hyphen
	expect(check('[(]', 'Pattern').matched).toBe(false);
	expect(check('a{', 'Pattern').matched).toBe(false);
	expect(check('{', 'Pattern').matched).toBe(false);
	expect(check(String.raw`\-`, 'Pattern').matched).toBe(false);
	expect(check('[a-]', 'Pattern').matched).toBe(false);
	// the value alone is compiled as well as wrapped: `^(?:a)|(b)$` is valid, `a)|(b` is not
	expect(check('a)|(b', 'Pattern').matched).toBe(false);
	expect(check('a)(b', 'Pattern').matched).toBe(false);
	// valid with and without it
	expect(check(String.raw`(?=.*\d).{8,}`, 'Pattern').matched).toBe(true);
	expect(check(String.raw`(a)\1`, 'Pattern').matched).toBe(true);
	expect(check(String.raw`(?<year>\d{4})`, 'Pattern').matched).toBe(true);
	expect(check(String.raw`[\-]`, 'Pattern').matched).toBe(true);
});

test.each(['[(]', 'a{', '{', String.raw`\-`, '[a-]', 'a)|(b', String.raw`[\w.-]+`, '[^-]', '[a-z&&[aeiou]]', 'a|b)'])(
	'Pattern (keyword) rejects %s, which the `v` flag cannot compile',
	value => {
		expect(check(value, 'Pattern').matched).toBe(false);
	},
);

test.each([
	String.raw`[\p{L}--[a-z]]`,
	String.raw`[\p{L}&&\p{ASCII}]`,
	String.raw`[\q{abc}]`,
	String.raw`\p{RGI_Emoji}`,
	String.raw`[\w.\-]+`,
	String.raw`\d{3}-\d{4}`,
])('Pattern (keyword) accepts %s, which the `v` flag compiles', value => {
	expect(check(value, 'Pattern').matched).toBe(true);
});

test('Pattern (object)', () => {
	expect(check('hello', { pattern: '/^he/' }).matched).toBe(true);
	expect(check('hello', { pattern: '/^xyz/' }).matched).toBe(false);
	expect(check('foo', { pattern: 'foo' }).matched).toBe(true);
	expect(check('foo', { pattern: 'bar' }).matched).toBe(false);
	expect(check('Hello', { pattern: '/hello/i' }).matched).toBe(true);
});

test('Pattern (object) reads every flag of a regular expression literal', () => {
	// Both `g` and `i` are read (a repeated capture group kept only the last flag)
	expect(check('HELLO', { pattern: '/^hello$/gi' }).matched).toBe(true);
	expect(check('HELLO', { pattern: '/^hello$/ig' }).matched).toBe(true);
	// `s`: `.` matches a line terminator
	expect(check('a\nb', { pattern: '/^a.b$/s' }).matched).toBe(true);
	expect(check('a\nb', { pattern: '/^a.b$/' }).matched).toBe(false);
	// `u`: a property escape
	expect(check('É', { pattern: String.raw`/^\p{Lu}$/u` }).matched).toBe(true);
});

/**
 * Regression sentinel for schema drift.
 *
 * If `gen/specific-schema.json` ever loses its `pattern` definition, the next
 * `yarn workspace @markuplint/types run schema` drops the `Pattern` interface
 * from `src/types.schema.ts`, and this test fails at compile time because the
 * `Pattern` import and the annotated variable can no longer be resolved.
 */
test('Pattern type is exported from types.schema.ts (drift sentinel)', () => {
	const type: Pattern = { pattern: '/^foo$/' };
	expect(check('foo', type).matched).toBe(true);
	expect(check('bar', type).matched).toBe(false);
});

test('BCP47', () => {
	expect(check('en', 'BCP47').matched).toBe(true);
	expect(check('en-US', 'BCP47').matched).toBe(true);
	expect(check('ja', 'BCP47').matched).toBe(true);
	expect(check(' ja ', 'BCP47').matched).toBe(false);
	// Empty string is valid per HTML LS (language set to unknown)
	expect(check('', 'BCP47').matched).toBe(true);
	expect(check('zh/cn', 'BCP47').matched).toBe(false);
});

test('SRIHash', () => {
	expect(check('sha256-abc123', 'SRIHash').matched).toBe(true);
	expect(check('sha384-abc123==', 'SRIHash').matched).toBe(true);
	expect(check('sha512-abc+def/ghi=', 'SRIHash').matched).toBe(true);
	expect(check('sha256-abc123 sha384-def456', 'SRIHash').matched).toBe(true);
	expect(check('md5-abc123', 'SRIHash').matched).toBe(false);
	expect(check('sha1-abc123', 'SRIHash').matched).toBe(false);
	expect(check('', 'SRIHash').matched).toBe(false);
});

test('SRIHash is split on ASCII white space only', () => {
	const nbsp = String.fromCodePoint(160);
	expect(check(' sha256-abc123\tsha384-def456\n', 'SRIHash').matched).toBe(true);
	expect(check(`sha256-abc123${nbsp}sha384-def456`, 'SRIHash').matched).toBe(false);
	expect(check(`sha256-abc123${nbsp}`, 'SRIHash').matched).toBe(false);
});

test('Srcset', () => {
	expect(check('a/bb/ccc/dddd', 'Srcset').matched).toBe(true);
	expect(check('a/bb/ccc/dddd 200w', 'Srcset').matched).toBe(true);
	// Bug fix: width + density descriptor mixing must be invalid
	expect(check('a/bb/ccc/dddd 200w, b/cc/ddd/eeee  1.5x ', 'Srcset').matched).toBe(false);
	expect(check('a/bb/ccc/dddd 200w, b/cc/ddd/eeee  1.5a', 'Srcset').matched).toBe(false);
	expect(check('a/bb/ccc/dddd 200w, b/cc/ddd/eeee  1.5x  unexpected-string', 'Srcset').matched).toBe(false);
	// Issue #1171
	expect(check('/path/to/file 1x, /path/to/file@2x 2x', 'Srcset').matched).toBe(true);

	// Descriptor consistency
	expect(check('a.jpg 480w, b.jpg 1024w', 'Srcset').matched).toBe(true);
	expect(check('a.jpg 1x, b.jpg 2x', 'Srcset').matched).toBe(true);
	expect(check('a.jpg, b.jpg 2x', 'Srcset').matched).toBe(true);
	expect(check('a.jpg 480w, b.jpg', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 480w, b.jpg 2x', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 480w, b.jpg 2x, c.jpg', 'Srcset').matched).toBe(false);

	// Width descriptor must be > 0
	expect(check('a.jpg 0w', 'Srcset').matched).toBe(false);

	// Pixel density descriptor must be > 0
	expect(check('a.jpg 0x', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 0.0x', 'Srcset').matched).toBe(false);
	expect(check('a.jpg -1x', 'Srcset').matched).toBe(false);

	// Spec: "An invalid image candidate string is one with [...] a duplicate
	// descriptor." Track normalised numeric values so 1x / 1.0x / omitted
	// descriptor (implicit 1x) all collide on the same density slot.
	expect(check('a.jpg 1x, b.jpg 1x', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 1x, b.jpg 1.0x', 'Srcset').matched).toBe(false);
	expect(check('a.jpg, b.jpg', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 1x, b.jpg', 'Srcset').matched).toBe(false);
	expect(check('a.jpg 480w, b.jpg 480w', 'Srcset').matched).toBe(false);
	// Sanity: distinct densities / widths still accepted.
	expect(check('a.jpg 1x, b.jpg 1.5x, c.jpg 2x', 'Srcset').matched).toBe(true);
	expect(check('a.jpg 320w, b.jpg 640w, c.jpg 1280w', 'Srcset').matched).toBe(true);

	// Numeric normalisation: `1e0` and `1` resolve to the same Number(); the
	// duplicate detection key uses Number() so different lexical forms of the
	// same density still collide.
	expect(check('a.jpg 1e0x, b.jpg 1x', 'Srcset').matched).toBe(false);

	// URL LS rejects bare special-scheme fragments (missing `//`) when the
	// dummy base scheme differs. The Srcset checker parses each candidate's
	// url via WHATWG URL with `https://example.com/` as the dummy base.
	// `http:` is a different special scheme → parse fails.
	expect(check('http: 1x', 'Srcset').matched).toBe(false);
	// (`https:` alone against the same-scheme base resolves to the base URL
	// per URL LS — technically a valid URL string, so we don't flag it.)

	// Valid URL forms: absolute, root-relative, dot-relative.
	// (data: URIs are NOT tested here — the Srcset checker tokenises by `,`
	// first, so a data URI containing commas would be split incorrectly. That
	// is a pre-existing limitation of the candidate splitter; see #1171 for the
	// general parser fix tracking.)
	expect(check('http://example.com/a 1x', 'Srcset').matched).toBe(true);
	expect(check('/foo 1x', 'Srcset').matched).toBe(true);
	expect(check('./foo 1x', 'Srcset').matched).toBe(true);
});

test('SourceSizeList', () => {
	// Basic <source-size-value> forms.
	expect(check('100vw', 'SourceSizeList').matched).toBe(true);
	expect(check('auto', 'SourceSizeList').matched).toBe(true);
	expect(check('500px', 'SourceSizeList').matched).toBe(true);
	// <media-condition> + <source-size-value>, optionally followed by a fallback.
	expect(check('(min-width: 600px) 200px, 100vw', 'SourceSizeList').matched).toBe(true);

	// `auto` is allowed only as the first entry:
	// <source-size-list> = auto | [ auto , ]? [ <source-size># , ]? <source-size-value>
	expect(check('AUTO', 'SourceSizeList').matched).toBe(true);
	expect(check('auto, 100vw', 'SourceSizeList').matched).toBe(true);
	expect(check('auto, (min-width: 600px) 200px, 100vw', 'SourceSizeList').matched).toBe(true);
	// Whitespace and comments around `auto` are allowed by the grammar (a
	// `source` element's `sizes`); the literal form `img` needs is a rule's job.
	expect(check(' auto , 100vw', 'SourceSizeList').matched).toBe(true);
	expect(check('/* c */auto', 'SourceSizeList').matched).toBe(true);
	// `auto` is no longer a <source-size-value> nor a <source-size>.
	expect(check('auto, auto', 'SourceSizeList').matched).toBe(false);
	expect(check('100vw, auto', 'SourceSizeList').matched).toBe(false);
	expect(check('(min-width: 600px) 200px, auto', 'SourceSizeList').matched).toBe(false);
	expect(check('(min-width: 600px) auto, 100vw', 'SourceSizeList').matched).toBe(false);
	expect(check('auto, (min-width: 600px) 200px', 'SourceSizeList').matched).toBe(false);
	// An escaped ident that decodes to `auto` is the keyword (CSS Syntax §
	// consume an escaped code point); css-tree alone does not decode it.
	expect(check(String.raw`\61 uto`, 'SourceSizeList').matched).toBe(true);
	expect(check(String.raw`\61 uto, 100vw`, 'SourceSizeList').matched).toBe(true);
	expect(check(String.raw`a\75 to, (min-width: 600px) 200px, 100vw`, 'SourceSizeList').matched).toBe(true);
	{
		const r = check(String.raw`100vw, \61 uto`, 'SourceSizeList');
		expect(r.matched).toBe(false);
		if (!r.matched) {
			// The reported text is the value as written, not the rewritten one.
			expect(r.raw).not.toMatch(/auto {2}/u);
		}
	}
	expect(check(String.raw`\61 uto, \61 uto`, 'SourceSizeList').matched).toBe(false);

	// HTML LS imposes a non-negative additional constraint on <source-size-value>;
	// css-tree's <length> grammar accepts negatives, so post-syntax checks catch them.
	expect(check('-1px', 'SourceSizeList').matched).toBe(false);
	expect(check('-1e+0px', 'SourceSizeList').matched).toBe(false);
	expect(check('(min-width: 600px) -200px, 100vw', 'SourceSizeList').matched).toBe(false);
	expect(check('100vw, -100px', 'SourceSizeList').matched).toBe(false);

	// Positive scientific notation is fine — only the leading minus is rejected.
	expect(check('1e-5px', 'SourceSizeList').matched).toBe(true);

	// Empty / pure-syntax failures fall through cssSyntaxMatch.
	expect(check('', 'SourceSizeList').matched).toBe(false);

	// Media Queries Level 5 §3 forbids <general-enclosed> in author
	// stylesheets (see check-media-query-list.ts). Malformed media
	// conditions that css-tree only matches via <general-enclosed>
	// must therefore be rejected inside a source-size-list too.
	{
		const r = check('(min-width:) 800px, 320px', 'SourceSizeList');
		expect(r.matched).toBe(false);
		if (!r.matched) {
			expect(r.reason).toBe('syntax-error');
			// Highlight lands on the offending group, not the entire sizes value.
			expect(r.raw).toBe('(min-width:)');
			expect(r.partName).toMatch(/Media Queries Level 5 §3/);
			expect(r.partName).toMatch(/general-enclosed/);
		}
	}
	expect(check('(123) 500px, 100vw', 'SourceSizeList').matched).toBe(false);
	expect(check('(min-width: 600px), (min-width:) 800px, 320px', 'SourceSizeList').matched).toBe(false);
	// Well-formed media conditions with unknown feature names still
	// pass — css-tree parses them as Feature, not GeneralEnclosed —
	// so forward-compat for future feature names is preserved.
	expect(check('(unknown-feat: 5px) 200px, 100vw', 'SourceSizeList').matched).toBe(true);

	// CSS function calls inside <source-size-value> (`clamp(...)`, `min(...)`,
	// `max(...)`, `calc(...)`) are argument lists, not media conditions —
	// their parenthesised contents must not be routed through the media-query
	// walker, or they would surface as `<general-enclosed>` false positives.
	expect(check('clamp(200px, 50vw, 800px)', 'SourceSizeList').matched).toBe(true);
	expect(check('min(100vw, 800px)', 'SourceSizeList').matched).toBe(true);
	expect(check('min(100vw, calc(50vw + 200px))', 'SourceSizeList').matched).toBe(true);
	expect(check('(min-width: 600px) clamp(200px, 50vw, 800px), 100vw', 'SourceSizeList').matched).toBe(true);

	// Nested `(...)` — outer wrapping a GE is itself a GE. The walk on the
	// outer parse still surfaces the inner match. Pinning this so a future
	// refactor that switches to a shallow-only scan does not silently pass
	// values with a nested empty feature.
	expect(check('((min-width:)) 800px, 100vw', 'SourceSizeList').matched).toBe(false);

	// GE nested inside a CSS function's argument list slips past both layers:
	// css-tree's `<length>` grammar is lenient about function-arg contents, and
	// the outer paren scan intentionally skips function-call groups (depth > 0),
	// so the inner `(min-width:)` is not surfaced. Pinning current behavior so
	// a future stricter `<length>` grammar or deeper walk gets a clean signal.
	expect(check('clamp(200px, (min-width:), 800px)', 'SourceSizeList').matched).toBe(true);
});

test('SourceSizeListWithoutAuto', () => {
	expect(check('100vw', 'SourceSizeListWithoutAuto').matched).toBe(true);
	expect(check('(min-width: 600px) 200px, 100vw', 'SourceSizeListWithoutAuto').matched).toBe(true);
	// HTML LS § sizes attributes: auto may be specified only in the sizes of
	// source and img elements.
	{
		const r = check(' auto, 100vw', 'SourceSizeListWithoutAuto');
		expect(r.matched).toBe(false);
		if (!r.matched) {
			expect(r.reason).toBe('unexpected-token');
			expect(r.raw).toBe('auto');
			expect(r.offset).toBe(1);
		}
	}
	expect(check('auto', 'SourceSizeListWithoutAuto').matched).toBe(false);
	expect(check('AUTO', 'SourceSizeListWithoutAuto').matched).toBe(false);
	expect(check(String.raw`\61 uto`, 'SourceSizeListWithoutAuto').matched).toBe(false);
	// The rest of the list is checked as SourceSizeList checks it.
	expect(check('100vw, auto', 'SourceSizeListWithoutAuto').matched).toBe(false);
	expect(check('-1px', 'SourceSizeListWithoutAuto').matched).toBe(false);
	expect(check('(min-width:) 800px, 320px', 'SourceSizeListWithoutAuto').matched).toBe(false);
});

test('RequiredCSP', () => {
	expect(check("script-src 'self'; object-src 'none'; sandbox", 'RequiredCSP').matched).toBe(true);
	expect(check('not-a-directive https://whatever.not-a-tld', 'RequiredCSP').matched).toBe(true);
	expect(check('', 'RequiredCSP').matched).toBe(false);
	expect(check('report-uri /r', 'RequiredCSP').matched).toBe(false);
});

test('ConnectionAllowlist', () => {
	expect(check('("https://example.com/*" response-origin);redirects=block', 'ConnectionAllowlist').matched).toBe(
		true,
	);
	expect(check('', 'ConnectionAllowlist').matched).toBe(false);
	expect(check('response-origin', 'ConnectionAllowlist').matched).toBe(false);
	expect(check('(https://example.com/*)', 'ConnectionAllowlist').matched).toBe(false);
});

test('IconSize', () => {
	expect(check('any', 'IconSize').matched).toBe(true);
	expect(check('Any', 'IconSize').matched).toBe(true);
	expect(check('10x10', 'IconSize').matched).toBe(true);
	expect(check('1x1', 'IconSize').matched).toBe(true);
	expect(check('1x0', 'IconSize').matched).toBe(false);
	expect(check('0x1', 'IconSize').matched).toBe(false);
	expect(check('0x0', 'IconSize').matched).toBe(false);
	expect(check('', 'IconSize').matched).toBe(false);
	expect(check(' ', 'IconSize').matched).toBe(false);
	expect(check('1', 'IconSize').matched).toBe(false);
	expect(check('1x', 'IconSize').matched).toBe(false);
	expect(check('x1', 'IconSize').matched).toBe(false);
});

test('Number', () => {
	expect(check('10', { type: 'integer', gt: 0 }).matched).toBe(true);
	expect(check('0', { type: 'integer', gt: 0 }).matched).toBe(false);
	expect(check('0', { type: 'integer', gte: 0 }).matched).toBe(true);
	expect(check('9', { type: 'integer', lt: 10 }).matched).toBe(true);
	expect(check('10', { type: 'integer', lt: 10 }).matched).toBe(false);
});

test('<non-negative-svg-length> takes a length, a percentage and a number that are 0 or more', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/geometry.html#R
	// > A negative length or percentage for r is invalid
	for (const value of ['0', '5', '5px', '1.5em', '50%', '0%', '+3', '1e2', 'calc(5px)', 'calc(-5px)']) {
		expect(check(value, '<non-negative-svg-length>').matched, value).toBe(true);
	}
	for (const value of ['-1', '-1px', '-5%', '-0.5em', 'auto', '5 px', '']) {
		expect(check(value, '<non-negative-svg-length>').matched, value).toBe(false);
	}
});

test('<non-negative-number> takes a CSS number that is 0 or more', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute
	// > A negative value is out of range, so the attribute is treated as its initial value
	for (const value of ['0', '5', '.5', '+5', '1e2', '1.5']) {
		expect(check(value, '<non-negative-number>').matched, value).toBe(true);
	}
	for (const value of ['-1', '-0.5', '5px', '50%', '', 'a']) {
		expect(check(value, '<non-negative-number>').matched, value).toBe(false);
	}
});

test('<positive-number> takes a CSS number that is greater than 0', () => {
	// @see https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute
	// > Values must be greater than 0.
	// A math function is not worked out: CSS clamps its result to the range.
	for (const value of ['5', '.5', '+5', '1e2', '1.5', '0.001', '1e-400', 'calc(2 - 5)', '/*0*/1']) {
		expect(check(value, '<positive-number>').matched, value).toBe(true);
	}
	for (const value of ['0', '0.0', '-0', '-1', '5px', '', 'a', '/*1*/0']) {
		expect(check(value, '<positive-number>').matched, value).toBe(false);
	}
});

test('<svg-stroke-width> is the stroke-width property with a range of 0 or more', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth
	// > A negative value is invalid.
	for (const value of ['0', '1', '1.5px', '2em', '10%', 'calc(-1px)']) {
		expect(check(value, '<svg-stroke-width>').matched, value).toBe(true);
	}
	for (const value of ['-1', '-1px', '-5%', 'auto', '']) {
		expect(check(value, '<svg-stroke-width>').matched, value).toBe(false);
	}
});

test('<svg-stroke-dasharray> is the stroke-dasharray property with no negative value in the list', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing
	// > If any value in the list is negative, the <dasharray> value is invalid.
	for (const value of ['none', '5', '5 3', '5, 3', '5px 3px 1', '0', '50% 10%']) {
		expect(check(value, '<svg-stroke-dasharray>').matched, value).toBe(true);
	}
	for (const value of ['-1', '5 -1', '5, -3', '-5%', 'a', '']) {
		expect(check(value, '<svg-stroke-dasharray>').matched, value).toBe(false);
	}
});

test('Non-exist types', () => {
	// @ts-ignore
	expect(check('abc', 'String').matched).toBe(true);
	// @ts-ignore
	expect(check('abc', 'FooBar').matched).toBe(true);
	// @ts-ignore
	expect(check('abc', ' ').matched).toBe(true);
	// @ts-ignore
	expect(check('abc', '\n').matched).toBe(true);
	// @ts-ignore
	expect(check('abc', '').matched).toBe(true);
});

test('ItemProp', () => {
	expect(check('itemListElement', 'ItemProp').matched).toBe(true);
	expect(check('item', 'ItemProp').matched).toBe(true);
	expect(check('position', 'ItemProp').matched).toBe(true);
});

test('legacy-transform', () => {
	expect(check('translate(300)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300px)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300 300)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300px 300px)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300 , 300)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300px , 300px)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300,300)', "<'transform'>").matched).toBeTruthy();
	expect(check('translate(300px,300px)', "<'transform'>").matched).toBeTruthy();
});

test('directive', () => {
	const directive = {
		directive: ['/^closest\\s+(?<token>.+)$/', '/^previous\\s+(?<token>.+)$/', 'next '],
		token: '<complex-selector-list>',
	} as const;

	expect(check('closest #id', directive)).toBeTruthy();
	expect(check('closest .class', directive).matched).toBeTruthy();
	expect(check('closest type', directive).matched).toBeTruthy();
	expect(check('closes type', directive).matched).toBeFalsy();
	expect(check('previous #id', directive).matched).toBeTruthy();
	expect(check('previous .class', directive).matched).toBeTruthy();
	expect(check('previous type', directive).matched).toBeTruthy();
	expect(check('prev #id', directive).matched).toBeFalsy();
	expect(check('next #id', directive).matched).toBeTruthy();
	expect(check('nex #id', directive).matched).toBeFalsy();
	expect(check(' next #id', directive).matched).toBeFalsy();
});

test('JSON', () => {
	expect(check('{"a": 1}', 'JSON').matched).toBeTruthy();
	expect(check('{"a": 1', 'JSON').matched).toBeFalsy();
	expect(check('{"a": 1,}', 'JSON').matched).toBeFalsy();
	expect(check('{"a": 1, "b": 2}', 'JSON').matched).toBeTruthy();
	expect(check('{"a": 1, "b": 2', 'JSON').matched).toBeFalsy();
	expect(check('{"a": 1, "b": 2,}', 'JSON').matched).toBeFalsy();
});

// URL Living Standard family — verifies the `defs.ts` wrapper logic on top of
// the shared `checkURLOnce` closure. The full URL LS validation surface is
// covered in `whatwg/check-url.spec.ts`; these tests pin the per-attribute
// composition layer (empty-rejection / scheme prohibition / absolute check).

test('URL', () => {
	expect(check('', 'URL').matched).toBe(true);
	expect(check('https://example.com', 'URL').matched).toBe(true);
	expect(check('/relative/path', 'URL').matched).toBe(true);
	// URL LS validation errors must propagate (covered exhaustively in
	// check-url.spec.ts; one representative each).
	expect(check('http://user:pass@example.com', 'URL').matched).toBe(false);
	expect(check('http:foo', 'URL').matched).toBe(false);
});

test('NonEmptyURL', () => {
	// Empty / whitespace-only is rejected (HTML LS "valid non-empty URL").
	expect(check('', 'NonEmptyURL').matched).toBe(false);
	expect(check('   ', 'NonEmptyURL').matched).toBe(false);
	expect(check('\t\n', 'NonEmptyURL').matched).toBe(false);
	// An empty value is reported as empty, not as unexpected characters
	expect(check('', 'NonEmptyURL')).toMatchObject({ matched: false, reason: 'empty-token' });
	expect(check('   ', 'NonEmptyURL')).toMatchObject({ matched: false, reason: 'empty-token' });
	// Non-empty values delegate to `checkURL`.
	expect(check('https://example.com', 'NonEmptyURL').matched).toBe(true);
	expect(check('/relative/path', 'NonEmptyURL').matched).toBe(true);
	// URL LS errors still fire through the delegation.
	expect(check('http://user:pass@host', 'NonEmptyURL').matched).toBe(false);
});

test('BaseURL', () => {
	// `<base href>`-specific scheme prohibition.
	expect(check('data:text/plain,foo', 'BaseURL').matched).toBe(false);
	expect(check('javascript:alert(1)', 'BaseURL').matched).toBe(false);
	// Otherwise delegates to `checkURL` — URL LS errors are now reported
	// (regression guard for the Phase 2 fix; previously BaseURL only
	// filtered data:/javascript: and silently accepted everything else).
	expect(check('http://user:pass@example.com/', 'BaseURL').matched).toBe(false);
	expect(check('http:foo', 'BaseURL').matched).toBe(false);
	// Valid URLs pass.
	expect(check('https://example.com/', 'BaseURL').matched).toBe(true);
	expect(check('/relative/path', 'BaseURL').matched).toBe(true);
});

test('AbsoluteURL', () => {
	// Must be absolute.
	expect(check('/relative', 'AbsoluteURL').matched).toBe(false);
	expect(check('', 'AbsoluteURL').matched).toBe(false);
	// Absolute URLs delegate to `checkURL` — URL LS errors are now reported.
	expect(check('https://example.com/', 'AbsoluteURL').matched).toBe(true);
	expect(check('http://example.com/#a#b', 'AbsoluteURL').matched).toBe(false);
	expect(check('http://user@example.com/', 'AbsoluteURL').matched).toBe(false);
});

test('AbsoluteURLOrEmpty', () => {
	// HTML LS §4.10.5.1.7 — empty is accepted (no default URL).
	expect(check('', 'AbsoluteURLOrEmpty').matched).toBe(true);
	expect(check('   ', 'AbsoluteURLOrEmpty').matched).toBe(true);
	// Relative URLs are rejected (must be absolute).
	expect(check('/relative', 'AbsoluteURLOrEmpty').matched).toBe(false);
	expect(check('foo/bar', 'AbsoluteURLOrEmpty').matched).toBe(false);
	// Absolute URLs pass; URL LS errors propagate.
	expect(check('https://example.com/', 'AbsoluteURLOrEmpty').matched).toBe(true);
	expect(check('http://user@example.com/', 'AbsoluteURLOrEmpty').matched).toBe(false);
});

test('HashName', () => {
	// Valid: `#` followed by a non-empty name (existence is not the type's concern).
	expect(check('#my-map', 'HashName').matched).toBe(true);
	expect(check('#a', 'HashName').matched).toBe(true);
	// Invalid per HTML LS valid-hash-name-reference: must have a non-empty name part.
	expect(check('#', 'HashName').matched).toBe(false);
	expect(check('', 'HashName').matched).toBe(false);
	// Invalid: missing the leading hash sign.
	expect(check('my-map', 'HashName').matched).toBe(false);
	// The type only enforces "# + at least one char". Per HTML LS, the name part
	// must match an actual `name` attribute value somewhere in the document; the
	// content syntax (whitespace, unicode, etc.) is delegated to the matching
	// step. Pin the permissive behaviour explicitly so a future tightening of
	// the syntax surfaces here rather than silently rejecting valid uses.
	expect(check('#日本語', 'HashName').matched).toBe(true);
	expect(check('#with space', 'HashName').matched).toBe(true);
	expect(check('#name#extra', 'HashName').matched).toBe(true);
});
