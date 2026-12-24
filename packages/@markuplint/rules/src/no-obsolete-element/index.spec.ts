import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-obsolete-element-001] normal', async () => {
	const { violations } = await mlRuleTest(rule, '<div></div><p><span></span></p>');
	expect(violations).toStrictEqual([]);
});

test('[no-obsolete-element-002] non-deprecated standard element is not flagged', async () => {
	const { violations } = await mlRuleTest(rule, '<hgroup></hgroup>');
	expect(violations).toStrictEqual([]);
});

test('[no-obsolete-element-003] obsolete', async () => {
	const { violations } = await mlRuleTest(rule, '<font></font><big><blink></blink></big>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "font" element is obsolete',
			line: 1,
			col: 1,
			raw: '<font>',
		},
		{
			severity: 'error',
			message: 'The "big" element is obsolete',
			line: 1,
			col: 14,
			raw: '<big>',
		},
		{
			severity: 'error',
			message: 'The "blink" element is obsolete',
			line: 1,
			col: 19,
			raw: '<blink>',
		},
	]);
});

test('[no-obsolete-element-004] JSX component pretendered to obsolete HTML still reports', async () => {
	const { violations } = await mlRuleTest(rule, '<Marquee>x</Marquee>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'Marquee', as: 'marquee' }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "marquee" element is obsolete',
			line: 1,
			col: 1,
			raw: '<Marquee>',
		},
	]);
});

test('[no-obsolete-element-005] JSX component pretendered with inheritAttrs object form', async () => {
	const { violations } = await mlRuleTest(rule, '<Marquee>x</Marquee>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'Marquee', as: { element: 'marquee', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "marquee" element is obsolete',
			line: 1,
			col: 1,
			raw: '<Marquee>',
		},
	]);
});

test('[no-obsolete-element-006] HTML→HTML pretender ignored: original deprecation surfaces', async () => {
	// A `pretenders` config is a no-op when the selector matches an HTML element,
	// so `<marquee as="div">` keeps marquee identity and the obsolete check fires.
	const { violations } = await mlRuleTest(rule, '<marquee>x</marquee>', {
		pretenders: [{ selector: 'marquee', as: 'div' }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "marquee" element is obsolete',
			line: 1,
			col: 1,
			raw: '<marquee>',
		},
	]);
});

test('[no-obsolete-element-007] web-component pretendered to obsolete HTML reports', async () => {
	const { violations } = await mlRuleTest(rule, '<x-marquee>x</x-marquee>', {
		pretenders: [{ selector: 'x-marquee', as: 'marquee' }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "marquee" element is obsolete',
			line: 1,
			col: 1,
			raw: '<x-marquee>',
		},
	]);
});

test('[no-obsolete-element-008] Vue web-component pretendered to obsolete HTML reports', async () => {
	// Cross-parser regression: confirm the pretender filter relaxation works when
	// the AST originates from `@markuplint/vue-parser`, not just JSX.
	const { violations } = await mlRuleTest(rule, '<template><x-marquee>x</x-marquee></template>', {
		parser: { '.*': '@markuplint/vue-parser' },
		pretenders: [{ selector: 'x-marquee', as: 'marquee' }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "marquee" element is obsolete',
			line: 1,
			col: 11,
			raw: '<x-marquee>',
		},
	]);
});

// The bundled spec data has no obsolete MathML element, which the test below needs, so it passes
// a spec of its own.
const specs = { '.*': fileURLToPath(new URL('obsolete-fixture.mjs', import.meta.url)) };

test('[no-obsolete-element-009] a MathML and an SVG element that the spec flags obsolete are reported', async () => {
	const { violations } = await mlRuleTest(rule, '<math><mi>x</mi><mn>1</mn></math><svg><circle></circle></svg>', {
		specs,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "mi" element is obsolete',
			raw: '<mi>',
		},
		{
			severity: 'error',
			line: 1,
			col: 39,
			message: 'The "circle" element is obsolete',
			raw: '<circle>',
		},
	]);
});

