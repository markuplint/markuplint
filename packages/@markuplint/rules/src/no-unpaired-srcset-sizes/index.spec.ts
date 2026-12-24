import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('No violations', () => {
	test('[no-unpaired-srcset-sizes-001] element without srcset is ignored', async () => {
		expect((await mlRuleTest(rule, '<img src="image.png" alt="photo">')).violations).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-002] source outside picture is ignored', async () => {
		expect(
			(await mlRuleTest(rule, '<video><source src="video.mp4" type="video/mp4"></video>')).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-003] w descriptors and sizes → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<img srcset="small.png 480w, large.png 1024w" sizes="(max-width: 600px) 480px, 1024px" src="large.png" alt="photo">',
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-004] x descriptors only, no sizes → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="image-1x.png 1x, image-2x.png 2x" src="image-1x.png" alt="photo">'))
				.violations,
		).toStrictEqual([]);
	});
});

describe('Sizes present requires width descriptors', () => {
	test('[no-unpaired-srcset-sizes-005] sizes + x descriptors → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="image-1x.png 1x, image-2x.png 2x" sizes="100vw" src="image-1x.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.raw).toBe('image-1x.png 1x, image-2x.png 2x');
	});

	test('[no-unpaired-srcset-sizes-006] sizes + no descriptors → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="image.png" sizes="100vw" src="image.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-007] sizes + mixed w and no-descriptor → no violation (hasWidth is true)', async () => {
		// The descriptor-mixing itself is `no-mixed-srcset-descriptors`'s concern; from this
		// rule's perspective, the srcset has a width descriptor, so the sizes/width pairing is
		// satisfied.
		expect(
			(
				await mlRuleTest(
					rule,
					'<img srcset="small.png 480w, large.png" sizes="100vw" src="large.png" alt="photo">',
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-008] source element: sizes + x descriptors → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<picture><source srcset="p.webp 1x, p2.webp 2x" sizes="100vw"><img src="p.jpg" alt="p"></picture>',
		);
		expect(violations.length).toBe(1);
	});
});

describe('Width descriptors require sizes', () => {
	test('[no-unpaired-srcset-sizes-009] w descriptors without sizes → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png 1024w" src="large.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.raw).toBe('<img srcset="small.png 480w, large.png 1024w" src="large.png" alt="photo">');
	});

	test('[no-unpaired-srcset-sizes-010] an upper-case SRCSET attribute name is matched', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img SRCSET="small.png 480w, large.png 1024w" src="large.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-011] w + x mixing without sizes → violation (pairing check fires regardless of mixing)', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png 2x" src="small.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-012] w + no-descriptor mixing without sizes → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png" src="small.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-013] w descriptors with sizes → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="s.png 480w, l.png 1024w" sizes="100vw" src="l.png" alt="p">'))
				.violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-014] x descriptors without sizes → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="s.png 1x, l.png 2x" src="s.png" alt="p">')).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-015] no descriptor without sizes → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="image.png" src="image.png" alt="p">')).violations).toStrictEqual(
			[],
		);
	});

	test('[no-unpaired-srcset-sizes-016] source with w descriptors without sizes (sibling img not lazy) → fires', async () => {
		// HTML LS § source: when srcset has width descriptors, sizes must be
		// present unless the following sibling img supports auto-sizes
		// (loading="lazy"). Here img has no loading attr so sizes is required.
		const { violations } = await mlRuleTest(
			rule,
			'<picture><source srcset="s.webp 480w, l.webp 1024w"><img src="l.jpg" alt="p"></picture>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				message: 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors',
				raw: '<source srcset="s.webp 480w, l.webp 1024w">',
			},
		]);
	});

	test('[no-unpaired-srcset-sizes-017] source with w descriptors without sizes (sibling img lazy, without sizes=auto) → fires', async () => {
		// HTML LS § source: the sizes attribute may be omitted only when the following
		// img allows auto-sizes, which takes sizes="auto" as well as loading="lazy".
		const { violations } = await mlRuleTest(
			rule,
			'<picture><source srcset="s.webp 480w, l.webp 1024w"><img src="l.jpg" alt="p" loading="lazy"></picture>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				message:
					'The "sizes" attribute is required when the "srcset" attribute uses width descriptors, unless the following sibling "img" element has loading="lazy" and sizes="auto"',
				raw: '<source srcset="s.webp 480w, l.webp 1024w">',
			},
		]);
	});
});

