import type { OriginalNode, PretenderContent } from '@markuplint/ml-config';

import type { Options, TagRule } from './types.js';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('verify', () => {
	test('[permitted-contents-001] a', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<a><div></div><span></span><em></em></a>');
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(rule, '<a><h1></h1></a>');
		expect(violations2).toStrictEqual([]);

		const { violations: violations3 } = await mlRuleTest(rule, '<div><a><option>x</option></a></div>');
		expect(violations3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<option>',
				message:
					'The "option" element is not allowed in the "div" element through the transparent model in this context',
			},
		]);

		const { violations: violations4 } = await mlRuleTest(rule, '<a><button></button></a>');
		expect(violations4).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				raw: '<button>',
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
			},
		]);

		const { violations: violations5 } = await mlRuleTest(rule, '<a><div><div><button></button></div></div></a>');
		expect(violations5).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				raw: '<button>',
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
			},
		]);

		const { violations: violations6 } = await mlRuleTest(rule, '<span><a><div></div></a></span>');
		expect(violations6).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<div>',
				message:
					'The "div" element is not allowed in the "span" element through the transparent model in this context',
			},
		]);

		const { violations: violations7 } = await mlRuleTest(rule, '<a>text</a>');
		expect(violations7).toStrictEqual([]);

		const { violations: violations8 } = await mlRuleTest(
			rule,
			'<div><a><div><div><button></button></div></div></a></div>',
		);
		expect(violations8).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 19,
				raw: '<button>',
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
			},
		]);
	});

	test('[permitted-contents-002] address', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<address><address></address></address>');
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				message: 'The "address" element is not allowed in the "address" element in this context',
				raw: '<address>',
			},
		]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			'<address><div><div><div><address></address></div></div></div></address>',
		);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 25,
				message: 'The "address" element is not allowed in the "address" element in this context',
				raw: '<address>',
			},
		]);
	});

	test('[permitted-contents-003] audio', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<div><audio src="path/to"><source></audio></div>');
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 27,
				message:
					'The "source" element is not allowed in the "div" element through the transparent model in this context',
				raw: '<source>',
			},
		]);

		const { violations: violations2 } = await mlRuleTest(rule, '<div><audio><source><div></div></audio></div>');
		expect(violations2).toStrictEqual([]);

		const { violations: violations3 } = await mlRuleTest(rule, '<div><audio><source></audio></div>');
		expect(violations3).toStrictEqual([]);

		const { violations: violations4 } = await mlRuleTest(rule, '<audio><audio></audio></audio>');
		expect(violations4).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 8,
				message:
					'The "audio" element is a transparent model but also disallows the "audio" element in this context',
				raw: '<audio>',
			},
		]);

		const { violations: violations5 } = await mlRuleTest(rule, '<div><audio><audio></audio></audio></div>');
		expect(violations5).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 13,
				message:
					'The "audio" element is a transparent model but also disallows the "audio" element in this context',
				raw: '<audio>',
			},
		]);
	});

	test('[permitted-contents-004] dl', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<dl>
				<dt></dt>
				<dd></dd>
			</dl>`,
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<dl>
				<dt></dt>
				<dd></dd>
				<div></div>
			</dl>`,
		);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				col: 5,
				line: 2,
				message: 'The "dt" element is not allowed in the "dl" element in this context',
				raw: '<dt>',
			},
			{
				severity: 'error',
				line: 4,
				col: 5,
				message: 'Require one or more elements. (Need "dt")',
				raw: '<div>',
			},
		]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			`<dl>
				<dt></dt>
				<div></div>
				<dd></dd>
				<div></div>
			</dl>`,
		);
		expect(violations3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
			{
				severity: 'error',
				line: 3,
				col: 5,
				message: 'Require one or more elements. (Need "dt")',
				raw: '<div>',
			},
			{
				severity: 'error',
				line: 5,
				col: 5,
				message: 'Require one or more elements. (Need "dt")',
				raw: '<div>',
			},
		]);

		const { violations: violations4 } = await mlRuleTest(
			rule,
			`<dl>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
			</dl>`,
		);
		expect(violations4.length).toStrictEqual(4);

		const { violations: violations5 } = await mlRuleTest(
			rule,
			`<dl>
				<div>
					<dt></dt>
					<dd></dd>
				</div>
			</dl>`,
		);
		expect(violations5).toStrictEqual([]);

		const { violations: violations6 } = await mlRuleTest(
			rule,
			`<div>
				<dt></dt>
				<dd></dd>
			</div>`,
		);
		expect(violations6).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 5,
				message: 'The "dt" element is not allowed in the "div" element in this context',
				raw: '<dt>',
			},
		]);

		const { violations: violations7 } = await mlRuleTest(
			rule,
			`<dl>
				<div>
					<span></span>
				</div>
			</dl>`,
		);
		expect(violations7).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 5,
				message: 'Require one or more elements. (Need "dt")',
				raw: '<div>',
			},
		]);
	});

	test('[permitted-contents-005] table', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<table>
			<thead></thead>
			<tr>
				<td>cell</td>
			</tr>
		</table>`,
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<table>
			<tbody>
				<tr>
					<td>cell</td>
				</tr>
			</tbody>
			<thead></thead>
		</table>`,
		);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 7,
				col: 4,
				message: 'The "thead" element is not allowed in the "table" element in this context',
				raw: '<thead>',
			},
		]);
	});

	test('[permitted-contents-006] ruby', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<ruby>
			<span>漢字</span>
			<rp>(</rp>
			<rt>かんじ</rt>
			<rp>)</rp>
		</ruby>`,
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<ruby>
			<span>漢字</span>
			<rp>(</rp>
			<rt>かんじ</rt>
		</ruby>`,
		);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require an element. (Need "rp")',
				raw: '<ruby>',
			},
		]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			`<ruby>
				♥ <rt> Heart <rt lang=fr> Cœur </rt>
				☘ <rt> Shamrock <rt lang=fr> Trèfle </rt>
				✶ <rt> Star <rt lang=fr> Étoile </rt>
			</ruby>`,
		);
		expect(violations3).toStrictEqual([]);
	});

	test('[permitted-contents-007] ul', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<ul><div></div></ul>');
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				message: 'The "div" element is not allowed in the "ul" element in this context',
				raw: '<div>',
			},
		]);

		const { violations: violations2 } = await mlRuleTest(rule, '<ul>TEXT</ul>');
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				message: 'The text node is not allowed in the "ul" element in this context',
				raw: 'TEXT',
			},
		]);

		const { violations: violations3 } = await mlRuleTest(rule, '<ul><li></li></ul>');
		expect(violations3).toStrictEqual([]);

		const { violations: violations4 } = await mlRuleTest(rule, '<ul><li></li><li></li><li></li></ul>');
		expect(violations4).toStrictEqual([]);
	});

	// test('area', async () => {
	// 	const { violations: violations1 } = await mlRuleTest(rule, '<div><area></div>');
	// 	expect(violations1).toStrictEqual([
	// 		{
	// 			severity: 'error',
	// 			line: 1,
	// 			col: 6,
	// 			raw: '<area>',
	// 			message: 'The "area" element must be descendant of the "map" element',
	// 		},
	// 	]);

	// 	const { violations: violations2 } = await mlRuleTest(rule, '<map><area></map>');
	// 	expect(violations2).toStrictEqual([]);

	// 	const { violations: violations3 } = await mlRuleTest(rule, '<map><div><area></div></map>');
	// 	expect(violations3).toStrictEqual([]);
	// });

	test('[permitted-contents-008] meta', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<ol>
				<li>
					<span>Award winners</span>
					<meta content="3" />
				</li>
			</ol>`,
		);
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 6,
				message: 'The "meta" element is not allowed in the "li" element in this context',
				raw: '<meta content="3" />',
			},
		]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<ol itemscope itemtype="https://schema.org/BreadcrumbList">
				<li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
					<a itemprop="item" href="https://example.com/books">
						<span itemprop="name">Books</span>
					</a>
					<meta itemprop="position" content="1" />
				</li>
				<li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
					<a itemscope itemtype="https://schema.org/WebPage" itemprop="item" itemid="https://example.com/books/sciencefiction" href="https://example.com/books/sciencefiction">
						<span itemprop="name">Science Fiction</span>
					</a>
					<meta itemprop="position" content="2" />
				</li>
				<li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
					<span itemprop="name">Award winners</span>
					<meta itemprop="position" content="3" />
				</li>
			</ol>`,
		);
		expect(violations2).toStrictEqual([]);
	});

	test('[permitted-contents-009] hgroup', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<hgroup>
				<h1>Heading</h1>
			</hgroup>`,
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<hgroup>
				<h1>Heading</h1>
				<h2>Sub</h2>
				<h2>Sub2</h2>
			</hgroup>`,
		);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 5,
				message: 'The "h2" element is not allowed in the "hgroup" element in this context',
				raw: '<h2>',
			},
		]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			`<hgroup>
				<template></template>
				<h1>Heading</h1>
				<template></template>
				<h2>Sub</h2>
				<template></template>
				<h2>Sub2</h2>
				<template></template>
			</hgroup>`,
		);
		expect(violations3).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 5,
				message: 'The "h2" element is not allowed in the "hgroup" element in this context',
				raw: '<h2>',
			},
		]);

		const { violations: violations4 } = await mlRuleTest(
			rule,
			`<hgroup>
				<template></template>
			</hgroup>`,
		);
		expect(violations4).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<hgroup>',
				message: 'Require an element. (Need "h1, h2, h3, h4, h5, h6")',
			},
		]);
	});

	test('[permitted-contents-010] select', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<select>
			</select>`,
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			`<select>
				<option>1</option>
			</select>`,
		);
		expect(violations2).toStrictEqual([]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			`<select>
				<option>1</option>
				<option>2</option>
				<option>3</option>
			</select>`,
		);
		expect(violations3).toStrictEqual([]);

		const { violations: violations4 } = await mlRuleTest(
			rule,
			`<select>
				<optgroup>
				</optgroup>
			</select>`,
		);
		expect(violations4).toStrictEqual([]);

		const { violations: violations5 } = await mlRuleTest(
			rule,
			`<select>
				<optgroup>
					<option>1</option>
				</optgroup>
			</select>`,
		);
		expect(violations5).toStrictEqual([]);

		const { violations: violations6 } = await mlRuleTest(
			rule,
			`<select>
				<optgroup>
					<option>1</option>
					<option>2</option>
					<option>3</option>
				</optgroup>
			</select>`,
		);
		expect(violations6).toStrictEqual([]);

		const { violations: violations7 } = await mlRuleTest(
			rule,
			`<select>
				<div><!-- Parse Error --></div>
			</select>`,
		);
		expect(violations7).toStrictEqual([]);

		const { violations: violations8 } = await mlRuleTest(
			rule,
			`<select>
				<optgroup>
					<div><!-- Parse Error --></div>
				</optgroup>
			</select>`,
		);
		expect(violations8).toStrictEqual([]);
	});

	test('[permitted-contents-011] script', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<script>
				alert("checking");
			</script>`,
		);
		expect(violations1).toStrictEqual([]);
	});

	test('[permitted-contents-012] style', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			`<style>
				#id {
					prop: value;
				}
			</style>`,
		);
		expect(violations1).toStrictEqual([]);
	});

	test('[permitted-contents-013] Multiple', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<body>
	<a href="001.html">
		<div>
			<button></button>
		</div>
	</a>
	<audio src="path/to">
		<source src="path/to" />
	</audio>
</body>`,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 9,
				col: 3,
				message:
					'The "source" element is not allowed in the "body" element through the transparent model in this context',
				raw: '<source src="path/to" />',
			},
			{
				severity: 'error',
				line: 5,
				col: 4,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			},
		]);
	});

	test('[permitted-contents-014] Dep exp named capture in interleave', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<figure><img><figcaption></figure>');
		expect(violations1).toStrictEqual([]);
	});

	test('[permitted-contents-015] Custom element', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<div><x-item></x-item></div>');
		expect(violations1).toStrictEqual([]);
	});

	test('[permitted-contents-016] svg:a', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<svg><a><text>text</text></a></svg>');
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(rule, '<svg><a><feBlend /></a></svg>');
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message:
					'The "feBlend" element is not allowed in the "svg" element through the transparent model in this context',
				raw: '<feBlend />',
			},
		]);

		// SVG2 §17.6 — "may contain any element that its parent may contain,
		// except itself". Direct nested <svg|a> must be rejected.
		const { violations: violations3 } = await mlRuleTest(rule, '<svg><a href="#"><a href="#">nested</a></a></svg>');
		expect(violations3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 18,
				message: 'The "a" element is a transparent model but also disallows the "a" element in this context',
				raw: '<a href="#">',
			},
		]);

		// Transitive nesting (via <g>) must also be rejected. The primary
		// violation is the inner <a>: the spec change (`:has(svg|a)` in the
		// transparent expression) is what catches it. The follow-up text
		// violation is INCIDENTAL — it falls out of how the engine surfaces
		// children of a transparent-rejected node, and may shift if that
		// propagation logic changes. Treat only the first entry as the
		// assertion that this test is about.
		const { violations: violations4 } = await mlRuleTest(
			rule,
			'<svg><a href="#"><g><a href="#">nested</a></g></a></svg>',
		);
		expect(violations4[0]).toStrictEqual({
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "a" element is a transparent model but also disallows the "a" element in this context',
			raw: '<a href="#">',
		});
	});

	test('[permitted-contents-017] svg:a wrapping <g> without nested <a>', async () => {
		// Regression guard: the `:has(svg|a)` constraint of
		// [permitted-contents-016] must not over-fire on wrappers that legitimately do
		// not contain another <a>.
		const { violations } = await mlRuleTest(
			rule,
			'<svg><a href="#"><g><rect width="10" height="10"/></g></a></svg>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-018] svg:a self-nesting inside svg:switch', async () => {
		// Covers the conditional `svg|switch > svg|a` branch of spec.svg_a.jsonc.
		// SVG2 §17.6's self-exclusion applies in this context too; without this
		// test, deleting the conditional-branch fix would not break any test.
		const { violations } = await mlRuleTest(
			rule,
			'<svg><switch><a href="#"><a href="#">nested</a></a></switch></svg>',
		);
		expect(violations[0]).toStrictEqual({
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "a" element is a transparent model but also disallows the "a" element in this context',
			raw: '<a href="#">',
		});
	});

	test('[permitted-contents-019] svg:a self-nesting via svg:defs wrapper', async () => {
		// Wrapper-agnostic check: `:has(svg|a)` should reject any element that
		// contains an <a>, regardless of which container is used.
		const { violations } = await mlRuleTest(rule, '<svg><a href="#"><defs><a href="#">nested</a></defs></a></svg>');
		expect(violations[0]).toStrictEqual({
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "a" element is a transparent model but also disallows the "a" element in this context',
			raw: '<a href="#">',
		});
	});

	test('[permitted-contents-020] svg:foreignObject', async () => {
		const { violations: violations1 } = await mlRuleTest(
			rule,
			'<svg><foreignObject><div>text</div></foreignObject></svg>',
		);
		expect(violations1).toStrictEqual([]);

		const { violations: violations2 } = await mlRuleTest(
			rule,
			'<svg><foreignObject><rect /></foreignObject></svg>',
		);
		expect(violations2).toStrictEqual([]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			'<svg><foreignObject><div><rect /></div></foreignObject></svg>',
		);
		expect(violations3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 26,
				message: 'The "rect" element is not allowed in the "div" element in this context',
				raw: '<rect />',
			},
		]);
	});

	test('[permitted-contents-021] Interactive Element in SVG', async () => {
		const { violations: violations1 } = await mlRuleTest(rule, '<svg><video></video></svg>');
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 6,
				message: 'The "video" element is not allowed in the "svg" element in this context',
				raw: '<video>',
			},
		]);
	});

	test('[permitted-contents-022] mml:mfrac', async () => {
		// OK: exactly 2 children
		const { violations: v1 } = await mlRuleTest(rule, '<math><mfrac><mi>a</mi><mi>b</mi></mfrac></math>');
		expect(v1).toStrictEqual([]);

		// NG: 3 children (too many) — third child triggers the max overflow.
		const { violations: v2 } = await mlRuleTest(rule, '<math><mfrac><mi>a</mi><mi>b</mi><mi>c</mi></mfrac></math>');
		expect(v2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 34,
				message: 'There is more content than it needs. The max number of elements required is two',
				raw: '<mi>',
			},
		]);

		// NG: 1 child (MathML Core §3.3.2 — mfrac requires exactly two children).
		// A `oneOrMore` with `max: 2` would silently allow a single child; this locks down the require with
		// `min: 2`.
		const { violations: v3 } = await mlRuleTest(rule, '<math><mfrac><mi>a</mi></mfrac></math>');
		expect(v3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'Require an element. (Need ":model(MathMLPresentation)")',
				raw: '<mfrac>',
			},
		]);
	});

	test('[permitted-contents-023] mml:math', async () => {
		// OK: MathML presentation elements
		const { violations: v1 } = await mlRuleTest(rule, '<math><mi>x</mi><mo>+</mo><mn>1</mn></math>');
		expect(v1).toStrictEqual([]);

		// NG: <mtr> is parent-restricted to <mtable> (MathML Core §3.5.2)
		// and must not appear directly under <math>.
		const { violations: v2 } = await mlRuleTest(rule, '<math><mtr><mtd><mn>1</mn></mtd></mtr></math>');
		expect(v2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'The "mtr" element is not allowed in the "math" element in this context',
				raw: '<mtr>',
			},
		]);

		// NG: <annotation> is parent-restricted to <semantics> (MathML Core §3.7)
		// and must not appear directly under <math>.
		const { violations: v3 } = await mlRuleTest(rule, '<math><annotation>note</annotation></math>');
		expect(v3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'The "annotation" element is not allowed in the "math" element in this context',
				raw: '<annotation>',
			},
		]);

		// NG: <mprescripts> is parent-restricted to <mmultiscripts> (MathML Core §3.4.3).
		const { violations: v4 } = await mlRuleTest(rule, '<math><mprescripts/></math>');
		expect(v4).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'The "mprescripts" element is not allowed in the "math" element in this context',
				raw: '<mprescripts/>',
			},
		]);

		// OK regression: properly wrapped <annotation> inside <semantics>.
		const { violations: v5 } = await mlRuleTest(
			rule,
			'<math><semantics><mrow><mi>x</mi></mrow><annotation>x</annotation></semantics></math>',
		);
		expect(v5).toStrictEqual([]);

		// OK regression: properly wrapped <mtr> inside <mtable>.
		const { violations: v6 } = await mlRuleTest(
			rule,
			'<math><mtable><mtr><mtd><mn>1</mn></mtd></mtr></mtable></math>',
		);
		expect(v6).toStrictEqual([]);

		// Note: `<math>` directly inside `<head>` (the html-math/math-in-head
		// fixture) is NOT covered here. The HTML5 parser auto-corrects the
		// `<math>` element out of `<head>` into `<body>` before rule
		// evaluation, so a content-model fix at the `<head>` spec data level
		// cannot reach it. It is a parser-level error.
	});

	test('[permitted-contents-024] mml:msubsup arity (exactly 3 children)', async () => {
		// MathML Core §3.4.1 — msubsup requires exactly three children
		// (base, subscript, superscript). Representative spec test for the
		// arity-3 group (covers munderover by analogy).

		// OK: exactly 3 children
		const { violations: v1 } = await mlRuleTest(
			rule,
			'<math><msubsup><mi>x</mi><mn>0</mn><mn>1</mn></msubsup></math>',
		);
		expect(v1).toStrictEqual([]);

		// NG: 2 children (one short)
		const { violations: v2 } = await mlRuleTest(rule, '<math><msubsup><mi>x</mi><mn>0</mn></msubsup></math>');
		expect(v2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'Require an element. (Need ":model(MathMLPresentation)")',
				raw: '<msubsup>',
			},
		]);

		// NG: 4 children (one over)
		const { violations: v3 } = await mlRuleTest(
			rule,
			'<math><msubsup><mi>x</mi><mn>0</mn><mn>1</mn><mn>2</mn></msubsup></math>',
		);
		expect(v3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 46,
				message: 'There is more content than it needs. The max number of elements required is three',
				raw: '<mn>',
			},
		]);
	});

	test('[permitted-contents-025] mml:mover arity (broader selector with annotation)', async () => {
		// MathML Core §3.4.2 — mover requires exactly two children. Distinct
		// from mfrac in that the permitted-content selector also accepts
		// `mml|annotation` and `mml|annotation-xml`. Guards against a future
		// edit that removes either selector by mistake.

		// OK: exactly 2 children
		const { violations: v1 } = await mlRuleTest(rule, '<math><mover><mi>x</mi><mo>~</mo></mover></math>');
		expect(v1).toStrictEqual([]);

		// NG: 1 child
		const { violations: v2 } = await mlRuleTest(rule, '<math><mover><mi>x</mi></mover></math>');
		expect(v2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'Require an element. (Need ":model(MathMLPresentation)")',
				raw: '<mover>',
			},
		]);

		// NG: 3 children
		const { violations: v3 } = await mlRuleTest(rule, '<math><mover><mi>x</mi><mo>~</mo><mi>y</mi></mover></math>');
		expect(v3).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 34,
				message: 'There is more content than it needs. The max number of elements required is two',
				raw: '<mi>',
			},
		]);
	});

	test('[permitted-contents-026] The SVG <image> element and the HTML obsolete <image> element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<svg><g><image width="100" height="100" xlink:href="path/to"/></g></svg>',
		);
		const { violations: violations2 } = await mlRuleTest(
			rule,
			'<div><span><image width="100" height="100" xlink:href="path/to"/></span></div>',
		);
		expect(violations).toStrictEqual([]);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 12,
				message: 'The "image" element is not allowed in the "span" element in this context',
				raw: '<image width="100" height="100" xlink:href="path/to"/>',
			},
		]);
	});

	test('[permitted-contents-027] Custom element', async () => {
		const o = {
			rule: [
				{
					tag: 'x-container',
					contents: [
						{
							require: 'x-item',
							min: 2,
							max: 5,
						},
					],
				},
			],
		};

		const { violations: violations1 } = await mlRuleTest(rule, '<x-container></x-container>', o);
		expect(violations1).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<x-container>',
				message: 'Require an element. (Need "x-item")',
			},
		]);

		const { violations: violations2 } = await mlRuleTest(rule, '<x-container><x-item>0</x-item></x-container>', o);
		expect(violations2).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<x-container>',
				message: 'Require an element. (Need "x-item")',
			},
		]);

		const { violations: violations3 } = await mlRuleTest(
			rule,
			'<x-container><x-item>0</x-item><x-item>1</x-item><x-item>2</x-item></x-container>',
			o,
		);
		expect(violations3).toStrictEqual([]);

		const { violations: violations4 } = await mlRuleTest(
			rule,
			`<x-container>
					<x-item>0</x-item>
					<x-item>1</x-item>
					<x-item>2</x-item>
					<x-item>3</x-item>
					<x-item>4</x-item>
				</x-container>`,
			o,
		);
		expect(violations4).toStrictEqual([]);

		const { violations: violations5 } = await mlRuleTest(
			rule,
			`<x-container>
					<x-item>0</x-item>
					<x-item>1</x-item>
					<x-item>2</x-item>
					<x-item>3</x-item>
					<x-item>4</x-item>
					<x-item>5</x-item>
					<x-item>6</x-item>
				</x-container>`,
			o,
		);
		expect(violations5).toStrictEqual([
			{
				severity: 'error',
				line: 7,
				col: 6,
				message: 'There is more content than it needs. The max number of elements required is 5',
				raw: '<x-item>',
			},
		]);
	});

	test('[permitted-contents-028] special content models', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<script>
						<style></style>
						<div></div>
						<li></li>
						<script></script>
					</script>`,
				)
			).violations,
		).toStrictEqual([]);
		expect(
			(
				await mlRuleTest(
					rule,
					`<style>
						<style></style>
						<div></div>
						<li></li>
						<style></style>
					</style>`,
				)
			).violations,
		).toStrictEqual([]);
		expect(
			(
				await mlRuleTest(
					rule,
					`<noscript>
						<style></style>
						<div></div>
						<li></li>
						<noscript></noscript>
					</noscript>`,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 5,
				col: 7,
				message:
					'The "noscript" element is a transparent model but also disallows the "noscript" element in this context',
				raw: '<noscript>',
			},
		]);
		expect(
			(
				await mlRuleTest(
					rule,
					`<iframe>
						<style></style>
						<div></div>
						<li></li>
						<iframe></iframe>
					</iframe>`,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The element disallows contents',
				raw: '<iframe>',
			},
		]);
	});
});

describe('React', () => {
	const jsxRuleOn = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-029] case-sensitive', async () => {
		expect((await mlRuleTest(rule, '<A><button></button></A>')).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			},
		]);

		expect((await mlRuleTest(rule, '<a><button></button></a>', jsxRuleOn)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			},
		]);

		expect((await mlRuleTest(rule, '<A><button></button></A>', jsxRuleOn)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-030] Components', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<Html><Head /><body><p><Link href="path/to">SPA Link</Link></p></body></Html>',
					jsxRuleOn,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[permitted-contents-031] Expect to contain a text node', async () => {
		expect((await mlRuleTest(rule, '<head><title>{variable}</title></head>')).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<head><title>\n</title></head>')).violations).toStrictEqual([
			expect.objectContaining({
				severity: 'error',
				raw: '<title>',
				message: 'Require an element. (Need "#nonEmptyText")',
			}),
		]);
		expect((await mlRuleTest(rule, '<head><title>\n</title></head>', jsxRuleOn)).violations).toStrictEqual([
			expect.objectContaining({
				severity: 'error',
				raw: '<title>',
				message: 'Require an element. (Need "#nonEmptyText")',
			}),
		]);
		expect((await mlRuleTest(rule, '<head><title>_variable_</title></head>', jsxRuleOn)).violations).toStrictEqual(
			[],
		);
		expect((await mlRuleTest(rule, '<head><title>{variable}</title></head>', jsxRuleOn)).violations).toStrictEqual(
			[],
		);
	});

	test('[permitted-contents-032] Element has only custom components', async () => {
		expect((await mlRuleTest(rule, '<div><Component/></div>', jsxRuleOn)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<ul><Component/></ul>', jsxRuleOn)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<svg><Component/></svg>', jsxRuleOn)).violations).toStrictEqual([]);
	});
});

describe('Pretenders Option', () => {
	const jsxRuleOn = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-033] Element', async () => {
		expect(
			(
				await mlRuleTest(rule, '<ul><MyComponent/></ul>', {
					...jsxRuleOn,
					pretenders: [
						{
							selector: 'MyComponent',
							as: 'li',
						},
					],
				})
			).violations.length,
		).toBe(0);
		expect(
			(
				await mlRuleTest(rule, '<ul><MyComponent/></ul>', {
					...jsxRuleOn,
					pretenders: [
						{
							selector: 'MyComponent',
							as: 'div',
						},
					],
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				message: 'The "div" element is not allowed in the "ul" element in this context',
				raw: '<MyComponent/>',
			},
		]);
		expect(
			(
				await mlRuleTest(rule, '<svg><MyComponent/></svg>', {
					...jsxRuleOn,
					pretenders: [
						{
							selector: 'MyComponent',
							as: {
								element: 'rect',
								namespace: 'svg',
							},
						},
					],
				})
			).violations.length,
		).toBe(0);
		expect(
			(
				await mlRuleTest(rule, '<span><MyComponent><div></div></MyComponent></span>', {
					...jsxRuleOn,
					pretenders: [
						{
							selector: 'MyComponent',
							as: {
								element: 'a',
							},
						},
					],
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 20,
				raw: '<div>',
				message:
					'The "div" element is not allowed in the "span" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-034] Attr', async () => {
		expect(
			(
				await mlRuleTest(rule, '<a href><MyComponent/></a>', {
					...jsxRuleOn,
					pretenders: [
						{
							selector: 'MyComponent',
							as: {
								element: 'div',
								attrs: [
									{
										name: 'tabindex',
									},
								],
							},
						},
					],
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message: 'The "a" element is a transparent model but also disallows the "div" element in this context',
				raw: '<MyComponent/>',
			},
		]);
	});

	test('[permitted-contents-035] The `as` attribute', async () => {
		expect(
			(
				await mlRuleTest(rule, '<ul><MyComponent as="li"/></ul>', {
					...jsxRuleOn,
				})
			).violations.length,
		).toBe(0);
		expect(
			(
				await mlRuleTest(rule, '<ul><MyComponent as="div"/></ul>', {
					...jsxRuleOn,
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				message: 'The "div" element is not allowed in the "ul" element in this context',
				raw: '<MyComponent as="div"/>',
			},
		]);
		expect(
			(
				await mlRuleTest(rule, '<svg><MyComponent as="rect"/></svg>', {
					...jsxRuleOn,
				})
			).violations.length,
		).toBe(0);
		expect(
			(
				await mlRuleTest(rule, '<span><MyComponent as="a"><div></div></MyComponent></span>', {
					...jsxRuleOn,
				})
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 27,
				raw: '<div>',
				message:
					'The "div" element is not allowed in the "span" element through the transparent model in this context',
			},
		]);
	});
});

describe('Vue', () => {
	const vueRuleOn = {
		parser: {
			'.*': '@markuplint/vue-parser',
		},
	};

	test('[permitted-contents-036] Element has only custom components', async () => {
		expect(
			(await mlRuleTest(rule, '<template><div><x-component/></div></template>', vueRuleOn)).violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<template><ul><x-component/></ul></template>', vueRuleOn)).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 15,
				message: 'The "x-component" element is not allowed in the "ul" element in this context',
				raw: '<x-component/>',
			},
		]);
		expect(
			(await mlRuleTest(rule, '<template><svg><x-component/></svg></template>', vueRuleOn)).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 16,
				message: 'The "x-component" element is not allowed in the "svg" element in this context',
				raw: '<x-component/>',
			},
		]);
	});
});

describe('EJS', () => {
	const ejsRuleOn = {
		parser: {
			'.*': '@markuplint/ejs-parser',
		},
	};

	test('[permitted-contents-037] PSBlock', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<!DOCTYPE html>
<html lang="en">
	<head>
		<%- include('path/to') _%>
	</head>
	<body>
		<ul><%- include('path/to') _%></ul>
		<ul><li>item</li></ul>
		<ul><span>item</span></ul>
	</body>
</html>
`,
					ejsRuleOn,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 9,
				col: 7,
				message: 'The "span" element is not allowed in the "ul" element in this context',
				raw: '<span>',
			},
		]);
	});

	test('[permitted-contents-038] PSBlock', async () => {
		expect((await mlRuleTest(rule, '<title><%- "title" _%></title>', ejsRuleOn)).violations).toStrictEqual([]);
	});
});

describe('Conditional Child Nodes', () => {
	const config = {
		rule: {
			options: {
				evaluateConditionalChildNodes: true,
			},
		},
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
	};

	test('[permitted-contents-039] if: details > summary', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<details>
{#if condition}
	<summary>summary</summary>
{/if}
body
</details>
`,
					config,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 1,
				message: 'Require an element. (Need "summary")',
				raw: '<details>',
			},
		]);
	});

	test('[permitted-contents-040] if: a > button', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<a href>
{#if condition}
	<button>Button</button>
{/if}
</a>
`,
					config,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 2,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			},
		]);
	});

	test('[permitted-contents-041] each: ul > li', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<ul>
{#each items as item}
	<span>{item}</span>
{/each}
	<li>default item</li>
</ul>
`,
					config,
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 2,
				message: 'The "span" element is not allowed in the "ul" element in this context',
				raw: '<span>',
			},
		]);
	});
});

describe('Loop blocks', () => {
	test('[permitted-contents-042] Svelte', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<dl>
	{#each items as item}
		<dt>{item.key}</dt>
	{/each}
</dl>
<dl>
	{#each items as item}
		<dt>{item.key}</dt>
		<dd>{item.value}</dd>
	{/each}
</dl>
		`,
					{
						parser: {
							'.*': '@markuplint/svelte-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 1,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
	});

	test('[permitted-contents-043] Vue', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<template>
	<dl v-for="item in items">
		<dt>{item.key}</dt>
	</dl>
	<dl v-for="item in items">
		<dt>{item.key}</dt>
		<dd>{item.value}</dd>
	</dl>
</template>
		`,
					{
						parser: {
							'.*': '@markuplint/vue-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 2,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl v-for="item in items">',
			},
		]);
	});

	test('[permitted-contents-044] Pug', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
dl
	each item in items
		dt= item.key
dl
	each item in items
		dt= item.key
		dd= item.value
		`,
					{
						parser: {
							'.*': '@markuplint/pug-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 1,
				message: 'Require one or more elements. (Need "dd")',
				raw: 'dl',
			},
		]);
	});

	test('[permitted-contents-045] Alpine', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<dl>
	<template x-for="color in items" :key="color.id">
		<dt>{item.key}</dt>
	</template>
</dl>
<dl>
	<template x-for="color in items" :key="color.id">
		<dt>{item.key}</dt>
		<dd>{item.value}</dd>
	</template>
</dl>
		`,
					{
						parser: {
							'.*': '@markuplint/alpine-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 1,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
	});

	test('[permitted-contents-046] JSX', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<>
	<dl>
		{items.map(item => (
			<dt>{item}</dt>
		))}
	</dl>
	<dl>
		{items.map(item => (
			<>
				<dt>{item.key}</dt>
				<dd>{item.value}</dd>
			</>
		))}
	</dl>
	<dl>
		{/* No rendering loop */}
		{items.forEach(item => (
			<>
				<dt>{item.key}</dt>
			</>
		))}
	</dl>
</>
		`,
					{
						parser: {
							'.*': '@markuplint/jsx-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 2,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
	});

	test('[permitted-contents-047] Astro', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`
<>
	<dl>
		{items.map(item => (
			<dt>{item}</dt>
		))}
	</dl>
	<dl>
		{items.map(item => (
			<>
				<dt>{item.key}</dt>
				<dd>{item.value}</dd>
			</>
		))}
	</dl>
	<dl>
		{/* No rendering loop */}
		{items.forEach(item => (
			<>
				<dt>{item.key}</dt>
			</>
		))}
	</dl>
</>
		`,
					{
						parser: {
							'.*': '@markuplint/astro-parser',
						},
					},
				)
			).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 2,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
	});
});

test('[permitted-contents-048] a table accepts more than one tbody', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`
					<table>
						<tbody>
						<tr>
							<td></td>
						</tr>
						</tbody>
						<tbody>
						<tr>
							<td></td>
						</tr>
						</tbody>
					</table>`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-049] a colgroup that has neither span nor col is reported, and one that has either is valid', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<table>
						<colgroup></colgroup><!-- ← error -->
						<colgroup><col /></colgroup><!-- ← no errors -->
						<colgroup span="1"></colgroup><!-- ← no errors -->
						<tbody>
							<tr>
								<td></td>
								<td></td>
								<td></td>
							</tr>
						</tbody>
					</table>`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-050] an hgroup needs a heading, and a paragraph may come before and after it', async () => {
	expect((await mlRuleTest(rule, '<hgroup><p>HEADING</p></hgroup>')).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<hgroup><h1>HEADING</h1></hgroup>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<hgroup><h2>HEADING</h1></hgroup>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<hgroup><p>SUB</p><h1>HEADING</h1><p>SUB</p></hgroup>')).violations.length).toBe(0);
});

test('[permitted-contents-051] more than one heading in an hgroup is reported', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<hgroup>
						<h1></h1>
						<h2></h2>
					</hgroup>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 3,
			col: 7,
			message: 'The "h2" element is not allowed in the "hgroup" element in this context',
			raw: '<h2>',
		},
	]);
});