// > Removed the ‘tref’ element.
//
// > Removed the ‘altGlyph’, ‘altGlyphDef’, ‘altGlyphItem’ and ‘glyphRef’ elements.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#text
// > Removed the cursor element and the SVG specific definition of the cursor
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#interact
// > Removed this chapter, replaced with normative reference to CSS Color.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#color
// (the chapter that defined `color-profile`; `font-face` is in the list of `#fonts`)
// > Removed the animateColor element.
// @see https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11
test('[no-obsolete-element-010] the elements of SVG 1.1 that SVG 2 removed are reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<svg><text><tref xlink:href="#a"/><altGlyph glyphRef="g">x</altGlyph></text><animateColor attributeName="fill" to="red"/><defs><font-face font-family="x"/><color-profile name="p"/><cursor x="1"/></defs></svg>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "tref" element is obsolete',
			raw: '<tref xlink:href="#a"/>',
		},
		{
			severity: 'error',
			line: 1,
			col: 35,
			message: 'The "altGlyph" element is obsolete',
			raw: '<altGlyph glyphRef="g">',
		},
		{
			severity: 'error',
			line: 1,
			col: 77,
			message: 'The "animateColor" element is obsolete',
			raw: '<animateColor attributeName="fill" to="red"/>',
		},
		{
			severity: 'error',
			line: 1,
			col: 128,
			message: 'The "font-face" element is obsolete',
			raw: '<font-face font-family="x"/>',
		},
		{
			severity: 'error',
			line: 1,
			col: 156,
			message: 'The "color-profile" element is obsolete',
			raw: '<color-profile name="p"/>',
		},
		{
			severity: 'error',
			line: 1,
			col: 181,
			message: 'The "cursor" element is obsolete',
			raw: '<cursor x="1"/>',
		},
	]);
});

// > Moved the ‘discard’ element to the split-out SVG Animations module.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// (SVG Animations does not define it; SVG Tiny 1.2 is its only definition)
test('[no-obsolete-element-011] the discard element, which SVG 2 moved to a module that does not define it, is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><discard begin="1s" xlink:href="#a"/></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "discard" element is obsolete',
			raw: '<discard begin="1s" xlink:href="#a"/>',
		},
	]);
});

test('[no-obsolete-element-012] a component that its `as` attribute makes stand for an element is judged by the element', async () => {
	const { violations } = await mlRuleTest(rule, '<Text as="marquee">x</Text>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations.length).toBe(1);
});

test('[no-obsolete-element-013] the menuitem element of the menu elements is not obsolete, the legacy one is no longer reported as such', async () => {
	expect(
		(await mlRuleTest(rule, '<menu type="context"><menuitem label="x">x</menuitem></menu>')).violations,
	).toStrictEqual([]);
});

test('[no-obsolete-element-014] a prefix is a part of the name', async () => {
	expect((await mlRuleTest(rule, '<html:font></html:font><foo:marquee></foo:marquee>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<font></font>')).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, message: 'The "font" element is obsolete', raw: '<font>' },
	]);
});

test.each([
	['the content of a while', 'div\n  while a\n    font b', 3, 5],
	['the content of a while in one', 'div\n  while a\n    while b\n      font c', 4, 7],
	['the else of an each', 'div\n  each a in b\n    p a\n  else\n    font b', 5, 5],
	['the else of a condition, after a blank line', 'if a\n  p b\nelse\n\n  font c', 5, 3],
	['an interpolation with one in it', 'p.\n  a #[b c #[font d]] e\n  f', 2, 13],
])('[no-obsolete-element-015] in Pug, %s is checked: %j', async (_, code, line, col) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/pug-parser' } });
	expect(violations).toStrictEqual([
		{ severity: 'error', line, col, message: 'The "font" element is obsolete', raw: 'font' },
	]);
});
