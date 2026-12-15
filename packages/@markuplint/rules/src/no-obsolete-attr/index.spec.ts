import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-obsolete-attr-001] obsolete attribute (link[charset])', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="alternate" href="/feed" charset="utf-8">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			raw: 'charset',
			message: 'The "charset" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-002] obsolete attribute (link[rev])', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="made" href="/author" rev="made">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: 'rev',
			message: 'The "rev" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-003] an attribute name written in upper case is matched case-insensitively', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="made" href="/author" REV="made">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: 'REV',
			message: 'The "rev" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-004] a mixed-case JSX prop of an HTML element is the obsolete HTML attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="made" href="/author" Rev="made" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: 'Rev',
			message: 'The "rev" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-005] no obsolete attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="alternate" href="/feed">');
	expect(violations).toStrictEqual([]);
});

test("[no-obsolete-attr-006] an attribute of the HTML Standard's non-conforming features is obsolete", async () => {
	const { violations } = await mlRuleTest(rule, '<img align="top">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			raw: 'align',
			message: 'The "align" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-007] a merely-deprecated attribute is not obsolete', async () => {
	const { violations } = await mlRuleTest(rule, '<a name="top">Top</a>');
	expect(violations).toStrictEqual([]);
});

test('[no-obsolete-attr-008] an HTML element in JSX folds the name', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const upper = await mlRuleTest(rule, '<link rel="made" href="/author" REV="made" />', options);
	expect(upper.violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: 'REV',
			message: 'The "rev" attribute is obsolete',
		},
	]);
	const lower = await mlRuleTest(rule, '<link rel="made" href="/author" rev="made" />', options);
	expect(lower.violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			raw: 'rev',
			message: 'The "rev" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-009] the attributes that the HTML Standard lists on all elements are obsolete', async () => {
	// https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features
	const { violations } = await mlRuleTest(rule, '<div contextmenu="m" dropzone="copy" onshow="x"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			raw: 'contextmenu',
			message: 'The "contextmenu" attribute is obsolete',
		},
		{
			severity: 'error',
			line: 1,
			col: 22,
			raw: 'dropzone',
			message: 'The "dropzone" attribute is obsolete',
		},
		{
			severity: 'error',
			line: 1,
			col: 38,
			raw: 'onshow',
			message: 'The "onshow" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-010] an obsolete element takes the global attributes, and the obsolete ones among them are reported', async () => {
	const { violations } = await mlRuleTest(rule, '<marquee contextmenu="m" title="t"></marquee>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			raw: 'contextmenu',
			message: 'The "contextmenu" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-011] SVG 2 removed these attributes', async () => {
	// https://w3c.github.io/svgwg/svg2-draft/changes.html
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" version="1.1"><a xlink:show="new" xlink:actuate="onRequest"></a></svg>';
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 41,
			raw: 'version',
			message: 'The "version" attribute is obsolete',
		},
		{
			severity: 'error',
			line: 1,
			col: 58,
			raw: 'xlink:show',
			message: 'The "xlink:show" attribute is obsolete',
		},
		{
			severity: 'error',
			line: 1,
			col: 75,
			raw: 'xlink:actuate',
			message: 'The "xlink:actuate" attribute is obsolete',
		},
	]);
});

test('[no-obsolete-attr-012] SVG Animations: attributeType of animate is not supported by SVG', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<svg xmlns="http://www.w3.org/2000/svg"><animate attributeType="XML" attributeName="x"></animate></svg>',
	);
	expect(violations.map(v => v.raw)).toStrictEqual(['attributeType']);
});

test.each([
	{ name: 'HTML', code: '<svg flag="x"></svg>', options: {} },
	{ name: 'JSX', code: '<svg flag="x" />', options: { parser: { '.*': '@markuplint/jsx-parser' } } },
])(
	'[no-obsolete-attr-015] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('obsolete-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'error',
				line: 1,
				col: 6,
				message: 'The "flag" attribute is obsolete',
				raw: 'flag',
			},
		];

		// The bundled spec data gives the rule nothing to report on this element
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);

		// The spec of its own, passed after that run, is the one in effect, each time it is passed
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);
		expect((await mlRuleTest(rule, code, { ...options, specs })).violations).toStrictEqual(expected);

		// A run without `specs` after them is back to the bundled spec
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);
	},
);

// > Removed the ‘externalResourcesRequired’ attribute.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// > Removed the attributeType attribute.
// @see https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11
// `xml:base`, `requiredFeatures` and `xlink:type` are obsolete in their categories (`spec-common.attributes.jsonc`), with
// the passages of SVG 2 that remove them.
test('[no-obsolete-attr-016] the attributes that SVG 2 removed are reported on the elements that it removed', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><animateColor attributeType="CSS" attributeName="fill" to="red"/><text><tref xml:base="a" requiredFeatures="x" xlink:type="simple" externalResourcesRequired="false"/></text></svg>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The "attributeType" attribute is obsolete',
			raw: 'attributeType',
		},
		{
			severity: 'error',
			line: 1,
			col: 83,
			message: 'The "xml:base" attribute is obsolete',
			raw: 'xml:base',
		},
		{
			severity: 'error',
			line: 1,
			col: 96,
			message: 'The "requiredFeatures" attribute is obsolete',
			raw: 'requiredFeatures',
		},
		{
			severity: 'error',
			line: 1,
			col: 117,
			message: 'The "xlink:type" attribute is obsolete',
			raw: 'xlink:type',
		},
		{
			severity: 'error',
			line: 1,
			col: 137,
			message: 'The "externalResourcesRequired" attribute is obsolete',
			raw: 'externalResourcesRequired',
		},
	]);
});

// > Moved the ‘discard’ element to the split-out SVG Animations module.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// The attributes that SVG Tiny 1.2 gives `discard` keep the flags the data gives them on every SVG element.
test('[no-obsolete-attr-017] the obsolete attributes on the discard element are reported, as on the other obsolete SVG elements', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><discard xml:base="a" requiredFeatures="x" xlink:type="simple"></discard></svg>'))
			.violations,
	).toStrictEqual([
		{ severity: 'error', line: 1, col: 15, message: 'The "xml:base" attribute is obsolete', raw: 'xml:base' },
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: 'The "requiredFeatures" attribute is obsolete',
			raw: 'requiredFeatures',
		},
		{ severity: 'error', line: 1, col: 49, message: 'The "xlink:type" attribute is obsolete', raw: 'xlink:type' },
	]);
});

// > Removed the ‘externalResourcesRequired’ attribute.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
test.each([
	['<svg><clipPath externalResourcesRequired="false"></clipPath></svg>', 16],
	['<svg><filter externalResourcesRequired="false"></filter></svg>', 14],
	['<svg><feImage externalResourcesRequired="false"></feImage></svg>', 15],
] as const)(
	'[no-obsolete-attr-018] externalResourcesRequired is obsolete on the SVG 2 elements that SVG 1.1 gave it: %s',
	async (html, col) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "externalResourcesRequired" attribute is obsolete',
				raw: 'externalResourcesRequired',
			},
		]);
	},
);