test('[permitted-contents-052] the content of a template in a dl is not a child of the dl', async () => {
	// The dt and dd are the content of the template, not children of the dl, and a dl that has
	// only script-supporting elements is valid.
	expect(
		(
			await mlRuleTest(
				rule,
				`<dl>
					<template>
						<dt></dt>
						<dd></dd>
					</template>
				</dl>`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-053] a style in a noscript of a head is valid', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<head>
				<title>Title</title>
				<noscript>
					<style>
						.selector {}
					</style>
				</noscript></head>`,
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				`<noscript>
					<style>
						.selector {}
					</style>
				</noscript>`,
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				`<div><noscript>
					<style>
						.selector {}
					</style>
				</noscript></div>`,
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				`<span><noscript>
					<div>
					</div>
				</noscript></span>`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 6,
			message:
				'The "div" element is not allowed in the "span" element through the transparent model in this context',
			raw: '<div>',
		},
	]);
	expect(
		(
			await mlRuleTest(
				rule,
				`mixin meta(title)
	meta(charset="UTF-8")
	meta(name="viewport" content="width=device-width")
	title= title
	noscript
		style`,
				{
					parser: {
						'.*': '@markuplint/pug-parser',
					},
				},
			)
		).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-054] rp in a ruby is valid, empty or not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<ruby>漢<rp>（</rp><rt>かん</rt><rp>）</rp>字<rp>（</rp><rt>じ</rt><rp>）</rp></ruby>',
			)
		).violations,
	).toStrictEqual([]);

	expect(
		(await mlRuleTest(rule, '<ruby>A<rp></rp><rt></rt><rp></rp>B<rp></rp><rt></rt><rp></rp></ruby>')).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-055] the severity of the rule applies with the JSX parser', async () => {
	const sourceCode = '<span><div></div></span>';
	expect(
		(
			await mlRuleTest(rule, sourceCode, {
				rule: {
					severity: 'warning',
				},
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 7,
			message: 'The "div" element is not allowed in the "span" element in this context',
			raw: '<div>',
		},
	]);
});

test('[permitted-contents-056] an option in a datalist is valid', async () => {
	const sourceCode = '<datalist><option></option></datalist>';
	expect((await mlRuleTest(rule, sourceCode)).violations).toStrictEqual([]);
});

test('[permitted-contents-057] the contents option of a custom element reports a child that is not the required one', async () => {
	const sourceCode = `<body>
	<h1>Reproduction</h1>
	<!-- There're typos. The intended element is x-item, not x-itm -->
	<x-container><x-itm></x-itm></x-container>
</body>`;
	expect(
		(
			await mlRuleTest(rule, sourceCode, {
				rule: [
					{
						tag: 'x-container',
						contents: [
							{
								require: 'x-item',
							},
						],
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 4,
			col: 2,
			raw: '<x-container>',
			message: 'Require an element. (Need "x-item")',
		},
	]);
});

test('[permitted-contents-058] a tspan in a text of an svg is valid', async () => {
	const sourceCode = '<svg><text><tspan>Text</tspan></text></svg>';
	expect((await mlRuleTest(rule, sourceCode)).violations).toStrictEqual([]);
});

test('[permitted-contents-059] a component is told from the native element that differs from it only in the case of the tag name, in each parser', async () => {
	const astro = { parser: { '.*': '@markuplint/astro-parser' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const pug = { parser: { '.*': '@markuplint/pug-parser' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };

	expect((await mlRuleTest(rule, '<span><div></div></span>')).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><Div></Div></span>')).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><div></div></span>', astro)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><Div></Div></span>', astro)).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<span><div></div></span>', jsx)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><Div></Div></span>', jsx)).violations.length).toBe(0);
	expect((await mlRuleTest(rule, 'span: div', pug)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, 'span: Div', pug)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><div></div></span>', svelte)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<span><Div></Div></span>', svelte)).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<template><span><div></div></span></template>', vue)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<template><span><Div></Div></span></template>', vue)).violations.length).toBe(0);
});

test('[permitted-contents-060] a feTurbulence in a filter of an svg is valid', async () => {
	const sourceCode = `<svg>
	<defs>
		<filter>
			<feTurbulence />
		</filter>
	</defs>
</svg>`;
	expect((await mlRuleTest(rule, sourceCode)).violations).toStrictEqual([]);
});

test('[permitted-contents-061] a JSX fragment is transparent: its children are checked against the parent of the fragment', async () => {
	const parser = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	} as const;
	expect((await mlRuleTest(rule, '<div><><span></span></></div>', parser)).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<ul><><li></li></></ul>', parser)).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<ul><><div></div></></ul>', parser)).violations.length).toBe(1);
});

test('[permitted-contents-062] a pretender whose element name is written with a capital letter is read as that element', async () => {
	const sourceCode = '<XComponent></XComponent>';
	expect(
		(
			await mlRuleTest(rule, sourceCode, {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
				pretenders: [
					{
						selector: 'XComponent',
						as: 'Head',
					},
				],
			})
		).violations,
	).toStrictEqual([]);
});

test('[permitted-contents-063] an element in the callback of map in an svg is valid with the JSX parser', async () => {
	const sourceCode = `
<svg>
	{list.map(item => (
		<path />
	))}
</svg>
`;
	expect(
		(
			await mlRuleTest(rule, sourceCode, {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);
});

// Timeout: 5s — a Cartesian product of the transparent siblings takes 30s+ for this case; the incremental
// algorithm completes in <100ms.
test('[permitted-contents-064] many transparent siblings do not slow the check down exponentially', async () => {
	const anchors = Array.from({ length: 12 }, (_, i) => `<a><span>link${i}</span><em>text${i}</em></a>`).join('\n');
	const sourceCode = `<div>${anchors}</div>`;

	const { violations } = await mlRuleTest(rule, sourceCode);
	expect(violations).toStrictEqual([]);
}, 5000);

test('[permitted-contents-065] empty title is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><title></title></head><body></body></html>');
	expect(violations).toContainEqual(
		expect.objectContaining({
			severity: 'error',
			raw: '<title>',
			message: 'Require an element. (Need "#nonEmptyText")',
		}),
	);
});

test('[permitted-contents-066] whitespace-only title is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><title>  </title></head><body></body></html>');
	expect(violations).toContainEqual(
		expect.objectContaining({
			severity: 'error',
			raw: '<title>',
			message: 'Require an element. (Need "#nonEmptyText")',
		}),
	);
});

test('[permitted-contents-067] non-empty title is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<html><head><title>Page Title</title></head><body></body></html>');
	const titleViolations = violations.filter(v => v.raw?.includes('title'));
	expect(titleViolations).toStrictEqual([]);
});

test('[permitted-contents-068] empty option without label is valid (HTML LS allows zero phrasing/div)', async () => {
	const { violations } = await mlRuleTest(rule, '<select><option></option></select>');
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-069] option with label can be empty', async () => {
	const { violations } = await mlRuleTest(rule, '<select><option label="x" value="v"></option></select>');
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-070] option with text content is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<select><option>Text</option></select>');
	const optionViolations = violations.filter(v => v.raw?.includes('option'));
	expect(optionViolations).toStrictEqual([]);
});

// An empty dl is valid (zero or more groups)
test('[permitted-contents-071] empty dl is valid', async () => {
	expect((await mlRuleTest(rule, '<dl></dl>')).violations).toStrictEqual([]);
});

test('[permitted-contents-072] dl with dt+dd is still valid', async () => {
	expect((await mlRuleTest(rule, '<dl><dt>term</dt><dd>def</dd></dl>')).violations).toStrictEqual([]);
});

test('[permitted-contents-073] dl with div is still valid', async () => {
	expect((await mlRuleTest(rule, '<dl><div><dt>term</dt><dd>def</dd></div></dl>')).violations).toStrictEqual([]);
});

test('[permitted-contents-074] dl with only dt is still invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>term</dt></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require one or more elements. (Need "dd")',
			raw: '<dl>',
		},
	]);
});

test('[permitted-contents-075] dl with only dd is still invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dd>def</dd></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require one or more elements. (Need "dt")',
			raw: '<dl>',
		},
	]);
});

test('[permitted-contents-076] dl with multiple dt+dd groups is valid', async () => {
	expect((await mlRuleTest(rule, '<dl><dt>a</dt><dd>b</dd><dt>c</dt><dd>d</dd></dl>')).violations).toStrictEqual([]);
});

// HTML LS §4.4.9: div inside dl allows exactly one group (dt+ dd+),
// not repeated groups. Group repetition is expressed at the dl level.
test('[permitted-contents-077] div in dl with multiple dt+dd groups is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><div><dt>a</dt><dd>b</dd><dt>c</dt><dd>d</dd></div></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 30,
			message: 'The "dt" element is not allowed in the "div" element in this context',
			raw: '<dt>',
		},
	]);
});

test('[permitted-contents-078] div in dl with single dt+dd group is valid', async () => {
	expect(
		(await mlRuleTest(rule, '<dl><div><dt>a</dt><dt>b</dt><dd>c</dd><dd>d</dd></div></dl>')).violations,
	).toStrictEqual([]);
});

// A transparent-content-model element (e.g. <a>, <audio>, <ins>) must
// still be evaluated against the parent's own content model at its own
// position — the transparent flattening that lets its children pass through
// must not make the element itself disappear from that check.
test('[permitted-contents-079] a[href] (interactive) directly inside button is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<button><a href="/x"><span>text</span></a></button>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			raw: '<a href="/x">',
			message: 'The "a" element is not allowed in the "button" element in this context',
		},
	]);
});

test('[permitted-contents-080] audio[controls] (interactive) directly inside button is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<button><audio controls></audio></button>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			raw: '<audio controls>',
			message: 'The "audio" element is not allowed in the "button" element in this context',
		},
	]);
});

test('[permitted-contents-081] video directly inside picture is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<picture><video></video><img src="x" alt=""></picture>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'Require an element. (Need "img")',
		},
	]);
});

test('[permitted-contents-082] audio directly inside picture is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<picture><audio></audio><img src="x" alt=""></picture>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'Require an element. (Need "img")',
		},
	]);
});

test('[permitted-contents-083] canvas directly inside picture is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<picture><canvas></canvas><img src="x" alt=""></picture>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'Require an element. (Need "img")',
		},
	]);
});

test('[permitted-contents-084] a wrapping img directly inside picture is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<picture><a><img src="x" alt=""></a></picture>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'Require an element. (Need "img")',
		},
	]);
});

test('[permitted-contents-085] ins directly inside picture is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<picture><ins></ins><img src="x" alt=""></picture>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<picture>',
			message: 'Require an element. (Need "img")',
		},
	]);
});

test('[permitted-contents-086] non-interactive a inside button stays valid', async () => {
	// <a> without href is not interactive content, so it remains permitted
	// phrasing content — the fix must not flag benign transparent usage.
	const { violations } = await mlRuleTest(rule, '<button><a>text</a></button>');
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-087] a[href] wrapping phrasing content inside p stays valid', async () => {
	const { violations } = await mlRuleTest(rule, '<p><a href="#">text</a></p>');
	expect(violations).toStrictEqual([]);
});

describe('the rule of a user tag that applies to a pretender', () => {
	const breadcrumbsConfig = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		pretenders: [
			{ selector: 'Breadcrumbs', as: 'nav' },
			{ selector: 'BreadcrumbsLabel', as: 'span' },
			{ selector: 'BreadcrumbList', as: 'ol' },
			{ selector: 'BreadcrumbItem', as: 'li' },
			{ selector: 'BreadcrumbLink', as: 'a' },
		],
		rule: [
			{
				tag: 'Breadcrumbs',
				contents: [{ optional: 'BreadcrumbsLabel' }, { require: 'BreadcrumbList' }],
			},
			{
				tag: 'BreadcrumbList',
				contents: [{ oneOrMore: 'BreadcrumbItem' }],
			},
			{
				tag: 'BreadcrumbItem',
				contents: [{ require: 'BreadcrumbLink' }],
			},
			{
				tag: 'BreadcrumbLink',
				contents: [{ require: '#text' }],
			},
		],
	};

	test('[permitted-contents-088] origin-mode reports a violation for disallowed child between optional and require', async () => {
		// The sequential content-model matcher consumes `<BreadcrumbsLabel>` for the
		// `optional` slot and then expects `<BreadcrumbList>` next. `<div>` breaks
		// the sequence so the violation is reported as a missing required element
		// on `<Breadcrumbs>` — the same wording produced for the non-pretendered
		// path. The critical regression guard is that *some* violation is
		// reported (the rule is not silently bypassed).
		const source =
			'<Breadcrumbs>' +
			'<BreadcrumbsLabel>Label</BreadcrumbsLabel>' +
			'<div>UNEXPECTED</div>' +
			'<BreadcrumbList>' +
			'<BreadcrumbItem><BreadcrumbLink>Home</BreadcrumbLink></BreadcrumbItem>' +
			'</BreadcrumbList>' +
			'</Breadcrumbs>';
		const { violations } = await mlRuleTest(rule, source, breadcrumbsConfig);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Breadcrumbs>',
				message: 'Require an element. (Need "BreadcrumbList")',
			},
		]);
	});

	test('[permitted-contents-089] user-model satisfied produces no origin-mode violation', async () => {
		const source =
			'<Breadcrumbs>' +
			'<BreadcrumbsLabel>Label</BreadcrumbsLabel>' +
			'<BreadcrumbList>' +
			'<BreadcrumbItem><BreadcrumbLink>Home</BreadcrumbLink></BreadcrumbItem>' +
			'</BreadcrumbList>' +
			'</Breadcrumbs>';
		const { violations } = await mlRuleTest(rule, source, breadcrumbsConfig);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-090] origin-mode reports missing required child when the user model is stricter than the pretended spec', async () => {
		// `<Section>` pretends to `<section>` (flow content, permissive); the
		// pretended pass alone would happily accept `<Nope>/<div>`. The user
		// tag rule is only consulted in origin mode, where it requires a
		// `<BreadcrumbList>` child — which is absent — so origin mode reports
		// the violation. This pins the fact that origin mode can report
		// violations that pretended mode silently allows.
		const source = '<Section><Nope/></Section>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Section', as: 'section' },
				{ selector: 'Nope', as: 'div' },
			],
			rule: [
				{
					tag: 'Section',
					contents: [{ require: 'BreadcrumbList' }],
				},
			],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Section>',
				message: 'Require an element. (Need "BreadcrumbList")',
			},
		]);
	});

	test('[permitted-contents-091] pretended-mode accepts phrasing that the HTML option model now allows', async () => {
		// `<Opt>` pretends to `<option>`; user rule allows `<Span>`. Phrasing is
		// permitted in the HTML option model, so pretended mode stays clean.
		const source = '<Opt>Label<Span>ok</Span></Opt>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Opt', as: 'option' },
				{ selector: 'Span', as: 'span' },
			],
			rule: [{ tag: 'Opt', contents: [{ zeroOrMore: ['#text', 'Span'] }] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-309] pretended-mode rejects interactive content the HTML option model forbids', async () => {
		// User tag rule permits `<Btn>`; pretended `<button>` is still rejected.
		const source = '<Opt>Label<Btn>nope</Btn></Opt>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Opt', as: 'option' },
				{ selector: 'Btn', as: 'button' },
			],
			rule: [{ tag: 'Opt', contents: [{ zeroOrMore: ['#text', 'Btn'] }] }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 11,
				raw: '<Btn>',
				message: 'The "button" element is not allowed in the "option" element in this context',
			},
		]);
	});

	test('[permitted-contents-092] origin-mode handles transparent-model pretender children', async () => {
		// `<MyLink>` pretends to `<a>`, whose content model is transparent.
		// The surrounding `<p>`-pretending `<Para>` declares a user rule that
		// allows an `<a>`. Origin mode must recurse into the transparent
		// child's content model via `resolveContentModel` without losing the
		// mode, and the user model on the ancestor must not be disrupted by
		// the transparent recursion.
		const source = '<Para><MyLink>text</MyLink></Para>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Para', as: 'p' },
				{ selector: 'MyLink', as: 'a' },
			],
			rule: [{ tag: 'Para', contents: [{ oneOrMore: 'MyLink' }] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-093] origin-mode evaluates choice patterns under pretender', async () => {
		// The user rule on `<Switcher>` uses a `choice` pattern so mode
		// propagation through `choice.ts` is exercised. Branch A requires a
		// `<CaseA>`; Branch B requires a `<CaseB>`. Supplying `<CaseB>` must
		// satisfy the second branch. This guarantees the mode argument flows
		// through choice → order → recursiveBranch correctly.
		const source = '<Switcher><CaseB/></Switcher>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'Switcher', as: 'div' },
				{ selector: 'CaseA', as: 'span' },
				{ selector: 'CaseB', as: 'em' },
			],
			rule: [
				{
					tag: 'Switcher',
					contents: [{ choice: [[{ require: 'CaseA' }], [{ require: 'CaseB' }]] }],
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-094] origin-mode does not fire when the user has no rule for rawName', async () => {
		// Pretender is active but the user defined no tag rule keyed on the
		// component name. The walkOn guard in index.ts should therefore NOT
		// enqueue origin mode, so the only pass that runs is pretended mode
		// and there should be no spurious origin-mode noise. Functions as a
		// regression test for the mode enablement guard.
		const source = '<Widget><div>ok</div></Widget>';
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [{ selector: 'Widget', as: 'section' }],
			// No `rule:` entry for Widget — origin mode must stay dormant.
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-095] origin-mode rejects a native child that coincides with the pretender target name', async () => {
		// The full Breadcrumbs family of pretenders AND user tag rules is
		// wired up, matching the production-style config. Inside a
		// `<BreadcrumbList>` (which pretends to `<ol>` and has a user rule
		// requiring `<BreadcrumbItem>`) we drop a raw `<li>`. In the
		// pretended pass `<ol>` happily accepts `<li>`; in the origin pass
		// the user selector `BreadcrumbItem` must NOT match the native
		// `<li>`. This pins that the `<li>`/`BreadcrumbItem` name collision
		// does not leak across modes.
		const source = '<BreadcrumbList><li>native</li></BreadcrumbList>';
		const { violations } = await mlRuleTest(rule, source, breadcrumbsConfig);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<BreadcrumbList>',
				message: 'Require one or more elements. (Need "BreadcrumbItem")',
			},
		]);
	});

	test('[permitted-contents-096] native parent without a user rule passes even when pretendered children are present', async () => {
		// Again the full Breadcrumbs family is configured, but the parent
		// here is a raw `<ul>` for which no user tag rule exists. The
		// `rules.some(r => r.tag === el.rawName)` guard must keep origin
		// mode dormant on `<ul>`, so only the pretended pass runs: `<ul>`
		// accepts the pretendered `<li>` (originally `<BreadcrumbItem>`)
		// and the tree is valid. Pins that mode enablement is per-parent —
		// a pretendered child does not drag origin mode onto its parent.
		const source = '<ul><BreadcrumbItem><BreadcrumbLink>Home</BreadcrumbLink></BreadcrumbItem></ul>';
		const { violations } = await mlRuleTest(rule, source, breadcrumbsConfig);
		expect(violations).toStrictEqual([]);
	});

	const notAllowed = (name: string, col: number) => ({
		severity: 'error',
		line: 1,
		col,
		raw: `<${name}>`,
		message: `The "${name}" element is not allowed in the "Outer" element in this context`,
	});

	test.each([
		['Inner:has(i)', []],
		['Inner:has(b)', [notAllowed('Inner', 8)]],
		['Inner:not(:has(i))', [notAllowed('i', 15)]],
		[':not(:has(i))', [notAllowed('i', 15)]],
	])(
		'[permitted-contents-484] a child that stands for a `template` is asked what it has as it is written: %s',
		async (selector, expected) => {
			const { violations } = await mlRuleTest(rule, '<Outer><Inner><i>x</i></Inner></Outer>', {
				parser: { '.*': '@markuplint/svelte-parser' },
				pretenders: [
					{ selector: 'Outer', as: 'div' },
					{ selector: 'Inner', as: 'template' },
				],
				rule: [{ tag: 'Outer', contents: [{ zeroOrMore: selector }] }],
			});
			expect(violations).toStrictEqual(expected);
		},
	);

	const outer = (as: OriginalNode) => ({
		parser: { '.*': '@markuplint/svelte-parser' },
		pretenders: [{ selector: 'Outer', as }],
	});

	/** The rule of a component that takes `b`, but takes `i` when it meets the condition */
	const takesIWhen = (condition: string) => [
		{
			tag: 'Outer',
			contents: [{ zeroOrMore: 'b' }],
			conditional: [{ condition, contents: [{ zeroOrMore: 'i' }] }],
		},
	];

	test.each<readonly [string, string, OriginalNode, readonly unknown[]]>([
		['<Outer><i>x</i></Outer>', ':has(i)', { element: 'template' }, []],
		['<Outer><i>x</i></Outer>', ':not(:has(i))', { element: 'template' }, [notAllowed('i', 8)]],
		['<Outer><i>x</i></Outer>', 'Outer:has(i)', { element: 'template' }, []],
		['<Outer><i>x</i></Outer>', ':not(div)', { element: 'div' }, []],
		['<Outer title="a"><i>x</i></Outer>', '[title]', { element: 'div' }, []],
		['<Outer title="a"><i>x</i></Outer>', ':not([title])', { element: 'div' }, [notAllowed('i', 18)]],
		// Whether it is written with the attribute is not told, so neither of the two contents is known to be wrong
		['<Outer {...rest}><i>x</i></Outer>', '[title]', { element: 'div' }, []],
		['<Outer {...rest}><i>x</i></Outer>', ':not([title])', { element: 'div' }, []],
		// What a combinator joins to it is about the output, which has a `div` there
		['<main><Outer><i>x</i></Outer></main>', 'main:has(> div) > Outer', { element: 'div' }, []],
		[
			'<main><Outer><i>x</i></Outer></main>',
			'main:not(:has(> div)) > Outer',
			{ element: 'div' },
			[notAllowed('i', 14)],
		],
		// An attribute that it renders by itself
		[
			'<Outer><i>x</i></Outer>',
			'[title]',
			{ element: 'div', attrs: [{ name: 'title', value: 'a' }] },
			[notAllowed('i', 8)],
		],
	])(
		'[permitted-contents-485] a condition of the rule of a component is about the component as it is written: %s: %s: %j',
		async (code, condition, as, expected) => {
			const { violations } = await mlRuleTest(rule, code, { ...outer(as), rule: takesIWhen(condition) });
			expect(violations).toStrictEqual(expected);
		},
	);

	test.each(['<With>', '<With slot="default">'])(
		'[permitted-contents-486] a component that renders no element around its children is judged by all that it renders, in the default slot of another one: %s',
		async tag => {
			const { violations } = await mlRuleTest(rule, `<List>${tag}<li>x</li></With></List>`, {
				parser: { '.*': '@markuplint/svelte-parser' },
				pretenders: [
					{ selector: 'List', as: 'ul' },
					{ selector: 'With', as: { element: '#fragment', contents: [{ element: 'b' }, { slot: true }] } },
				],
			});
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 7,
					raw: tag,
					message: 'The "b" element is not allowed in the "ul" element in this context',
				},
			]);
		},
	);
});

describe('a pretender in a content model that includes #custom', () => {
	const jsxConfig = {
		parser: { '.*': '@markuplint/jsx-parser' },
	};

	test('[permitted-contents-097] p rejects a pretender that stands for section', async () => {
		const { violations } = await mlRuleTest(rule, '<p><Panel/></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'section' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				raw: '<Panel/>',
				message: 'The "section" element is not allowed in the "p" element in this context',
			},
		]);
	});

	test('[permitted-contents-098] span rejects a pretender that stands for section', async () => {
		const { violations } = await mlRuleTest(rule, '<span><Panel/></span>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'section' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<Panel/>',
				message: 'The "section" element is not allowed in the "span" element in this context',
			},
		]);
	});

	test('[permitted-contents-099] button rejects a pretender that stands for section', async () => {
		const { violations } = await mlRuleTest(rule, '<button><Panel/></button>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'section' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<Panel/>',
				message: 'The "section" element is not allowed in the "button" element in this context',
			},
		]);
	});

	test('[permitted-contents-100] p accepts a pretender that stands for span', async () => {
		const { violations } = await mlRuleTest(rule, '<p><Panel/></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'span' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-101] p accepts a pretender that stands for a custom element name', async () => {
		const { violations } = await mlRuleTest(rule, '<p><Panel/></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'my-element' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-102] a transparent a inside p rejects a pretender that stands for section', async () => {
		const { violations } = await mlRuleTest(rule, '<p><a href="#"><Panel/></a></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'Panel', as: 'section' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 16,
				raw: '<Panel/>',
				message:
					'The "section" element is not allowed in the "p" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-103] origin mode still treats the pretender as an authored element', async () => {
		const { violations } = await mlRuleTest(rule, '<Para><Panel/></Para>', {
			...jsxConfig,
			pretenders: [
				{ selector: 'Para', as: 'p' },
				{ selector: 'Panel', as: 'span' },
			],
			rule: [{ tag: 'Para', contents: [{ zeroOrMore: '#phrasing' }] }],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('a pretender whose target is a component name that could not be resolved', () => {
	const jsxConfig = {
		parser: { '.*': '@markuplint/jsx-parser' },
	};

	test.each(['Tabs.Root', 'motion.div', 'Comp', 'ExternalDialog'])(
		'[permitted-contents-104] div accepts a pretender that stands for the component "%s"',
		async target => {
			const { violations } = await mlRuleTest(rule, '<div><MyTabs/></div>', {
				...jsxConfig,
				pretenders: [{ selector: 'MyTabs', as: target }],
			});
			expect(violations).toStrictEqual([]);
		},
	);

	test('[permitted-contents-105] p accepts a pretender that stands for a component, as it accepts the component itself', async () => {
		const { violations } = await mlRuleTest(rule, '<p><MyTabs/></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'MyTabs', as: 'Tabs.Root' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-106] a document that ignores the case of tag names accepts a pretender that stands for a component', async () => {
		const { violations } = await mlRuleTest(rule, '<template><p><MyTabs></MyTabs></p></template>', {
			parser: { '.*': '@markuplint/vue-parser' },
			pretenders: [{ selector: 'MyTabs', as: 'RouterLink' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-107] HTML accepts a pretender that stands for a component', async () => {
		const { violations } = await mlRuleTest(rule, '<p><MyTabs></MyTabs></p>', {
			pretenders: [{ selector: 'MyTabs', as: 'Tabs.Root' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-108] the children given to a pretender that stands for a component are still checked against its slot wrapper', async () => {
		const { violations } = await mlRuleTest(rule, '<MyList><div/></MyList>', {
			...jsxConfig,
			pretenders: [{ selector: 'MyList', as: { element: 'ScrollArea.Root', slots: [{ element: 'ul' }] } }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<div/>',
				message: 'The "div" element is not allowed in the "ul" element in this context',
			},
		]);
	});

	test('[permitted-contents-109] a slot wrapper that stands for a component accepts what it is given', async () => {
		const { violations } = await mlRuleTest(rule, '<MyList><div/></MyList>', {
			...jsxConfig,
			pretenders: [{ selector: 'MyList', as: { element: 'div', slots: [{ element: 'Tooltip' }] } }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-110] a pretender that stands for an HTML element is still checked as that element', async () => {
		const { violations } = await mlRuleTest(rule, '<p><MyTabs/></p>', {
			...jsxConfig,
			pretenders: [{ selector: 'MyTabs', as: 'div' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				raw: '<MyTabs/>',
				message: 'The "div" element is not allowed in the "p" element in this context',
			},
		]);
	});
});

describe('the style element where flow content is expected', () => {
	test('[permitted-contents-111] flow content accepts a style element as the first child of its parent', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<div>
	<!-- comment -->
	<style>
		p {
			color: red;
		}
	</style>
	<p>text</p>
</div>`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-112] flow content rejects a style element that follows an element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<main>
	<p>text</p>
	<style>
		p {
			color: blue;
		}
	</style>
</main>`,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 2,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "main" element in this context',
			},
		]);
	});

	test('[permitted-contents-113] flow content rejects a style element that follows non-whitespace text', async () => {
		const { violations } = await mlRuleTest(rule, '<div>text<style></style></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});

	test('[permitted-contents-114] the first-child condition does not reject other flow content that follows text', async () => {
		const { violations } = await mlRuleTest(rule, '<div>text<p>text</p><span>text</span></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-115] phrasing content still rejects a style element as the first child', async () => {
		const { violations } = await mlRuleTest(rule, '<p><style></style>text</p>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 4,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "p" element in this context',
			},
		]);
	});

	test('[permitted-contents-116] flow content rejects a style element that follows a no-break space, which is not inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<div>\u00A0<style></style></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});

	test('[permitted-contents-117] the transparent model rejects a style element that is not the first child of its parent', async () => {
		const { violations } = await mlRuleTest(rule, '<div><noscript><p></p><style></style></noscript></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 23,
				raw: '<style>',
				message:
					'The "style" element is not allowed in the "div" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-118] a Nunjucks expression before a style element does not count, as its output is known only at run time', async () => {
		const { violations } = await mlRuleTest(rule, '<div>{{ a }}<style></style></div>', {
			parser: { '.*': '@markuplint/nunjucks-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-119] a PHP echo before a style element does not count, as its output is known only at run time', async () => {
		const { violations } = await mlRuleTest(rule, '<div><?php echo $a; ?><style></style></div>', {
			parser: { '.*': '@markuplint/php-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-120] an element inside a conditional block before a style element precedes it, as the content of the block is taken as present', async () => {
		const { violations } = await mlRuleTest(rule, '<div>{% if a %}<p></p>{% endif %}<style></style></div>', {
			parser: { '.*': '@markuplint/nunjucks-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 34,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});

	test('[permitted-contents-121] an EJS output tag before a style element does not count, as its output is known only at run time', async () => {
		const { violations } = await mlRuleTest(rule, '<div><%= a %><style></style></div>', {
			parser: { '.*': '@markuplint/ejs-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-122] CRLF before a style element is inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<div>\r\n<style></style>\r\n<p>text</p>\r\n</div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-123] body accepts a style element as its first child', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>t</title></head><body>\n<style></style>\n<h1>text</h1></body></html>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-124] body rejects a style element that follows an element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><head><title>t</title></head><body><h1>text</h1><style></style></body></html>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 55,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "body" element in this context',
			},
		]);
	});

	test('[permitted-contents-125] the transparent model accepts a style element that is the first child of the transparent element, whose content model is derived from its parent', async () => {
		const { violations } = await mlRuleTest(rule, '<div><p></p><noscript><style></style></noscript></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-126] :first-child written in a custom content model keeps the Selectors definition', async () => {
		const { violations } = await mlRuleTest(rule, '<x-box>text<span></span></x-box>', {
			rule: [
				{
					tag: 'x-box',
					contents: [{ zeroOrMore: '#text' }, { optional: 'span:first-child' }],
				},
			],
		});
		expect(violations).toStrictEqual([]);
		const { violations: afterElement } = await mlRuleTest(rule, '<x-box><b></b><span></span></x-box>', {
			rule: [
				{
					tag: 'x-box',
					contents: [{ zeroOrMore: 'b' }, { optional: 'span:first-child' }],
				},
			],
		});
		expect(afterElement).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 15,
				raw: '<span>',
				message: 'The "span" element is not allowed in the "x-box" element in this context',
			},
		]);
	});

	test('[permitted-contents-127] a hexadecimal character reference to a space before a style element is inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<div>&#x20;<style></style></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-128] a named character reference to a tab before a style element is inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<div>&Tab;<style></style></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-129] a decimal character reference to a line feed without a semicolon before a style element is inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<div>&#10<style></style></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-130] the transparent model rejects a style element after non-whitespace text in the transparent element', async () => {
		const { violations } = await mlRuleTest(rule, '<div><noscript>\u00A0<style></style></noscript></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<style>',
				message:
					'The "style" element is not allowed in the "div" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-131] an empty transparent element before a style element precedes it', async () => {
		const { violations } = await mlRuleTest(rule, '<div><noscript></noscript><style></style></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 27,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});

	test('[permitted-contents-132] only the first of two style elements is accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<div><style></style><style></style></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 21,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});

	test('[permitted-contents-133] a style element after the summary of a details element is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<details><summary>s</summary><style></style></details>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 30,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "details" element in this context',
			},
		]);
	});

	test('[permitted-contents-134] a style element inside a conditional block after an element is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<div><p></p>{% if a %}<style></style>{% endif %}</div>', {
			parser: { '.*': '@markuplint/nunjucks-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 23,
				raw: '<style>',
				message: 'The "style" element is not allowed in the "div" element in this context',
			},
		]);
	});
});

describe('the address element', () => {
	test('[permitted-contents-135] address rejects a footer descendant', async () => {
		const { violations } = await mlRuleTest(rule, '<address><footer>text</footer></address>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				raw: '<footer>',
				message: 'The "footer" element is not allowed in the "address" element in this context',
			},
		]);
	});
});

describe('nested transparent elements', () => {
	test('[permitted-contents-136] the content of a transparent element inside another is checked against the outer parent', async () => {
		const { violations } = await mlRuleTest(rule, '<span><ins><ins><div></div></ins></ins></span>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<div>',
				message:
					'The "div" element is not allowed in the "span" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-137] a style element after an element inside nested transparent elements is rejected', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><ins><noscript><p></p><style></style></noscript></ins></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 28,
				raw: '<style>',
				message:
					'The "style" element is not allowed in the "div" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-138] phrasing content inside nested transparent elements is accepted in phrasing content', async () => {
		const { violations } = await mlRuleTest(rule, '<span><ins><ins><b>text</b></ins></ins></span>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-139] flow content inside a transparent element inside a link inside phrasing content is reported once', async () => {
		const { violations } = await mlRuleTest(rule, '<span><a href="#"><ins><div></div></ins></a></span>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 24,
				raw: '<div>',
				message:
					'The "div" element is not allowed in the "span" element through the transparent model in this context',
			},
		]);
	});

	test('[permitted-contents-140] a link rejects interactive content inside a transparent element inside it', async () => {
		const { violations } = await mlRuleTest(rule, '<p><a href="#"><ins><button></button></ins></a></p>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 21,
				raw: '<button>',
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
			},
		]);
	});
});

describe('inter-element whitespace', () => {
	test('[permitted-contents-141] a character reference to ASCII whitespace is inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<ul>&#x20;<li></li>&#10;</ul>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-142] a no-break space is text, not inter-element whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<ul>\u00A0<li></li></ul>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 5,
				message: 'The text node is not allowed in the "ul" element in this context',
				raw: '\u00A0',
			},
		]);
	});

	test('[permitted-contents-143] a no-break space is text that the title element accepts', async () => {
		const { violations } = await mlRuleTest(rule, '<html><head><title>\u00A0</title></head><body></body></html>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-144] an svg discard element needs no child', async () => {
		const { violations } = await mlRuleTest(rule, '<svg><discard begin="2s" href="#a"></discard></svg>');
		expect(violations).toStrictEqual([]);
	});
});

/**
 * @see https://html.spec.whatwg.org/multipage/dom.html#content-models
 * > Inter-element whitespace, comment nodes, and processing instruction nodes must be ignored when establishing whether an element's contents match the element's content model or not
 */
describe('comment nodes are ignored', () => {
	const HEAD = '<head><title>t</title></head>';
	const conditional = { rule: { options: { evaluateConditionalChildNodes: true } } };

	test('[permitted-contents-145] a comment before the head element', async () => {
		const { violations } = await mlRuleTest(rule, `<html><!-- c -->${HEAD}<body></body></html>`);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-146] a comment between the head and the body elements', async () => {
		const { violations } = await mlRuleTest(rule, `<html>${HEAD}<!-- c --><body></body></html>`);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-147] a comment after the body element', async () => {
		const { violations } = await mlRuleTest(rule, `<html>${HEAD}<body></body><!-- c --></html>`);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-148] a comment before the summary element', async () => {
		const { violations } = await mlRuleTest(rule, '<details><!-- c --><summary>s</summary>x</details>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-149] a comment before the figcaption element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<figure><!-- c --><img src="a" alt=""><figcaption>c</figcaption></figure>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-150] comments with evaluateConditionalChildNodes', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<html><!-- c -->${HEAD}<!-- c --><body></body><!-- c --></html>`,
			conditional,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-151] a comment does not take the place of a required element', async () => {
		const { violations } = await mlRuleTest(rule, '<hgroup><!-- c --></hgroup>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<hgroup>',
				message: 'Require an element. (Need "h1, h2, h3, h4, h5, h6")',
			},
		]);
	});

	test('[permitted-contents-152] a comment after the figcaption element inside a transparent element', async () => {
		const { violations } = await mlRuleTest(rule, '<figure><a><figcaption></figcaption><!-- c --></a></figure>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-153] a comment inside a transparent element with evaluateConditionalChildNodes', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<figure><a><figcaption></figcaption><!-- c --></a></figure>',
			conditional,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-154] a comment before the content of a transparent element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<figure><ins><!-- c --><img src="a" alt=""></ins><figcaption>c</figcaption></figure>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-155] the message of a violation is translated into Japanese', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<html>${HEAD}<body></body><body></body></html>`,
			{ rule: true, parser: { '.*': '@markuplint/svelte-parser' } },
			false,
			'ja',
		);
		expect(violations.map(v => v.message)).toStrictEqual([
			'必要以上のコンテンツがあります。必要な要素数の最大は1です',
		]);
	});
});