describe('Edge cases', () => {
	test('[no-unpaired-srcset-sizes-018] empty srcset value → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="" src="image.png" alt="p">')).violations).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-019] whitespace-only srcset → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="   " src="image.png" alt="p">')).violations).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-020] extra whitespace in srcset value → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<img srcset="  s.png   480w  ,  l.png   1024w  " sizes="100vw" src="l.png" alt="p">',
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-021] picture with one valid and one invalid source', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>
  <source srcset="a.webp 480w, b.webp 1024w" sizes="100vw" media="(min-width: 600px)">
  <source srcset="a.jpg 1x, b.jpg 2x" sizes="100vw">
  <img src="a.jpg" alt="p">
</picture>`,
		);
		// First source is valid (width descriptors + sizes); second source has sizes but only
		// density descriptors.
		expect(violations.length).toBe(1);
		expect(violations[0]?.line).toBe(3);
	});

	test('[no-unpaired-srcset-sizes-022] sizes=auto with mixed descriptors but sizes present → no violation', async () => {
		// The mixing itself and the sizes=auto/loading pairing are other rules' concerns; from
		// this rule's perspective, sizes is present and the srcset has a width descriptor.
		expect(
			(await mlRuleTest(rule, '<img srcset="s.png 480w, l.png 2x" sizes="auto" src="l.png" alt="p">')).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-023] rule disabled → no violations', async () => {
		expect(
			(
				await mlRuleTest(rule, '<img srcset="small.png 480w, large.png 1024w" src="large.png" alt="photo">', {
					rule: false,
				})
			).violations,
		).toStrictEqual([]);
	});
});

describe('Dynamic values', () => {
	test('[no-unpaired-srcset-sizes-024] Vue dynamic srcset → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<template><img :srcset="computedSrcset" sizes="100vw" src="s.png" alt="p"></template>',
					{ parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-025] Vue dynamic sizes → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<template><img srcset="s.png 480w" :sizes="computedSizes" src="s.png" alt="p"></template>',
					{ parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-026] JSX spread props → no violation', async () => {
		expect(
			(
				await mlRuleTest(rule, '<img {...props} srcset="s.png 480w" src="s.png" alt="p" />', {
					parser: { '.*': '@markuplint/jsx-parser' },
				})
			).violations,
		).toStrictEqual([]);
	});
});

describe('source with width descriptors: the following img must allow auto-sizes', () => {
	const GENERIC = 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors';
	const HINT = `${GENERIC}, unless the following sibling "img" element has loading="lazy" and sizes="auto"`;
	const source = '<source srcset="s.webp 480w, l.webp 1024w">';
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };

	test('[no-unpaired-srcset-sizes-027] img[loading=lazy][sizes=auto] → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<picture>${source}<img src="l.jpg" alt="p" loading="lazy" sizes="auto"></picture>`,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-028] img sizes "AUTO" with loading="LAZY" is auto (ASCII case-insensitive)', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<picture>${source}<img src="l.jpg" alt="p" loading="LAZY" sizes="AUTO"></picture>`,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-029] img sizes "auto, 100vw" is auto', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<picture>${source}<img src="l.jpg" alt="p" loading="lazy" sizes="auto, 100vw"></picture>`,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-030] the following img decides, not the next sibling', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<picture>${source}<source srcset="m.jpg 480w" sizes="100vw"><img src="l.jpg" alt="p" loading="lazy" sizes="auto"></picture>`,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-031] img[sizes=auto] without loading=lazy → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>${source}<img src="l.jpg" alt="p" sizes="auto"></picture>`,
		);
		expect(violations.map(v => v.message)).toStrictEqual([GENERIC]);
	});

	test('[no-unpaired-srcset-sizes-032] img[loading=lazy][sizes=100vw] → violation that names what would allow it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>${source}<img src="l.jpg" alt="p" loading="lazy" sizes="100vw"></picture>`,
		);
		expect(violations.map(v => v.message)).toStrictEqual([HINT]);
	});

	test('[no-unpaired-srcset-sizes-033] img[loading=lazy][sizes="auto 100vw"] is not auto → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>${source}<img src="l.jpg" alt="p" loading="lazy" sizes="auto 100vw"></picture>`,
		);
		expect(violations.map(v => v.message)).toStrictEqual([HINT]);
	});

	test('[no-unpaired-srcset-sizes-034] img[loading=" lazy"] (the keyword is not trimmed) → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>${source}<img src="l.jpg" alt="p" loading=" lazy" sizes="auto"></picture>`,
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-035] the first following img decides', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<picture>${source}<img src="a.jpg" alt="p"><img src="b.jpg" alt="p" loading="lazy" sizes="auto"></picture>`,
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-036] Vue dynamic loading on the img → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<template><picture>${source}<img src="l.jpg" alt="p" :loading="l" sizes="auto"></picture></template>`,
					vue,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-037] Vue dynamic sizes on the img → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<template><picture>${source}<img src="l.jpg" alt="p" loading="lazy" :sizes="s"></picture></template>`,
					vue,
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-038] Vue dynamic loading with a known sizes that is not auto → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<template><picture>${source}<img src="l.jpg" alt="p" :loading="l" sizes="100vw"></picture></template>`,
			vue,
		);
		expect(violations.length).toBe(1);
	});

	test('[no-unpaired-srcset-sizes-039] JSX spread props on the img → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<picture>${source.replace('>', ' />')}<img {...p} src="l.jpg" alt="p" /></picture>`,
					{
						parser: { '.*': '@markuplint/jsx-parser' },
					},
				)
			).violations,
		).toStrictEqual([]);
	});
});