// A framework judges a `<style>` by what it outputs: Vue removes it from a template, Svelte outputs a nested
// one as is, and React moves one that has `href` and `precedence` to the `<head>`.
describe('the style element and the frameworks that do not output it where it is written', () => {
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const react = { ...jsx, specs: { '.*': '@markuplint/react-spec' } };
	const react18 = { ...jsx, specs: { '.*': '@markuplint/react-spec/react-18' } };

	const notAllowed = (name: string, parent: string, line: number, col: number, raw: string) => ({
		severity: 'error',
		line,
		col,
		message: `The "${name}" element is not allowed in the "${parent}" element in this context`,
		raw,
	});

	test('[permitted-contents-156] Vue removes a style element of the template, so where it is written is not checked', async () => {
		const { violations } = await mlRuleTest(rule, '<template><div><p></p><style></style></div></template>', vue);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-157] Vue: a style element in a list is not checked, and the other elements still are', async () => {
		expect(
			(await mlRuleTest(rule, '<template><ul><style></style><li></li></ul></template>', vue)).violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<template><ul><style></style><div></div></ul></template>', vue)).violations,
		).toStrictEqual([notAllowed('div', 'ul', 1, 30, '<div>')]);
	});

	test('[permitted-contents-158] Vue removes a script element of the template as well', async () => {
		const { violations } = await mlRuleTest(rule, '<template><p>text<script></script></p></template>', vue);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-159] Svelte outputs a nested style element as is, so it is checked like any element', async () => {
		const { violations } = await mlRuleTest(rule, '<div><p></p><style></style></div>', svelte);
		expect(violations).toStrictEqual([notAllowed('style', 'div', 1, 13, '<style>')]);
	});

	test('[permitted-contents-160] Svelte: a nested style element that comes first is accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<div><style></style><p></p></div>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-161] Svelte: the top-level style element is the CSS of the component, so it is not checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><p></p></div>\n<style lang="scss">// c\n$c: red;</style>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-162] React moves a style element that has href and precedence, so where it is written is not checked', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><p></p><style href="a" precedence="b"></style></div>',
			react,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-163] React does not move a style element without href and precedence', async () => {
		expect((await mlRuleTest(rule, '<div><p></p><style></style></div>', react)).violations).toStrictEqual([
			notAllowed('style', 'div', 1, 13, '<style>'),
		]);
		expect((await mlRuleTest(rule, '<div><p></p><style href="a"></style></div>', react)).violations).toStrictEqual([
			notAllowed('style', 'div', 1, 13, '<style href="a">'),
		]);
	});

	test('[permitted-contents-164] the parser alone does not decide it: without the spec of React the element is checked', async () => {
		const { violations } = await mlRuleTest(rule, '<div><p></p><style href="a" precedence="b"></style></div>', jsx);
		expect(violations).toStrictEqual([notAllowed('style', 'div', 1, 13, '<style href="a" precedence="b">')]);
	});

	test('[permitted-contents-165] React moves a title element', async () => {
		expect((await mlRuleTest(rule, '<div><p></p><title>t</title></div>', react)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<div><p></p><title>t</title></div>', jsx)).violations).toStrictEqual([
			notAllowed('title', 'div', 1, 13, '<title>'),
		]);
	});

	test('[permitted-contents-166] React moves a meta element, except one that has itemProp', async () => {
		expect((await mlRuleTest(rule, '<ul><meta name="a" content="b" /></ul>', react)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<ul><meta itemProp="a" content="b" /></ul>', react)).violations).toStrictEqual([
			notAllowed('meta', 'ul', 1, 5, '<meta itemProp="a" content="b" />'),
		]);
	});

	test('[permitted-contents-167] React moves a link element, except one that it does not manage', async () => {
		expect((await mlRuleTest(rule, '<ul><link rel="icon" href="x" /></ul>', react)).violations).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href="x" precedence="d" /></ul>', react)).violations,
		).toStrictEqual([]);
		// A stylesheet without `precedence` is not moved
		expect((await mlRuleTest(rule, '<ul><link rel="stylesheet" href="x" /></ul>', react)).violations).toStrictEqual(
			[notAllowed('link', 'ul', 1, 5, '<link rel="stylesheet" href="x" />')],
		);
		// `onLoad`, `onError`, `itemProp` and (of a stylesheet) `disabled` mean that the component manages it
		expect(
			(await mlRuleTest(rule, '<ul><link rel="icon" href="x" onLoad={f} /></ul>', react)).violations,
		).toStrictEqual([notAllowed('link', 'ul', 1, 5, '<link rel="icon" href="x" onLoad={f} />')]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="icon" href="x" onError={f} /></ul>', react)).violations,
		).toStrictEqual([notAllowed('link', 'ul', 1, 5, '<link rel="icon" href="x" onError={f} />')]);
		expect(
			(await mlRuleTest(rule, '<ul><link itemProp="author" href="x" /></ul>', react)).violations,
		).toStrictEqual([notAllowed('link', 'ul', 1, 5, '<link itemProp="author" href="x" />')]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href="x" precedence="d" disabled /></ul>', react))
				.violations,
		).toStrictEqual([notAllowed('link', 'ul', 1, 5, '<link rel="stylesheet" href="x" precedence="d" disabled />')]);
	});

	test('[permitted-contents-168] the element that React moves is counted in the head, where it is placed', async () => {
		expect(
			(await mlRuleTest(rule, '<html><head><title>t</title></head><body></body></html>', react)).violations,
		).toStrictEqual([]);
		// `head` requires a title: without one it is still reported
		expect(
			(await mlRuleTest(rule, '<html><head><meta charSet="utf-8" /></head><body></body></html>', react))
				.violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'Require an element. (Need "title")',
				raw: '<head>',
			},
		]);
	});

	test('[permitted-contents-169] the spec for a React that outputs elements where they are written checks them', async () => {
		expect((await mlRuleTest(rule, '<div><p></p><title>t</title></div>', react18)).violations).toStrictEqual([
			notAllowed('title', 'div', 1, 13, '<title>'),
		]);
		expect(
			(await mlRuleTest(rule, '<div><p></p><style href="a" precedence="b"></style></div>', react18)).violations,
		).toStrictEqual([notAllowed('style', 'div', 1, 13, '<style href="a" precedence="b">')]);
	});

	// `isHostHoistableType` of `react-dom-bindings`: "Global opt out of hoisting for anything in SVG
	// Namespace or anything with an itemProp", and a `<link>` or a `<style>` needs a non-empty `href`
	test('[permitted-contents-170] React does not move an element that has itemProp, a title and a style as well', async () => {
		expect((await mlRuleTest(rule, '<div><title itemProp="x">t</title></div>', react)).violations).toStrictEqual([
			notAllowed('title', 'div', 1, 6, '<title itemProp="x">'),
		]);
		expect(
			(await mlRuleTest(rule, '<div><p></p><style href="a" precedence="b" itemProp="x"></style></div>', react))
				.violations,
		).toStrictEqual([notAllowed('style', 'div', 1, 13, '<style href="a" precedence="b" itemProp="x">')]);
	});

	test('[permitted-contents-171] React does not move a link element that has no href or an empty one', async () => {
		expect((await mlRuleTest(rule, '<ul><link rel="icon" /></ul>', react)).violations).toStrictEqual([
			notAllowed('link', 'ul', 1, 5, '<link rel="icon" />'),
		]);
		expect((await mlRuleTest(rule, '<ul><link rel="icon" href="" /></ul>', react)).violations).toStrictEqual([
			notAllowed('link', 'ul', 1, 5, '<link rel="icon" href="" />'),
		]);
		expect((await mlRuleTest(rule, '<ul><link href="x" /></ul>', react)).violations).toStrictEqual([
			notAllowed('link', 'ul', 1, 5, '<link href="x" />'),
		]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href="" precedence="d" /></ul>', react)).violations,
		).toStrictEqual([notAllowed('link', 'ul', 1, 5, '<link rel="stylesheet" href="" precedence="d" />')]);
	});

	test('[permitted-contents-172] React does not move a stylesheet that has onLoad or onError either', async () => {
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href="x" precedence="d" onLoad={f} /></ul>', react))
				.violations,
		).toStrictEqual([
			notAllowed('link', 'ul', 1, 5, '<link rel="stylesheet" href="x" precedence="d" onLoad={f} />'),
		]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href="x" precedence="d" onError={f} /></ul>', react))
				.violations,
		).toStrictEqual([
			notAllowed('link', 'ul', 1, 5, '<link rel="stylesheet" href="x" precedence="d" onError={f} />'),
		]);
	});

	test('[permitted-contents-173] React moves an element whose attributes are expressions', async () => {
		// An expression is a value that is not known, which the selector takes as present
		expect((await mlRuleTest(rule, '<ul><link rel={r} href={u} /></ul>', react)).violations).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<ul><link rel="stylesheet" href={u} precedence={p} /></ul>', react)).violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<div><p></p><style href={u} precedence={p}></style></div>', react)).violations,
		).toStrictEqual([]);
	});

	test('[permitted-contents-174] React does not move a style element that has an empty href', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><p></p><style href="" precedence="b"></style></div>',
			react,
		);
		expect(violations).toStrictEqual([notAllowed('style', 'div', 1, 13, '<style href="" precedence="b">')]);
	});

	test('[permitted-contents-175] an SVG title element is not what React moves', async () => {
		// `switch` of SVG does not accept a title, and React moves only an element of the HTML namespace
		const { violations } = await mlRuleTest(rule, '<svg><switch><title>a</title></switch></svg>', react);
		expect(violations).toStrictEqual([notAllowed('title', 'switch', 1, 14, '<title>')]);
	});

	test('[permitted-contents-176] a fragment component in the head contributes its children to the head, where they are counted', async () => {
		const wrap = {
			selector: 'Wrap',
			as: { element: '#fragment', slots: true, contents: [{ slot: true }] },
		} as const;
		const config = { ...react, pretenders: [wrap] };
		expect(
			(await mlRuleTest(rule, '<html><head><Wrap><title>t</title></Wrap></head><body></body></html>', config))
				.violations,
		).toStrictEqual([]);
		// Elsewhere what the fragment contributes is moved as if it were written in the parent
		expect(
			(await mlRuleTest(rule, '<div><p></p><Wrap><title>t</title></Wrap></div>', config)).violations,
		).toStrictEqual([]);
	});
});

describe('the canvas element and the interactive content it allows', () => {
	const message = (name: string) =>
		`The "canvas" element is a transparent model but also disallows the "${name}" element in this context`;

	test('[permitted-contents-177] a link, a button and a checkbox are accepted as the fallback content', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>t</title></head>
<body>
<canvas width="100" height="50">
  <a href="/fallback">fallback link</a>
  <button type="button">fallback button</button>
  <input type="checkbox">
</canvas>
</body>
</html>`,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-178] an input that is a checkbox, a radio button or a button is accepted', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><input type="checkbox"><input type="radio"><input type="submit"><input type="reset"><input type="button"><input type="image" alt="x"></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-179] the type of an input is compared as ASCII case-insensitive', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><input type="CHECKBOX"><input type="Radio"></canvas>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-180] an image with a usemap attribute is accepted', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><img src="x" alt="" usemap="#m"></canvas>');
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-181] a select whose display size is greater than 1 is accepted', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><select multiple></select><select size="2"></select><select size=" 3"></select><select size="02"></select></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-182] an allowed interactive element inside an element in the canvas is accepted', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><div><a href="#">link</a><button>b</button><select multiple></select></div></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-183] a text input is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><input type="text"></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<input type="text">',
				message: message('input'),
			},
		]);
	});

	test('[permitted-contents-184] an input without a type is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><input></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<input>',
				message: message('input'),
			},
		]);
	});

	test('[permitted-contents-185] a label is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><label>x</label></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<label>',
				message: message('label'),
			},
		]);
	});

	test('[permitted-contents-186] a textarea is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><textarea></textarea></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<textarea>',
				message: message('textarea'),
			},
		]);
	});

	test('[permitted-contents-187] a select whose display size is 1 is rejected', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><select></select></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				raw: '<select>',
				message: message('select'),
			},
		]);
	});

	test('[permitted-contents-188] a select whose size is 1, or one that cannot be parsed as larger, is rejected', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><select size="1"></select><select size="0"></select><select size="01"></select><select size="abc"></select></canvas>',
		);
		expect(violations.map(v => v.raw)).toStrictEqual([
			'<select size="1">',
			'<select size="0">',
			'<select size="01">',
			'<select size="abc">',
		]);
	});

	test('[permitted-contents-189] an interactive element that is not allowed is rejected inside an element in the canvas', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><div><input type="text"></div></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				raw: '<input type="text">',
				message: message('input'),
			},
		]);
	});

	test('[permitted-contents-190] every allowed interactive element is accepted inside an element in the canvas', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><div><a href="#">l</a><button>b</button><input type="checkbox"><input type="radio"><input type="submit"><input type="reset"><input type="button"><input type="image" alt="x"><img src="x" alt="" usemap="#m"><select multiple></select><select size="2"></select></div></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-191] what is not interactive content is accepted', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><input type="hidden"><a name="x">l</a><img src="x" alt=""><span>text</span></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-192] a select with the multiple attribute is accepted whatever its size is', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><select multiple size="1"></select><select multiple size="0"></select></canvas>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-193] interactive content that the list of exceptions does not name is rejected', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas><details><summary>s</summary></details><audio controls></audio><video controls></video><iframe></iframe><embed src="x"></canvas>',
		);
		expect(violations.map(v => v.raw)).toStrictEqual([
			'<details>',
			'<audio controls>',
			'<video controls>',
			'<iframe>',
			'<embed src="x">',
		]);
	});

	test('[permitted-contents-194] an allowed element does not allow the interactive content it contains', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><a href="#"><input type="text"></a></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 21,
				raw: '<input type="text">',
				message: message('input'),
			},
			{
				severity: 'error',
				line: 1,
				col: 21,
				raw: '<input type="text">',
				message:
					'The "a" element is a transparent model but also disallows the "input" element in this context',
			},
		]);
	});
});

test('[permitted-contents-195] script in thead and script/template around tr in tbody are valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><thead><script></script></thead><tbody><script></script><tr><td>c</td></tr><template></template></tbody></table>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-196] template in thead and script-supporting elements in tfoot are valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><thead><template></template></thead><tbody><tr><td>c</td></tr></tbody><tfoot><template></template><tr><td>c</td></tr><script></script></tfoot></table>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-197] template in colgroup without span is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><colgroup><template></template></colgroup><tr><td>c</td></tr></table>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-198] template between col elements is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><colgroup><col><template></template><col></colgroup><tr><td>c</td></tr></table>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-199] template in colgroup with span is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<table><colgroup span="2"><template></template></colgroup><tr><td>c</td></tr></table>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The element disallows contents',
			raw: '<colgroup span="2">',
		},
	]);
});

test('[permitted-contents-200] dl containing only script is valid', async () => {
	expect((await mlRuleTest(rule, '<dl><script></script></dl>')).violations).toStrictEqual([]);
});

test('[permitted-contents-201] dl containing only template is valid', async () => {
	expect((await mlRuleTest(rule, '<dl><template></template></dl>')).violations).toStrictEqual([]);
});

test('[permitted-contents-202] script before, between and after the dt and dd of dl is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dl><script></script><dt>a</dt><script></script><dt>b</dt><script></script><dd>c</dd><script></script><dd>d</dd><script></script></dl>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-203] script-supporting element between groups of dl is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dl><dt>a</dt><dd>b</dd><template></template><dt>c</dt><dd>d</dd></dl>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-204] script-supporting elements around and between div elements of dl are valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dl><script></script><div><dt>a</dt><dd>b</dd></div><script></script><div><dt>c</dt><dd>d</dd></div><template></template></dl>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-205] script-supporting elements between dt and dd inside div of dl are valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dl><div><script></script><dt>a</dt><script></script><dt>b</dt><script></script><dd>c</dd><template></template><dd>d</dd><script></script></div></dl>',
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-206] dl with dt and script but no dd is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>a</dt><script></script></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require one or more elements. (Need "dd")',
			raw: '<dl>',
		},
	]);
});

test('[permitted-contents-207] dl with script and dd but no dt is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><script></script><dd>a</dd></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require one or more elements. (Need "dt")',
			raw: '<dl>',
		},
	]);
});

// A dt can match either the required `dt` or the optional `dt` / script-supporting alternation of the
// group, so a long run is the input where a regression in matching would show up as a timeout.
test('[permitted-contents-208] dl with 400 dt, dd and script elements in a row is valid', async () => {
	const dts = '<dt>t</dt><script></script>'.repeat(100);
	const dds = '<dd>d</dd><script></script>'.repeat(100);
	const { violations } = await mlRuleTest(rule, `<dl>${dts}${dds}${dts}${dds}</dl>`);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-209] dl with 300 dt and script elements and no dd is invalid', async () => {
	const { violations } = await mlRuleTest(rule, `<dl>${'<dt>t</dt><script></script>'.repeat(300)}</dl>`);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require one or more elements. (Need "dd")',
			raw: '<dl>',
		},
	]);
});

test('[permitted-contents-210] a p after the groups of dl is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><dt>a</dt><dd>b</dd><script></script><p></p></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'The "p" element is not allowed in the "dl" element in this context',
			raw: '<p>',
		},
	]);
});

test('[permitted-contents-211] div before dt and dd in dl is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><div><dt>a</dt><dd>b</dd></div><dt>c</dt><dd>d</dd></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message: 'The "dt" element is not allowed in the "dl" element in this context',
			raw: '<dt>',
		},
	]);
});

// The HTML parser moves a script out of a colgroup, so the tree is made by the JSX parser.
test('[permitted-contents-212] script in colgroup is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<table><colgroup><script></script></colgroup></table>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: 'The "script" element is not allowed in the "colgroup" element in this context',
			raw: '<script>',
		},
	]);
});

test('[permitted-contents-213] div of dl with two groups and a script between them is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dl><div><dt>a</dt><dd>b</dd><script></script><dt>c</dt><dd>d</dd></div></dl>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'The "dt" element is not allowed in the "div" element in this context',
			raw: '<dt>',
		},
	]);
});

test('[permitted-contents-214] div of dl with only a script is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<dl><div><script></script></div></dl>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 5,
			message: 'Require one or more elements. (Need "dt")',
			raw: '<div>',
		},
	]);
});

// The HTML parser moves anything but tr out of a table section, so the tree is made by the JSX parser.
test('[permitted-contents-215] style in thead is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<table><thead><style></style></thead></table>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "style" element is not allowed in the "thead" element in this context',
			raw: '<style>',
		},
	]);
});

test('[permitted-contents-216] style in tbody is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<table><tbody><style></style></tbody></table>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "style" element is not allowed in the "tbody" element in this context',
			raw: '<style>',
		},
	]);
});

test('[permitted-contents-217] style in tfoot is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<table><tfoot><style></style></tfoot></table>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "style" element is not allowed in the "tfoot" element in this context',
			raw: '<style>',
		},
	]);
});

test('[permitted-contents-218] the name of the element is shown as written (`time` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<time><div></div></time>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'このコンテキストでは、要素「time」に要素「div」を含めることはできません',
			raw: '<div>',
		},
	]);
});

describe('an image with a controls attribute is interactive content', () => {
	test('[permitted-contents-219] an image with a controls attribute is interactive content, so a button rejects it', async () => {
		// https://html.spec.whatwg.org/multipage/embedded-content.html#the-img-element
		const { violations } = await mlRuleTest(rule, '<button><img src="x" alt="photo" controls></button>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message: 'The "img" element is not allowed in the "button" element in this context',
				raw: '<img src="x" alt="photo" controls>',
			},
		]);
	});

	test('[permitted-contents-220] an image with a controls attribute is interactive content, so a link rejects it', async () => {
		const { violations } = await mlRuleTest(rule, '<a href="/x"><img src="x" alt="photo" controls></a>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				message: 'The "a" element is a transparent model but also disallows the "img" element in this context',
				raw: '<img src="x" alt="photo" controls>',
			},
		]);
	});

	test('[permitted-contents-221] an image with a controls attribute is not one of the interactive elements that the canvas allows', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><div><img src="x" alt="photo" controls></div></canvas>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				message:
					'The "canvas" element is a transparent model but also disallows the "img" element in this context',
				raw: '<img src="x" alt="photo" controls>',
			},
		]);
	});

	test('[permitted-contents-222] an image without a controls attribute is accepted inside a button and a link', async () => {
		expect((await mlRuleTest(rule, '<button><img src="x" alt=""></button>')).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<a href="/x"><img src="x" alt=""></a>')).violations).toStrictEqual([]);
	});
});

/**
 * A component that no pretender resolved renders something that is not known: it may render the
 * required children, and it may stand for the children that an element has, so only what holds whatever
 * it renders is reported.
 */
describe('A component that no pretender resolved', () => {
	const jsx = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[permitted-contents-223] the only child of head may render the title', async () => {
		const { violations } = await mlRuleTest(rule, '<html lang="en"><head><Meta /></head><body></body></html>', jsx);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-224] ignoreHasMutableChildren: false reports the missing title', async () => {
		const { violations } = await mlRuleTest(rule, '<html lang="en"><head><Meta /></head><body></body></html>', {
			...jsx,
			rule: { options: { ignoreHasMutableChildren: false } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<head>',
				message: 'Require an element. (Need "title")',
			},
		]);
	});

	test('[permitted-contents-225] a dynamic attribute of a child does not render the title', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html lang="en"><head><meta name={name} /></head><body></body></html>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<head>',
				message: 'Require an element. (Need "title")',
			},
		]);
	});

	test('[permitted-contents-226] an expression in a descendant is not a child of the element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html lang="en"><head><noscript>{css}</noscript></head><body></body></html>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<head>',
				message: 'Require an element. (Need "title")',
			},
		]);
	});

	test('[permitted-contents-227] a component in a descendant is not a child of the element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html lang="en"><head><noscript><Css /></noscript></head><body></body></html>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<head>',
				message: 'Require an element. (Need "title")',
			},
		]);
	});

	test('[permitted-contents-228] a component that a pretender resolved is the element that it renders', async () => {
		const { violations } = await mlRuleTest(rule, '<html lang="en"><head><Meta /></head><body></body></html>', {
			...jsx,
			pretenders: [{ selector: 'Meta', as: 'meta' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 17,
				raw: '<head>',
				message: 'Require an element. (Need "title")',
			},
		]);
	});

	test('[permitted-contents-229] a pretender whose target is a component renders something that is not known', async () => {
		const { violations } = await mlRuleTest(rule, '<html lang="en"><head><Meta /></head><body></body></html>', {
			...jsx,
			pretenders: [{ selector: 'Meta', as: 'Foo.Bar' }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-230] a component is not reported as an element that the content model does not take', async () => {
		expect((await mlRuleTest(rule, '<ul><Item /></ul>', jsx)).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<svg><Icon /></svg>', jsx)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-231] an element that no entry of the content model takes is reported beside a component', async () => {
		const { violations } = await mlRuleTest(rule, '<ul><Item /><div></div></ul>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 13,
				raw: '<div>',
				message: 'The "div" element is not allowed in the "ul" element in this context',
			},
		]);
	});

	test('[permitted-contents-232] more elements than the content model takes are reported beside a component', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<math><mfrac><Num /><mi>a</mi><mi>b</mi><mi>c</mi></mfrac></math>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 41,
				raw: '<mi>',
				message: 'There is more content than it needs. The max number of elements required is two',
			},
		]);
	});

	test('[permitted-contents-233] a second title is reported beside a component: no component renders it away', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html lang="en"><head><Meta /><title>a</title><title>b</title></head><body></body></html>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 47,
				raw: '<title>',
				message: 'The "title" element is not allowed in the "head" element in this context',
			},
		]);
	});

	test('[permitted-contents-234] the order is not reported beside a component: it may render the element that goes before', async () => {
		const { violations } = await mlRuleTest(rule, '<dl><Term /><dd>description</dd></dl>', jsx);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-235] a component is checked by its name when a tag rule is written for the element', async () => {
		const { violations } = await mlRuleTest(rule, '<Tabs><Item /></Tabs>', {
			...jsx,
			rule: [{ tag: 'Tabs', contents: [{ require: 'Tab' }] }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<Tabs>',
				message: 'Require an element. (Need "Tab")',
			},
		]);
	});

	test('[permitted-contents-236] a component may render the one or more elements that are missing', async () => {
		expect((await mlRuleTest(rule, '<table><Foo /></table>', jsx)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-237] ignoreHasMutableChildren: false evaluates a component by its name', async () => {
		const { violations } = await mlRuleTest(rule, '<table><Foo /></table>', {
			...jsx,
			rule: { options: { ignoreHasMutableChildren: false } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 8,
				raw: '<Foo />',
				message: 'The "Foo" element is not allowed in the "table" element in this context',
			},
		]);
	});

	test('[permitted-contents-238] ignoreHasMutableChildren: false reports what a component may render', async () => {
		const { violations } = await mlRuleTest(rule, '<dl><Term /><dd>description</dd></dl>', {
			...jsx,
			rule: { options: { ignoreHasMutableChildren: false } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<dl>',
				message: 'Require one or more elements. (Need "dt")',
			},
		]);
	});

	test('[permitted-contents-239] a component that the tag rule names is valid', async () => {
		const { violations } = await mlRuleTest(rule, '<Tabs><Tab /></Tabs>', {
			...jsx,
			rule: [{ tag: 'Tabs', contents: [{ require: 'Tab' }] }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-240] a slot may render the required element', async () => {
		const { violations } = await mlRuleTest(rule, '<html lang="en"><head><slot /></head><body></body></html>', jsx);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-241] every conditional branch is evaluated without the component', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><ul><Item v-if="a" /><div v-else></div></ul></template>',
			{
				parser: { '.*': '@markuplint/vue-parser' },
				rule: { options: { evaluateConditionalChildNodes: true } },
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 32,
				raw: '<div v-else>',
				message: 'The "div" element is not allowed in the "ul" element in this context',
			},
		]);
	});

	test('[permitted-contents-242] a branch without the component is still checked for the missing child', async () => {
		const { violations } = await mlRuleTest(rule, '<details>{#if a}<Foo />{:else}<p>text</p>{/if}</details>', {
			parser: { '.*': '@markuplint/svelte-parser' },
			rule: { options: { evaluateConditionalChildNodes: true } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<details>',
				message: 'Require an element. (Need "summary")',
			},
		]);
	});

	test('[permitted-contents-243] a component in a fragment pretender is a child of the element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html lang="en"><head><Fragment><Meta /></Fragment></head><body></body></html>',
			{
				...jsx,
				pretenders: [{ selector: 'Fragment', as: { element: '#fragment' } }],
			},
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-244] an element that has no content is reported beside a component', async () => {
		const { violations } = await mlRuleTest(rule, '<br><Foo /></br>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<br>',
				message: 'The element disallows contents',
			},
		]);
	});
});

describe('what a framework renders away', () => {
	/**
	 * What the framework renders away is not an element of the output, so what is written in it is a child of
	 * what is above it: Vue renders a `<template>` that has `v-for` away and puts its body in place, the way
	 * the body of an `each` block is. A `<template v-if>` is one of the branches of a condition, as a block is:
	 * what a branch holds is not read unless the conditional child nodes are evaluated. The elements of a chain
	 * of `v-if`, `v-else-if` and `v-else` are a choice of one, whichever way they are read.
	 */
	const vue = {
		parser: { '.*': '@markuplint/vue-parser' },
		specs: { '.*': '@markuplint/vue-spec' },
		pretenders: [{ selector: 'List', as: 'ul' }],
	};
	const vueWithoutSpec = { parser: vue.parser, pretenders: vue.pretenders };
	const conditional = { rule: { options: { evaluateConditionalChildNodes: true } } };

	const DIV_IN_UL = 'The "div" element is not allowed in the "ul" element in this context';
	const CAPTION_IN_TABLE = 'The "caption" element is not allowed in the "table" element in this context';

	describe.each([
		['with @markuplint/vue-spec', vue],
		['without @markuplint/vue-spec', vueWithoutSpec],
	])('Vue %s', (_, config) => {
		test('[permitted-contents-245] the body of v-for is a child of the element above', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-for="i in xs"><div>a</div></template></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 41, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test('[permitted-contents-246] a body of v-for that the element above takes is not reported', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><dl><template v-for="i in xs" :key="i"><dt>t</dt><dd>d</dd></template></dl></template>',
				config,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-247] what is in a template of v-if is not read by default, as what is in a block is not (a known limit of the default)', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-if="a"><div>x</div></template></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-248] evaluateConditionalChildNodes reads what is in a template of v-if', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-if="a"><div>x</div></template></ul></template>',
				{ ...config, ...conditional },
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 34, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test('[permitted-contents-249] the nodes of a template of v-if are rendered together', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><dl><template v-if="a"><dt>t</dt><dd>d</dd></template></dl></template>',
				{ ...config, ...conditional },
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-250] a chain of templates is a choice of one', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><table><template v-if="a"><caption>A</caption></template><template v-else><caption>B</caption></template><tr><td>1</td></tr></table></template>',
				{ ...config, ...conditional },
			);
			expect(violations).toStrictEqual([]);
		});

		test.each([
			['by default', {}],
			['with evaluateConditionalChildNodes', conditional],
		])('[permitted-contents-251] a chain of elements is a choice of one %s', async (_, options) => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><table><caption v-if="a">A</caption><caption v-else>B</caption><tr><td>1</td></tr></table></template>',
				{ ...config, ...options },
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-252] a chain of elements with v-else-if and a space between them is a choice of one', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><table>\n<caption v-if="a">A</caption>\n<caption v-else-if="b">B</caption>\n<caption v-else>C</caption>\n<tr><td>1</td></tr></table></template>',
				config,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-253] elements of v-if that are not in one chain are all rendered', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><table><caption v-if="a">A</caption><caption v-if="b">B</caption><tr><td>1</td></tr></table></template>',
				config,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 47, message: CAPTION_IN_TABLE, raw: '<caption v-if="b">' },
			]);
		});

		test('[permitted-contents-254] an element of v-if that the element above does not take is reported', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><div v-if="a">x</div></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 15, message: DIV_IN_UL, raw: '<div v-if="a">' },
			]);
		});

		test('[permitted-contents-255] an element of v-for that the element above does not take is reported', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><div v-for="i in xs">x</div></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 15, message: DIV_IN_UL, raw: '<div v-for="i in xs">' },
			]);
		});

		test.each([
			['by default', {}],
			['with evaluateConditionalChildNodes', conditional],
		])(
			'[permitted-contents-256] a comment between the elements of a chain does not end it %s',
			async (_, options) => {
				const { violations } = await mlRuleTest(
					rule,
					'<template><table><caption v-if="a">A</caption><!-- c --><caption v-else>B</caption><tr><td>1</td></tr></table></template>',
					{ ...config, ...options },
				);
				expect(violations).toStrictEqual([]);
			},
		);

		test('[permitted-contents-257] a v-for template in a v-for template is flattened as well', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-for="i in xs"><template v-for="j in ys"><div>a</div></template></template></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 67, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test('[permitted-contents-258] a v-for template in a template of v-if is flattened into the branch', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-if="x"><template v-for="i in xs"><div>a</div></template></template></ul></template>',
				{ ...config, ...conditional },
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 60, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test('[permitted-contents-259] many pairs of v-if and v-else are read at once without a limit on the checking time', async () => {
			const pairs = Array.from({ length: 40 }, (_, i) => `<li v-if="a${i}">a</li><li v-else>b</li>`).join('');
			const { violations } = await mlRuleTest(rule, `<template><ul>${pairs}</ul></template>`, {
				...config,
				...conditional,
			});
			expect(violations).toStrictEqual([]);
		});
	});

	describe('A component that a pretender resolved', () => {
		test('[permitted-contents-260] what is passed to the default slot is a child of the component', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><List><template #default><div>a</div></template></List></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 36, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test('[permitted-contents-261] what the default slot is passed and the component takes is not reported', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><List><template #default><li>a</li></template></List></template>',
				vue,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-262] v-slot without a name is the default slot', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><List><template v-slot><div>a</div></template></List></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 34, message: DIV_IN_UL, raw: '<div>' },
			]);
		});

		test.each([
			['a named slot', '<template #item><div>a</div></template>'],
			['a dynamic slot', '<template #[name]><div>a</div></template>'],
		])('[permitted-contents-263] %s is placed where the component says, which is not known', async (_, slot) => {
			const { violations } = await mlRuleTest(rule, `<template><List>${slot}</List></template>`, vue);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-264] the default slot of a component that no pretender resolved is not read', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><Foo><template #default><div>a</div></template></Foo></template>',
				{ parser: vue.parser, specs: vue.specs },
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-265] a default slot with v-if is a conditional branch, so it is not read by default', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><List><template #default v-if="x"><div>a</div></template></List></template>',
				vue,
			);
			expect(violations).toStrictEqual([]);
		});
	});

	describe('Svelte', () => {
		const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

		test('[permitted-contents-266] blocks that are written side by side are independent', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<table>{#if a}<caption>A</caption>{/if}{#if b}<caption>B</caption>{/if}<tr><td>1</td></tr></table>',
				{ ...svelte, ...conditional },
			);
			expect(violations).toStrictEqual([
				{ severity: 'error', line: 1, col: 47, message: CAPTION_IN_TABLE, raw: '<caption>' },
			]);
		});

		test('[permitted-contents-267] the nodes of a branch are rendered together', async () => {
			const { violations } = await mlRuleTest(rule, '<dl>{#if a}<dt>t</dt><dd>d</dd>{/if}</dl>', {
				...svelte,
				...conditional,
			});
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-268] the branches of a chain that ends with else are a choice of one', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<table>{#if a}<caption>A</caption>{:else}<caption>B</caption>{/if}<tr><td>1</td></tr></table>',
				{ ...svelte, ...conditional },
			);
			expect(violations).toStrictEqual([]);
		});

		test('[permitted-contents-269] a chain that ends with else renders one of its branches', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<head>{#if a}<title>A</title>{:else}<title>B</title>{/if}</head>',
				{ ...svelte, ...conditional },
			);
			expect(violations).toStrictEqual([]);
		});
	});
});

test('[permitted-contents-301] a reference to U+0020 between list items is inter-element white space', async () => {
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	expect((await mlRuleTest(rule, '<ul>&#32;<li>x</li></ul>')).violations).toStrictEqual([]);
	// A reference written as text (`&amp;#32;`) is the text `&#32;`, which is not white space
	expect((await mlRuleTest(rule, '<ul>&amp;#32;<li>x</li></ul>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 5,
			message: 'The text node is not allowed in the "ul" element in this context',
			raw: '&amp;#32;',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<template><ul><li v-if="a">x</li>&#32;<li v-else>y</li></ul></template>', vue))
			.violations,
	).toStrictEqual([]);
});

test.each([
	'<math><mrow><a href="/x"><mi>x</mi></a></mrow></math>',
	'<math><a href="/x"><mi>x</mi><mo>+</mo><mn>1</mn></a></math>',
	'<math><mfrac><a href="/x"><mi>x</mi></a><mn>2</mn></mfrac></math>',
	'<math><mrow><a><mi>x</mi></a></mrow></math>',
])(
	'[permitted-contents-302] the MathML a element is permitted wherever MathML Core allows its sub-expressions: %s',
	async html => {
		// > The a element is used to group together any number of sub-expressions equivalently to mrow.
		// @see https://w3c.github.io/mathml-core/#the-a-element
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[permitted-contents-303] the MathML a element takes sub-expressions only', async () => {
	// > The a element is used to group together any number of sub-expressions equivalently to mrow.
	// @see https://w3c.github.io/mathml-core/#the-a-element
	expect((await mlRuleTest(rule, '<math><a href="/x"><foo></foo></a></math>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The "foo" element is not allowed in the "a" element in this context',
			raw: '<foo>',
		},
	]);
});

// > Content model: Any number of the following elements, in any order: animate, script, set, style
// @see https://w3c.github.io/svgwg/svg2-draft/pservers.html#StopElement
test('[permitted-contents-319] the stop element takes the animation elements', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><linearGradient><stop><animate attributeName="offset" to="1"/><set attributeName="offset" to="1"/></stop></linearGradient></svg>',
			)
		).violations,
	).toStrictEqual([]);
});

// > Categories: Flow content. Phrasing content. Interactive content. Palpable content.
// > Contexts in which this element can be used: Where phrasing content is expected.
// > Content model: Flow content.
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
// > The camera element belongs to the flow content, phrasing content, interactive content, and palpable content
// > categories. It can be used in contexts where phrasing content is expected. Its content, if any, is its fallback
// > content.
// @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
test('[permitted-contents-320] the capability elements are interactive phrasing content', async () => {
	expect((await mlRuleTest(rule, '<p><geolocation><button>x</button></geolocation></p>')).violations).toStrictEqual(
		[],
	);
	expect(
		(await mlRuleTest(rule, '<p><camera></camera><microphone></microphone><usermedia></usermedia></p>')).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><geolocation></geolocation><camera></camera><microphone></microphone><usermedia></usermedia></div>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<a href="x"><geolocation></geolocation><microphone></microphone><usermedia></usermedia></a>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message:
				'The "a" element is a transparent model but also disallows the "geolocation" element in this context',
			raw: '<geolocation>',
		},
		{
			severity: 'error',
			line: 1,
			col: 40,
			message:
				'The "a" element is a transparent model but also disallows the "microphone" element in this context',
			raw: '<microphone>',
		},
		{
			severity: 'error',
			line: 1,
			col: 65,
			message:
				'The "a" element is a transparent model but also disallows the "usermedia" element in this context',
			raw: '<usermedia>',
		},
	]);
	expect((await mlRuleTest(rule, '<a href="x"><camera></camera></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "a" element is a transparent model but also disallows the "camera" element in this context',
			raw: '<camera>',
		},
	]);
	expect((await mlRuleTest(rule, '<button><camera></camera></button>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			message: 'The "camera" element is not allowed in the "button" element in this context',
			raw: '<camera>',
		},
	]);
	// The fallback content of a media capture element is in the content model of its parent.
	expect((await mlRuleTest(rule, '<span><camera><div>x</div></camera></span>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message:
				'The "div" element is not allowed in the "span" element through the transparent model in this context',
			raw: '<div>',
		},
	]);
});

/**
 * @see https://wicg.github.io/install-element/#install-element
 * > Categories: Flow content. Phrasing content. Interactive content. Palpable content.
 * > Contexts in which this element can be used: Where phrasing content is expected.
 * > Content model: Phrasing content.
 */
test('[permitted-contents-321] the install element is interactive phrasing content that holds phrasing content', async () => {
	expect((await mlRuleTest(rule, '<p><install>Install</install></p>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<install></install>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<install><div>x</div></install>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'The "div" element is not allowed in the "install" element in this context',
			raw: '<div>',
		},
	]);
	expect((await mlRuleTest(rule, '<a href="x"><install></install></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "a" element is a transparent model but also disallows the "install" element in this context',
			raw: '<install>',
		},
	]);
});

/**
 * @see https://immersive-web.github.io/model-element/#the-model-element
 * > Categories Flow content. Phrasing content. Embedded content. If the element’s stagemode attribute is in the orbit state: interactive content. Palpable content.
 * > Content model: If the element has a src attribute: Transparent. If the element has no src attribute: Zero or more source children, then transparent, optionally intermixed with script-supporting elements.
 */
test('[permitted-contents-322] the model element is phrasing content of a transparent model, with source children only without src', async () => {
	expect(
		(await mlRuleTest(rule, '<p><model src="a.glb"><img src="a.png" alt="a"></model></p>')).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<p><model><source src="a.glb" type="model/gltf-binary"><img src="a.png" alt="a"></model></p>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><model><script></script><source src="a.glb"><script></script><source src="b.glb"></model></div>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div><model src="a.glb"><source src="b.glb"></model></div>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message:
				'The "source" element is not allowed in the "div" element through the transparent model in this context',
			raw: '<source src="b.glb">',
		},
	]);
	expect((await mlRuleTest(rule, '<span><model src="a.glb"><div>x</div></model></span>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message:
				'The "div" element is not allowed in the "span" element through the transparent model in this context',
			raw: '<div>',
		},
	]);
	// Interactive content in the orbit stage mode only
	expect((await mlRuleTest(rule, '<a href="x"><model stagemode="orbit"></model></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "a" element is a transparent model but also disallows the "model" element in this context',
			raw: '<model stagemode="orbit">',
		},
	]);
	expect((await mlRuleTest(rule, '<a href="x"><model stagemode="ORBIT"></model></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "a" element is a transparent model but also disallows the "model" element in this context',
			raw: '<model stagemode="ORBIT">',
		},
	]);
	expect((await mlRuleTest(rule, '<a href="x"><model></model></a>')).violations).toStrictEqual([]);
	// The invalid value default is the none state, and an enumerated attribute is not stripped
	expect((await mlRuleTest(rule, '<a href="x"><model stagemode="spin"></model></a>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<a href="x"><model stagemode=" orbit "></model></a>')).violations).toStrictEqual(
		[],
	);
	// Source children come first, then the transparent part
	expect(
		(await mlRuleTest(rule, '<div><model><img src="a.png" alt="a"><source src="a.glb"></model></div>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 38,
			message:
				'The "source" element is not allowed in the "div" element through the transparent model in this context',
			raw: '<source src="a.glb">',
		},
	]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Categories: Flow content. Phrasing content. Embedded content. Interactive content. Palpable content.
 * > Content model: Nothing.
 */
test('[permitted-contents-323] the fencedframe element is phrasing and interactive content, and holds nothing', async () => {
	expect((await mlRuleTest(rule, '<p><fencedframe></fencedframe></p>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<fencedframe><span>x</span></fencedframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The element disallows contents',
			raw: '<fencedframe>',
		},
	]);
	expect((await mlRuleTest(rule, '<a href="x"><fencedframe></fencedframe></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message:
				'The "a" element is a transparent model but also disallows the "fencedframe" element in this context',
			raw: '<fencedframe>',
		},
	]);
	expect((await mlRuleTest(rule, '<fencedframe> </fencedframe>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<fencedframe>x</fencedframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The element disallows contents',
			raw: '<fencedframe>',
		},
	]);
	expect((await mlRuleTest(rule, '<button><fencedframe></fencedframe></button>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			message: 'The "fencedframe" element is not allowed in the "button" element in this context',
			raw: '<fencedframe>',
		},
	]);
});

// > Moved the ‘discard’ element to the split-out SVG Animations module.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// (SVG Animations does not define it; SVG Tiny 1.2 is its only definition)
test('[permitted-contents-324] the discard element, obsolete, accepts any content', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><discard begin="1s"><rect width="1" height="1"/><desc>x</desc></discard></svg>'))
			.violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><discard begin="1s"><p>x</p></discard></svg>')).violations).toStrictEqual([]);
});

test('[permitted-contents-325] a value of the `as` attribute that is not known until it is rendered is no element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<ul><Text as="p">x</Text></ul>', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<ul><Text as={tag}>x</Text></ul>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<ul><Text as={cond ? "li" : "p"}>x</Text></ul>', config)).violations).toStrictEqual(
		[],
	);
});

test('[permitted-contents-326] a content model whose condition is not decided by the markup reports only what every model reports', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	const message =
		'The "source" element is not allowed in the "div" element through the transparent model in this context';
	expect((await mlRuleTest(rule, '<div><audio src="a"><source /></audio></div>', config)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 21, message, raw: '<source />' },
	]);
	expect(
		(await mlRuleTest(rule, '<div><audio {...props}><source /></audio></div>', config)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div><audio src="a" {...props}><source /></audio></div>', config)).violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 32, message, raw: '<source />' }]);
});

test('[permitted-contents-327] a messages link of DOM Localization is no body-ok link', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<html><head><title>t</title><link rel="messages" href="m.msg"></head><body><link rel="messages" href="m.msg"></body></html>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 76,
			message: 'The "link" element is not allowed in the "body" element in this context',
			raw: '<link rel="messages" href="m.msg">',
		},
	]);
});

test.each([
	'<canvas content="drawable"><form drawable><label for="name">name:</label> <input id="name"></form></canvas>',
	'<canvas content="DRAWABLE"><form drawable><label for="name">name:</label> <input id="name"></form></canvas>',
])('[permitted-contents-328] canvas[content=drawable] of HTML-in-Canvas takes interactive content: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<canvas><form drawable><label for="name">name:</label> <input id="name"></form></canvas>', 24],
	['<canvas content="fallback"><form drawable><label for="name">name:</label> <input id="name"></form></canvas>', 43],
	['<canvas content="x"><form drawable><label for="name">name:</label> <input id="name"></form></canvas>', 36],
])(
	'[permitted-contents-329] a canvas whose content is not drawable takes no interactive content: %s',
	async (html, col) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message:
					'The "canvas" element is a transparent model but also disallows the "label" element in this context',
				raw: '<label for="name">',
			},
		]);
	},
);

test.each([
	[
		'<span><canvas content="drawable"><div>x</div></canvas></span>',
		34,
		'The "div" element is not allowed in the "span" element through the transparent model in this context',
		'<div>',
	],
	[
		'<a href="#"><canvas content="drawable"><button>b</button></canvas></a>',
		40,
		'The "a" element is a transparent model but also disallows the "button" element in this context',
		'<button>',
	],
])(
	'[permitted-contents-330] a drawable canvas still takes the model of its parent through its transparency: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<div><toolbar><legend>L</legend><button>a</button></toolbar></div>',
	'<div><toolbar></toolbar></div>',
	'<div><toolbar><legend>L</legend></toolbar></div>',
])(
	'[permitted-contents-331] the toolbar element holds an optional first legend and then flow content: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	[
		'<div><toolbar><button>a</button><legend>L</legend></toolbar></div>',
		33,
		'The "legend" element is not allowed in the "toolbar" element in this context',
		'<legend>',
	],
	[
		'<toolbar><legend>L</legend><legend>M</legend><button>a</button></toolbar>',
		28,
		'The "legend" element is not allowed in the "toolbar" element in this context',
		'<legend>',
	],
	[
		'<p><toolbar><button>a</button></toolbar></p>',
		4,
		'The "toolbar" element is not allowed in the "p" element in this context',
		'<toolbar>',
	],
])(
	'[permitted-contents-332] the toolbar element refuses a late legend and a place of phrasing content: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

const POSTER_IMG = '<img alt="x" src="a" width="1" height="1">';

test.each([
	`<div><video src="a.mp4"><poster>${POSTER_IMG}</poster></video></div>`,
	`<div><video><source src="a.mp4"><track src="t.vtt"><poster>${POSTER_IMG}</poster><p>fallback</p></video></div>`,
	`<div><video src="a.mp4"><track src="t.vtt"><poster><picture><source srcset="a">${POSTER_IMG}</picture></poster></video></div>`,
	`<div><video src="a.mp4"><poster><script></script>${POSTER_IMG}<template></template></poster></video></div>`,
	`<div><video src="a.mp4"><poster><!-- c -->${POSTER_IMG}</poster></video></div>`,
	`<span><video src="a.mp4"><poster>${POSTER_IMG}</poster></video></span>`,
])(
	'[permitted-contents-333] the video element takes one poster element after its tracks, which holds one img or one picture: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	['<div><video src="a.mp4"><poster></poster></video></div>', 25, 'Require an element. (Need "img")', '<poster>'],
	[
		`<div><video src="a.mp4"><poster>${POSTER_IMG}${POSTER_IMG}</poster></video></div>`,
		75,
		'The "img" element is not allowed in the "poster" element in this context',
		POSTER_IMG,
	],
	[
		`<div><video src="a.mp4"><poster>${POSTER_IMG}<picture>${POSTER_IMG}</picture></poster></video></div>`,
		75,
		'The "picture" element is not allowed in the "poster" element in this context',
		'<picture>',
	],
	[
		`<div><video src="a.mp4"><poster>${POSTER_IMG}</poster><poster>${POSTER_IMG}</poster></video></div>`,
		84,
		'The "poster" element is not allowed in the "div" element through the transparent model in this context',
		'<poster>',
	],
	[
		`<div><video src="a.mp4"><p>fallback</p><poster>${POSTER_IMG}</poster></video></div>`,
		40,
		'The "poster" element is not allowed in the "div" element through the transparent model in this context',
		'<poster>',
	],
	[
		`<div><video src="a.mp4"><poster>${POSTER_IMG}</poster><track src="t.vtt"></video></div>`,
		84,
		'The "track" element is not allowed in the "div" element through the transparent model in this context',
		'<track src="t.vtt">',
	],
	[
		`<div><audio src="a.mp4"><poster>${POSTER_IMG}</poster></audio></div>`,
		25,
		'The "poster" element is not allowed in the "div" element through the transparent model in this context',
		'<poster>',
	],
	[
		`<div><video><poster>${POSTER_IMG}</poster><source src="a"></video></div>`,
		72,
		'The "source" element is not allowed in the "div" element through the transparent model in this context',
		'<source src="a">',
	],
	[
		`<div><video src="a"><track src="t"><poster>${POSTER_IMG}</poster><track src="u"></video></div>`,
		95,
		'The "track" element is not allowed in the "div" element through the transparent model in this context',
		'<track src="u">',
	],
	[
		`<div><video src="a"><poster>${POSTER_IMG}<source srcset="a"></poster></video></div>`,
		71,
		'The "source" element is not allowed in the "poster" element in this context',
		'<source srcset="a">',
	],
	[
		'<div><video src="a"><poster><picture><source srcset="a"></picture></poster></video></div>',
		29,
		'Require an element. (Need "img")',
		'<picture>',
	],
	[
		`<div><video src="a.mp4"><poster>text${POSTER_IMG}</poster></video></div>`,
		25,
		'Require an element. (Need "img")',
		'<poster>',
	],
	[
		`<div><poster>${POSTER_IMG}</poster></div>`,
		6,
		'The "poster" element is not allowed in the "div" element in this context',
		'<poster>',
	],
])(
	'[permitted-contents-334] the poster element is a child of video only, once and after the tracks, and holds exactly one img or picture: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

const MENU_ITEM_VALID = [
	'<div><menubar><div><menuitem>a</menuitem></div><fieldset><legend>L</legend><menuitemradio>r</menuitemradio></fieldset><submenu><menuitem>F</menuitem><script></script><menulist><hr><menuitemcheckbox>c</menuitemcheckbox></menulist></submenu></menubar></div>',
	'<div><menulist><menuitem>a</menuitem><hr><fieldset><menuitemcheckbox>b</menuitemcheckbox></fieldset></menulist></div>',
	'<div><menubar><menuitem tabindex="0">a</menuitem></menubar></div>',
	'<div><menubar><menuitem><b>a</b> <i>b</i><div><span>x</span></div></menuitem></menubar></div>',
	'<div><menubar><menuitem><span><b>x</b></span></menuitem></menubar></div>',
	'<div><menubar><fieldset><legend><b>b</b></legend><menuitem>x</menuitem></fieldset></menubar></div>',
	'<div><menubar><div><div><menuitem>x</menuitem></div></div></menubar></div>',
];

// The menu elements of the proposal (#5171; the pull request whatwg/html#12011 defines them)
test.each(MENU_ITEM_VALID)(
	'[permitted-contents-335] the menu elements take the content that the pull request gives them: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	[
		'<div><menubar><a href="/">x</a></menubar></div>',
		15,
		'The "a" element is not allowed in the "menubar" element in this context',
		'<a href="/">',
	],
	[
		'<div><menulist><p>t</p></menulist></div>',
		16,
		'The "p" element is not allowed in the "menulist" element in this context',
		'<p>',
	],
	[
		'<div><menulist>text</menulist></div>',
		16,
		'The text node is not allowed in the "menulist" element in this context',
		'text',
	],
	[
		'<div><menubar><hr></menubar></div>',
		15,
		'The "hr" element is not allowed in the "menubar" element in this context',
		'<hr>',
	],
	[
		'<div><menubar><menuitem>x</menuitem><script></script></menubar></div>',
		37,
		'The "script" element is not allowed in the "menubar" element in this context',
		'<script>',
	],
	[
		'<div><menubar><menu><li></li></menu></menubar></div>',
		15,
		'The "menu" element is not allowed in the "menubar" element in this context',
		'<menu>',
	],
	[
		'<div><menuitem>x</menuitem></div>',
		6,
		'The "menuitem" element is not allowed in the "div" element in this context',
		'<menuitem>',
	],
	[
		'<div><menuitemcheckbox>x</menuitemcheckbox></div>',
		6,
		'The "menuitemcheckbox" element is not allowed in the "div" element in this context',
		'<menuitemcheckbox>',
	],
	[
		'<p><menubar></menubar></p>',
		4,
		'The "menubar" element is not allowed in the "p" element in this context',
		'<menubar>',
	],
	[
		'<span><menubar></menubar></span>',
		7,
		'The "menubar" element is not allowed in the "span" element in this context',
		'<menubar>',
	],
	[
		'<div><menubar><submenu><menuitem>F</menuitem></submenu></menubar></div>',
		15,
		'Require an element. (Need "menulist")',
		'<submenu>',
	],
	[
		'<div><menubar><submenu><menulist></menulist><menuitem>F</menuitem></submenu></menubar></div>',
		15,
		'Require an element. (Need "menuitem")',
		'<submenu>',
	],
	[
		'<div><menubar><submenu><menuitem>F</menuitem><menulist></menulist><menulist></menulist></submenu></menubar></div>',
		67,
		'The "menulist" element is not allowed in the "submenu" element in this context',
		'<menulist>',
	],
	[
		'<div><menubar><menuitem><menuitem>x</menuitem></menuitem></menubar></div>',
		25,
		'The "menuitem" element is not allowed in the "menuitem" element in this context',
		'<menuitem>',
	],
	[
		'<menu><menuitem label="x">x</menuitem></menu>',
		7,
		'The "menuitem" element is not allowed in the "menu" element in this context',
		'<menuitem label="x">',
	],
])(
	'[permitted-contents-336] the menu elements refuse a place or content that the pull request does not give them: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	[
		'<div><menubar><menuitem><button>b</button></menuitem></menubar></div>',
		25,
		'The "button" element is not allowed in the "menuitem" element in this context',
		'<button>',
	],
	[
		'<div><menubar><menuitem><a href="/">l</a></menuitem></menubar></div>',
		25,
		'The "a" element is not allowed in the "menuitem" element in this context',
		'<a href="/">',
	],
	[
		'<div><menubar><menuitem><datalist></datalist></menuitem></menubar></div>',
		25,
		'The "datalist" element is not allowed in the "menuitem" element in this context',
		'<datalist>',
	],
	[
		'<div><menubar><menuitem><object></object></menuitem></menubar></div>',
		25,
		'The "object" element is not allowed in the "menuitem" element in this context',
		'<object>',
	],
	[
		'<div><menubar><menuitem><div tabindex="0">x</div></menuitem></menubar></div>',
		25,
		'The "div" element is not allowed in the "menuitem" element in this context',
		'<div tabindex="0">',
	],
	[
		'<div><menubar><menuitem><span tabindex="0">x</span></menuitem></menubar></div>',
		25,
		'The "span" element is not allowed in the "menuitem" element in this context',
		'<span tabindex="0">',
	],
	[
		'<div><menubar><menuitem><span><a href="/">x</a></span></menuitem></menubar></div>',
		31,
		'The "a" element is not allowed in the "menuitem" element in this context',
		'<a href="/">',
	],
	[
		'<div><menubar><menuitemradio><button>b</button></menuitemradio></menubar></div>',
		30,
		'The "button" element is not allowed in the "menuitemradio" element in this context',
		'<button>',
	],
])(
	'[permitted-contents-337] a menu item takes no interactive content, datalist, object or tabindex descendant: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	[
		'<div><menubar><menuitem><span><div>x</div></span></menuitem></menubar></div>',
		31,
		'The "span" element is a transparent model but also disallows the "div" element in this context',
		'<div>',
	],
	[
		'<div><menubar><fieldset><fieldset><menuitem>x</menuitem></fieldset></fieldset></menubar></div>',
		25,
		'The "fieldset" element is a transparent model but also disallows the "fieldset" element in this context',
		'<fieldset>',
	],
	[
		'<div><menubar><fieldset><div><fieldset></fieldset></div></fieldset></menubar></div>',
		30,
		'The "fieldset" element is a transparent model but also disallows the "fieldset" element in this context',
		'<fieldset>',
	],
	[
		'<div><menubar><fieldset><legend><button>b</button></legend><menuitem>x</menuitem></fieldset></menubar></div>',
		33,
		'The "button" element is not allowed in the "legend" element in this context',
		'<button>',
	],
	[
		'<div><menubar><fieldset><legend>a</legend><legend>b</legend><menuitem>x</menuitem></fieldset></menubar></div>',
		43,
		'The "legend" element is not allowed in the "menubar" element through the transparent model in this context',
		'<legend>',
	],
	[
		'<div><menubar><fieldset><legend><h2>h</h2></legend><menuitem>x</menuitem></fieldset></menubar></div>',
		33,
		'The "h2" element is not allowed in the "legend" element in this context',
		'<h2>',
	],
	[
		'<div><menubar><fieldset><menuitem>x</menuitem><legend>b</legend></fieldset></menubar></div>',
		47,
		'The "legend" element is not allowed in the "menubar" element through the transparent model in this context',
		'<legend>',
	],
	[
		'<div><menubar><div><div><p>x</p></div></div></menubar></div>',
		25,
		'The "p" element is not allowed in the "menubar" element through the transparent model in this context',
		'<p>',
	],
])(
	'[permitted-contents-338] div, span, fieldset and legend change their model inside the menu elements: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

// The changes apply inside the menu elements only
test('[permitted-contents-339] outside the menu elements span still takes phrasing content only', async () => {
	expect((await mlRuleTest(rule, '<div><span><div>x</div></span></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "div" element is not allowed in the "span" element in this context',
			raw: '<div>',
		},
	]);
});

// The legend of an optgroup: the HTML parser drops a legend inside a select, so the optgroup stands in a div here; the
// report on the misplaced optgroup is left out
test('[permitted-contents-340] the legend of an optgroup takes no interactive content', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div><optgroup><legend><button>b</button></legend></optgroup></div>',
	);
	expect(violations.filter(v => v.raw !== '<optgroup>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "button" element is not allowed in the "legend" element in this context',
			raw: '<button>',
		},
	]);
});

test.each([
	['<div><optgroup><legend><h2>h</h2></legend></optgroup></div>', 24],
	['<div><menubar><fieldset><legend><h2>h</h2></legend><menuitem>x</menuitem></fieldset></menubar></div>', 33],
])(
	'[permitted-contents-341] the legend of an optgroup or of a menu fieldset takes no heading: %s',
	async (html, col) => {
		const { violations } = await mlRuleTest(rule, html);
		expect(violations.filter(v => v.raw === '<h2>')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "h2" element is not allowed in the "legend" element in this context',
				raw: '<h2>',
			},
		]);
	},
);

test('[permitted-contents-342] the legend of a fieldset outside the menu elements still takes a heading', async () => {
	expect((await mlRuleTest(rule, '<fieldset><legend><h2>h</h2></legend>x</fieldset>')).violations).toStrictEqual([]);
});

test.each([
	['<table>{x}<thead><tr><th>a</th></tr></thead>{b && <tbody><tr><td>b</td></tr></tbody>}</table>', []],
	['<fieldset>{x}<legend>c</legend>{b && <p>y</p>}</fieldset>', []],
	[
		'<figure>{a && <p>x</p>}<figcaption>c</figcaption>{b && <p>y</p>}</figure>',
		[
			{
				severity: 'error',
				line: 1,
				col: 56,
				message: 'The "p" element is not allowed in the "figure" element in this context',
				raw: '<p>',
			},
		],
	],
])(
	'[permitted-contents-343] an element in an expression of JSX is where the expression is, after other expressions too: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations).toStrictEqual(expected);
	},
);

test('[permitted-contents-344] a severity alone turns on the rule that is off, with its default value', async () => {
	const { violations } = await mlRuleTest(rule, '<ul class="x"><p>a</p></ul><ul><p>a</p></ul>', {
		rule: false,
		nodeRule: [{ selector: '.x', rule: { severity: 'info' as const } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'info',
			message: 'The "p" element is not allowed in the "ul" element in this context',
			line: 1,
			col: 15,
			raw: '<p>',
		},
	]);
});

test.each([
	[
		'<ul class="x"><p>a</p></ul><ul><p>a</p></ul>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: { severity: 'info' as const, reason: 'the reason' } }] },
		[
			{
				severity: 'info',
				message: 'The "p" element is not allowed in the "ul" element in this context',
				reason: 'the reason',
				line: 1,
				col: 15,
				raw: '<p>',
			},
			{
				severity: 'error',
				message: 'The "p" element is not allowed in the "ul" element in this context',
				line: 1,
				col: 32,
				raw: '<p>',
			},
		],
	],
	[
		'<ul class="x"><p>a</p></ul>',
		{
			rule: true,
			nodeRule: [
				{ selector: '.x', rule: { severity: 'info' as const } },
				{ selector: 'p', rule: { severity: 'warning' as const } },
			],
		},
		[
			{
				severity: 'warning',
				message: 'The "p" element is not allowed in the "ul" element in this context',
				line: 1,
				col: 15,
				raw: '<p>',
			},
		],
	],
	[
		'<ul class="x"><p>a</p></ul>',
		{ rule: { severity: 'warning' as const }, nodeRule: [{ selector: 'p', rule: false }] },
		[
			{
				severity: 'warning',
				message: 'The "p" element is not allowed in the "ul" element in this context',
				line: 1,
				col: 15,
				raw: '<p>',
			},
		],
	],
	[
		'<ruby class="x">a</ruby>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: { severity: 'info' as const } }] },
		[
			{
				severity: 'info',
				message: 'Require one or more elements. (Need "rt")',
				line: 1,
				col: 1,
				raw: '<ruby class="x">',
			},
		],
	],
])(
	'[permitted-contents-345] the setting of a violation is that of the node, then that of the element whose contents are checked: %s %j',
	async (code, config, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	[
		'<ul class="x">a</ul><ul>a</ul>',
		{ rule: true, nodeRule: [{ selector: '.x', rule: false }] },
		[
			{
				severity: 'error',
				message: 'The text node is not allowed in the "ul" element in this context',
				line: 1,
				col: 25,
				raw: 'a',
			},
		],
	],
	[
		'<ul class="x">a</ul><ul>a</ul>',
		{ rule: false, nodeRule: [{ selector: '.x', rule: true }] },
		[
			{
				severity: 'error',
				message: 'The text node is not allowed in the "ul" element in this context',
				line: 1,
				col: 15,
				raw: 'a',
			},
		],
	],
])('[permitted-contents-346] the text has the setting of its parent: %s %j', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<p><foo:div></foo:div></p>', undefined, 'foo:div', 'p', 4, '<foo:div>'],
	['<p><foo></foo></p>', undefined, 'foo', 'p', 4, '<foo>'],
	['<svg><svg:rect /></svg>', undefined, 'svg:rect', 'svg', 6, '<svg:rect />'],
	['<svg><svg:Rect /></svg>', '@markuplint/jsx-parser', 'Rect', 'svg', 6, '<svg:Rect />'],
	[
		'<template><svg><svg:clippath /></svg></template>',
		'@markuplint/vue-parser',
		'clippath',
		'svg',
		16,
		'<svg:clippath />',
	],
])('[permitted-contents-347] a name with a prefix: %s %s', async (code, parser, name, parent, col, raw) => {
	const { violations } = await mlRuleTest(rule, code, parser ? { parser: { '.*': parser } } : {});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: `The "${name}" element is not allowed in the "${parent}" element in this context`,
			line: 1,
			col,
			raw,
		},
	]);
});

test('[permitted-contents-348] an element of SVG that code makes has no prefix', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><svg:rect /><svg:clipPath /></svg>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

describe('a required child and the branches of a conditional block', () => {
	const svelte = '@markuplint/svelte-parser';
	const vue = '@markuplint/vue-parser';
	const ejs = '@markuplint/ejs-parser';
	const jsx = '@markuplint/jsx-parser';

	test.each([
		[svelte, '<picture><source srcset="a">{#if a}<img src="a" alt="">{:else}<img src="b" alt="">{/if}</picture>'],
		[svelte, '<dl><dt>a</dt>{#if a}<dd>a</dd>{:else}<dd>b</dd>{/if}</dl>'],
		[svelte, '<ruby>a{#if a}<rt>b</rt>{/if}</ruby>'],
		[svelte, '<picture><source srcset="a">{#if a}{#if b}<img src="a" alt="">{/if}{/if}</picture>'],
		[svelte, '<picture><source srcset="a">{#if a}{@render image()}{/if}</picture>'],
		[svelte, '<picture><source srcset="a">{#if a}<Image />{/if}</picture>'],
		[svelte, `<picture>${'{#if a}<source srcset="a">{/if}'.repeat(7)}{#if a}<img src="a" alt="">{/if}</picture>`],
		[
			vue,
			'<template><picture><source srcset="a"><template v-if="a"><img src="a" alt=""></template><template v-else><img src="b" alt=""></template></picture></template>',
		],
		[ejs, '<dl><dt>a</dt><% if (a) { %><dd>a</dd><% } %></dl>'],
	])('[permitted-contents-349] a branch may render the required child: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		[svelte, '<picture><source srcset="a">{#if a}<source srcset="b">{/if}</picture>', 1, '<picture>'],
		[svelte, '<picture><source srcset="a">{#if a}{:else}<source srcset="b">{/if}</picture>', 1, '<picture>'],
		[
			vue,
			'<template><picture><source srcset="a"><template v-if="a"><source srcset="b"></template></picture></template>',
			11,
			'<picture>',
		],
	])('[permitted-contents-350] no branch renders the required child: %s %s', async (parser, code, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([
			{ severity: 'error', message: 'Require an element. (Need "img")', line: 1, col, raw },
		]);
	});

	test.each([
		[jsx, '<picture><source srcSet="a" />{/* the image */}</picture>'],
		[ejs, '<picture><source srcset="a"><%# the image %></picture>'],
	])('[permitted-contents-351] a comment is not a child that is not known: %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([
			{ severity: 'error', message: 'Require an element. (Need "img")', line: 1, col: 1, raw: '<picture>' },
		]);
	});
});