describe('link', () => {
	// https://html.spec.whatwg.org/multipage/semantics.html#attr-link-imagesizes
	// > If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the
	// > imagesizes attribute must also be present, and is a sizes attribute.
	test('[no-unpaired-srcset-sizes-040] imagesrcset with width descriptors, without imagesizes, on an image preload → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<link rel="preload" as="image" imagesrcset="a.png 100w, b.png 200w">',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The "imagesizes" attribute is required when the "imagesrcset" attribute uses width descriptors',
				raw: '<link rel="preload" as="image" imagesrcset="a.png 100w, b.png 200w">',
			},
		]);
	});

	test.each([
		'<link rel="preload" as="image" imagesrcset="a.png 100w, b.png 200w" imagesizes="100vw">',
		'<link rel="preload" as="image" imagesrcset="a.png 1x, b.png 2x">',
		'<link rel="preload" as="image" imagesrcset="a.png">',
		'<link rel="preload" as="image" href="a.png">',
	])('[no-unpaired-srcset-sizes-041] paired, density-only or without imagesrcset → no violation: %s', async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	});

	test('[no-unpaired-srcset-sizes-042] imagesrcset where it is not allowed → no violation (no-disallowed-attr reports it)', async () => {
		expect(
			(await mlRuleTest(rule, '<link rel="stylesheet" href="a.css" imagesrcset="a.png 100w">')).violations,
		).toStrictEqual([]);
	});

	test.each([
		'<link rel="preload" as="image" imagesrcset={s} />',
		'<link {...p} rel="preload" as="image" imagesrcset="a.png 100w" />',
		'<link rel="preload" as="image" imagesrcset="a.png 100w" imagesizes={s} />',
	])(
		'[no-unpaired-srcset-sizes-043] dynamic imagesrcset or imagesizes, spread props → no violation: %s',
		async html => {
			expect(
				(await mlRuleTest(rule, html, { parser: { '.*': '@markuplint/jsx-parser' } })).violations,
			).toStrictEqual([]);
		},
	);

	test('[no-unpaired-srcset-sizes-045] an empty imagesizes is present, a literal rendered as code is read as its value', async () => {
		const config = { parser: { '.*': '@markuplint/jsx-parser' } };
		expect(
			(await mlRuleTest(rule, '<link rel="preload" as="image" imagesrcset="a.png 100w" imagesizes="" />', config))
				.violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<link rel="preload" as="image" imagesrcset={"a.png 100w"} />', config)).violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The "imagesizes" attribute is required when the "imagesrcset" attribute uses width descriptors',
				raw: '<link rel="preload" as="image" imagesrcset={"a.png 100w"} />',
			},
		]);
	});

	test('[no-unpaired-srcset-sizes-044] a rel that the markup does not decide may be an image preload → violation', async () => {
		const { violations } = await mlRuleTest(rule, '<link rel={r} as="image" imagesrcset="a.png 100w" />', {
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message:
					'The "imagesizes" attribute is required when the "imagesrcset" attribute uses width descriptors',
				raw: '<link rel={r} as="image" imagesrcset="a.png 100w" />',
			},
		]);
	});
});