describe('the values of one expression are not rendered together', () => {
	const jsx = '@markuplint/jsx-parser';
	const astro = '@markuplint/astro-parser';

	test.each([
		[jsx, '<picture>{a ? <img src="a" alt="" /> : <img src="b" alt="" />}</picture>'],
		[astro, '<picture>{a ? <img src="a" alt="" /> : <img src="b" alt="" />}</picture>'],
		[jsx, '<picture>{a ? <img src="a" alt="" /> : b ? <img src="b" alt="" /> : <img src="c" alt="" />}</picture>'],
		[jsx, '<picture>{a ? <><source srcSet="a" /><img src="a" alt="" /></> : <img src="b" alt="" />}</picture>'],
		[
			jsx,
			'<picture>{a ? <>{b ? <img src="a" alt="" /> : <img src="b" alt="" />}</> : <img src="c" alt="" />}</picture>',
		],
		[jsx, '<picture><>{a ? <img src="a" alt="" /> : <img src="b" alt="" />}</></picture>'],
		[jsx, '<details>{a ? <summary>a</summary> : <summary>b</summary>}<p>c</p></details>'],
		[jsx, '<dl>{xs.map(x => (x.t ? <dt>a</dt> : <dd>b</dd>))}</dl>'],
	])('[permitted-contents-352] %s %s', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
		expect(violations).toStrictEqual([]);
		const { violations: conditional } = await mlRuleTest(rule, code, {
			parser: { '.*': parser },
			rule: { options: { evaluateConditionalChildNodes: true } },
		});
		expect(conditional).toStrictEqual([]);
	});

	test.each([
		// The items of an array are rendered together
		['<picture>{[<img src="a" alt="" />, <img src="b" alt="" />]}</picture>', 36, '<img src="b" alt="" />'],
		// So are the values of two expressions
		['<picture>{a && <img src="a" alt="" />}{b && <img src="b" alt="" />}</picture>', 45, '<img src="b" alt="" />'],
		[
			'<picture>{a ? <img src="a" alt="" /> : <img src="b" alt="" />}<img src="c" alt="" /></picture>',
			63,
			'<img src="c" alt="" />',
		],
	])('[permitted-contents-353] what is rendered together is reported: %s', async (code, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': jsx } });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "img" element is not allowed in the "picture" element in this context',
				raw,
			},
		]);
	});
});

test('[permitted-contents-369] code between two comments may be the content', async () => {
	const { violations } = await mlRuleTest(rule, '<title>{/* a */ b /* c */}</title>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

describe('an element whose name a block of a template language gives', () => {
	const config = { parser: { '.*': '@markuplint/ejs-parser' } };

	test.each([
		'<div><h<%= n %>>x</h<%= n %>></div>',
		'<p>a<<%= t %>>b</<%= t %>></p>',
		'<ul><<%= li %>>a</<%= li %>></ul>',
		'<ul><l<%= li %>>a</l<%= li %>></ul>',
		'<select><<%= o %>>a</<%= o %>></select>',
		'<table><tr><t<%= h %>>a</t<%= h %>><td>b</td></tr></table>',
		'<table><t<%= b %>><tr><td>a</td></tr></t<%= b %>></table>',
		'<dl><<%= dt %>>a</<%= dt %>><dd>b</dd></dl>',
	])('[permitted-contents-354] it may be what its parent needs: %s', async code => {
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-355] the others beside it are checked', async () => {
		const { violations } = await mlRuleTest(rule, '<ul><<%= li %>>a</<%= li %>><div></div></ul>', config);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 29,
				message: 'The "div" element is not allowed in the "ul" element in this context',
				raw: '<div>',
			},
		]);
	});
});

describe('Pug', () => {
	const config = { rule: true, parser: { '.*': '@markuplint/pug-parser' } };

	test.each([
		['the branches of a condition', 'head\n  if a\n    title a\n  else\n    title b'],
		['the branches of a case', 'head\n  case a\n    when 1\n      title a\n    default\n      title c'],
		['an element of HTML around a tag', '<ul>\nli a\n</ul>'],
		['one over a block', '<ul>\neach a in b\n  li= a\n</ul>'],
		['one that a block starts', 'ul\n  if a\n    <li>\n  else\n    <li class="b">\n  | c\n  | </li>'],
		['a tag in the text of an element of text', 'textarea <b>\ntitle a <b>c</b>'],
	])('[permitted-contents-356] %s: %j', async (_, code) => {
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-357] what an element of HTML has is checked, whatever it is written in', async () => {
		expect((await mlRuleTest(rule, '<ul>\nli a\ndiv b\n</ul>', config)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 1,
				message: 'The "div" element is not allowed in the "ul" element in this context',
				raw: 'div',
			},
		]);
		const evaluated = { ...config, rule: { options: { evaluateConditionalChildNodes: true } } };
		expect(
			(await mlRuleTest(rule, 'head\n  if a\n    title a\n  else\n    title b', evaluated)).violations,
		).toStrictEqual([]);
		expect((await mlRuleTest(rule, 'head\n  if a\n    title a\n  title b', evaluated)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 3,
				message: 'The "title" element is not allowed in the "head" element in this context',
				raw: 'title',
			},
		]);
	});
});

describe('a loop may render another branch each time it repeats', () => {
	const parserOf = (name: string) => ({ parser: { '.*': `@markuplint/${name}-parser` } });
	const evaluated = { evaluateConditionalChildNodes: true };

	test.each([
		['astro', '<dl>{xs.map(x => x.a ? <dt>1</dt> : <dd>2</dd>)}</dl>'],
		['astro', '<dl>{xs.map(x => x.a ? <dd>1</dd> : <dt>2</dt>)}</dl>'],
		['astro', '<dl><dt>a</dt><dd>b</dd>{xs.map(x => x.a ? <dt>1</dt> : <dd>2</dd>)}</dl>'],
		['astro', '<picture>{xs.map(x => x.a ? <source srcset="a" /> : <img src="a" alt="" />)}</picture>'],
		['jsx', '<dl>{xs.map(x => x.a ? <dt>1</dt> : <dd>2</dd>)}</dl>'],
		['jsx', '<dl>{xs.map(x => <>{x.a ? <dt>1</dt> : <dd>2</dd>}</>)}</dl>'],
		['jsx', '<dl>{xs.map(function (x) { if (x.a) { return <dt>1</dt>; } return <dd>2</dd>; })}</dl>'],
		['svelte', '<dl>{#each xs as x}{#if x}<dt>1</dt>{:else}<dd>2</dd>{/if}{/each}</dl>'],
		[
			'svelte',
			'<picture>{#each xs as x}{#if x}<source srcset="a">{:else}<img src="a" alt="">{/if}{/each}</picture>',
		],
		[
			'vue',
			'<template><dl><template v-for="x in xs"><dt v-if="x">1</dt><dd v-else>2</dd></template></dl></template>',
		],
		['pug', 'dl\n  each x in xs\n    if x\n      dt 1\n    else\n      dd 2'],
	])('[permitted-contents-358] what is in one of its branches is not missing: %s %s', async (parser, code) => {
		for (const options of [{}, evaluated, { ignoreHasMutableChildren: false, ...evaluated }]) {
			const { violations } = await mlRuleTest(rule, code, { ...parserOf(parser), rule: { options } });
			expect(violations).toStrictEqual([]);
		}
	});

	const missing = (name: string) => ({
		severity: 'error',
		line: 1,
		col: 1,
		message: `Require one or more elements. (Need "${name}")`,
		raw: '<dl>',
	});

	test.each([
		['jsx', '<dl>{xs.map(x => x.a ? <dt>1</dt> : <dt>2</dt>)}</dl>', [missing('dd')]],
		['vue', '<template><dl><dt v-for="x in xs">1</dt></dl></template>', [{ ...missing('dd'), col: 11 }]],
		// These are not loops: one of the two is rendered, once
		['jsx', '<dl>{a ? <dt>1</dt> : <dd>2</dd>}</dl>', [missing('dd'), missing('dt')]],
		['jsx', '<dl>{a ? <dt title="=>">1</dt> : <dd onClick={() => b}>2</dd>}</dl>', [missing('dd'), missing('dt')]],
		['jsx', '<dl>{a === "=>" /* function */ ? <dt>1</dt> : <dd>2</dd>}</dl>', [missing('dd'), missing('dt')]],
	])('[permitted-contents-359] what is in none of its branches is missing: %s %s', async (parser, code, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			...parserOf(parser),
			rule: { options: { ignoreHasMutableChildren: false } },
		});
		expect(violations).toStrictEqual(expected);
	});
});

describe('an element that has text only', () => {
	test.each([
		['php', '<title>a <?= $b ?></title>'],
		['ejs', '<title><%= a %> | <%= b %></title>'],
		['svelte', '<title>{a} - {b}</title>'],
		['svelte', '<title>{#if a}b{:else}c{/if} d</title>'],
		['svelte', '<textarea>a {b} c</textarea>'],
		['svelte', '<select><option>a {b} c</option></select>'],
		['vue', '<template><textarea>a {{ b }} c</textarea></template>'],
		['pug', 'title a #{b} c'],
	])('[permitted-contents-360] text and code beside it are one content: %s %s', async (parser, code) => {
		for (const evaluateConditionalChildNodes of [false, true]) {
			const { violations } = await mlRuleTest(rule, code, {
				parser: { '.*': `@markuplint/${parser}-parser` },
				rule: { options: { evaluateConditionalChildNodes } },
			});
			expect(violations).toStrictEqual([]);
		}
	});

	test('[permitted-contents-361] an element in it is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<title>a {b} <b>c</b> d</title>', {
			parser: { '.*': '@markuplint/svelte-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				message: 'The "b" element is not allowed in the "title" element in this context',
				raw: '<b>',
			},
		]);
	});
});

describe('more conditions than can be read in each way that they are rendered', () => {
	const config = { parser: { '.*': '@markuplint/svelte-parser' }, rule: true };

	test.each([6, 7, 20])('[permitted-contents-362] a child that no branch has is missing: %d conditions', async n => {
		const code = `<dl><dt>1</dt>${'{#if a}<dt>2</dt>{/if}'.repeat(n)}</dl>`;
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
	});

	test.each([
		`<dl><dt>1</dt>${'{#if a}<dt>2</dt>{/if}'.repeat(7)}{#if b}<dd>3</dd>{/if}</dl>`,
		`<dl><dt>1</dt>${'{#if a}<dt>2</dt>{/if}'.repeat(7)}{@render b()}</dl>`,
		`<details>${'{#if a}<p>1</p>{/if}'.repeat(7)}{#if b}<ins><summary>2</summary></ins>{/if}</details>`,
	])('[permitted-contents-363] a child that may be in one is not: %s', async code => {
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
	});
});

describe('a block that renders what is written in it', () => {
	test.each([
		// Each branch of the `case` has the `dd`
		['pug', 'dl\n  dt a\n  case b\n    when 1\n      dd c\n    default\n      dd d'],
		// The branches after a `dt` that is always there may render a `dd`
		['pug', 'dl\n  dt a\n  case b\n    when 1\n      dd c\n    when 2\n      dt d'],
		['pug', 'figure\n  case a\n    when 1\n      figcaption b\n    default\n      figcaption c\n  p d'],
		['svelte', '<dl><dt>a</dt>{#key b}<dd>c</dd>{/key}</dl>'],
	])('[permitted-contents-364] a child that it has is not missing, nor repeated: %s %j', async (parser, code) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		[
			'pug',
			'head\n  block a\n    title b\n    title c',
			{
				line: 4,
				col: 5,
				message: 'The "title" element is not allowed in the "head" element in this context',
				raw: 'title',
			},
		],
		[
			'pug',
			'figure\n  block a\n    figcaption b\n    p c\n    figcaption d',
			{
				line: 5,
				col: 5,
				message: 'The "figcaption" element is not allowed in the "figure" element in this context',
				raw: 'figcaption',
			},
		],
		[
			'pug',
			'fieldset\n  +a\n    legend b\n    p c\n    legend d',
			// What the mixin renders around them is not told
			null,
		],
		[
			'svelte',
			'<ul>{#key a}<p>b</p>{/key}</ul>',
			{
				line: 1,
				col: 13,
				message: 'The "p" element is not allowed in the "ul" element in this context',
				raw: '<p>',
			},
		],
		[
			'svelte',
			'<picture>{#key a}<source srcset="b">{/key}</picture>',
			{ line: 1, col: 1, message: 'Require an element. (Need "img")', raw: '<picture>' },
		],
	])('[permitted-contents-365] its children are rendered together: %s %j', async (parser, code, violation) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
		expect(violations).toStrictEqual(violation ? [{ severity: 'error', ...violation }] : []);
	});
});

describe('expressions of JSX that have more ways to render than are read', () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' }, rule: true };
	const values = '{a ? <b>1</b> : <i>2</i>}'.repeat(7);

	test('[permitted-contents-366] a value that is not allowed is reported', async () => {
		const code = `<span>${values}{a ? <b>3</b> : <p>4</p>}</span>`;
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 198,
				message: 'The "p" element is not allowed in the "span" element in this context',
				raw: '<p>',
			},
		]);
	});

	test('[permitted-contents-367] the values of one expression are not rendered together', async () => {
		const legends = '{a ? <legend>1</legend> : <legend>2</legend>}';
		const code = `<fieldset>${legends}<p>${values}</p>${values}</fieldset>`;
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
	});

	test('[permitted-contents-368] what is wrong in nested transparent elements is reported once', async () => {
		const code = `<span>${values}<a>${values}<ins>${values}<del>${values}{a ? <b>3</b> : <p>4</p>}</del></ins></a></span>`;
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations.map(({ col, raw }) => [col, raw])).toStrictEqual([[code.indexOf('<p>') + 1, '<p>']]);
	});
});

describe('the branches of a template language', () => {
	const lint = async (code: string, language = 'ejs') =>
		(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } })).violations;
	const notAllowed = (name: string, parent: string, col: number) => ({
		severity: 'error',
		line: 1,
		col,
		message: `The "${name}" element is not allowed in the "${parent}" element in this context`,
		raw: `<${name}>`,
	});

	test.each([
		'<head><% if (a) { %><title>b</title><% } else { %><title>c</title><% } %></head>',
		'<fieldset><% if (a) { %><legend>b</legend><% } %><p>c</p></fieldset>',
		'<details><% if (a) { %><summary class="b"><% } else { %><summary><% } %>c</summary>d</details>',
		'<dl><% for (const b of c) { %><% if (d) { %><dt>e</dt><% } else { %><dd>f</dd><% } %><% } %></dl>',
		'<ul><% for (const b of c) { %><li>d</li><% } %></ul>',
	])('[permitted-contents-370] each render has contents that are allowed: %s', async code => {
		expect(await lint(code)).toStrictEqual([]);
	});

	test.each([
		['<ul><% if (a) { %><div>b</div><% } else { %><li>c</li><% } %></ul>', 'div', 'ul', 19],
		['<head><title>a</title><% if (a) { %><title>b</title><% } %></head>', 'title', 'head', 37],
		['<fieldset><% if (a) { %><legend>b</legend><% } %><legend>c</legend></fieldset>', 'legend', 'fieldset', 50],
	])('[permitted-contents-371] a child that is not allowed in some render: %s', async (code, name, parent, col) => {
		expect(await lint(code)).toStrictEqual([notAllowed(name, parent, col)]);
	});

	test('[permitted-contents-372] a child is missing only when every render lacks one', async () => {
		expect(await lint('<dl><% if (a) { %><dt>b</dt><% } %></dl>')).toStrictEqual([]);
		expect(await lint('<dl><% if (a) { %><dt>b</dt><% } else { %><dd>c</dd><% } %></dl>')).toStrictEqual(
			['dd', 'dt'].map(name => ({
				severity: 'error',
				line: 1,
				col: 1,
				message: `Require one or more elements. (Need "${name}")`,
				raw: '<dl>',
			})),
		);
	});

	test('[permitted-contents-373] what an element has when each branch has its start tag', async () => {
		const start = '<% if (a) { %><details class="b"><% } else { %><details><% } %>';
		expect(await lint(`${start}<summary>c</summary>d</details>`)).toStrictEqual([]);
		// It is told once, of the element that goes on after the branches
		expect(await lint(`${start}c</details>`)).toStrictEqual([
			{ severity: 'error', line: 1, col: 48, message: 'Require an element. (Need "summary")', raw: '<details>' },
		]);
	});

	test('[permitted-contents-374] an element that the conditions may keep out of the one around it in the source', async () => {
		const table =
			'<% if (a) { %><table><% } else { %><ul><% } %>' +
			'<% if (a) { %><tr><td>b</td></tr><% } else { %><li>b</li><% } %>' +
			'<% if (a) { %></table><% } else { %></ul><% } %>';
		expect(await lint(table)).toStrictEqual([]);
		// Both of the elements around it are the same, so it is in one of them whatever the conditions are
		const list = '<% if (a) { %><ul class="b"><% } else { %><ul><% } %><% if (c) { %><div>d</div><% } %></ul>';
		expect(await lint(list)).toStrictEqual([notAllowed('div', 'ul', 68)]);
	});
});

test.each([
	['ejs', '<div><% if (a) { %><p>b</p><% } else { %><style>c{}</style><p>d</p><% } %></div>'],
	['ejs', '<div><% if (a) { %>b<% } else { %><style>c{}</style><p>d</p><% } %></div>'],
	['jsx', '<div>{a ? <p>b</p> : <style>c</style>}</div>'],
	[
		'ejs',
		'<table><% if (a) { %><tr><td>b</td></tr><% } else { %><caption>c</caption><tr><td>d</td></tr><% } %></table>',
	],
	[
		'ejs',
		'<table><% if (a) { %><tr><td>b</td></tr><% } else { %><thead><tr><td>c</td></tr></thead><tr><td>d</td></tr><% } %></table>',
	],
])('[permitted-contents-375] what is in another branch is not before the element: %s %s', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<div><p>a</p><% if (a) { %><style>b{}</style><% } %></div>',
		{ col: 28, raw: '<style>', message: 'The "style" element is not allowed in the "div" element in this context' },
	],
	[
		'<table><tr><td>a</td></tr><% if (a) { %><caption>b</caption><% } %></table>',
		{
			col: 41,
			raw: '<caption>',
			message: 'The "caption" element is not allowed in the "table" element in this context',
		},
	],
])('[permitted-contents-376] what is before the branch is before the element: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual([{ severity: 'error', line: 1, ...expected }]);
});

test.each([
	['<List><Item /></List>', 'List', 'Item:role(listitem)', []],
	[
		'<List><Item /></List>',
		'List',
		'Item:not(:role(listitem))',
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "Item:not(:role(listitem))")',
				raw: '<List>',
			},
		],
	],
	[
		'<List><Item /></List>',
		'List',
		'Item:model(flow)',
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "Item:model(flow)")',
				raw: '<List>',
			},
		],
	],
	['<Box><Mark /></Box>', 'Box', 'Mark:model(flow)', []],
	[
		'<Box><Mark /></Box>',
		'Box',
		'Mark:not(:model(phrasing))',
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "Mark:not(:model(phrasing))")',
				raw: '<Box>',
			},
		],
	],
])(
	'[permitted-contents-377] a model for a component asks the role and the categories of the element that a component in it stands for: %s of %s: %s',
	async (code, tag, selector, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/jsx-parser' },
			pretenders: [
				{ selector: 'List', as: 'ul' },
				{ selector: 'Item', as: 'li' },
				{ selector: 'Box', as: 'div' },
				{ selector: 'Mark', as: 'b' },
			],
			rule: [{ tag, contents: [{ oneOrMore: selector }] }],
		});
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<Link><a href="b">b</a></Link>', 'a', '<a href="b">'],
	['<Link><button>b</button></Link>', 'button', '<button>'],
])(
	'[permitted-contents-378] what is given to a component is in the link that the component renders it in: %s',
	async (code, name, raw) => {
		const link = [{ name: 'href', value: 'a' }];
		const violations = async (contents: readonly PretenderContent[]) =>
			(
				await mlRuleTest(rule, code, {
					parser: { '.*': '@markuplint/jsx-parser' },
					pretenders: [{ selector: 'Link', as: { element: 'div', contents } }],
				})
			).violations;
		expect(await violations([{ element: 'a', attrs: link, contents: [{ slot: true }] }])).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: `The "a" element is a transparent model but also disallows the "${name}" element in this context`,
				raw,
			},
		]);
		expect(
			await violations([
				{ element: 'a', attrs: link, contents: [] },
				{ element: 'div', contents: [{ slot: true }] },
			]),
		).toStrictEqual([]);
	},
);

test('[permitted-contents-379] an element that a component renders on a condition is judged when what is given to the component is in it', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'More',
				as: {
					element: 'div',
					contents: [{ element: 'details', optional: true, contents: [{ slot: true as const }] }],
				},
			},
		],
	};
	expect((await mlRuleTest(rule, '<More />', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<More><summary>a</summary>b</More>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<More><p>a</p></More>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require an element. (Need "summary")',
			raw: '<More>',
		},
	]);
});

test('[permitted-contents-380] the elements next to each other in an expression of Astro are children of the element around it', async () => {
	const parser = { '.*': '@markuplint/astro-parser' };
	const list = '<dl>{terms.map(term => <dt>{term.a}</dt> <dd>{term.b}</dd>)}</dl>';
	expect((await mlRuleTest(rule, list, { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<ul>{a && <li>b</li><p>c</p>}</ul>', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "p" element is not allowed in the "ul" element in this context',
			raw: '<p>',
		},
	]);
});

test.each([
	['svelte', '<ul><svelte:element this={tag}><p>a</p></svelte:element></ul>'],
	['svelte', '<ul><svelte:component this={Item}><p>a</p></svelte:component></ul>'],
	['svelte', '<ul><svelte:self><p>a</p></svelte:self></ul>'],
	['pug', 'ul\n  #{tag}\n    p a'],
	['pug', 'ul\n  +item\n    p a'],
])(
	'[permitted-contents-396] what an element or a component of a name that is not known holds is no child of the element around it: %s %s',
	async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual([]);
	},
);

test('[permitted-contents-397] what an element of a name that is not known holds is judged by the elements that are around in any case', async () => {
	const message = 'The "a" element is a transparent model but also disallows the "a" element in this context';
	const svelte = '<a href="/"><svelte:element this={tag}><a href="/">b</a></svelte:element></a>';
	const pug = 'a(href="/")\n  +item\n    a(href="/") b';
	expect(
		(await mlRuleTest(rule, svelte, { parser: { '.*': '@markuplint/svelte-parser' } })).violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 40, message, raw: '<a href="/">' }]);
	expect((await mlRuleTest(rule, pug, { parser: { '.*': '@markuplint/pug-parser' } })).violations).toStrictEqual([
		{ severity: 'error', line: 3, col: 5, message, raw: 'a(href="/")' },
	]);
});

test.each([
	['jsx', '<svg>{a && <rect />}</svg>'],
	['jsx', '<svg><g>{a ? <circle /> : <><path /></>}</g></svg>'],
	['jsx', '<svg><foreignObject>{a.map(b => <div>{b}</div>)}</foreignObject></svg>'],
	['astro', '<svg><foreignObject>{a && <div>b</div>}</foreignObject></svg>'],
	['svelte', '<svg><foreignObject>{#if a}<div>b</div>{/if}</foreignObject></svg>'],
])('[permitted-contents-398] an element in a block of an svg is one of the svg (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each<readonly [string, readonly object[]]>([
	['<ul>{a.map(b => { return <li>{b}</li>; })}</ul>', []],
	['<ul>{a.map(b => { if (b) { return <li>{b}</li>; } return null; })}</ul>', []],
	[
		'<ul>{a.map(b => { return <p>{b}</p>; })}</ul>',
		[
			{
				severity: 'error',
				line: 1,
				col: 26,
				message: 'The "p" element is not allowed in the "ul" element in this context',
				raw: '<p>',
			},
		],
	],
])(
	'[permitted-contents-399] what a callback of `map` returns is in the element around the expression: %s',
	async (code, expected) => {
		expect((await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } })).violations).toStrictEqual(
			expected,
		);
	},
);

test.each([
	['<svg><template v-if="a"><rect /></template><template v-else><circle /></template></svg>'],
	['<svg><g><template v-if="a"><rect /></template></g></svg>'],
	['<math><template v-if="a"><mi>b</mi></template></math>'],
])('[permitted-contents-400] a template with `v-if` is not an element of its parent: %s', async html => {
	const parser = { '.*': '@markuplint/vue-parser' };
	const { violations } = await mlRuleTest(rule, `<template>${html}</template>`, { parser });
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-401] a template without a directive is an element of its parent', async () => {
	const parser = { '.*': '@markuplint/vue-parser' };
	const { violations } = await mlRuleTest(rule, '<template><svg><template><rect /></template></svg></template>', {
		parser,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "template" element is not allowed in the "svg" element in this context',
			raw: '<template>',
		},
	]);
});

test.each([
	['svelte', '<figure>{#if a}<p>b</p>{/if}<figcaption>c</figcaption></figure>'],
	['svelte', '<figure>{a}<figcaption>c</figcaption></figure>'],
	['svelte', '<dl>{#if a}<div><dt>b</dt><dd>c</dd></div>{/if}<div><dt>b</dt><dd>c</dd></div></dl>'],
	['vue', '<template><details><template v-if="a"><summary>b</summary></template>c</details></template>'],
	['astro', '<figure><p>b</p>{a && <figcaption>c</figcaption>}</figure>'],
	['ejs', '<figure><%- a %><figcaption>c</figcaption></figure>'],
	['ejs', '<dl><%- a %><div><dt>b</dt><dd>c</dd></div></dl>'],
])(
	'[permitted-contents-402] what comes after code has a place whatever the code renders (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test.each([
	[
		'svelte',
		'<figure>{#if a}<figcaption>b</figcaption>{/if}<p>c</p><figcaption>d</figcaption></figure>',
		55,
		'figcaption',
		'figure',
	],
	['svelte', '<figure><figcaption>b</figcaption>{a}<figcaption>d</figcaption></figure>', 38, 'figcaption', 'figure'],
	// The text before the `summary` takes its place, as in `<details>b<summary>`
	['svelte', '<details>{a}b<summary>c</summary></details>', 1, 'details', null],
	['ejs', '<table><%- a %><tbody></tbody><thead></thead></table>', 31, 'thead', 'table'],
])(
	'[permitted-contents-403] an element that has no place whatever the code before it renders is not allowed (%s: %s)',
	async (language, code, col, name, parent) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: parent
					? `The "${name}" element is not allowed in the "${parent}" element in this context`
					: 'Require an element. (Need "summary")',
				raw: `<${name}>`,
			},
		]);
	},
);

test.each([
	['svelte', '<picture>{#if a}<source srcset="b.png">{/if}<source srcset="c.png"></picture>', 1, 'an element', 'img'],
	['svelte', '<details>{#if a}<p>b</p>{:else}<p>c</p>{/if}</details>', 1, 'an element', 'summary'],
	['svelte', '<ruby>{#if a}b{/if}c</ruby>', 1, 'one or more elements', 'rt'],
	[
		'vue',
		'<template><details><template v-if="a"><p>b</p></template></details></template>',
		11,
		'an element',
		'summary',
	],
])(
	'[permitted-contents-404] an element that no branch has is missing (%s: %s)',
	async (language, code, col, required, name) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: `Require ${required}. (Need "${name}")`,
				raw: code.slice(col - 1, code.indexOf('>', col) + 1),
			},
		]);
	},
);

test.each([
	['svelte', '<ruby>a<rt>b</rt>{#if a}c{:else}d{/if}</ruby>', 1, 25, 'c'],
	['svelte', '<ruby>a<rt>b</rt>{#if a}c{/if}d</ruby>', 1, 25, 'c'],
	['pug', 'ruby\n  | a\n  rt b\n  if a\n    | c\n  else\n    | d', 5, 7, 'c'],
])(
	'[permitted-contents-405] a text that no branch has an rt after is not allowed (%s: %s)',
	async (language, code, line, col, raw) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([
			{
				severity: 'error',
				line,
				col,
				message: 'The text node is not allowed in the "ruby" element in this context',
				raw,
			},
		]);
	},
);

test.each([
	['svelte', '<ruby>a<rt>b</rt>{#if a}c<rt>d</rt>{:else}e{/if}</ruby>'],
	['svelte', '<ruby>a<rt>b</rt>{#if a}c{/if}</ruby>'],
	['svelte', '<ruby>a<rt>b</rt>{#if a}c{:else}d{/if}{@render e()}</ruby>'],
])(
	'[permitted-contents-406] a text that one of the branches has an rt after, or may have, is allowed (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test.each([
	['<button><template v-if="a"><a href="/">b</a></template></button>', 'a', 'button'],
	['<button><template v-if="a">b<span><a href="/">c</a></span></template></button>', 'a', 'button'],
	['<button><template v-if="a"><template v-if="b"><a href="/">c</a></template></template></button>', 'a', 'button'],
	['<select><option><template v-if="a"><button>b</button></template></option></select>', 'button', 'option'],
	['<header><template v-if="a"><footer>b</footer></template></header>', 'footer', 'header'],
	['<form><p>a</p><template v-if="a"><form>b</form></template></form>', 'form', 'form'],
	['<table><tr><th><template v-if="a"><h1>b</h1></template></th></tr></table>', 'h1', 'th'],
])(
	'[permitted-contents-407] what the element excludes at any depth is not allowed in a template of v-if (%s)',
	async (code, name, owner) => {
		const { violations } = await mlRuleTest(rule, `<template>${code}</template>`, {
			parser: { '.*': '@markuplint/vue-parser' },
		});
		expect(violations.map(({ message, raw }) => [message, raw])).toStrictEqual([
			[
				`The "${name}" element is not allowed in the "${owner}" element in this context`,
				name === 'a' ? '<a href="/">' : `<${name}>`,
			],
		]);
	},
);

test.each([
	['<a href="/"><template v-if="a"><button>b</button></template></a>', 'a', 'button', '<button>'],
	['<video><template v-if="a"><audio src="b"></audio></template></video>', 'video', 'audio', '<audio src="b">'],
	[
		'<video><source src="a"><template v-if="a"><p><audio src="b"></audio></p></template></video>',
		'video',
		'audio',
		'<audio src="b">',
	],
])(
	'[permitted-contents-408] nor what a transparent element excludes, whatever it takes before its transparent content (%s)',
	async (code, owner, name, raw) => {
		const { violations } = await mlRuleTest(rule, `<template><div>${code}</div></template>`, {
			parser: { '.*': '@markuplint/vue-parser' },
		});
		expect(violations.map(violation => [violation.message, violation.raw])).toStrictEqual([
			[
				`The "${owner}" element is a transparent model but also disallows the "${name}" element in this context`,
				raw,
			],
		]);
	},
);

test.each([
	['<button><template v-if="a"><a>b</a></template></button>'],
	['<button><template v-if="a"><a v-bind="b">c</a></template></button>'],
	['<button><template v-if="a"><X /></template></button>'],
	['<ruby><template v-if="a"><ruby>a<rt>b</rt></ruby></template><rt>c</rt></ruby>'],
	['<video><template v-if="a"><source src="b"><track src="c"><p>d</p></template></video>'],
])('[permitted-contents-409] what it does not exclude is allowed there (%s)', async code => {
	const { violations } = await mlRuleTest(rule, `<template><div>${code}</div></template>`, {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual([]);
});

/**
 * The attributes that are not known decide the content model of the element, which is evaluated once for each model that
 * it may have.
 */
describe('an element whose content model is not known, in a transparent element', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };

	test('[permitted-contents-410] what each of its models disallows is reported beside what the ancestor disallows', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><a href="/"><select v-bind="$attrs"><button>b</button><p>x</p></select></a></template>',
			vue,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 23,
				message:
					'The "a" element is a transparent model but also disallows the "select" element in this context',
				raw: '<select v-bind="$attrs">',
			},
			{
				severity: 'error',
				line: 1,
				col: 47,
				message: 'The "button" element is not allowed in the "select" element in this context',
				raw: '<button>',
			},
		]);
	});

	test('[permitted-contents-411] what is wrong in a sibling does not hide it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<slot><select {...p}><button>b</button><p>x</p></select><a><input/></a></slot>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 22,
				message: 'The "button" element is not allowed in the "select" element in this context',
				raw: '<button>',
			},
			{
				severity: 'error',
				line: 1,
				col: 60,
				message:
					'The "a" element is a transparent model but also disallows the "input" element in this context',
				raw: '<input/>',
			},
		]);
	});

	test.each([
		['<canvas {...p}><canvas {...p}><input/></canvas></canvas>'],
		['<canvas content={x}><canvas content={x}><input/></canvas></canvas>'],
		['<canvas {...p}><video controls {...p}>x</video></canvas>'],
	])('[permitted-contents-412] what one of its models allows is not reported: %s', async code => {
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});
});

describe('code whose text is known', () => {
	const notAllowed = (raw: string, col: number, owner: string) => [
		{
			severity: 'error' as const,
			line: 1,
			col,
			raw,
			message: `The text node is not allowed in the "${owner}" element in this context`,
		},
	];

	test.each([
		['jsx', '<ul>{"a"}<li>b</li></ul>', 5, '{"a"}', 'ul'],
		['jsx', '<ul><li>b</li>{"a"}</ul>', 15, '{"a"}', 'ul'],
		['svelte', '<ul>{"a"}<li>b</li></ul>', 5, '{"a"}', 'ul'],
		['astro', '<ul>{"a"}<li>b</li></ul>', 5, '{"a"}', 'ul'],
		['vue', '<template><ul>{{ "a" }}<li>b</li></ul></template>', 15, '{{ "a" }}', 'ul'],
	])(
		'[permitted-contents-417] is a text that the element may not allow (%s: %s)',
		async (language, code, col, raw, owner) => {
			const parser = { '.*': `@markuplint/${language}-parser` };
			expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(notAllowed(raw, col, owner));
		},
	);

	test.each([
		['jsx', '<ul>{" "}<li>b</li></ul>'],
		['jsx', '<ul>{null}<li>b</li>{""}</ul>'],
		['jsx', '<ul>{a}<li>b</li></ul>'],
		['jsx', '<p>{"a"}<b>b</b></p>'],
		['jsx', '<title>{"a"}</title>'],
		['svelte', '<ul>{" "}<li>b</li></ul>'],
		['vue', '<template><ul>{{ " " }}<li>b</li></ul></template>'],
	])(
		'[permitted-contents-418] is not reported where a text is allowed, or when it is blank (%s: %s)',
		async (language, code) => {
			const parser = { '.*': `@markuplint/${language}-parser` };
			expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
		},
	);
});

describe('a child that is not allowed in every branch', () => {
	const lint = async (language: string, code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } })).violations;

	test.each([
		['svelte', '<ul>{#if a}<p>a</p>{:else}<p>b</p>{/if}</ul>', [12, 27]],
		['svelte', '<ul>{#if a}<p>a</p>{:else if b}<p>b</p>{:else}<p>c</p>{/if}</ul>', [12, 32, 47]],
		['svelte', '<ul>{#await a}<p>a</p>{:then b}<p>b</p>{:catch c}<p>c</p>{/await}</ul>', [15, 32, 50]],
		// Whatever the others render
		['svelte', '<ul>{#if a}<p>a</p>{:else}<p>b</p>{/if}<Foo />{@render c()}</ul>', [12, 27]],
		[
			'vue',
			'<template><ul><template v-if="a"><p>a</p></template><template v-else><p>b</p></template></ul></template>',
			[34, 70],
		],
	])('[permitted-contents-419] is reported in each: %s: %s', async (language, code, cols) => {
		expect(await lint(language, code)).toStrictEqual(
			cols.map(col => ({
				severity: 'error',
				line: 1,
				col,
				message: 'The "p" element is not allowed in the "ul" element in this context',
				raw: '<p>',
			})),
		);
	});

	test.each([
		['<p><ins>{#if a}<div>a</div>{:else}<div>b</div>{/if}</ins></p>', [16, 35]],
		['<p><ins><del>{#if a}<div>a</div>{:else}<div>b</div>{/if}</del></ins></p>', [21, 40]],
		['<p><video>{#if a}<div>a</div>{:else}<div>b</div>{/if}</video></p>', [18, 37]],
	])('[permitted-contents-420] is reported in a transparent element: %s', async (code, cols) => {
		expect(await lint('svelte', code)).toStrictEqual(
			cols.map(col => ({
				severity: 'error',
				line: 1,
				col,
				message:
					'The "div" element is not allowed in the "p" element through the transparent model in this context',
				raw: '<div>',
			})),
		);
	});

	test('[permitted-contents-421] is reported when a transparent element disallows it', async () => {
		const code = '<div><a href="/">{#if a}<button>b</button>{:else}<button>c</button>{/if}</a></div>';
		expect(await lint('svelte', code)).toStrictEqual(
			[25, 50].map(col => ({
				severity: 'error',
				line: 1,
				col,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			})),
		);
	});

	test.each([
		'<ul>{#if a}<p>a</p>{/if}</ul>',
		'<ul>{#if a}<p>a</p>{:else}<li>b</li>{/if}</ul>',
		'<ul>{#if a}<p>a</p>{:else}<Foo />{/if}</ul>',
		'<ul>{#if a}<p>a</p>{:else}{b}{/if}</ul>',
		'<p><ins>{#if a}<div>a</div>{:else}<b>b</b>{/if}</ins></p>',
		'<div><ins>{#if a}<div>a</div>{:else}<div>b</div>{/if}</ins></div>',
		'<p><Foo>{#if a}<div>a</div>{:else}<div>b</div>{/if}</Foo></p>',
		'<div><video>{#if a}<source src="a">{:else}<track src="b">{/if}</video></div>',
		'<div><a href="/">{#if a}<button>b</button>{:else}c{/if}</a></div>',
		'<div><a href="/">{#if a}<Foo />{:else}<button>c</button>{/if}</a></div>',
	])('[permitted-contents-422] is not reported when a branch is right, or may be: %s', async code => {
		expect(await lint('svelte', code)).toStrictEqual([]);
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
		['vue', '<template><details v-html="a"></details></template>'],
		['vue', '<template><dl><div v-html="a"></div></dl></template>'],
		['vue', '<template><ruby v-html="a"></ruby></template>'],
		['jsx', '<html dangerouslySetInnerHTML={{__html:a}} />'],
		['alpine', '<details x-html="a"></details>'],
		['vue', '<template><ul v-html="a"><p>b</p></ul></template>'],
		['vue', '<template><option v-text="a"></option></template>'],
		['astro', '<details><Fragment set:html={b} /></details>'],
		['svelte', '<svelte:head><title>{a}</title></svelte:head>'],
		['svelte', '<details>{a}<summary>b</summary></details>'],
		['svelte', '<ruby>{a}<rt>b</rt></ruby>'],
		['pug', 'title= a'],
		['svelte', '<select><option>{a}</option></select>'],
		['jsx', '<details>{a}</details>'],
		['ejs', '<head><title><%= a %></title></head>'],
		['jsx', '<ul>{a ? "x" : ""}</ul>'],
	])(
		'[permitted-contents-423] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'vue',
			'<template><details v-text="a"></details></template>',
			[
				{
					severity: 'error',
					line: 1,
					col: 11,
					message: 'Require an element. (Need "summary")',
					raw: '<details v-text="a">',
				},
			],
		],
		[
			'jsx',
			'<details>{"a"}<summary>b</summary></details>',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "summary")', raw: '<details>' }],
		],
		[
			'jsx',
			'<picture>{"a"}<img src="a"/></picture>',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "img")', raw: '<picture>' }],
		],
		[
			'jsx',
			'<ruby>{"a"}</ruby>',
			[
				{
					severity: 'error',
					line: 1,
					col: 1,
					message: 'Require one or more elements. (Need "rt")',
					raw: '<ruby>',
				},
			],
		],
		[
			'vue',
			'<template><details>{{ a }}</details></template>',
			[
				{
					severity: 'error',
					line: 1,
					col: 11,
					message: 'Require an element. (Need "summary")',
					raw: '<details>',
				},
			],
		],
		[
			'svelte',
			'<details>{a}</details>',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "summary")', raw: '<details>' }],
		],
		[
			'ejs',
			'<details><%= a %></details>',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "summary")', raw: '<details>' }],
		],
		[
			'pug',
			'details= a',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "summary")', raw: 'details' }],
		],
		[
			'jsx',
			'<ul>{a ? "x" : "y"}</ul>',
			[
				{
					severity: 'error',
					line: 1,
					col: 5,
					message: 'The text node is not allowed in the "ul" element in this context',
					raw: '{a ? "x" : "y"}',
				},
			],
		],
		[
			'astro',
			'<ul>{a ? "x" : "y"}</ul>',
			[
				{
					severity: 'error',
					line: 1,
					col: 5,
					message: 'The text node is not allowed in the "ul" element in this context',
					raw: '{a ? "x" : "y"}',
				},
			],
		],
		[
			'svelte',
			'<ul>{#if a}<p/>{:else if b}<p/>{:else if c}<p/>{:else if d}<p/>{:else if e}<p/>{:else if f}<p/>{:else}<p/>{/if}</ul>',
			[
				{
					severity: 'error',
					line: 1,
					col: 12,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 28,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 44,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 60,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 76,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 92,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
				{
					severity: 'error',
					line: 1,
					col: 103,
					message: 'The "p" element is not allowed in the "ul" element in this context',
					raw: '<p/>',
				},
			],
		],
		[
			'pug',
			'ul= "a"',
			[
				{
					severity: 'error',
					line: 1,
					col: 3,
					message: 'The text node is not allowed in the "ul" element in this context',
					raw: '= "a"',
				},
			],
		],
	])(
		'[permitted-contents-424] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

describe('content that code or a slot may render', () => {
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
		['jsx', '<details children={x} />'],
		['jsx', '<details children={x}>\n</details>'],
		['astro', '<details>{a && <slot/>}</details>'],
		['jsx', '<details>{a && <slot/>}</details>'],
		['astro', '<details>{xs.map(x => <slot/>)}</details>'],
		['svelte', '<details><svelte:boundary><slot/></svelte:boundary></details>'],
		['svelte', '<details>{#if a}<slot/>{/if}</details>'],
		['svelte', '<details>{#each a as b}<slot/>{/each}</details>'],
	])(
		'[permitted-contents-425] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'jsx',
			'<ul children={x}><div>a</div></ul>',
			[
				{
					severity: 'error',
					line: 1,
					col: 18,
					message: 'The "div" element is not allowed in the "ul" element in this context',
					raw: '<div>',
				},
			],
		],
		[
			'jsx',
			'<details>{a && <b/>}</details>',
			[{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "summary")', raw: '<details>' }],
		],
	])(
		'[permitted-contents-426] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

describe('what a transparent element disallows is decided by that element alone', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } };

	const disallowed = (
		owner: string,
		name: string,
		raw: string,
		col: number,
		severity: 'error' | 'warning' = 'error',
	) => ({
		severity,
		line: 1,
		col,
		message: `The "${owner}" element is a transparent model but also disallows the "${name}" element in this context`,
		raw,
	});
	const notAllowed = (owner: string, name: string, raw: string, col: number) => ({
		severity: 'error' as const,
		line: 1,
		col,
		message: `The "${name}" element is not allowed in the "${owner}" element in this context`,
		raw,
	});

	test.each([
		['<canvas content={x}><div><input/></div></canvas>'],
		['<canvas {...props}><div><input/></div></canvas>'],
		['<canvas {...props}><div><ins><p><input/></p></ins></div></canvas>'],
		['<div>{a}<canvas {...props}><input/></canvas></div>'],
	])(
		'[permitted-contents-427] nothing is reported at any depth while the element may have a content model that allows it: %s',
		async code => {
			expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
		},
	);

	test('[permitted-contents-428] it is reported once at any depth when the content model is known', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas><div><p><input/></p></div></canvas>', jsx);
		expect(violations).toStrictEqual([disallowed('canvas', 'input', '<input/>', 17)]);
	});

	test.each([
		['div', true, 'error'],
		['div', { severity: 'warning' as const }, 'error'],
		['div', false, 'error'],
		['video', { severity: 'warning' as const }, 'warning'],
	] as const)(
		'[permitted-contents-429] it is reported once, with the setting of the element: that of "%s" is %o',
		async (selector, setting, severity) => {
			const code = '<ins><div>x</div><video><video></video></video></ins>';
			const { violations } = await mlRuleTest(rule, code, {
				nodeRule: [{ selector, rule: setting }],
			});
			expect(violations).toStrictEqual([disallowed('video', 'video', '<video>', 25, severity)]);
		},
	);

	test.each([
		['<video><audio></audio></video>'],
		['<video><p>a</p><audio></audio></video>'],
		['<video><p>a</p><ins><audio></audio></ins></video>'],
	])('[permitted-contents-430] nothing is reported when the rule is off for the element: %s', async code => {
		const { violations } = await mlRuleTest(rule, code, { nodeRule: [{ selector: 'video', rule: false }] });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['a component', svelte, '<a href="/"><X><a href="/">b</a></X></a>', 'a', '<a href="/">', 16],
		['a component', svelte, '<a href="/"><X><button>b</button></X></a>', 'button', '<button>', 16],
		[
			'an element whose name is not known',
			svelte,
			'<a href="/"><svelte:element this={t}><button>b</button></svelte:element></a>',
			'button',
			'<button>',
			38,
		],
		[
			'an element whose name is not known',
			vue,
			'<template><a href="/"><component :is="x"><button>b</button></component></a></template>',
			'button',
			'<button>',
			42,
		],
		[
			'a slot of a component',
			vue,
			'<template><a href="/"><X><template #x><button>b</button></template></X></a></template>',
			'button',
			'<button>',
			39,
		],
	])(
		'[permitted-contents-431] it is reported when it is given to %s that is the only child',
		async (_, config, code, name, raw, col) => {
			expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([disallowed('a', name, raw, col)]);
		},
	);

	test('[permitted-contents-432] what each content model that the element may have disallows is reported', async () => {
		expect((await mlRuleTest(rule, '<audio {...p}><audio/></audio>', jsx)).violations).toStrictEqual([
			disallowed('audio', 'audio', '<audio/>', 15),
		]);
		expect((await mlRuleTest(rule, '<audio {...p}><source/><audio/></audio>', jsx)).violations).toStrictEqual([
			disallowed('audio', 'audio', '<audio/>', 24),
		]);
		const value = [
			{
				tag: 'x-b',
				contents: [{ zeroOrMore: ['ins', 'b'] }],
				conditional: [{ condition: '[k]', contents: [{ zeroOrMore: ['ins', 'i'] }] }],
			},
		];
		const { violations } = await mlRuleTest(rule, '<x-b {...p}><ins><p>x</p></ins></x-b>', {
			...jsx,
			rule: { value },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 18,
				message:
					'The "p" element is not allowed in the "x-b" element through the transparent model in this context',
				raw: '<p>',
			},
		]);
	});

	test('[permitted-contents-433] a child that another entry of the content model takes is not disallowed', async () => {
		const config = {
			...svelte,
			rule: { value: [{ tag: 'x-b', contents: [{ zeroOrMore: 'b' }, { transparent: ':not(b)' }] }] },
		};
		expect((await mlRuleTest(rule, '<x-b><b>x</b></x-b>', config)).violations).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<x-b>{#if a}<b>x</b>{:else}<b>y</b>{/if}</x-b>', config)).violations,
		).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<x-b><i>x</i><b>y</b></x-b>', config)).violations).toStrictEqual([
			disallowed('x-b', 'b', '<b>', 14),
		]);
	});

	test('[permitted-contents-434] what is wrong in every branch of a sibling is reported beside it', async () => {
		const missing = await mlRuleTest(
			rule,
			'<a href="/"><button>b</button><dl>{#if a}<dt>x</dt>{:else}<dt>y</dt>{/if}</dl></a>',
			svelte,
		);
		expect(missing.violations).toStrictEqual([
			disallowed('a', 'button', '<button>', 13),
			{
				severity: 'error',
				line: 1,
				col: 31,
				message: 'Require one or more elements. (Need "dd")',
				raw: '<dl>',
			},
		]);
		const extra = await mlRuleTest(
			rule,
			'<a href="/"><button>b</button><ul>{#if a}<p>x</p>{:else}<p>y</p>{/if}</ul></a>',
			svelte,
		);
		expect(extra.violations).toStrictEqual([
			disallowed('a', 'button', '<button>', 13),
			notAllowed('ul', 'p', '<p>', 42),
			notAllowed('ul', 'p', '<p>', 57),
		]);
	});

	test('[permitted-contents-435] it is reported in a `template` and in a component that renders its children in the element', async () => {
		const template = await mlRuleTest(rule, '<video><video><template><b>a</b></template></video></video>');
		expect(template.violations).toStrictEqual([disallowed('video', 'video', '<video>', 8)]);
		const pretenders = [
			{
				selector: 'X',
				as: { element: 'div', contents: [{ element: 'video', contents: [{ slot: true as const }] }] },
			},
		];
		const component = await mlRuleTest(rule, '<div><X><audio></audio></X></div>', { ...svelte, pretenders });
		expect(component.violations).toStrictEqual([disallowed('video', 'audio', '<audio>', 9)]);
		const nested = await mlRuleTest(rule, '<div><X><ins><audio></audio></ins></X></div>', {
			...svelte,
			pretenders,
		});
		expect(nested.violations).toStrictEqual([disallowed('video', 'audio', '<audio>', 14)]);
	});

	test('[permitted-contents-436] the tag rule of a component decides for the component as it is written', async () => {
		const pretenders = [{ selector: 'x-a', as: 'div' }];
		const lint = async (...value: { tag: string; contents: { transparent: string }[] }[]) =>
			(await mlRuleTest(rule, '<x-a><audio></audio></x-a>', { pretenders, rule: { value } })).violations;
		expect(await lint()).toStrictEqual([]);
		expect(await lint({ tag: 'x-a', contents: [{ transparent: ':not(audio)' }] })).toStrictEqual([
			disallowed('x-a', 'audio', '<audio>', 6),
		]);
		expect(await lint({ tag: 'x-a', contents: [{ transparent: ':not(video)' }] })).toStrictEqual([]);
	});

	test('[permitted-contents-437] it is reported once, however many branches are evaluated', async () => {
		const config = { ...svelte, rule: { options: { evaluateConditionalChildNodes: true } } };
		const one = '<video>{#if a}a{:else}<video></video>{/if}<b>c</b></video>';
		expect((await mlRuleTest(rule, one, config)).violations).toStrictEqual([
			disallowed('video', 'video', '<video>', 23),
		]);
		const nest = `<video><video>${'<div><ins>{#if a}'.repeat(6)}<b>c</b>${'{:else}d{/if}</ins></div>'.repeat(6)}</video></video>`;
		expect((await mlRuleTest(rule, nest, config)).violations).toStrictEqual([
			disallowed('video', 'video', '<video>', 8),
		]);
	});

	test('[permitted-contents-438] elements that are nested 400 deep are read to the end', async () => {
		const { violations } = await mlRuleTest(rule, `${'<ins>'.repeat(400)}<li>a</li>${'</ins>'.repeat(400)}`);
		expect(violations).toStrictEqual([]);
		const inDiv = await mlRuleTest(rule, `<div>${'<ins>'.repeat(400)}<li>a</li>${'</ins>'.repeat(400)}</div>`);
		expect(inDiv.violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 2006,
				message:
					'The "li" element is not allowed in the "div" element through the transparent model in this context',
				raw: '<li>',
			},
		]);
	});

	test('[permitted-contents-439] of what is given to a component, the first that the element around it disallows is named', async () => {
		const pretenders = [
			{
				selector: 'Y',
				as: {
					element: 'div',
					contents: [{ element: 'video', contents: [{ element: 'b', contents: [{ slot: true as const }] }] }],
				},
			},
		];
		const { violations } = await mlRuleTest(rule, '<Y><Y><b>x</b><audio/></Y></Y>', { ...jsx, pretenders });
		expect(violations).toStrictEqual([
			notAllowed('b', 'div', '<Y>', 4),
			disallowed('video', 'video', '<Y>', 4),
			disallowed('video', 'audio', '<audio/>', 15),
		]);
	});
});

describe('what a component that is not known is given is not an attribute of the output', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	const pretenders = [
		{
			selector: 'Button',
			as: { element: 'button', contents: [{ element: 'span', contents: [{ slot: true as const }] }] },
		},
	];

	test.each([
		'<a href="/"><Icon tabIndex={-1} /></a>',
		'<a href="/"><b /><Icon tabIndex={-1} /></a>',
		'<a href="/"><div><Icon tabIndex={-1} /></div></a>',
		'<div><a href="/"><Icon tabIndex={-1} /></a></div>',
		'<button><span><Icon tabIndex={-1} /></span></button>',
		'<Button><Icon tabIndex={-1} /></Button>',
		'<a href="/">{a ? <Icon tabIndex={-1} /> : <b><Icon tabIndex={0} /></b>}</a>',
	])('[permitted-contents-441] nothing is reported of the component itself: %s', async code => {
		expect((await mlRuleTest(rule, code, { ...jsx, pretenders })).violations).toStrictEqual([]);
	});

	test('[permitted-contents-442] what is written in the component or beside it is reported', async () => {
		const lint = async (code: string) => (await mlRuleTest(rule, code, { ...jsx, pretenders })).violations;
		expect(await lint('<a href="/"><Icon tabIndex={-1}><button>b</button></Icon></a>')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 33,
				message:
					'The "a" element is a transparent model but also disallows the "button" element in this context',
				raw: '<button>',
			},
		]);
		expect(await lint('<button><span><Icon tabIndex={-1} /></span><div>b</div></button>')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 44,
				message: 'The "div" element is not allowed in the "button" element in this context',
				raw: '<div>',
			},
		]);
		expect(await lint('<Button><Icon tabIndex={-1} /><b tabIndex={0}>b</b></Button>')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 31,
				message: 'The "b" element is not allowed in the "button" element in this context',
				raw: '<b tabIndex={0}>',
			},
		]);
	});

	test.each([
		['<button><div><Icon tabIndex={-1} /></div></button>', 'div', '"button" element'],
		['<option><p><Icon tabIndex={-1} /></p></option>', 'p', '"option" element'],
		['<p><ins><div><Icon tabIndex={-1} /></div></ins></p>', 'div', '"p" element through the transparent model'],
	])(
		'[permitted-contents-447] an element that has no place is reported with it in it: %s',
		async (code, child, place) => {
			const { violations } = await mlRuleTest(rule, code, jsx);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 9,
					message: `The "${child}" element is not allowed in the ${place} in this context`,
					raw: `<${child}>`,
				},
			]);
		},
	);

	test('[permitted-contents-443] it is reported when a tag rule for the parent names it', async () => {
		const value = [{ tag: 'x-a', contents: [{ transparent: ':not(Icon)' }] }];
		const { violations } = await mlRuleTest(rule, '<x-a><Icon /></x-a>', { ...jsx, rule: { value } });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 6,
				message:
					'The "x-a" element is a transparent model but also disallows the "Icon" element in this context',
				raw: '<Icon />',
			},
		]);
	});
});

test('[permitted-contents-440] an option without a label takes text alone wherever it is in a datalist', async () => {
	// The HTML parser drops a `b` in a `select`
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	const { violations } = await mlRuleTest(
		rule,
		'<datalist><select><option><b>x</b></option></select></datalist>',
		jsx,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "b" element is not allowed in the "option" element in this context',
			raw: '<b>',
		},
	]);
	const outside = await mlRuleTest(rule, '<select><option><b>x</b></option></select>', jsx);
	expect(outside.violations).toStrictEqual([]);
});

describe('a transparent element is read in each way that the branches are rendered', () => {
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const svelte = {
		parser: { '.*': '@markuplint/svelte-parser' },
		specs: { '.*': '@markuplint/svelte-spec' },
		rule: { options: { evaluateConditionalChildNodes: true } },
	};

	test.each([
		['html', {}, '<ruby><b>1</b><ins>x<rt>y</rt></ins></ruby>'],
		['vue', vue, '<template><ruby><b v-if="a">1</b><i v-else>2</i><ins>x<rt>y</rt></ins></ruby></template>'],
		['vue', vue, '<template><ruby><ins><b v-if="a">1</b><i v-else>2</i><rt>y</rt></ins></ruby></template>'],
		['svelte', svelte, '<ruby>{#if a}<b>1</b>{:else}<i>2</i>{/if}<ins>x<rt>y</rt></ins></ruby>'],
	])(
		'[permitted-contents-444] a required child in it is not missing in the ways after the first (%s: %s)',
		async (_, config, code) => {
			expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
		},
	);

	test.each([
		'<ruby><ins>{#if a}x<rt>y</rt>{:else}<b>2</b>{/if}</ins></ruby>',
		'<ruby><ins><del>{#if a}x<rt>y</rt>{:else}<b>2</b>{/if}</del></ins></ruby>',
	])('[permitted-contents-445] a required child that is in one branch of it alone is missing: %s', async code => {
		const { violations } = await mlRuleTest(rule, code, svelte);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'Require one or more elements. (Need "rt")',
				raw: '<ruby>',
			},
		]);
	});
});