test('[no-unpaired-srcset-sizes-046] loading and sizes props that a component whose `as` attribute names the following img may take for itself are not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<picture><source srcSet="a.png 100w" /><I as="img" src="a.png" alt="" loading="eager" sizes="auto" /></picture>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-unpaired-srcset-sizes-047] a loading attribute of the following img that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<picture><source srcSet="a.png 100w" /><img src="a.png" alt="" loading="eager" {...props} sizes="auto" /></picture>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-unpaired-srcset-sizes-048] a sizes attribute of the following img that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<picture><source srcSet="a.png 100w" /><img src="a.png" alt="" sizes="100px" {...props} loading="lazy" /></picture>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-unpaired-srcset-sizes-049] an attribute in a branch of a template language is not judged', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	expect(
		await lint(
			'<img src="a" alt="" <% if (a) { %> srcset="b 100w" sizes="100px" <% } else { %> srcset="c 2x" <% } %>>',
		),
	).toStrictEqual([]);
	expect(await lint('<img src="a" alt="" srcset="b 100w" <% if (a) { %> sizes="100px" <% } %>>')).toStrictEqual([]);
});

test.each([
	['<img src="b" alt="" loading="lazy" sizes="auto">', '<img src="c" alt="" loading="lazy" sizes="auto">', []],
	[
		'<img src="b" alt="" loading="lazy" sizes="auto">',
		'<img src="c" alt="">',
		[
			{
				severity: 'error',
				line: 1,
				col: 10,
				message: 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors',
				raw: '<source srcset="a 100w">',
			},
		],
	],
])('[no-unpaired-srcset-sizes-050] the img of each branch: %s %s', async (inIf, inElse, expected) => {
	const { violations } = await mlRuleTest(
		rule,
		`<picture><source srcset="a 100w"><% if (a) { %>${inIf}<% } else { %>${inElse}<% } %></picture>`,
		{ parser: { '.*': '@markuplint/ejs-parser' } },
	);
	expect(violations).toStrictEqual(expected);
});

describe('the picture of the output', () => {
	const img = (...attrs: readonly { readonly name: string; readonly value: string }[]) => ({
		element: 'img',
		attrs: [{ name: 'src', value: 'a.png' }, ...attrs],
		contents: [],
	});
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Wrap', as: { element: 'div', slots: [{ element: 'picture' }] } },
			{ selector: 'Eager', as: { element: 'picture', contents: [{ slot: true as const }, img()] } },
			{
				selector: 'Lazy',
				as: {
					element: 'picture',
					contents: [{ slot: true as const }, img({ name: 'loading', value: 'lazy' })],
				},
			},
			{
				selector: 'Auto',
				as: {
					element: 'picture',
					contents: [
						{ slot: true as const },
						img({ name: 'loading', value: 'lazy' }, { name: 'sizes', value: 'auto' }),
					],
				},
			},
			{
				selector: 'Any',
				as: { element: 'picture', contents: [{ slot: true as const }, { dynamic: true as const }] },
			},
		],
	};
	const raw = '<source srcset="a.png 100w" />';
	const required = 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors';

	test.each([
		['<Wrap><source srcset="a.png 100w" /><img src="a.png" /></Wrap>', 7, required],
		['<Eager><source srcset="a.png 100w" /></Eager>', 8, required],
		[
			'<Lazy><source srcset="a.png 100w" /></Lazy>',
			7,
			`${required}, unless the following sibling "img" element has loading="lazy" and sizes="auto"`,
		],
		['<picture><><source srcset="a.png 100w" /></><img src="a.png" /></picture>', 12, required],
		['<picture><source srcset="a.png 100w" />{a && <img src="a.png" />}</picture>', 10, required],
	])(
		'[no-unpaired-srcset-sizes-051] has the source, and an img that needs its sizes: %s',
		async (source, col, message) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw }]);
		},
	);

	test.each([
		'<Auto><source srcset="a.png 100w" /></Auto>',
		'<Any><source srcset="a.png 100w" /></Any>',
		'<picture><source srcset="a.png 100w" /><Unknown /></picture>',
		'<picture><source srcset="a.png 100w" />{img}</picture>',
		'<picture><source srcset="a.png 100w" />{a ? <i /> : img}</picture>',
		'<picture>{[<source key="a" srcset="a.png 100w" />, img]}</picture>',
	])('[no-unpaired-srcset-sizes-052] has an img that does without, or one that is not told: %s', async source => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([]);
	});
});

test.each([
	['vue', '<template><picture><source srcset="a.png 100w" /><slot></slot></picture></template>'],
	['astro', '<picture><source srcset="a.png 100w" /><slot /></picture>'],
	['svelte', '<picture><source srcset="a.png 100w" /><slot></slot></picture>'],
])('[no-unpaired-srcset-sizes-053] the slot of a framework may render the img (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});