describe('what has no name or is not rendered is not asked of a transparent entry', () => {
	const vue = {
		parser: { '.*': '@markuplint/vue-parser' },
		specs: { '.*': '@markuplint/vue-spec' },
		pretenders: [{ selector: 'F', as: { element: '#fragment', contents: [{ slot: true as const }] } }],
	};

	test.each([
		['white space', {}, [{ optional: 'b' }, { transparent: ':not(b)' }], '<x-a>\n<b>1</b></x-a>'],
		['a comment', {}, [{ optional: 'b' }, { transparent: ':not(b)' }], '<x-a><!-- c --><b>1</b></x-a>'],
		[
			'a slot that a pretender does not tell',
			vue,
			[{ transparent: 'b' }],
			'<template><x-a><F><template #x><b>b</b></template></F></x-a></template>',
		],
		[
			'a slot that a pretender does not tell, in a transparent element',
			vue,
			[{ zeroOrMore: ['ins', 'b'] }],
			'<template><x-a><ins><F><template #x><b>b</b></template></F></ins></x-a></template>',
		],
	])('[permitted-contents-446] nothing is reported of %s', async (_, config, contents, code) => {
		const { violations } = await mlRuleTest(rule, code, {
			...config,
			rule: { value: [{ tag: 'x-a', contents }] },
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('a child that is wrong in one branch beside one that is wrong in all', () => {
	const svelte = {
		parser: { '.*': '@markuplint/svelte-parser' },
		rule: { options: { evaluateConditionalChildNodes: true } },
	};
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const through = ' through the transparent model';

	test.each<[string, object, string, [col: number, raw: string, name: string, place: string][]]>([
		[
			'svelte',
			svelte,
			'<div><ins><li>x</li></ins>{#if a}x{:else}<summary>y</summary>{/if}</div>',
			[
				[11, '<li>', 'li', `"div" element${through}`],
				[42, '<summary>', 'summary', '"div" element'],
			],
		],
		[
			'svelte',
			svelte,
			'<div><li>x</li>{#if a}x{:else}<summary>y</summary>{/if}</div>',
			[
				[6, '<li>', 'li', '"div" element'],
				[31, '<summary>', 'summary', '"div" element'],
			],
		],
		[
			'svelte',
			svelte,
			'<div><li>x</li><ins>{#if a}x{:else}<summary>y</summary>{/if}</ins></div>',
			[
				[6, '<li>', 'li', '"div" element'],
				[36, '<summary>', 'summary', `"div" element${through}`],
			],
		],
		[
			'vue',
			vue,
			'<template><div><ins><dt>x</dt></ins><p v-if="a">x</p><legend v-else>y</legend></div></template>',
			[
				[21, '<dt>', 'dt', `"div" element${through}`],
				[54, '<legend v-else>', 'legend', '"div" element'],
			],
		],
		// As without the branches: the first in each way that they are rendered
		[
			'svelte',
			svelte,
			'<ul><p>1</p><p>2</p>{#if a}<li>3</li>{:else}<li>4</li>{/if}</ul>',
			[[5, '<p>', 'p', '"ul" element']],
		],
		// What a child holds that has no place itself
		[
			'svelte',
			svelte,
			'<ul><ins>{#if a}<li>1</li>{:else}<p>2</p>{/if}</ins></ul>',
			[[5, '<ins>', 'ins', '"ul" element']],
		],
	])('[permitted-contents-448] is reported too (%s: %s)', async (_, config, code, expected) => {
		const { violations } = await mlRuleTest(rule, code, config);
		expect(violations).toStrictEqual(
			expected.map(([col, raw, name, place]) => ({
				severity: 'error',
				line: 1,
				col,
				message: `The "${name}" element is not allowed in the ${place} in this context`,
				raw,
			})),
		);
	});
});

describe('a transparent entry of a tag rule that is in a choice or in a group', () => {
	type Contents = Exclude<TagRule['contents'], boolean>;
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const T = (condition: string) => ({ transparent: condition });
	const choice = (...branches: readonly Contents[]) => [{ choice: branches }] as unknown as Contents;
	const lint = async (contents: Contents, code: string, config: object = {}, options: object = {}) => {
		const { violations } = await mlRuleTest(rule, code, {
			...config,
			rule: { value: [{ tag: 'x-a', contents }], options },
		});
		return violations.map(({ col, raw, message }) => `${col} ${raw}: ${message}`);
	};
	const disallows = (col: number, name: string) => [
		`${col} <${name}>: The "x-a" element is a transparent model but also disallows the "${name}" element in this context`,
	];
	const notAllowed = (col: number, name: string, place: string) => [
		`${col} <${name}>: The "${name}" element is not allowed in the "${place}" element through the transparent model in this context`,
	];
	const evaluated = { evaluateConditionalChildNodes: true };
	const phrasing = '#phrasing';

	test('[permitted-contents-449] what no branch takes is reported', async () => {
		const contents = choice([T(':not(b)')], [{ require: 'i' }]);
		expect(await lint(contents, '<x-a><b>x</b></x-a>')).toStrictEqual(disallows(6, 'b'));
		expect(await lint(contents, '<x-a><i>x</i><b>x</b></x-a>')).toStrictEqual(disallows(14, 'b'));
		expect(await lint(contents, '<x-a><u>x</u></x-a>')).toStrictEqual([]);
	});

	test('[permitted-contents-450] what a branch without the entry takes is not', async () => {
		expect(await lint(choice([T(':not(i)')], [{ require: 'i' }]), '<x-a><i>x</i></x-a>')).toStrictEqual([]);
		// In any order of the branches
		const contents = choice([{ require: 'i' }], [T(':not(b)')]);
		expect(await lint(contents, '<x-a><i>x</i></x-a>')).toStrictEqual([]);
		expect(await lint(contents, '<x-a><i>x</i><u>x</u></x-a>')).toStrictEqual([]);
		expect(await lint(contents, '<x-a><i>x</i><b>x</b></x-a>')).toStrictEqual(disallows(14, 'b'));
	});

	test('[permitted-contents-451] what the entry takes is judged in the element around', async () => {
		const contents = choice([T(':not(b)')], [{ require: 'i' }]);
		expect(await lint(contents, '<span><x-a><div>x</div></x-a></span>')).toStrictEqual(
			notAllowed(12, 'div', 'span'),
		);
		expect(await lint(contents, '<div><x-a><div>x</div></x-a></div>')).toStrictEqual([]);
		expect(await lint(contents, '<span><x-a><x-a><div>x</div></x-a></x-a></span>')).toStrictEqual(
			notAllowed(17, 'div', 'span'),
		);
	});

	test('[permitted-contents-452] but not when a branch without it takes the same', async () => {
		const contents = choice([T(':not(b)')], [{ require: 'div' }]);
		expect(await lint(contents, '<span><x-a><div>x</div></x-a></span>')).toStrictEqual([]);
	});

	test('[permitted-contents-453] a branch without the entry looks through the transparent elements in it', async () => {
		const contents = choice([{ oneOrMore: phrasing }], [T(':not(b)')]);
		expect(await lint(contents, '<x-a><ins><div>x</div></ins></x-a>')).toStrictEqual([]);
		expect(await lint(contents, '<x-a><ins><div>x</div></ins><b>x</b></x-a>')).toStrictEqual(disallows(29, 'b'));
	});

	test('[permitted-contents-454] another entry in the branch takes its children first', async () => {
		const contents = choice([{ zeroOrMore: 'source' }, T(':not(b)')], [{ require: 'i' }]);
		expect(await lint(contents, '<span><x-a><source src="a"><u>x</u></x-a></span>')).toStrictEqual([]);
		expect(await lint(contents, '<span><x-a><source src="a"><b>x</b></x-a></span>')).toStrictEqual(
			disallows(28, 'b'),
		);
	});

	test('[permitted-contents-455] in a group that is taken once at most', async () => {
		expect(await lint([{ require: [T(':not(b)')] }], '<x-a><b>x</b></x-a>')).toStrictEqual(disallows(6, 'b'));
		expect(await lint([{ optional: [T(':not(b)')] }], '<x-a><b>x</b></x-a>')).toStrictEqual(disallows(6, 'b'));
		expect(await lint([{ optional: [T(':not(b)')] }], '<span><x-a><div>x</div></x-a></span>')).toStrictEqual(
			notAllowed(12, 'div', 'span'),
		);
		// What a repeated one means is not defined
		expect(await lint([{ oneOrMore: [T(':not(b)')] }], '<x-a><b>x</b></x-a>')).toStrictEqual([]);
		const repeated = [{ oneOrMore: choice([T(':not(b)')], [{ require: 'b' }]) }];
		expect(await lint(repeated, '<x-a><i>x</i><b>x</b></x-a>')).toStrictEqual([]);
	});

	test('[permitted-contents-456] two of them take what either takes', async () => {
		for (const contents of [
			[T(':not(b, u)'), T(':not(i, u)')],
			choice([T(':not(b, u)'), T(':not(i, u)')], [{ require: 'a' }]),
		]) {
			expect(await lint(contents, '<x-a><b>x</b><i>x</i></x-a>')).toStrictEqual([]);
			expect(await lint(contents, '<x-a><b>x</b><u>x</u></x-a>')).toStrictEqual(disallows(14, 'u'));
		}
	});

	const either = choice([T(':not(i)')], [{ require: 'i' }]);
	test.each([
		['{#if a}<i>x</i>{:else}<u>x</u>{/if}', {}],
		['{#if a}<i>x</i>{:else}<u>x</u>{/if}', evaluated],
	])('[permitted-contents-457] each render may be taken by another branch: %s %j', async (content, options) => {
		expect(await lint(either, `<x-a>${content}</x-a>`, svelte, options)).toStrictEqual([]);
	});

	test('[permitted-contents-458] what no branch takes in every render is reported', async () => {
		const contents = choice([T(':not(b)')], [{ require: 'i' }]);
		const code = '<x-a>{#if a}<b>x</b>{:else}<b>y</b>{/if}</x-a>';
		expect(await lint(contents, code, svelte)).toStrictEqual([...disallows(13, 'b'), ...disallows(28, 'b')]);
		const one = '<x-a>{#if a}<b>x</b>{:else}<u>y</u>{/if}</x-a>';
		expect(await lint(contents, one, svelte)).toStrictEqual([]);
		expect(await lint(contents, one, svelte, evaluated)).toStrictEqual(disallows(13, 'b'));
	});

	test('[permitted-contents-459] only the renders that the entry takes are judged in the element around', async () => {
		const code = '<span><x-a>{#if a}<div>x</div>{:else}<i>x</i>{/if}</x-a></span>';
		expect(await lint(either, code, svelte)).toStrictEqual([]);
		expect(await lint(either, code, svelte, evaluated)).toStrictEqual(notAllowed(19, 'div', 'span'));
	});

	test('[permitted-contents-460] what a branch requires may be in a conditional block', async () => {
		const contents = choice([{ require: 'i' }, { require: 'u' }, { require: 's' }], [T(':not(i)')]);
		const code = '<x-a><i>x</i>{#if a}<u>x</u><s>x</s>{:else}<u>y</u><s>y</s>{/if}</x-a>';
		expect(await lint(contents, code, svelte)).toStrictEqual([]);
		expect(await lint(contents, code, svelte, evaluated)).toStrictEqual([]);
	});

	test('[permitted-contents-461] what is in a template of Vue is read for each branch', async () => {
		const code = '<template><x-a><template v-if="a"><b>x</b></template></x-a></template>';
		const excluded = T(':not(b, :has(b))');
		expect(await lint(choice([excluded], [{ optional: 'b' }]), code, vue)).toStrictEqual([]);
		expect(await lint(choice([excluded], [{ require: 'i' }]), code, vue)).toStrictEqual(disallows(35, 'b'));
	});

	test.each([
		['<i>x</i>{b}', [{ require: 'i' }, { require: 'u' }]],
		// A component is known by its name when a tag rule is written for the element
		['<i>x</i><Item />', [{ require: 'i' }, { require: 'Item' }]],
		['{b}<i>x</i>', [{ optional: 'u' }, { require: 'i' }]],
	] as [string, Contents][])(
		'[permitted-contents-462] what code renders may be what a branch requires: %s',
		async (content, branch) => {
			const contents = choice([T(':not(i)')], branch);
			expect(
				await lint(contents, `<div><x-a>${content}</x-a></div>`, jsx, { ignoreHasMutableChildren: true }),
			).toStrictEqual([]);
		},
	);

	test('[permitted-contents-463] branches whose tags are beside the children are not read together', async () => {
		const ejs = { parser: { '.*': '@markuplint/ejs-parser' } };
		const branches = (a: string, b: string) =>
			`<span><x-a><% if (a) { %>${a}<% } else { %>${b}<% } %></x-a></span>`;
		expect(await lint(either, branches('<i>x</i>', '<u>x</u>'), ejs)).toStrictEqual([]);
		const orDiv = choice([T(':not(i)')], [{ require: 'div' }]);
		expect(await lint(orDiv, branches('<div>x</div>', '<u>x</u>'), ejs)).toStrictEqual([]);
		expect(await lint(orDiv, branches('<div>x</div>', '<i>x</i>'), ejs)).toStrictEqual(disallows(52, 'i'));
	});

	test('[permitted-contents-464] the renders of a transparent child may be taken by different branches', async () => {
		const contents = choice(
			[{ require: 'ins' }, { require: 'i' }],
			[{ require: 'ins' }, { require: 'div' }],
			[T(':not(b)')],
		);
		const code = '<span><x-a><ins>{#if a}<i>x</i>{:else}<div>x</div>{/if}</ins></x-a></span>';
		expect(await lint(contents, code, svelte, evaluated)).toStrictEqual([]);
		expect(await lint(contents, '<span><x-a><ins><p>x</p></ins></x-a></span>')).toStrictEqual(
			notAllowed(17, 'p', 'span'),
		);
	});

	test('[permitted-contents-465] nor does the limit of the patterns make a branch fail', async () => {
		const group = { oneOrMore: [{ require: 'ins' }, { choice: [[{ require: 'i' }], [{ require: 'div' }]] }] };
		const contents = choice([group] as unknown as Contents, [T(':not(b)')]);
		const inserted = '<ins>{#if a}<i>x</i>{:else}<div>x</div>{/if}</ins>';
		const code = `<span><x-a>${inserted.repeat(12)}</x-a></span>`;
		expect(await lint(contents, code, svelte, evaluated)).toStrictEqual([]);
	});

	test('[permitted-contents-466] what is not known is decided by the option of each element', async () => {
		const either = choice([T(':not(b)')], [{ require: 'i' }, { require: 'div' }]);
		const { violations } = await mlRuleTest(rule, '<span><x-b><x-a><i>x</i>{b}<div>y</div></x-a></x-b></span>', {
			...jsx,
			rule: {
				value: [
					{ tag: 'x-a', contents: either },
					{ tag: 'x-b', contents: choice([T(':not(x-a, :has(div))')], [{ require: 'x-a' }]) },
				],
				options: { ignoreHasMutableChildren: false },
			},
			nodeRule: [{ selector: 'x-b', rule: { options: { ignoreHasMutableChildren: true } } }],
		});
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['vue', vue, '<template><div><x-a><i>x</i>{{ t }}</x-a></div></template>'],
		['vue', vue, '<template><div><x-a>{{ t }}</x-a></div></template>'],
		['svelte', svelte, '<div><x-a><i>x</i>{t}</x-a></div>'],
		['jsx', jsx, '<div><x-a><i>x</i>{`${t}`}</x-a></div>'],
	])(
		'[permitted-contents-467] code that renders a text is no element that a branch requires (%s: %s)',
		async (_, config, code) => {
			const contents = choice([{ require: 'i' }, { require: 'u' }], [T(':not(s)')]);
			expect(await lint(contents, code, config)).toStrictEqual([]);
			// But it may be the text that one requires
			const withText = choice([{ optional: 'i' }, { require: '#nonEmptyText' }], [T(':not(i)')]);
			expect(await lint(withText, code, config)).toStrictEqual([]);
		},
	);

	test('[permitted-contents-471] code whose values are told, and a component that a branch names, are known', async () => {
		const requiresBoth = [{ require: 'i' }, { require: 'u' }];
		for (const contents of [choice([T(':not(b)')], requiresBoth), choice(requiresBoth, [T(':not(b)')])]) {
			const code = '<div><x-a>{a ? <i>x</i> : <s>x</s>}</x-a></div>';
			expect(await lint(contents, code, jsx)).toStrictEqual([]);
		}
		const none = '<div><x-a>{a ? <></> : <u>x</u>}</x-a></div>';
		expect(await lint(choice([T(':not(b)')], [{ require: 'i' }]), none, jsx)).toStrictEqual([]);
		const named = choice([T(':not(b)')], [{ zeroOrMore: 'Foo' }, { require: 'i' }]);
		expect(await lint(named, '<div><x-a><Foo/></x-a></div>', jsx)).toStrictEqual([]);
		expect(await lint(named, '<div><x-a><Foo/></x-a></div>', svelte)).toStrictEqual([]);
		expect(await lint(named, '<template><div><x-a><Foo/></x-a></div></template>', vue)).toStrictEqual([]);
	});

	test('[permitted-contents-472] one node of a chain is rendered, a template among them', async () => {
		const inVue = (content: string) => `<template><x-a>${content}</x-a></template>`;
		for (const contents of [
			choice([T(':not(i)')], [{ require: 'i' }]),
			choice([{ require: 'i' }], [T(':not(i)')]),
		]) {
			for (const content of [
				'<i v-if="a">x</i><template v-else><i>y</i></template>',
				'<template v-if="a"><i>x</i></template><i v-else>y</i>',
				'<template v-if="a"><i>x</i></template> <template v-else-if="b"><i>y</i></template> <i v-else>z</i>',
			]) {
				expect(await lint(contents, inVue(content), vue)).toStrictEqual([]);
			}
		}
		const withOther = choice([{ optional: 'b' }, { require: 'div' }], [T(':not(b, i)')]);
		const content = '<b>x</b><template v-if="a"><div>x</div></template><template v-else><div>x</div></template>';
		expect(await lint(withOther, inVue(content), vue)).toStrictEqual([]);
		// Two chains are rendered together
		const two = '<template v-if="a"><i>x</i></template><template v-if="b"><u>y</u></template>';
		expect(await lint(choice([{ require: 'i' }, { require: 'u' }], [T(':not(i)')]), inVue(two), vue)).toStrictEqual(
			[],
		);
	});

	test('[permitted-contents-473] of two transparent branches, the one that takes more by itself is read', async () => {
		const other = T(':not(b)');
		for (const contents of [
			choice([other], [{ oneOrMore: 'source' }, other]),
			choice([{ oneOrMore: 'source' }, other], [other]),
		]) {
			const code = '<div><x-a><source src="a"><p>x</p></x-a></div>';
			expect(await lint(contents, code)).toStrictEqual([]);
			expect(await lint(contents, '<span><x-a><source src="a"><p>x</p></x-a></span>')).toStrictEqual(
				notAllowed(28, 'p', 'span'),
			);
		}
	});

	test('[permitted-contents-474] a child that is wrong in every render is reported beside a block that may have a required one', async () => {
		const contents = choice([T(':not(b)')], [{ require: 'i' }, { oneOrMore: phrasing }]);
		const code = (inBlock: string) => `<x-a><b>x</b>{#if a}${inBlock}{/if}</x-a>`;
		expect(await lint(contents, code('<u>x</u>'), svelte)).toStrictEqual(disallows(6, 'b'));
		expect(await lint([{ require: 'i' }, { zeroOrMore: 'u' }], code('<i>x</i>'), svelte)).toStrictEqual([
			'1 <x-a>: Require an element. (Need "i")',
		]);
	});

	test('[permitted-contents-475] a component is known by its name in the element that a tag rule is written for', async () => {
		const contents = choice([{ require: 'i' }, { require: 'div' }], [T(':not(b)')]);
		const code = '<span><x-a><Item/><div>x</div></x-a></span>';
		expect(await lint(contents, code, jsx)).toStrictEqual(notAllowed(19, 'div', 'span'));
		// Nor is it the `i` that a branch with its name requires
		const named = choice([{ zeroOrMore: 'Item' }, { require: 'i' }, { zeroOrMore: 'div' }], [T(':not(b)')]);
		expect(await lint(named, code, jsx)).toStrictEqual(notAllowed(19, 'div', 'span'));
	});

	test('[permitted-contents-478] a branch that takes the children by itself takes them in a choice', async () => {
		for (const [branch, code] of [
			[[{ oneOrMore: '#text' }], '<x-a></x-a>'],
			[[{ optional: 'b' }, { oneOrMore: '#text' }], '<x-a><b>x</b></x-a>'],
			[[T(':not(b)'), { oneOrMore: phrasing }], '<x-a><div>x</div><u>x</u></x-a>'],
		] as const) {
			expect(await lint([...branch], `<div>${code}</div>`)).toStrictEqual([]);
			const other = [T(':not(div, b)'), { require: 'i' }];
			expect(await lint(choice(other, [...branch]), `<div>${code}</div>`)).toStrictEqual([]);
			expect(await lint(choice([...branch], other), `<div>${code}</div>`)).toStrictEqual([]);
		}
	});

	test('[permitted-contents-479] a transparent entry takes what the entries before and after it leave', async () => {
		const both = [{ require: 'i' }, { require: 'u' }];
		for (const [contents, code] of [
			[[T(':not(b)'), { require: 'i' }, T('*')], '<u>1</u><i>2</i><u>3</u>'],
			[[T(':not(b)'), { require: 'i' }, T('*')], '<i>1</i><b>2</b><i>3</i>'],
			[[T('*'), { require: 'i' }, T(':not(b)')], '<i>1</i><b>2</b><i>3</i>'],
			[[{ optional: both }, T(':not(u)')], '<i>1</i><u>2</u>'],
			[[{ choice: [[{ require: 'i' }], both] }, T(':not(u)')], '<i>1</i><u>2</u>'],
			[[T(':not(b)'), { require: 'b' }], '<u>1</u><b>2</b>'],
		] as [Parameters<typeof lint>[0], string][]) {
			expect(await lint(contents, `<div><x-a>${code}</x-a></div>`)).toStrictEqual([]);
		}
		const between = [T(':not(b)'), { require: 'i' }, T(':not(s)')];
		expect(await lint(between, '<x-a><b>1</b><i>2</i><b>3</b><s>4</s></x-a>')).toStrictEqual([
			...disallows(6, 'b'),
			...disallows(30, 's'),
		]);
	});

	test('[permitted-contents-480] a branch that takes the children without what a condition renders is enough', async () => {
		const content = '<i>x</i><template v-if="a"><u>x</u></template>';
		for (const contents of [
			choice([{ require: 'i' }], [T(':not(i)')]),
			choice([T(':not(i)')], [{ require: 'i' }]),
		]) {
			expect(await lint(contents, `<template><x-a>${content}</x-a></template>`, vue)).toStrictEqual([]);
			expect(await lint(contents, '<x-a><i>x</i>{#if a}<u>x</u>{/if}</x-a>', svelte)).toStrictEqual([]);
		}
	});

	test('[permitted-contents-481] what a template of a loop holds is read for a branch', async () => {
		const contents = choice([{ require: 'i', min: 2 }], [T(':not(i)')]);
		const code = '<template><x-a><i>x</i><template v-for="a in b"><i>x</i></template></x-a></template>';
		expect(await lint(contents, code, vue)).toStrictEqual([]);
	});

	test('[permitted-contents-482] a block that may render nothing takes no place of a child', async () => {
		for (const [contents, code] of [
			[[{ optional: 'b' }, T(':not(b, i)')], '{#if a}<u>x</u>{/if}<b>x</b>'],
			[[T(':not(i)'), { require: 'div' }, T(':not(b)')], '<b>x</b>{#if a}<u>x</u>{/if}<div>x</div>'],
		] as [Parameters<typeof lint>[0], string][]) {
			expect(await lint(contents, `<span><x-a>${code}</x-a></span>`, svelte)).toStrictEqual([]);
		}
	});

	test('[permitted-contents-476] the texts and the code of a branch that has text only are one text', async () => {
		const { violations } = await mlRuleTest(rule, '<x-o><x-a>a{t}c</x-a></x-o>', {
			...svelte,
			rule: {
				value: [
					{ tag: 'x-o', contents: [{ require: 'x-a' }] },
					{ tag: 'x-a', contents: choice([{ require: '#text' }], [T(':not(b)')]) },
				],
			},
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('what is written in a tag rule', () => {
	test('[permitted-contents-468] a branch of a choice is an entry or an array of entries', async () => {
		const violations = async (choice: unknown, code: string) =>
			(
				await mlRuleTest(rule, code, {
					rule: { value: [{ tag: 'x-container', contents: [{ choice }] }] as unknown as TagRule[] },
				})
			).violations;
		const notAllowed = 'The "y-item" element is not allowed in the "x-container" element in this context';
		const tooMany = 'There is more content than it needs. The max number of elements required is one';
		for (const [choice, message] of [
			[[{ oneOrMore: 'x-item' }, { oneOrMore: 'y-item' }], notAllowed],
			[[[{ oneOrMore: 'x-item' }], [{ oneOrMore: 'y-item' }]], notAllowed],
			[
				[{ require: [{ choice: [{ oneOrMore: 'x-item' }, { oneOrMore: 'y-item' }] }] }, { require: 'z-item' }],
				tooMany,
			],
		] as const) {
			expect(await violations(choice, '<x-container><x-item></x-item></x-container>')).toStrictEqual([]);
			expect(await violations(choice, '<x-container><y-item></y-item></x-container>')).toStrictEqual([]);
			expect(
				await violations(choice, '<x-container><x-item></x-item><y-item></y-item></x-container>'),
			).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 31,
					message,
					raw: '<y-item>',
				},
			]);
		}
	});

	test('[permitted-contents-469] so is one of a conditional content model', async () => {
		const value = [
			{
				tag: 'x-a',
				contents: false,
				conditional: [{ condition: '[open]', contents: [{ choice: [{ require: 'i' }, { require: 'u' }] }] }],
			},
		] as unknown as TagRule[];
		expect((await mlRuleTest(rule, '<x-a open><u>x</u></x-a>', { rule: { value } })).violations).toStrictEqual([]);
	});

	test('[permitted-contents-470] nodes that are not rendered together are not wrong for that, however many there are', async () => {
		const config = {
			parser: { '.*': '@markuplint/svelte-parser' },
			rule: {
				value: [
					{
						tag: 'x-c',
						contents: [
							{ oneOrMore: [{ require: 'ins' }, { choice: [[{ require: 'i' }], [{ require: 'div' }]] }] },
						],
					},
				] as unknown as TagRule[],
				options: { evaluateConditionalChildNodes: true },
			},
		};
		const inserted = '<ins>{#if a}<i>x</i>{:else}<div>x</div>{/if}</ins>'.repeat(12);
		expect((await mlRuleTest(rule, `<x-c>${inserted}</x-c>`, config)).violations).toStrictEqual([]);
		// One that has no place in any render is told
		const code = `<x-c>${inserted}<s>x</s></x-c>`;
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: code.indexOf('<s>') + 1,
				message: 'The "s" element is not allowed in the "x-c" element in this context',
				raw: '<s>',
			},
		]);
	});

	test('[permitted-contents-477] a branch of a choice that takes some of the children gives way to one that takes all', async () => {
		const violations = async (code: string) =>
			(
				await mlRuleTest(rule, code, {
					rule: {
						value: [
							{ tag: 'x-a', contents: [{ choice: [[{ require: 'i' }], [{ oneOrMore: '#phrasing' }]] }] },
						],
					},
				})
			).violations;
		expect(await violations('<x-a><i>x</i><u>x</u></x-a>')).toStrictEqual([]);
		expect(await violations('<x-a><i>x</i><div>x</div></x-a>')).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 14,
				message: 'The "div" element is not allowed in the "x-a" element in this context',
				raw: '<div>',
			},
		]);
	});
});

test('[permitted-contents-483] :model(nonEmptyText) in the setting is #nonEmptyText', async () => {
	const violations = async (code: string) =>
		(
			await mlRuleTest(rule, code, {
				rule: { value: [{ tag: 'x-a', contents: [{ require: ':model(nonEmptyText)' }] }] },
			})
		).violations;
	expect(await violations('<x-a>text</x-a>')).toStrictEqual([]);
	expect(await violations('<x-a> </x-a>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require an element. (Need ":model(nonEmptyText)")',
			raw: '<x-a>',
		},
	]);
});

describe('the tree of the HTML parser', () => {
	const lint = async (code: string, config: object = {}) =>
		(await mlRuleTest(rule, code, { ...config })).violations.map(({ col, message }) => ({ col, message }));

	test.each([
		['<div><image src="a"></div>', 6, 'div'],
		['<div><IMAGE src="a"></div>', 6, 'div'],
		['<ul><image src="a"></ul>', 5, 'ul'],
	])(
		'[permitted-contents-487] no content model has an `image`, though the parser makes it an `img`: %s',
		async (code, col, parent) => {
			expect(await lint(code)).toStrictEqual([
				{
					col,
					message: `The "image" element is not allowed in the "${parent}" element in this context`,
				},
			]);
		},
	);

	test('[permitted-contents-488] it is not the transparent element around an `image` that disallows it', async () => {
		expect(await lint('<div><a href="#"><image src="a"></a></div>')).toStrictEqual([
			{
				col: 18,
				message:
					'The "image" element is not allowed in the "div" element through the transparent model in this context',
			},
		]);
	});

	test.each([
		['img', []],
		['*', []],
		['image', [{ col: 1, message: 'Require one or more elements. (Need "image")' }]],
	])(
		'[permitted-contents-490] a content model of the user takes an `image` as the element of the DOM: %s',
		async (oneOrMore, expected) => {
			const value = [{ tag: 'x-a', contents: [{ oneOrMore }] }];
			expect(await lint('<x-a><image src="a"></x-a>', { rule: { value } })).toStrictEqual(expected);
			// The model of another element is still that of the specification
			expect(await lint('<div><image src="a"></div>', { rule: { value } })).toHaveLength(1);
		},
	);

	test.each([
		'<details><table><summary>a</summary></table></details>',
		'<fieldset><table><legend>a</legend></table></fieldset>',
	])('[permitted-contents-489] what is moved out of a table is before it: %s', async code => {
		expect(await lint(code)).toStrictEqual([]);
	});
});

test.each([
	['vue', '<template><ul><Tmpl><b></b></Tmpl></ul></template>'],
	['vue', '<template><ul><Tmpl v-for="x in xs"><b></b></Tmpl></ul></template>'],
	['vue', '<template><ul><Tmpl v-if="x"><b></b></Tmpl></ul></template>'],
	['svelte', '<ul><Tmpl on:click={f}><b></b></Tmpl></ul>'],
	['vue', '<template><ul><Pass v-for="x in xs"><b></b></Pass></ul></template>', '<b>'],
])(
	'[permitted-contents-531] a directive of a component that stands for a template renders no content of it, unlike one that stands for a fragment (%s): %s',
	async (language, code, ...raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
			specs: { '.*': `@markuplint/${language}-spec` },
			pretenders: {
				data: [
					{ selector: 'Tmpl', as: { element: 'template', inheritAttrs: true } },
					{ selector: 'Pass', as: '#fragment' },
				],
			},
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

describe('an attribute of what the output does not have', () => {
	const lint = async (
		language: string,
		code: string,
		settings: Parameters<typeof mlRuleTest<TagRule[], Options>>[2] = {},
	) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
			...settings,
		});
		return violations.map(({ line, col, raw }) => ({ line, col, raw }));
	};

	test.each([
		['astro', '<button><span><slot tabindex="0"></slot></span></button>'],
		['vue', '<template><button><span><slot tabindex="0"></slot></span></button></template>'],
		['vue', '<template><button><span><template v-if="x" tabindex="0"></template></span></button></template>'],
	])('[permitted-contents-532] makes no element interactive (%s): %s', async (language, code) => {
		expect(await lint(language, code)).toStrictEqual([]);
	});

	test('[permitted-contents-533] is not one that a component does not pass on either', async () => {
		const pretenders = {
			data: [
				{ selector: 'Item', as: 'ul' },
				{ selector: 'Push', as: { element: 'button', attrs: [{ name: 'id', value: 'a' }] } },
			],
		};
		// The button has no slot of the name, so it is not told to hold the `ul`
		expect(await lint('astro', '<Push><Item slot="x" tabindex="0"></Item></Push>', { pretenders })).toStrictEqual(
			[],
		);
		expect(await lint('astro', '<Push><Item></Item></Push>', { pretenders })).toStrictEqual([
			{ line: 1, col: 7, raw: '<Item>' },
		]);
	});

	test('[permitted-contents-534] is not taken for one of what it holds', async () => {
		expect(await lint('astro', '<button><span><slot><b tabindex="0"></b></slot></span></button>')).toStrictEqual([
			{ line: 1, col: 21, raw: '<b tabindex="0">' },
		]);
	});

	test('[permitted-contents-535] a content model of the user finds a component by its name', async () => {
		const settings = {
			rule: { value: [{ tag: 'x-list', contents: [{ zeroOrMore: 'li:has(Icon)' }] }] },
			pretenders: { data: [{ selector: 'Icon', as: '#fragment' }] },
		};
		expect(await lint('jsx', '<x-list><li><Icon /></li></x-list>', settings)).toStrictEqual([]);
		expect(await lint('jsx', '<x-list><li><b /></li></x-list>', settings)).toStrictEqual([
			{ line: 1, col: 9, raw: '<li>' },
		]);
	});

	test.each([
		['<ul><li><slot tabindex="0"></slot></li></ul>', 'li:has([tabindex])', ['<ul>']],
		['<ul><Item><slot tabindex="0"></slot></Item></ul>', 'li:has([tabindex])', ['<ul>']],
		['<ul><Item><b tabindex="0"></b></Item></ul>', 'li:has([tabindex])', []],
		['<ul><Item><slot tabindex="0"></slot></Item></ul>', 'li:has(slot)', []],
		['<ul><Item tabindex="0"></Item></ul>', 'Item[tabindex]', []],
	])(
		'[permitted-contents-536] is not met by a content model of the user either: %s: %s',
		async (code, oneOrMore, raws) => {
			const violations = await lint('astro', code, {
				rule: { value: [{ tag: 'ul', contents: [{ oneOrMore }] }] },
				pretenders: { data: [{ selector: 'Item', as: 'li' }] },
			});
			expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
		},
	);
});

test.each([
	['<ul>{a.map(({ icon = <p>b</p> }) => <li>{icon}</li>)}</ul>', []],
	['<ul>{a.map(({ icon = <ul><p>b</p></ul> }) => <li>{icon}</li>)}</ul>', ['<p>']],
	// What the function returns is in it
	['<ul>{a.map(({ icon }) => <p>{icon}</p>)}</ul>', ['<p>']],
])(
	'[permitted-contents-537] JSX: the default of a parameter is not in the element that the function is written in: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, string[]]>([
	['<a href="#">a<template x-teleport="body"><a href="b">b</a></template></a>', []],
	['<button><template x-teleport="body"><a href="b">a</a></template>b</button>', []],
	['<button><template x-teleport.append="body"><a href="b">a</a></template>b</button>', []],
	['<button><template x-for="c in d"><a href="b">a</a></template>b</button>', ['<a href="b">']],
	['<button><template x-teleport="body" x-for="c in d"><a href="b">a</a></template>b</button>', ['<a href="b">']],
	['<template x-teleport="body"><button><a href="b">a</a></button></template>', ['<a href="b">']],
])(
	'[permitted-contents-541] what `x-teleport` renders is not in the elements that it is written in: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

describe('Markup that is given to code is not judged as a child of the element around the call', () => {
	const raws = async (parser: string, code: string) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
		return violations.map(({ raw }) => raw);
	};

	test.each([
		['erb', '<ul><%= content_tag(:li) do %><p>a</p><% end %></ul>'],
		['erb', '<ul><%= content_tag(:li) do %>a<% end %></ul>'],
		['erb', '<ul><%= content_tag :li do %><% if a %><p>a</p><% end %><% end %></ul>'],
		['erb', '<ul><% content_for :a do %><p>a</p><% end %></ul>'],
		['erb', '<ul><% def item(a) %><p>a</p><% end %></ul>'],
		['nunjucks', '<ul>{% call item() %}<p>a</p>{% endcall %}</ul>'],
		['nunjucks', '<ul>{% set a %}<p>a</p>{% endset %}</ul>'],
		['nunjucks', '<ul>{% item %}<p>a</p>{% enditem %}</ul>'],
		['astro', '<ul>{wrap(<p>a</p>)}</ul>'],
		['astro', '<ul>{renderAll(items, item => <p>a</p>)}</ul>'],
		['astro', '<ul>{wrap(<><p>a</p></>)}</ul>'],
		['astro', '<p>{t("a", { b: chunks => <div>{chunks}</div> })}</p>'],
	])('[permitted-contents-538] %s: %s', async (parser, code) => {
		expect(await raws(parser, code)).toStrictEqual([]);
	});

	test.each([
		['erb', '<ul><% items.each do |item| %><p>a</p><% end %></ul>', ['<p>']],
		['erb', '<ul><% cache a do %><p>a</p><% end %></ul>', ['<p>']],
		['erb', '<ul><% if a %><p>a</p><% end %></ul>', ['<p>']],
		['erb', '<ul><%= content_tag(:li) do %>a<% end %><p>a</p></ul>', ['<p>']],
		['nunjucks', '<ul>{% for a in b %}<p>a</p>{% endfor %}</ul>', ['<p>']],
		['nunjucks', '<ul>{% block a %}<p>a</p>{% endblock %}</ul>', ['<p>']],
		['nunjucks', '<ul>{% set a = 1 %}<p>a</p></ul>', ['<p>']],
		['astro', '<ul>{items.map(item => <p>a</p>)}</ul>', ['<p>']],
		['astro', '<ul>{items.flatMap(item => [<p>a</p>])}</ul>', ['<p>']],
		['astro', '<ul>{[<p>a</p>, a].filter(Boolean)}</ul>', ['<p>']],
		['astro', '<ul>{(() => <p>a</p>)()}</ul>', ['<p>']],
		['astro', '<ul>{a ? wrap(<b>a</b>) : <p>a</p>}</ul>', ['<p>']],
	])('[permitted-contents-539] %s: is a child where it is rendered in place: %s', async (parser, code, expected) => {
		expect(await raws(parser, code)).toStrictEqual(expected);
	});

	test.each([
		['erb', '<button><%= f do %><input><% end %></button>', ['<input>']],
		['erb', '<ul><%= f do %><ol><p>a</p></ol><% end %></ul>', ['<p>']],
		['nunjucks', '<button>{% call f() %}<input>{% endcall %}</button>', ['<input>']],
		['astro', '<button>{wrap(<input>)}</button>', ['<input>']],
	])('[permitted-contents-540] %s: is still in the elements around it: %s', async (parser, code, expected) => {
		expect(await raws(parser, code)).toStrictEqual(expected);
	});

	test.each([
		['ejs', '<ul><% item(() => { %><p>a</p><% }) %></ul>'],
		['ejs', '<ul><%- item({ a() { %><p>a</p><% } }) %></ul>'],
		['ejs', '<ul><% function item() { %><p>a</p><% } %></ul>'],
		['php', '<ul><?php item(function () { ?><p>a</p><?php }); ?></ul>'],
		['php', '<ul><?= item(static function () use ($a) { ?><p>a</p><?php }) ?></ul>'],
		['liquid', '<ul>{% capture a %}<p>a</p>{% endcapture %}</ul>'],
		['liquid', '<table>{% tablerow a in b %}<p>a</p>{% endtablerow %}</table>'],
		['liquid', '<p>{% form "a" %}<div>a</div>{% endform %}</p>'],
		['smarty', '<ul>{capture name="a"}<p>a</p>{/capture}</ul>'],
		['smarty', '<ul>{function name="a"}<p>a</p>{/function}</ul>'],
		['smarty', '<ul>{item}<p>a</p>{/item}</ul>'],
		['mustache', '<ul>{{#> layout}}<p>a</p>{{/layout}}</ul>'],
		['mustache', '<ul>{{#*inline "a"}}<p>a</p>{{/inline}}</ul>'],
		['mustache', '<ul>{{#link-to "a"}}<p>a</p>{{/link-to}}</ul>'],
		['pug', 'ul\n  mixin item\n    p a'],
		['pug', 'ul\n  - function item()\n    p a'],
		['pug', 'ul\n  - const item = () => {\n    p a\n  - }'],
		['pug', 'ul\n  include a.pug\n    p a'],
	])('[permitted-contents-545] %s: is not judged by the element around the code either: %s', async (parser, code) => {
		expect(await raws(parser, code)).toStrictEqual([]);
	});

	test.each([
		['ejs', '<ul><% items.forEach(item => { %><p>a</p><% }) %></ul>', '<p>'],
		['ejs', '<ul><% items.filter(a).reduce((b, c) => { %><p>a</p><% }, 0) %></ul>', '<p>'],
		['ejs', '<ul><% (() => { %><p>a</p><% })() %></ul>', '<p>'],
		['ejs', '<button><% item(() => { %><input><% }) %></button>', '<input>'],
		['php', '<ul><?php array_map(function ($a) { ?><p>a</p><?php }, $b); ?></ul>', '<p>'],
		['php', '<ul><?php foreach ($a as $b) { ?><p>a</p><?php } ?></ul>', '<p>'],
		['liquid', '<ul>{% paginate a by 5 %}<p>a</p>{% endpaginate %}</ul>', '<p>'],
		['liquid', '<ul>{% section "a" %}<p>a</p></ul>', '<p>'],
		['smarty', '<ul>{block name="a"}<p>a</p>{/block}</ul>', '<p>'],
		['smarty', '<ul>{strip}<p>a</p>{/strip}</ul>', '<p>'],
		['mustache', '<ul>{{$a}}<p>a</p>{{/a}}</ul>', '<p>'],
		['mustache', '<ul>{{#a}}<p>a</p>{{/a}}</ul>', '<p>'],
		['mustache', '<ul>{{#ifEquals a b}}<p>a</p>{{/ifEquals}}</ul>', '<p>'],
		['pug', 'ul\n  each a in b\n    p a', 'p'],
		['pug', 'ul\n  mixin item\n    ol\n      p a', 'p'],
		['pug', 'button\n  mixin item\n    input', 'input'],
		['astro', '<ul>{items.concat(<p>a</p>)}</ul>', '<p>'],
		['astro', '<ul>{items.reduce(add, <p>a</p>)}</ul>', '<p>'],
		['astro', '<ul>{await Promise.all(items.map(async item => <p>a</p>))}</ul>', '<p>'],
		['erb', '<ul><% items && items.each do |item| %><p>a</p><% end %></ul>', '<p>'],
		['erb', '<ul><% items.each.with_index(1) do |item, i| %><p>a</p><% end %></ul>', '<p>'],
		['nunjucks', '<ul>{% filter a %}<p>a</p>{% endfilter %}</ul>', '<p>'],
	])('[permitted-contents-546] %s: is judged where it is known to be: %s', async (parser, code, raw) => {
		expect(await raws(parser, code)).toStrictEqual([raw]);
	});

	test.each([
		'<ul>{items.map(({ icon = <p>a</p> }) => <li>{icon}</li>)}</ul>',
		'<ul>{items.map(item => { const icon = <p>a</p>; return <li>{icon}</li>; })}</ul>',
		'<ul>{items.map(item => { let icon; if (item) { icon = <p>a</p>; } return <li>{icon}</li>; })}</ul>',
		'<ul>{(() => { const icon = <p>a</p>; return <li>{icon}</li>; })()}</ul>',
		'<ul>{() => { const icon = <p>a</p>; return <li>{icon}</li>; }}</ul>',
		'<ul>{[<p>a</p>].map(icon => <li>{icon}</li>)}</ul>',
		'<dl>{items.map(({ icon = <b>a</b> }) => [<dt>{icon}</dt>, <dd>b</dd>])}</dl>',
	])('[permitted-contents-548] astro: is not judged where the expression does not render it: %s', async code => {
		expect(await raws('astro', code)).toStrictEqual([]);
	});

	test.each([
		// What the expression renders is judged as before
		['<ul>{items.map(({ icon = <p>a</p> }) => <div>{icon}</div>)}</ul>', ['<div>']],
		['<ul>{items.map(item => { const icon = <p>a</p>; return <div>{icon}</div>; })}</ul>', ['<div>']],
		['<ul>{items.map(({ row = <p>a</p> }) => row)}</ul>', ['<p>']],
		['<ul>{items.map(item => { const row = <p>a</p>; return row; })}</ul>', ['<p>']],
		['<ul>{items.map(item => { let row; if (item) { row = <p>a</p>; } return row; })}</ul>', ['<p>']],
		['<ul>{items.map(item => { if (item) { return <p>a</p>; } return <li>b</li>; })}</ul>', ['<p>']],
		['<ul>{() => { return <p>a</p>; }}</ul>', ['<p>']],
		// Whatever is around it is in the element that has the expression
		['<button>{items.map(({ icon = <input> }) => <b>{icon}</b>)}</button>', ['<input>']],
		['<button>{items.map(item => { const icon = <input>; return <b>{icon}</b>; })}</button>', ['<input>']],
		// It is not the child that the element has to have
		['<details>{(() => { const c = <summary>a</summary>; return <p>{c}</p>; })()}</details>', ['<details>']],
		['<dl>{items.map(({ icon = <i>a</i> }) => <dt>{icon}</dt>)}</dl>', ['<dl>']],
	])('[permitted-contents-549] astro: is judged as far as it is known where it is: %s', async (code, expected) => {
		expect(await raws('astro', code)).toStrictEqual(expected);
	});
});

describe('What an expression of JSX renders', () => {
	const raws = async (code: string) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
		return violations.map(({ raw }) => raw);
	};

	test.each([
		'<ul>{wrap(<p>a</p>)}</ul>',
		'<ul>{wrap(<><p>a</p></>)}</ul>',
		'<ul>{renderAll(items, item => <p>a</p>)}</ul>',
		'<p>{t.rich("a", { b: chunks => <div>{chunks}</div> })}</p>',
		'<p>{createPortal(<div>a</div>, document.body)}</p>',
		'<a href="a">{createPortal(<a href="b">b</a>, document.body)}</a>',
		'<ul>{items.map(item => wrap(<p>a</p>))}</ul>',
		'const wrap = a => <li>{a}</li>; const b = <ul>{wrap(<p>a</p>)}</ul>;',
	])(
		'[permitted-contents-542] is not judged by the element around the call when it is given to code: %s',
		async code => {
			expect(await raws(code)).toStrictEqual([]);
		},
	);

	test.each([
		['<ul>{items.map(item => <p>a</p>)}</ul>', '<p>'],
		['<ul>{[<p>a</p>, a].filter(Boolean)}</ul>', '<p>'],
		['<ul>{Array.from(items, item => <p>a</p>)}</ul>', '<p>'],
		['<ul>{(() => { return <p>a</p>; })()}</ul>', '<p>'],
		['const all = (a, f) => a.map(f); const b = <ul>{all(items, item => <p>a</p>)}</ul>;', '<p>'],
		['<ul>{items.map((item => <p>a</p>) as Render)}</ul>', '<p>'],
		['<ul>{items.map(async item => { return <p>a</p>; })}</ul>', '<p>'],
		['<ul>{await Promise.all(items.map(async item => <p>a</p>))}</ul>', '<p>'],
		['<ul>{Array(3).fill(<p>a</p>)}</ul>', '<p>'],
		['<button>{wrap(<input />)}</button>', '<input />'],
		['<p>{createPortal(<ul><b>a</b></ul>, document.body)}</p>', '<b>'],
	])('[permitted-contents-543] is judged where it is known to be: %s', async (code, raw) => {
		expect(await raws(code)).toStrictEqual([raw]);
	});

	test.each([
		['const f = () => { const a = <p>a</p>; return <ul>{a}</ul>; };', ['<p>']],
		['const a = <p>a</p>; const f = () => <ul>{a}</ul>;', ['<p>']],
		['const f = b => { const a = b ? <p>a</p> : null; return <ul>{a}</ul>; };', ['<p>']],
		['const a = () => <p>a</p>; const f = () => <ul>{a()}</ul>;', ['<p>']],
		['const a = b => <p>a</p>; const f = c => <ul>{c.map(a)}</ul>;', ['<p>']],
		['const f = c => { const a = []; for (const b of c) { a.push(<p>a</p>); } return <ul>{a}</ul>; };', ['<p>']],
		['const f = () => { const a = <a href="a">a</a>; return <a href="b">{a}</a>; };', ['<a href="a">']],
		['const f = () => { const a = <li>a</li>; return <ul>{a}</ul>; };', []],
		['const f = () => { const a = <p>a</p>; return <ul>{b(a)}</ul>; };', []],
	])('[permitted-contents-544] is judged where a variable or a function gives it: %s', async (code, expected) => {
		expect(await raws(code)).toStrictEqual(expected);
	});

	/** Each way to write that one of two elements is rendered */
	const choices: readonly (readonly [
		string,
		(a: string, b: string, inParent: (choice: string) => string) => string,
	])[] = [
		['in place', (a, b, inParent) => `const f = o => ${inParent(`o ? ${a} : ${b}`)};`],
		[
			'in a variable',
			(a, b, inParent) => `const f = o => { const s = o ? ${a} : ${b}; return ${inParent('s')}; };`,
		],
		[
			'in a variable that is given one after the other',
			(a, b, inParent) =>
				`const f = o => { let s; if (o) { s = ${a}; } else { s = ${b}; } return ${inParent('s')}; };`,
		],
		[
			'by a function',
			(a, b, inParent) =>
				`const s = o => { if (o) { return ${a}; } return ${b}; }; const f = o => ${inParent('s(o)')};`,
		],
		[
			'by a function with a switch',
			(a, b, inParent) =>
				`const s = o => { switch (o) { case 1: return ${a}; default: return ${b}; } }; const f = o => ${inParent('s(o)')};`,
		],
	];

	test.each(choices)(
		'[permitted-contents-547] one of two elements is rendered, as it is in place: %s',
		async (_, choose) => {
			const inDetails = (choice: string) => `<details>{${choice}}<p>c</p></details>`;
			expect(await raws(choose('<summary>a</summary>', '<summary>b</summary>', inDetails))).toStrictEqual([]);
			expect(await raws(choose('<summary>a</summary>', '<i>b</i>', inDetails))).toStrictEqual(['<details>']);
			const inTable = (choice: string) => `<table>{${choice}}<tbody /></table>`;
			expect(await raws(choose('<caption>a</caption>', '<caption>b</caption>', inTable))).toStrictEqual([]);
			const inList = (choice: string) => `<ul>{${choice}}</ul>`;
			expect(await raws(choose('<p>a</p>', '<div>b</div>', inList))).toStrictEqual(['<p>', '<div>']);
		},
	);
});

const LINK_IN_DIV = {
	severity: 'error',
	message: 'The "link" element is not allowed in the "div" element in this context',
	line: 1,
} as const;

// A link is allowed in the body by all of its keywords or by itemprop, not by the exact text of `rel`
// (https://html.spec.whatwg.org/multipage/semantics.html#allowed-in-the-body)
test.each([
	'<link rel="preload modulepreload" href="a" as="script">',
	'<link rel="preconnect dns-prefetch" href="https://example.com">',
	'<link rel=" preload " href="a" as="script">',
	'<link rel="Stylesheet PRELOAD" href="a" as="style">',
	'<link rel="pingback" href="a">',
	'<link rel="prefetch" href="a">',
	'<link rel="icon" itemprop="image" href="a">',
	'<LINK REL="preload" HREF="a" AS="script">',
])('[permitted-contents-550] a link that is allowed in the body: %s', async link => {
	const { violations } = await mlRuleTest(rule, `<div>${link}</div>`);
	expect(violations).toStrictEqual([]);
});

test.each([
	'<link rel="icon" href="a">',
	'<link rel="preload icon" href="a" as="script">',
	'<link rel="prerender" href="a">',
	'<link rel="" href="a">',
	'<link rel="   " href="a">',
])('[permitted-contents-551] a link that is not allowed in the body: %s', async link => {
	const { violations } = await mlRuleTest(rule, `<div>${link}</div>`);
	expect(violations).toStrictEqual([{ ...LINK_IN_DIV, col: 6, raw: link }]);
});

test.each([
	'<div><link rel={rel} href="a" /></div>',
	'<div><link {...props} rel="icon" /></div>',
	'<div><link rel="icon" {...props} /></div>',
	'<div><link rel={`preload ${rel}`} href="a" /></div>',
	'<div><link itemProp="image" rel="icon" href="a" /></div>',
])('[permitted-contents-552] a link that may be allowed in the body is not reported: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<div><link itemProp={undefined} rel="icon" href="a" /></div>',
		'<link itemProp={undefined} rel="icon" href="a" />',
	],
	['<div><link rel="icon" href="a" /></div>', '<link rel="icon" href="a" />'],
])('[permitted-contents-553] a link that the code cannot make allowed in the body: %s', async (code, raw) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations).toStrictEqual([{ ...LINK_IN_DIV, col: 6, raw }]);
});

test.each([
	['preload', []],
	['icon', [{ ...LINK_IN_DIV, col: 6, raw: '<MyLink />' }]],
])('[permitted-contents-554] a component that renders a link of rel="%s"', async (value, expected) => {
	const { violations } = await mlRuleTest(rule, '<div><MyLink /></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'MyLink', as: { element: 'link', attrs: [{ name: 'rel', value }] } }],
	});
	expect(violations).toStrictEqual(expected);
});

const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
const astro = { parser: { '.*': '@markuplint/astro-parser' } };

test.each([
	['<template><div><link :rel="x" href="a"></div></template>', vue, []],
	['<template><div><link v-bind="x" rel="icon" href="a"></div></template>', vue, []],
	[
		'<template><div><link :itemprop="undefined" rel="icon" href="a"></div></template>',
		vue,
		[{ ...LINK_IN_DIV, col: 16, raw: '<link :itemprop="undefined" rel="icon" href="a">' }],
	],
	['<div><link {rel} href="a"></div>', svelte, []],
	[
		'<div><link rel="icon {x}" href="a"></div>',
		svelte,
		[{ ...LINK_IN_DIV, col: 6, raw: '<link rel="icon {x}" href="a">' }],
	],
	['<div><link {...x} rel="icon" href="a" /></div>', astro, []],
])('[permitted-contents-555] a link in a component: %s', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

// MathML in HTML (https://html.spec.whatwg.org/multipage/embedded-content-other.html#mathml), and the content models of
// the RelaxNG schema of MathML 4 (https://github.com/w3c/mathml-schema/tree/main/mathml4/rnc)
const JSX = { parser: { '.*': '@markuplint/jsx-parser' } };

const notInMathML = (subject: string, parent: string, col: number, raw: string) => ({
	severity: 'error',
	line: 1,
	col,
	message: `The ${subject} is not allowed in the "${parent}" element in this context`,
	raw,
});

test.each([
	'<math><mi><b>a</b></mi></math>',
	'<math><mo><b>a</b></mo></math>',
	'<math><mn><b>a</b></mn></math>',
	'<math><ms><b>a</b></ms></math>',
	'<math><mtext><b>a</b></mtext></math>',
	'<math><mtext><svg></svg></mtext></math>',
	'<math><mtext>if <math><mi>n</mi></math></mtext></math>',
	'<math><mtext><input type="text" aria-label="a"></mtext></math>',
	'<math><mi><mglyph src="a.png" alt="a"></mglyph></mi></math>',
])('[permitted-contents-556] a token element has phrasing content of HTML, svg, math and mglyph: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><mtext><p>a</p></mtext></math>', '"p" element', 'mtext', 14, '<p>'],
	['<p><math><mtext><div>a</div></mtext></math></p>', '"div" element', 'mtext', 17, '<div>'],
	['<math><mi><mrow></mrow></mi></math>', '"mrow" element', 'mi', 11, '<mrow>'],
])(
	'[permitted-contents-557] a token element has no flow content and no MathML: %s',
	async (code, child, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(child, parent, col, raw)]);
	},
);

// React renders an element in MathML as one of MathML, `svg` too
test.each([
	['<math><mtext><svg></svg></mtext></math>', '"svg" element', 'mtext', 14, '<svg>'],
	['<math><mi><mrow /></mi></math>', '"mrow" element', 'mi', 11, '<mrow />'],
	['<math><mi><annotation>x</annotation></mi></math>', '"annotation" element', 'mi', 11, '<annotation>'],
	['<math><mi><ci>x</ci></mi></math>', '"ci" element', 'mi', 11, '<ci>'],
])('[permitted-contents-558] JSX renders MathML in a token element: %s', async (code, child, parent, col, raw) => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([notInMathML(child, parent, col, raw)]);
});

test.each([
	'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"><p>a</p><div>b</div></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="application/xhtml+xml"><img src="a.png" alt="a"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="image/svg+xml"><svg><circle /></svg></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="MathML-Content"><apply><sin /><ci>x</ci></apply></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="MathML-Presentation"><mrow><mi>x</mi></mrow></annotation-xml></semantics></math>',
])('[permitted-contents-559] annotation-xml has flow content of HTML, SVG and MathML: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-560] annotation-xml has no annotation', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<math><semantics><mi>x</mi><annotation-xml><annotation>x</annotation></annotation-xml></semantics></math>',
	);
	expect(violations).toStrictEqual([notInMathML('"annotation" element', 'annotation-xml', 44, '<annotation>')]);
});

test.each([
	'<math><apply><plus /><ci>x</ci><cn>1</cn></apply></math>',
	'<math><pi /></math>',
	'<math><set><cn>1</cn></set></math>',
	'<math><mrow><apply><sin /><ci>x</ci></apply></mrow></math>',
	'<math><mfrac><ci>a</ci><cn>2</cn></mfrac></math>',
	'<math><msup><ci>x</ci><cn>2</cn></msup></math>',
	'<math><semantics><apply><ci>f</ci></apply><annotation encoding="application/x-tex">f</annotation></semantics></math>',
])('[permitted-contents-561] Content MathML is in math, in semantics and in presentation elements: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><mrow><bvar></bvar></mrow></math>', '"bvar" element', 'mrow', 13, '<bvar>'],
	['<math><mrow><degree></degree></mrow></math>', '"degree" element', 'mrow', 13, '<degree>'],
])(
	'[permitted-contents-562] a qualifier of Content MathML is in no presentation element: %s',
	async (code, child, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(child, parent, col, raw)]);
	},
);

test.each([
	'<math><mstack><mn>1</mn></mstack></math>',
	'<math><mlongdiv><mn>1</mn><mn>2</mn><mn>3</mn></mlongdiv></math>',
	'<math><mmultiscripts><mi>x</mi><none /><mn>1</mn></mmultiscripts></math>',
])('[permitted-contents-563] the elementary math of MathML 4 and none: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><mrow><annotation>x</annotation></mrow></math>', '"annotation" element', 'mrow', 13, '<annotation>'],
	[
		'<math><msqrt><annotation-xml></annotation-xml></msqrt></math>',
		'"annotation-xml" element',
		'msqrt',
		14,
		'<annotation-xml>',
	],
	['<math><mrow><mtd></mtd></mrow></math>', '"mtd" element', 'mrow', 13, '<mtd>'],
	['<math><mrow><mprescripts></mprescripts></mrow></math>', '"mprescripts" element', 'mrow', 13, '<mprescripts>'],
	['<math><a href="/"><mtr></mtr></a></math>', '"mtr" element', 'a', 19, '<mtr>'],
	['<math><mrow>a</mrow></math>', 'text node', 'mrow', 13, 'a'],
	['<math>a</math>', 'text node', 'math', 7, 'a'],
])(
	'[permitted-contents-564] an element or text that a presentation element has no place for: %s',
	async (code, child, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(child, parent, col, raw)]);
	},
);

test.each([
	['<math>\n\t<mrow>\n\t\t<!-- a -->\n\t\t<mi>x</mi>\n\t</mrow>\n</math>', {}],
	['<math><mrow>{x}</mrow></math>', JSX],
	[
		'<template><math><mrow>{{ x }}</mrow></math></template>',
		{ parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
	],
	['<math><mrow>{x}</mrow></math>', { parser: { '.*': '@markuplint/svelte-parser' } }],
	['<math><mrow><%= x %></mrow></math>', { parser: { '.*': '@markuplint/ejs-parser' } }],
	['math\n  mrow= x\n', { parser: { '.*': '@markuplint/pug-parser' } }],
])('[permitted-contents-565] white space, comments and what code renders are no text: %s', async (code, config) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual([]);
});

// The compiler of Astro writes the braces in a math element out as they are
test.each([
	['<math><mrow>{x}</mrow></math>', { parser: { '.*': '@markuplint/astro-parser' } }, 13, '{x}'],
	['<math><mrow>{{ x }}</mrow></math>', {}, 13, '{{ x }}'],
])('[permitted-contents-566] braces that are output as they are: %s', async (code, config, col, raw) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual([notInMathML('text node', 'mrow', col, raw)]);
});

test.each([
	['<math><semantics></semantics></math>', 7, '<semantics>'],
	['<math><semantics><annotation>x</annotation></semantics></math>', 7, '<semantics>'],
	['<math><mfrac></mfrac></math>', 7, '<mfrac>'],
])('[permitted-contents-567] an expression that is required: %s', async (code, col, raw) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col,
			message: 'Require an element. (Need "mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
			raw,
		},
	]);
});

test.each([
	'<math><semantics><Formula /><annotation>x</annotation></semantics></math>',
	'<math><mfrac><Num /></mfrac></math>',
	'<math><mrow><Formula /></mrow></math>',
])('[permitted-contents-568] a component may render an expression: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-569] Pug: an annotation-xml of HTML has elements of HTML', async () => {
	const code = 'math\n  semantics\n    mi x\n    annotation-xml(encoding="text/html")\n      p a\n';
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/pug-parser' } });
	expect(violations).toStrictEqual([]);
});

// An HTML element is matched by its name, also where React renders it in MathML
test.each([
	'<math><mtext><span>a</span></mtext></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"><p>a</p></annotation-xml></semantics></math>',
])('[permitted-contents-570] JSX: an element of HTML by its name: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

test.each([
	'<math><semantics><mi>x</mi><annotation-xml encoding="TEXT/HTML">a <b>b</b></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"><a href="/">a</a></annotation-xml></semantics></math>',
])('[permitted-contents-571] an annotation-xml of HTML has text and elements of HTML: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<math><semantics><mi>x</mi><annotation-xml><button></button></annotation-xml></semantics></math>',
		'"button" element',
		'annotation-xml',
		44,
		'<button>',
	],
	[
		'<math><semantics><mi>x</mi><annotation-xml encoding="application/x-tex"><label></label></annotation-xml></semantics></math>',
		'"label" element',
		'annotation-xml',
		73,
		'<label>',
	],
	[
		'<math><semantics><mi>x</mi><annotation-xml encoding="MathML-Presentation">a</annotation-xml></semantics></math>',
		'text node',
		'annotation-xml',
		75,
		'a',
	],
])(
	'[permitted-contents-572] an annotation-xml of another encoding has no text and no element of HTML: %s',
	async (code, subject, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(subject, parent, col, raw)]);
	},
);

test.each(['<math><semantics><mi>x</mi><annotation-xml encoding={type}><p>a</p></annotation-xml></semantics></math>'])(
	'[permitted-contents-573] JSX: an encoding that code gives may be HTML: %s',
	async code => {
		const { violations } = await mlRuleTest(rule, code, JSX);
		expect(violations).toStrictEqual([]);
	},
);

test.each([
	'<math><mtext><a href="/">a</a></mtext></math>',
	'<math><mtext><b><a href="/">a</a></b></mtext></math>',
	'<math><mi><a href="/"><span>a</span></a></mi></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"><a href="/">a</a></annotation-xml></semantics></math>',
])('[permitted-contents-574] JSX: a link where the content of HTML is, is as the link of HTML: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><mrow><a href="/">b</a></mrow></math>', 'text node', 'a', 25, 'b'],
	['<math><mtext><math><mrow><a href="/">b</a></mrow></math></mtext></math>', 'text node', 'a', 38, 'b'],
])(
	'[permitted-contents-575] JSX: a link among the elements of presentation has no text: %s',
	async (code, subject, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, JSX);
		expect(violations).toStrictEqual([notInMathML(subject, parent, col, raw)]);
	},
);

test.each([['<math><a href="/">b</a></math>', 'text node', 'a', 19, 'b']])(
	'[permitted-contents-576] the link of MathML has no text: %s',
	async (code, subject, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(subject, parent, col, raw)]);
	},
);

test.each([
	'<math><maction><apply></apply><ci>x</ci></maction></math>',
	'<math><menclose><apply></apply><ci>x</ci></menclose></math>',
	'<math><merror><apply></apply><ci>x</ci></merror></math>',
	'<math><mfenced><apply></apply><ci>x</ci></mfenced></math>',
	'<math><mpadded><apply></apply><ci>x</ci></mpadded></math>',
	'<math><mphantom><apply></apply><ci>x</ci></mphantom></math>',
	'<math><mstyle><apply></apply><ci>x</ci></mstyle></math>',
	'<math><msqrt><apply></apply><ci>x</ci></msqrt></math>',
	'<math><a><apply></apply><ci>x</ci></a></math>',
	'<math><mtable><mtr><mtd><ci>x</ci></mtd></mtr></mtable></math>',
	'<math><mroot><ci>x</ci><ci>x</ci></mroot></math>',
	'<math><msubsup><ci>x</ci><ci>x</ci><ci>x</ci></msubsup></math>',
	'<math><munder><ci>x</ci><ci>x</ci></munder></math>',
	'<math><mover><ci>x</ci><ci>x</ci></mover></math>',
	'<math><munderover><ci>x</ci><ci>x</ci><ci>x</ci></munderover></math>',
])('[permitted-contents-577] each element of presentation has Content MathML: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<math><maction><annotation></annotation></maction></math>',
		'"annotation" element',
		'maction',
		16,
		'<annotation>',
	],
	[
		'<math><menclose><annotation></annotation></menclose></math>',
		'"annotation" element',
		'menclose',
		17,
		'<annotation>',
	],
	['<math><merror><annotation></annotation></merror></math>', '"annotation" element', 'merror', 15, '<annotation>'],
	[
		'<math><mfenced><annotation></annotation></mfenced></math>',
		'"annotation" element',
		'mfenced',
		16,
		'<annotation>',
	],
	[
		'<math><mpadded><annotation></annotation></mpadded></math>',
		'"annotation" element',
		'mpadded',
		16,
		'<annotation>',
	],
	[
		'<math><mphantom><annotation></annotation></mphantom></math>',
		'"annotation" element',
		'mphantom',
		17,
		'<annotation>',
	],
	['<math><mstyle><annotation></annotation></mstyle></math>', '"annotation" element', 'mstyle', 15, '<annotation>'],
	['<math><msqrt><annotation></annotation></msqrt></math>', '"annotation" element', 'msqrt', 14, '<annotation>'],
	[
		'<math><mtable><mtr><mtd><annotation></annotation></mtd></mtr></mtable></math>',
		'"annotation" element',
		'mtd',
		25,
		'<annotation>',
	],
])(
	'[permitted-contents-578] no element of presentation has an annotation: %s',
	async (code, subject, parent, col, raw) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([notInMathML(subject, parent, col, raw)]);
	},
);

test('[permitted-contents-579] semantics: the expression is before the annotations', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<math><semantics><annotation>a</annotation><mi>x</mi></semantics></math>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'Require an element. (Need "mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
			raw: '<semantics>',
		},
	]);
});

test.each([
	[
		'<math><semantics><mi>x</mi><annotation>a</annotation><mi>y</mi></semantics></math>',
		'"mi" element',
		'semantics',
		54,
		'<mi>',
	],
	['<math><semantics><mi>x</mi><mi>y</mi></semantics></math>', '"mi" element', 'semantics', 28, '<mi>'],
])('[permitted-contents-580] semantics has one expression: %s', async (code, subject, parent, col, raw) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([notInMathML(subject, parent, col, raw)]);
});

test('[permitted-contents-581] an empty hgroup requires one of the headings', async () => {
	const { violations } = await mlRuleTest(rule, '<hgroup></hgroup>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Require an element. (Need "h1, h2, h3, h4, h5, h6")',
			raw: '<hgroup>',
		},
	]);
});

test.each([
	'<template><math><semantics><mi>x</mi><annotation-xml :encoding="t"><p>a</p></annotation-xml></semantics></math></template>',
	'<template><math><semantics><mi>x</mi><annotation-xml :encoding="\'text/html\'"><p>a</p></annotation-xml></semantics></math></template>',
])('[permitted-contents-582] Vue: a bound encoding that may be HTML: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/vue-parser' },
		specs: { '.*': '@markuplint/vue-spec' },
	});
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-583] JSX: a link of MathML in an expression in an annotation-xml of HTML has no text', async () => {
	const code =
		'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"><math><mrow><a href="/">b</a></mrow></math></annotation-xml></semantics></math>';
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([notInMathML('text node', 'a', 89, 'b')]);
});

test.each([
	'<math><mtext><math><mi><a href="/">a</a></mi></math></mtext></math>',
	'<math><mtext><a href="/"><b>a</b></a></mtext></math>',
])('[permitted-contents-584] JSX: a link in a math that a token element has: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

test('[permitted-contents-585] JSX: a link of MathML in a fragment of a token element has no text', async () => {
	const { violations } = await mlRuleTest(rule, '<><mi><math><mrow><a href="/">b</a></mrow></math></mi></>', JSX);
	expect(violations).toStrictEqual([notInMathML('text node', 'a', 31, 'b')]);
});

test.each([
	'<math><mmultiscripts><mi>x</mi></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mn>1</mn><mn>2</mn><mn>3</mn><none></none></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mprescripts></mprescripts><none></none><mn>1</mn></mmultiscripts></math>',
	'<math><mmultiscripts><ci>x</ci><mn>1</mn><mn>2</mn><mprescripts></mprescripts><mn>3</mn><mn>4</mn></mmultiscripts></math>',
])('[permitted-contents-586] mmultiscripts: a base and its scripts: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<math><mmultiscripts></mmultiscripts></math>',
		'Require an element. (Need "mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
		7,
		'<mmultiscripts>',
	],
	[
		'<math><mmultiscripts><none></none></mmultiscripts></math>',
		'Require an element. (Need "mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
		7,
		'<mmultiscripts>',
	],
	[
		'<math><mmultiscripts><mi>x</mi><mprescripts></mprescripts><mprescripts></mprescripts></mmultiscripts></math>',
		'The "mprescripts" element is not allowed in the "mmultiscripts" element in this context',
		59,
		'<mprescripts>',
	],
])('[permitted-contents-587] mmultiscripts: what the schema does not take: %s', async (code, message, col, raw) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw }]);
});

test.each([
	'<math><mmultiscripts><mi>x</mi>{scripts}</mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><Scripts /></mmultiscripts></math>',
	'<math><mmultiscripts>{parts}</mmultiscripts></math>',
])('[permitted-contents-588] JSX: code may render the scripts of mmultiscripts: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

// > MultiScriptExpression = (MathExpression|none),(MathExpression|none)
// @see https://github.com/w3c/mathml-schema/blob/main/mathml4/rnc/mathml4-core.rnc
test.each([
	'<math><mmultiscripts><mi>x</mi><mn>1</mn></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mn>1</mn><mn>2</mn><mn>3</mn></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mprescripts></mprescripts><mn>1</mn></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mn>1</mn><mprescripts></mprescripts><mn>2</mn><mn>3</mn></mmultiscripts></math>',
])('[permitted-contents-589] mmultiscripts: a script without its partner: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message:
				'Require an element. (Need "mml|none, mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
			raw: '<mmultiscripts>',
		},
	]);
});

test.each([
	'<math><mmultiscripts><mi>x</mi><mn>1</mn><mn>2</mn></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mprescripts></mprescripts></mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mn>1</mn><mn>2</mn><mprescripts></mprescripts><mn>3</mn><mn>4</mn></mmultiscripts></math>',
])('[permitted-contents-590] mmultiscripts: scripts in pairs: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	'<math><mmultiscripts><mi>x</mi>{a.map(n => <mn key={n}>{n}</mn>)}</mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mn>1</mn>{a.map(n => <mn key={n}>{n}</mn>)}</mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi>{a.map(n => <><mn>{n}</mn><mn>{n}</mn></>)}</mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi><mprescripts />{a.map(n => <mn key={n}>{n}</mn>)}</mmultiscripts></math>',
	'<math><mmultiscripts><mi>x</mi>{a.map(n => <mn key={n}>{n}</mn>)}<mprescripts />{b.map(n => <mn key={n}>{n}</mn>)}</mmultiscripts></math>',
])('[permitted-contents-591] JSX: a loop may render the scripts of mmultiscripts in pairs: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([]);
});

test.each([
	[
		'<math><mmultiscripts><mi>x</mi><mn>1</mn>{a.map(n => <><mn>{n}</mn><mn>{n}</mn></>)}</mmultiscripts></math>',
		'Require an element. (Need "mml|none, mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
		7,
		'<mmultiscripts>',
	],
	[
		'<math><mmultiscripts>{a.map(n => <mprescripts key={n} />)}</mmultiscripts></math>',
		'Require an element. (Need "mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
		7,
		'<mmultiscripts>',
	],
	[
		'<math><mmultiscripts><mi>x</mi>{a.map(n => <button key={n} />)}</mmultiscripts></math>',
		'The "button" element is not allowed in the "mmultiscripts" element in this context',
		44,
		'<button key={n} />',
	],
])('[permitted-contents-592] JSX: what no number of repetitions makes right: %s', async (code, message, col, raw) => {
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw }]);
});

test.each([
	[
		'@markuplint/vue-parser',
		'<template><math><mmultiscripts><mi>x</mi><mn v-for="n in a">{{ n }}</mn></mmultiscripts></math></template>',
	],
	[
		'@markuplint/svelte-parser',
		'<math><mmultiscripts><mi>x</mi>{#each a as n}<mn>{n}</mn>{/each}</mmultiscripts></math>',
	],
])('[permitted-contents-593] %s: a loop may render the scripts of mmultiscripts in pairs', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><mmultiscripts><mi>x</mi><button></button></mmultiscripts></math>', 32, '<button>', 'button'],
	['<math><mmultiscripts><mi>x</mi><mn>1</mn><mn>2</mn><mtd></mtd></mmultiscripts></math>', 52, '<mtd>', 'mtd'],
	[
		'<math><mmultiscripts><mi>x</mi><mprescripts></mprescripts><mn>1</mn><mn>2</mn><button></button></mmultiscripts></math>',
		79,
		'<button>',
		'button',
	],
])(
	'[permitted-contents-594] mmultiscripts: what has no place is told of, not a missing script: %s',
	async (code, col, raw, name) => {
		const { violations } = await mlRuleTest(rule, code);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: `The "${name}" element is not allowed in the "mmultiscripts" element in this context`,
				raw,
			},
		]);
	},
);

test('[permitted-contents-595] JSX: the node that no number of repetitions gives a place is told of', async () => {
	const code =
		'<math><mmultiscripts><mi>x</mi>{a.map(n => <mn key={n} />)}<mprescripts /><button /></mmultiscripts></math>';
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 75,
			message: 'The "button" element is not allowed in the "mmultiscripts" element in this context',
			raw: '<button />',
		},
	]);
});

// One element is told of for each branch, the first that has no place, as by every content model
test('[permitted-contents-596] JSX: what has no place in mmultiscripts is told of in another branch too', async () => {
	const code = '<math><mmultiscripts><mi>x</mi><button />{a ? <mtd /> : <mtr />}</mmultiscripts></math>';
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "button" element is not allowed in the "mmultiscripts" element in this context',
			raw: '<button />',
		},
		{
			severity: 'error',
			line: 1,
			col: 57,
			message: 'The "mtr" element is not allowed in the "mmultiscripts" element in this context',
			raw: '<mtr />',
		},
	]);
});

test('[permitted-contents-597] JSX: a loop counts as repeated in a content model with a transparent entry too', async () => {
	const options = {
		...JSX,
		rule: [
			{
				tag: 'x-list',
				contents: [
					{ oneOrMore: [{ require: 'x-term' }, { require: 'x-term' }] },
					{ transparent: ':not(x-no)' },
				],
			},
		],
	};
	expect(
		(await mlRuleTest(rule, '<x-list>{a.map(n => <x-term key={n} />)}</x-list>', options)).violations,
	).toStrictEqual([]);
	// Without the loop, the group lacks its second element
	expect((await mlRuleTest(rule, '<x-list><x-term /></x-list>', options)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, message: 'Require an element. (Need "x-term")', raw: '<x-list>' },
	]);
});

const EJS = { parser: { '.*': '@markuplint/ejs-parser' } };

test('[permitted-contents-598] EJS: a loop renders its content one or more times', async () => {
	const pair = '<math><mmultiscripts><mi>x</mi><% for (const n of a) { %><mn>1</mn><% } %></mmultiscripts></math>';
	expect((await mlRuleTest(rule, pair, EJS)).violations).toStrictEqual([]);
	const odd =
		'<math><mmultiscripts><mi>x</mi><mn>0</mn><% for (const n of a) { %><mn>1</mn><mn>2</mn><% } %></mmultiscripts></math>';
	expect((await mlRuleTest(rule, odd, EJS)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message:
				'Require an element. (Need "mml|none, mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
			raw: '<mmultiscripts>',
		},
	]);
});

test('[permitted-contents-599] mmultiscripts: a comment between scripts is not a script', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<math><mmultiscripts><mi>x</mi><mn>1</mn><!-- d --></mmultiscripts></math>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message:
				'Require an element. (Need "mml|none, mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")',
			raw: '<mmultiscripts>',
		},
	]);
});

const VUE = { parser: { '.*': '@markuplint/vue-parser' } };
const SVELTE = { parser: { '.*': '@markuplint/svelte-parser' } };
const scripts = (inner: string) => `<math><mmultiscripts><mi>x</mi>${inner}</mmultiscripts></math>`;
const inTemplate = (inner: string) => `<template>${scripts(inner)}</template>`;

test.each([
	[scripts('{c && <mn />}'), JSX],
	[scripts('{c ? <mn /> : null}'), JSX],
	[scripts('{c ? <><mn /><mn /></> : <mn />}'), JSX],
	[scripts('<mn />{c && <mn />}'), JSX],
	['<math><mmultiscripts>{a.map(k => <>{c ? <none /> : <><mn /><mn /></>}</>)}</mmultiscripts></math>', JSX],
	[inTemplate('<mn v-if="c">1</mn>'), VUE],
	[inTemplate('<mn v-if="c">1</mn><mn v-else-if="d">2</mn>'), VUE],
	[scripts('{#if c}<mn>1</mn>{/if}'), SVELTE],
])(
	'[permitted-contents-600] mmultiscripts: a script is not missing when a render has its partner: %s',
	async (code, options) => {
		expect((await mlRuleTest(rule, code, options)).violations).toStrictEqual([]);
	},
);

const NEED_SCRIPT =
	'Require an element. (Need "mml|none, mml|semantics, :model(MathMLContent), :model(MathMLPresentation)")';

test.each([
	[scripts('{c ? <mn /> : <mn />}'), JSX, 7],
	[scripts('<mn />{c && <><mn /><mn /></>}'), JSX, 7],
	// The loop is in one side of the choice: the two sides are never rendered together
	[scripts('<none />{c ? <mn /> : <><none />{a.map(k => <><mn /><mn /></>)}</>}<mn />'), JSX, 7],
	[inTemplate('<mn v-if="c">1</mn><mn v-else>2</mn>'), VUE, 17],
])(
	'[permitted-contents-601] mmultiscripts: a script that every render leaves without a partner: %s',
	async (code, options, col) => {
		const { violations } = await mlRuleTest(rule, code, options);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: NEED_SCRIPT, raw: '<mmultiscripts>' },
		]);
	},
);

test('[permitted-contents-602] JSX: a render without it does not hide what has no place', async () => {
	const code = scripts('<mn /><mn />{c && <button />}');
	const { violations } = await mlRuleTest(rule, code, JSX);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 50,
			message: 'The "button" element is not allowed in the "mmultiscripts" element in this context',
			raw: '<button />',
		},
	]);
});
