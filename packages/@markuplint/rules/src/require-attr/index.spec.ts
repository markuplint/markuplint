import { mlRuleTest } from 'markuplint';
import { test, expect, describe } from 'vitest';

import rule from './index.js';

test('[require-attr-001] warns if specified attribute is not appeared', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="/path/to/image.png">', {
		nodeRule: [
			{
				selector: 'img',
				rule: {
					severity: 'error',
					value: 'alt',
				},
			},
		],
	});

	expect(violations).toStrictEqual([
		{
			col: 1,
			line: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img src="/path/to/image.png">',
			severity: 'error',
		},
	]);
});

test('[require-attr-002] multiple required attributes', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="/path/to/image.png">', {
		nodeRule: [
			{
				selector: 'img',
				rule: {
					severity: 'error',
					value: ['width', 'height', 'alt'],
				},
			},
		],
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "img" element expects the "width" attribute',
			line: 1,
			col: 1,
			raw: '<img src="/path/to/image.png">',
		},
		{
			severity: 'error',
			message: 'The "img" element expects the "height" attribute',
			line: 1,
			col: 1,
			raw: '<img src="/path/to/image.png">',
		},
		{
			severity: 'error',
			message: 'The "img" element expects the "alt" attribute',
			line: 1,
			col: 1,
			raw: '<img src="/path/to/image.png">',
		},
	]);
});

test('[require-attr-003] "alt" attribute on "<area>" is required only if the href attribute is used', async () => {
	expect((await mlRuleTest(rule, '<area href="path/to">')).violations.length).toBe(1);

	expect((await mlRuleTest(rule, '<area href="path/to" alt="alternate text">')).violations.length).toBe(0);
});

test('[require-attr-004] At least one of data and type must be defined to <object>.', async () => {
	expect((await mlRuleTest(rule, '<object data="https://example.com/data">')).violations.length).toBe(0);

	expect((await mlRuleTest(rule, '<object type="XXXX_YYYY_ZZZZ">')).violations.length).toBe(0);

	expect((await mlRuleTest(rule, '<object>')).violations.length).toBe(1);
});

test('[require-attr-005] The ancestors of the <source> element.', async () => {
	expect((await mlRuleTest(rule, '<audio><source></audio>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source>',
		},
	]);

	expect((await mlRuleTest(rule, '<video><source></video>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source>',
		},
	]);

	expect((await mlRuleTest(rule, '<picture><source></picture>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'The "source" element expects the "srcset" attribute',
			raw: '<source>',
		},
	]);
});

test('[require-attr-006] "srcset" attribute is required if "src" attribute is not used', async () => {
	expect((await mlRuleTest(rule, '<img srcset="path/to" />')).violations).toStrictEqual([]);
});

test('[require-attr-007] "src" attribute is required if "srcset" attribute is not used', async () => {
	expect((await mlRuleTest(rule, '<img src="path/to" />')).violations).toStrictEqual([]);
});

test('[require-attr-008] with value requirement', async () => {
	expect(
		(
			await mlRuleTest(rule, '<img />', {
				rule: [
					{
						name: 'decoding',
						value: 'async',
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img />',
		},
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "decoding" attribute',
			raw: '<img />',
		},
	]);

	expect(
		(
			await mlRuleTest(rule, '<img decoding="sync" />', {
				rule: [
					{
						name: 'decoding',
						value: 'async',
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img decoding="sync" />',
		},
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "decoding" attribute expects "async"',
			raw: 'sync',
		},
	]);
});

test('[require-attr-009] with value requirement (regex)', async () => {
	expect(
		(
			await mlRuleTest(rule, '<img src="./path/to" /><img src="/path/to" />', {
				rule: [
					{
						name: 'src',
						value: '/^\\/|^https:\\/\\//i',
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'The "src" attribute expects "/^\\/|^https:\\/\\//i"',
			raw: './path/to',
		},
	]);

	expect(
		(
			await mlRuleTest(rule, '<a rel="noreferrer noopener">link</a><a rel="noreferrernoopener">link2</a>', {
				rule: [
					{
						name: 'rel',
						value: '/(?<![^\\s]+)noreferrer(?![^\\s]+)/',
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 46,
			message: 'The "rel" attribute expects "/(?<![^\\s]+)noreferrer(?![^\\s]+)/"',
			raw: 'noreferrernoopener',
		},
	]);
});

test('[require-attr-010] nodeRules', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="path/to.svg" alt="text" />', {
		nodeRule: [
			{
				selector: 'img[src$=.svg]',
				rule: 'role',
			},
		],
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "role" attribute',
			raw: '<img src="path/to.svg" alt="text" />',
		},
	]);
});

test('[require-attr-011] Foreign element', async () => {
	expect(
		(
			await mlRuleTest(rule, '<svg></svg>', {
				nodeRule: [
					{
						selector: 'svg',
						rule: {
							severity: 'error',
							value: 'viewBox',
						},
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "svg" element expects the "viewBox" attribute',
			raw: '<svg>',
		},
	]);
});

test('[require-attr-012] svg', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<svg>
					<circle cx="50" cy="50" r="40" />
					<circle cx="150" cy="50" r="4" />
					<circle cx="5" cy="5" r="4" />
					<circle />
				</svg>
				`,
				{
					nodeRule: [
						{
							selector: 'circle',
							rule: ['cx', 'cy', 'r'],
						},
					],
				},
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 5,
			col: 6,
			message: 'The "circle" element expects the "cx" attribute',
			raw: '<circle />',
		},
		{
			severity: 'error',
			line: 5,
			col: 6,
			message: 'The "circle" element expects the "cy" attribute',
			raw: '<circle />',
		},
		{
			severity: 'error',
			line: 5,
			col: 6,
			message: 'The "circle" element expects the "r" attribute',
			raw: '<circle />',
		},
	]);
});

test('[require-attr-013] Pug', async () => {
	expect(
		(
			await mlRuleTest(rule, 'img', {
				parser: {
					'.*': '@markuplint/pug-parser',
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: 'img',
		},
	]);
});

test('[require-attr-014] Vue', async () => {
	expect(
		(
			await mlRuleTest(rule, '<template><img :src="src"></template>', {
				parser: {
					'.*': '@markuplint/vue-parser',
				},
				specs: {
					'.*': '@markuplint/vue-spec',
				},
			})
		).violations.length,
	).toBe(0);
});

test('[require-attr-015] Vue: v-bind="obj" may bring the attributes, as a spread attribute of JSX does', async () => {
	const options = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	expect((await mlRuleTest(rule, '<template><img v-bind="attrs"></template>', options)).violations).toStrictEqual([]);

	// Control: a binding with an argument brings one attribute, and the others are still required
	expect((await mlRuleTest(rule, '<template><img :alt="alt"></template>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img :alt="alt">',
		},
	]);
});

test('[require-attr-016] React', async () => {
	expect(
		(
			await mlRuleTest(rule, '<img alt={alt} />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img alt={alt} />',
		},
	]);

	expect(
		(
			await mlRuleTest(rule, '<img {...props} />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[require-attr-017] custom element', async () => {
	expect(
		(
			await mlRuleTest(rule, '<Link href="path/to"></Link>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations.length,
	).toBe(0);

	expect(
		(
			await mlRuleTest(rule, '<Link></Link>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
				nodeRule: [
					{
						selector: 'Link',
						rule: ['href'],
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "Link" element expects the "href" attribute',
			raw: '<Link>',
		},
	]);

	expect((await mlRuleTest(rule, '<Link href="path/to"></Link>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "itemprop" or the "rel" attribute',
			raw: '<Link href="path/to">',
		},
	]);
});

test('[require-attr-018] The `as` attribute', async () => {
	expect(
		(
			await mlRuleTest(rule, '<x-img as="img" src="/path/to/image.png"></x-img>', {
				nodeRule: [
					{
						selector: 'img',
						rule: {
							severity: 'error',
							value: 'alt',
						},
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<x-img as="img" src="/path/to/image.png">',
		},
	]);

	expect((await mlRuleTest(rule, '<x-img as="img" src="/path/to/image.png"></x-img>')).violations).toStrictEqual([]);
});

test('[require-attr-019] httpEquiv of a meta in React is read as http-equiv', async () => {
	const { violations } = await mlRuleTest(rule, '<meta httpEquiv="x-ua-compatible" content="ie=edge" />', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[require-attr-020] a source in a picture expects srcset, and one in a video or an audio expects src', async () => {
	const sourceCode = `<picture>
  <source src="path/to" media="(query: value)">
  <source srcset="path/to" media="(query: value)">
  <source media="(query: value)">
  <img src="fallback" alt="text">
</picture>
<video>
  <source src="path/to">
  <source srcset="path/to">
  <source>
</video>
<audio>
  <source src="path/to">
  <source srcset="path/to">
  <source>
</audio>`;
	expect((await mlRuleTest(rule, sourceCode)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 3,
			message: 'The "source" element expects the "srcset" attribute',
			raw: '<source src="path/to" media="(query: value)">',
		},
		{
			severity: 'error',
			line: 4,
			col: 3,
			message: 'The "source" element expects the "srcset" attribute',
			raw: '<source media="(query: value)">',
		},
		{
			severity: 'error',
			line: 9,
			col: 3,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source srcset="path/to">',
		},
		{
			severity: 'error',
			line: 10,
			col: 3,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source>',
		},
		{
			severity: 'error',
			line: 14,
			col: 3,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source srcset="path/to">',
		},
		{
			severity: 'error',
			line: 15,
			col: 3,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source>',
		},
	]);
});

// https://html.spec.whatwg.org/multipage/semantics.html#the-link-element
// > One or both of the href or imagesrcset attributes must be present.
// The proposal of whatwg/html#12860 adds `import` as a third alternative.
test('[require-attr-021] violation: link without href or import, imagesrcset applying only to an image preload', async () => {
	expect((await mlRuleTest(rule, '<link rel="stylesheet">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "import" attribute',
			raw: '<link rel="stylesheet">',
		},
	]);
});

test('[require-attr-022] violation: bare link reports both href and rel/itemprop violations', async () => {
	const { violations } = await mlRuleTest(rule, '<link>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" attribute',
			raw: '<link>',
		},
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "itemprop" or the "rel" attribute',
			raw: '<link>',
		},
	]);
});

test('[require-attr-023] violation: itemprop path also requires href', async () => {
	expect((await mlRuleTest(rule, '<link itemprop="url">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" attribute',
			raw: '<link itemprop="url">',
		},
	]);
});

test('[require-attr-024] no violation: link with href', async () => {
	expect((await mlRuleTest(rule, '<link rel="stylesheet" href="./style.css">')).violations).toStrictEqual([]);
});

test('[require-attr-025] no violation: link with imagesrcset satisfies "href or imagesrcset" requirement', async () => {
	expect(
		(await mlRuleTest(rule, '<link rel="preload" as="image" imagesrcset="/img.png 1x" imagesizes="100vw">'))
			.violations,
	).toStrictEqual([]);
});

test('[require-attr-026] no violation: link with both href and imagesrcset', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<link rel="preload" as="image" href="/img.png" imagesrcset="/img.png 1x" imagesizes="100vw">',
			)
		).violations,
	).toStrictEqual([]);
});

describe('MDX parser', () => {
	test('[require-attr-027] MDX img element requires alt attribute', async () => {
		const { violations } = await mlRuleTest(rule, '<img src="photo.png" />\n', {
			parser: {
				'.*': '@markuplint/mdx-parser',
			},
			nodeRule: [
				{
					selector: 'img',
					rule: {
						severity: 'error',
						value: 'alt',
					},
				},
			],
		});
		expect(violations.length).toBe(1);
		expect(violations[0]!.message).toContain('alt');
	});

	test('[require-attr-028] MDX img with alt passes require-attr', async () => {
		const { violations } = await mlRuleTest(rule, '<img src="photo.png" alt="A photo" />\n', {
			parser: {
				'.*': '@markuplint/mdx-parser',
			},
			nodeRule: [
				{
					selector: 'img',
					rule: {
						severity: 'error',
						value: 'alt',
					},
				},
			],
		});
		expect(violations.length).toBe(0);
	});
});

describe('Markdown parser', () => {
	test('[require-attr-029] Markdown image with alt text passes require-attr for alt', async () => {
		const { violations } = await mlRuleTest(rule, '![alt text](img.png)\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
			nodeRule: [
				{
					selector: 'img',
					rule: {
						severity: 'error',
						value: 'alt',
					},
				},
			],
		});
		expect(violations.length).toBe(0);
	});

	test('[require-attr-030] Markdown image with empty alt passes require-attr (attribute exists)', async () => {
		const { violations } = await mlRuleTest(rule, '![](img.png)\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
			nodeRule: [
				{
					selector: 'img',
					rule: {
						severity: 'error',
						value: 'alt',
					},
				},
			],
		});
		expect(violations.length).toBe(0);
	});

	test('[require-attr-031] Markdown image missing required src reports correct position', async () => {
		const { violations } = await mlRuleTest(rule, 'Text\n\n![alt](img.png)\n', {
			parser: {
				'.*': '@markuplint/markdown-parser',
			},
			nodeRule: [
				{
					selector: 'img',
					rule: {
						severity: 'error',
						value: ['src', 'alt', 'width'],
					},
				},
			],
		});
		expect(violations.length).toBe(1);
		expect(violations[0]!.line).toBe(3);
		expect(violations[0]!.col).toBe(1);
		expect(violations[0]!.raw).toBe('![alt](img.png)');
	});
});

test('[require-attr-032] ignores spec-required attribute when listed in ignoreAttrs', async () => {
	// <area href="..."> requires "alt" per spec; ignoring it should suppress the violation
	const { violations } = await mlRuleTest(rule, '<area href="path/to">', {
		rule: {
			options: {
				ignoreAttrs: ['alt'],
			},
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[require-attr-033] still reports non-ignored spec-required attributes', async () => {
	const { violations } = await mlRuleTest(rule, '<img>', {
		nodeRule: [
			{
				selector: 'img',
				rule: {
					value: 'alt',
					options: {
						ignoreAttrs: ['src', 'srcset'],
					},
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img>',
		},
	]);
});

test('[require-attr-034] without an option an img expects src or srcset', async () => {
	const { violations } = await mlRuleTest(rule, '<img>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img>',
		},
	]);
});

test('[require-attr-035] empty ignoreAttrs behaves the same as no option', async () => {
	const { violations } = await mlRuleTest(rule, '<img>', {
		rule: {
			options: {
				ignoreAttrs: [],
			},
		},
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			raw: '<img>',
		},
	]);
});

test('[require-attr-036] requiredEither: ignoring one candidate leaves the other that applies to a stylesheet link', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="stylesheet">', {
		rule: {
			options: {
				ignoreAttrs: ['href'],
			},
		},
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "import" attribute',
			raw: '<link rel="stylesheet">',
		},
	]);
});

test('[require-attr-071] requiredEither: ignoring one candidate leaves no other that applies to an icon link', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="icon">', {
		rule: {
			options: {
				ignoreAttrs: ['href'],
			},
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[require-attr-037] requiredEither: ignoring all candidates suppresses the violation', async () => {
	const { violations } = await mlRuleTest(rule, '<img>', {
		rule: {
			options: {
				ignoreAttrs: ['src', 'srcset'],
			},
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[require-attr-038] ignores custom required attribute specified via value', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="/path/to/image.png">', {
		nodeRule: [
			{
				selector: 'img',
				rule: {
					value: ['alt', 'width'],
					options: {
						ignoreAttrs: ['width'],
					},
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img src="/path/to/image.png">',
		},
	]);
});

test('[require-attr-039] ignores value-constrained required attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="/path/to/image.png">', {
		nodeRule: [
			{
				selector: 'img',
				rule: {
					value: [{ name: 'decoding', value: 'async' }, 'alt'],
					options: {
						ignoreAttrs: ['decoding'],
					},
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img src="/path/to/image.png">',
		},
	]);
});

test('[require-attr-040] bdo requires dir attribute', async () => {
	expect((await mlRuleTest(rule, '<bdo>text</bdo>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "bdo" element expects the "dir" attribute',
			raw: '<bdo>',
		},
	]);
	expect((await mlRuleTest(rule, '<bdo dir="ltr">text</bdo>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<bdo dir="rtl">text</bdo>')).violations).toStrictEqual([]);
});

test('[require-attr-041] link rel=preload requires as attribute', async () => {
	// HTML LS link-type-preload: "The as attribute must be specified."
	// modulepreload makes `as` optional; the conditional `required` selector limits to preload.
	// Mirrors tests/external/validator/tests/html/assertions/link-preload-missing-as-novalid.html
	// — spec.link.jsonc edit must keep this fixture flipped to match-error.
	const { violations } = await mlRuleTest(rule, '<link rel="preload" href="style.css">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "as" attribute',
			raw: '<link rel="preload" href="style.css">',
		},
	]);
});

test('[require-attr-042] link rel=preload with as; modulepreload/unrelated rel without as', async () => {
	expect((await mlRuleTest(rule, '<link rel="preload" href="style.css" as="style">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<link rel="modulepreload" href="m.js">')).violations).toStrictEqual([]);
	// guard: the conditional `required` must NOT bleed onto unrelated rel values
	expect((await mlRuleTest(rule, '<link rel="stylesheet" href="x.css">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<link rel="icon" href="x.ico">')).violations).toStrictEqual([]);
});

test('[require-attr-043] link with multi-keyword rel containing preload still requires as', async () => {
	// HTML LS allows `rel` to be a token list. The `[rel~="preload" i]` selector matches when
	// preload appears anywhere in the list, so multi-keyword rel must still trigger required-as.
	const cases = [
		'<link rel="preload alternate" href="x.css">',
		'<link rel="alternate preload" href="x.css">',
		'<link rel="preload modulepreload" href="x">',
	];
	for (const src of cases) {
		const { violations } = await mlRuleTest(rule, src);
		expect(violations.some(v => v.message.includes('the "as" attribute'))).toBe(true);
	}
});

test('[require-attr-044] link rel preload match is case-insensitive', async () => {
	// The `i` flag on the attribute selector makes the keyword match case-insensitive.
	expect((await mlRuleTest(rule, '<link rel="PRELOAD" href="x.css">')).violations.length).toBeGreaterThan(0);
	expect((await mlRuleTest(rule, '<link rel="Preload" href="x.css">')).violations.length).toBeGreaterThan(0);
});

test('[require-attr-045] base must have href, target, or both (HTML LS §4.2.3)', async () => {
	// Mirrors html/elements/base/href-and-target-missing-novalid.html.
	// A bare `<base>` with neither href nor target violates the spec.
	const { violations } = await mlRuleTest(rule, '<base>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[require-attr-046] base with only href is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<base href="/">');
	expect(violations).toStrictEqual([]);
});

test('[require-attr-047] base with only target is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<base target="_blank">');
	expect(violations).toStrictEqual([]);
});

test('[require-attr-048] input[type=image] requires alt (HTML LS §4.10.5.1.18)', async () => {
	// Mirrors html/elements/input/image-without-alt-novalid.html.
	const { violations } = await mlRuleTest(rule, '<input type="image" src="button.png">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[require-attr-049] input[type=image] with alt is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="image" src="button.png" alt="submit">');
	expect(violations).toStrictEqual([]);
});

test('[require-attr-050] link rel="alternate stylesheet" requires title (HTML LS §4.6.7.4)', async () => {
	// Mirrors html/elements/link/alternate-stylesheet-without-title-novalid.html.
	// Spec: "If the alternate keyword is used with the stylesheet keyword on a
	// link element, the title attribute must be specified on the link element,
	// with a non-empty value."
	const { violations } = await mlRuleTest(rule, '<link rel="alternate stylesheet" href="style.css">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[require-attr-051] link rel="alternate stylesheet" with title is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="alternate stylesheet" href="style.css" title="Print">');
	expect(violations).toStrictEqual([]);
});

test('[require-attr-052] link rel="stylesheet" alone does not require title', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="stylesheet" href="style.css">');
	expect(violations).toStrictEqual([]);
});

test('[require-attr-053] HTML: an attribute written in upper case satisfies the required attribute', async () => {
	const nodeRule = [{ selector: 'img', rule: { severity: 'error' as const, value: 'alt' } }];
	expect(
		(await mlRuleTest(rule, '<img ALT="text" src="/path/to/image.png">', { nodeRule })).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<img src="/path/to/image.png">', { nodeRule })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img src="/path/to/image.png">',
		},
	]);
});

test('[require-attr-054] HTML: ignoreAttrs matches a name of the spec table in any spelling the DOM makes the same', async () => {
	const violation = {
		severity: 'error',
		line: 1,
		col: 1,
		message: 'The "input" element expects the "alt" attribute',
		raw: '<input type="image" src="button.png">',
	};
	expect(
		(
			await mlRuleTest(rule, '<input type="image" src="button.png">', {
				rule: { options: { ignoreAttrs: ['ALT'] } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<input type="image" src="button.png">', {
				rule: { options: { ignoreAttrs: ['title'] } },
			})
		).violations,
	).toStrictEqual([violation]);
});

test('[require-attr-055] HTML: a name of the rule value that the spec table names too is one requirement', async () => {
	expect(
		(
			await mlRuleTest(rule, '<input type="image" src="button.png">', {
				nodeRule: [{ selector: 'input', rule: { severity: 'error', value: 'ALT' } }],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "input" element expects the "ALT" attribute',
			raw: '<input type="image" src="button.png">',
		},
	]);
});

test('[require-attr-056] HTML: viewbox is viewBox on an SVG element', async () => {
	const nodeRule = [{ selector: 'svg', rule: { severity: 'error' as const, value: 'viewBox' } }];
	expect((await mlRuleTest(rule, '<svg viewbox="0 0 1 1"></svg>', { nodeRule })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg VIEWBOX="0 0 1 1"></svg>', { nodeRule })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg></svg>', { nodeRule })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "svg" element expects the "viewBox" attribute',
			raw: '<svg>',
		},
	]);
});

test('[require-attr-057] JSX: an HTML element folds the name, an SVG element keeps it as written', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const imgRule = [{ selector: 'img', rule: { severity: 'error' as const, value: 'alt' } }];
	expect(
		(await mlRuleTest(rule, '<img ALT="text" src="a" />', { parser, nodeRule: imgRule })).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<img src="a" />', { parser, nodeRule: imgRule })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "img" element expects the "alt" attribute',
			raw: '<img src="a" />',
		},
	]);
	const svgRule = [{ selector: 'svg', rule: { severity: 'error' as const, value: 'viewBox' } }];
	expect(
		(await mlRuleTest(rule, '<svg viewBox="0 0 1 1" />', { parser, nodeRule: svgRule })).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg viewbox="0 0 1 1" />', { parser, nodeRule: svgRule })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "svg" element expects the "viewBox" attribute',
			raw: '<svg viewbox="0 0 1 1" />',
		},
	]);
});

test('[require-attr-058] ignoreAttrs compares an SVG name as the DOM does', async () => {
	const nodeRule = [{ selector: 'svg', rule: { severity: 'error' as const, value: 'viewBox' } }];
	const violation = {
		severity: 'error',
		line: 1,
		col: 1,
		message: 'The "svg" element expects the "viewBox" attribute',
		raw: '<svg>',
	};
	expect(
		(await mlRuleTest(rule, '<svg></svg>', { nodeRule, rule: { options: { ignoreAttrs: ['viewbox'] } } }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg></svg>', { nodeRule, rule: { options: { ignoreAttrs: ['title'] } } })).violations,
	).toStrictEqual([violation]);

	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, '<svg />', { parser, nodeRule, rule: { options: { ignoreAttrs: ['viewBox'] } } }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg />', { parser, nodeRule, rule: { options: { ignoreAttrs: ['viewbox'] } } }))
			.violations,
	).toStrictEqual([{ ...violation, raw: '<svg />' }]);
});

test('[require-attr-059] JSX and Vue: ignoreAttrs names the attribute as the spec table spells it', async () => {
	const violation = {
		severity: 'error',
		line: 1,
		col: 1,
		message: 'The "input" element expects the "alt" attribute',
		raw: '<input type="image" src="a" />',
	};
	const jsx = { '.*': '@markuplint/jsx-parser' };
	const jsxSource = '<input type="image" src="a" />';
	const ignoring = (ignoreAttrs: string[]) => ({ rule: { options: { ignoreAttrs } } });
	expect((await mlRuleTest(rule, jsxSource, { parser: jsx, ...ignoring(['alt']) })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, jsxSource, { parser: jsx, ...ignoring(['title']) })).violations).toStrictEqual([
		violation,
	]);
	// A name with a capital letter that code sets on an HTML element is a prop of the framework, not `alt`
	expect((await mlRuleTest(rule, jsxSource, { parser: jsx, ...ignoring(['ALT']) })).violations).toStrictEqual([
		violation,
	]);

	const vue = { '.*': '@markuplint/vue-parser' };
	const specs = { '.*': '@markuplint/vue-spec' };
	const vueSource = '<template><input type="image" src="a"></template>';
	const vueViolation = { ...violation, col: 11, raw: '<input type="image" src="a">' };
	expect((await mlRuleTest(rule, vueSource, { parser: vue, specs, ...ignoring(['alt']) })).violations).toStrictEqual(
		[],
	);
	expect(
		(await mlRuleTest(rule, vueSource, { parser: vue, specs, ...ignoring(['title']) })).violations,
	).toStrictEqual([vueViolation]);
	expect((await mlRuleTest(rule, vueSource, { parser: vue, specs, ...ignoring(['ALT']) })).violations).toStrictEqual([
		vueViolation,
	]);
});

test('[require-attr-060] JSX and Vue: a name of the rule value in another case than the spec table is another requirement', async () => {
	const nodeRule = [{ selector: 'input', rule: { severity: 'error' as const, value: 'ALT' } }];
	const jsx = { '.*': '@markuplint/jsx-parser' };
	const jsxSource = '<input type="image" src="a" />';
	const specViolation = {
		severity: 'error',
		line: 1,
		col: 1,
		message: 'The "input" element expects the "alt" attribute',
		raw: jsxSource,
	};
	expect((await mlRuleTest(rule, jsxSource, { parser: jsx, nodeRule })).violations).toStrictEqual([
		specViolation,
		{ ...specViolation, message: 'The "input" element expects the "ALT" attribute' },
	]);
	// The attribute written as the rule value spells it satisfies that requirement; the spec table's `alt` stays
	expect(
		(await mlRuleTest(rule, '<input type="image" ALT="a" />', { parser: jsx, nodeRule })).violations,
	).toStrictEqual([]);

	const vue = { '.*': '@markuplint/vue-parser' };
	const specs = { '.*': '@markuplint/vue-spec' };
	const vueSource = '<template><input type="image" src="a"></template>';
	const vueViolation = { ...specViolation, col: 11, raw: '<input type="image" src="a">' };
	expect((await mlRuleTest(rule, vueSource, { parser: vue, specs, nodeRule })).violations).toStrictEqual([
		vueViolation,
		{ ...vueViolation, message: 'The "input" element expects the "ALT" attribute' },
	]);
	expect(
		(
			await mlRuleTest(rule, vueSource, {
				parser: vue,
				specs,
				nodeRule: [{ selector: 'input', rule: { severity: 'error', value: 'alt' } }],
			})
		).violations,
	).toStrictEqual([vueViolation]);
});

test('[require-attr-061] Vue: an SVG element keeps the name as written', async () => {
	const parser = { '.*': '@markuplint/vue-parser' };
	const specs = { '.*': '@markuplint/vue-spec' };
	const nodeRule = [{ selector: 'svg', rule: { severity: 'error' as const, value: 'viewBox' } }];
	const violation = {
		severity: 'error',
		line: 1,
		col: 11,
		message: 'The "svg" element expects the "viewBox" attribute',
		raw: '<svg>',
	};
	expect(
		(await mlRuleTest(rule, '<template><svg viewBox="0 0 1 1"></svg></template>', { parser, specs, nodeRule }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<template><svg viewbox="0 0 1 1"></svg></template>', { parser, specs, nodeRule }))
			.violations,
	).toStrictEqual([{ ...violation, raw: '<svg viewbox="0 0 1 1">' }]);
	const bare = '<template><svg></svg></template>';
	expect(
		(await mlRuleTest(rule, bare, { parser, specs, nodeRule, rule: { options: { ignoreAttrs: ['viewBox'] } } }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, bare, { parser, specs, nodeRule, rule: { options: { ignoreAttrs: ['viewbox'] } } }))
			.violations,
	).toStrictEqual([violation]);
});

test('[require-attr-062] the expected values are shown as written (`list` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<img src="a.png" decoding="sync">',
		{ rule: [{ name: 'decoding', value: ['async', 'list'] }] },
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: '属性「decoding」には「async」「list」のいずれかが必要です',
			raw: 'sync',
		},
	]);
});

test('[require-attr-063] optgroup without legend still requires label', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const { violations } = await mlRuleTest(rule, '<select><optgroup><option>One</option></optgroup></select>', jsx);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			message: 'The "optgroup" element expects the "label" attribute',
			raw: '<optgroup>',
		},
	]);
});

test('[require-attr-064] optgroup with legend child does not require label', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(
			await mlRuleTest(
				rule,
				'<select><optgroup><legend>Group</legend><option>One</option></optgroup></select>',
				jsx,
			)
		).violations,
	).toStrictEqual([]);
});

/**
 * @see https://immersive-web.github.io/model-element/#source-parent-model
 * > Its src attribute MUST be present and contain a valid non-empty URL potentially surrounded by spaces identifying a model resource.
 */
test('[require-attr-065] a source of model needs src', async () => {
	expect((await mlRuleTest(rule, '<model><source></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "source" element expects the "src" attribute',
			raw: '<source>',
		},
	]);
	expect((await mlRuleTest(rule, '<model><source src="a.glb"></model>')).violations).toStrictEqual([]);
});

test('[require-attr-066] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<img alt="x" />', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<Img alt="x" as="img" />', config)).violations).toStrictEqual([]);
});

test('[require-attr-067] an alternative of requiredEither counts only where its own condition holds', async () => {
	// `imagesrcset` applies to an image preload, `hreftemplate` to a `messages` link without `href`
	expect((await mlRuleTest(rule, '<link rel="preload" as="image">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "imagesrcset" attribute',
			raw: '<link rel="preload" as="image">',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="messages">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "hreftemplate" attribute',
			raw: '<link rel="messages">',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="messages" hreftemplate="/locale/:lang.msg">')).violations).toStrictEqual(
		[],
	);
	// An alternative that does not apply does not satisfy the requirement either
	expect((await mlRuleTest(rule, '<link rel="stylesheet" hreftemplate="/a.css">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "import" attribute',
			raw: '<link rel="stylesheet" hreftemplate="/a.css">',
		},
	]);
	// An ignored candidate leaves the alternatives that apply
	expect(
		(await mlRuleTest(rule, '<link rel="preload" as="image">', { rule: { options: { ignoreAttrs: ['href'] } } }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "imagesrcset" attribute',
			raw: '<link rel="preload" as="image">',
		},
	]);
});

test('[require-attr-068] an alternative whose condition the markup does not decide counts', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<link rel={r} hreftemplate="/locale/:lang.msg" />', config)).violations,
	).toStrictEqual([]);
});

test('[require-attr-069] the attribute that carries the alternatives stays a candidate when every alternative is out of its condition', async () => {
	expect(
		(await mlRuleTest(rule, '<meta itemprop="a" name="b" http-equiv="refresh" charset="utf-8" content="0">'))
			.violations,
	).toStrictEqual([]);
});

test('[require-attr-070] an alternative out of its condition does not satisfy the requirement', async () => {
	expect((await mlRuleTest(rule, '<link rel="stylesheet" imagesrcset="a.png">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "import" attribute',
			raw: '<link rel="stylesheet" imagesrcset="a.png">',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="messages preload" as="image">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" or the "hreftemplate" or the "imagesrcset" attribute',
			raw: '<link rel="messages preload" as="image">',
		},
	]);
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<link rel={r} />', { ...config, rule: { options: { ignoreAttrs: ['href'] } } }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "hreftemplate" or the "import" attribute',
			raw: '<link rel={r} />',
		},
	]);
});

test.each([
	'<link import="foo" rel="stylesheet">',
	'<link href="/a.css" import="foo" rel="stylesheet">',
	'<link import="foo" rel="alternate stylesheet" title="x">',
	'<link import="foo" rel="STYLESHEET">',
	'<link import="" rel="stylesheet">',
	'<link import rel="stylesheet">',
])('[require-attr-072] a stylesheet link with an import needs no href: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[require-attr-073] an alternate stylesheet with an import still asks for the title; a preload or an icon with an import still asks for href', async () => {
	expect((await mlRuleTest(rule, '<link import="foo" rel="alternate stylesheet">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "title" attribute',
			raw: '<link import="foo" rel="alternate stylesheet">',
		},
	]);
	expect((await mlRuleTest(rule, '<link as="style" import="foo" rel="preload">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" attribute',
			raw: '<link as="style" import="foo" rel="preload">',
		},
	]);

	expect((await mlRuleTest(rule, '<link import="foo" rel="icon">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "link" element expects the "href" attribute',
			raw: '<link import="foo" rel="icon">',
		},
	]);
	// An undecided rel counts as holding, so the import satisfies the requirement
	expect(
		(await mlRuleTest(rule, '<link rel={r} import="foo" />', { parser: { '.*': '@markuplint/jsx-parser' } }))
			.violations,
	).toStrictEqual([]);
});

// The pairing of `imagesrcset` and `imagesizes` is no-unpaired-srcset-sizes's: only a width descriptor asks for
// `imagesizes`, which a selector cannot read
// https://html.spec.whatwg.org/multipage/semantics.html#attr-link-imagesizes
// > If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the
// > imagesizes attribute must also be present, and is a sizes attribute.
test.each([
	'<link rel="preload" as="image" imagesrcset="a.png 1x">',
	'<link rel="preload" as="image" imagesrcset="a.png">',
	'<link rel="preload" as="image" imagesrcset="a.png 100w">',
	'<link rel="stylesheet" href="a.css" imagesrcset="a.png">',
	'<link rel="preload" as="image" href="a.png" imagesizes="100vw">',
])('[require-attr-074] imagesizes and imagesrcset do not ask for each other: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[require-attr-075] a prop that the component does not pass on does not make an attribute required', async () => {
	const pretendersOf = (inheritAttrs: boolean) => [{ selector: 'MyMeta', as: { element: 'meta', inheritAttrs } }];
	expect(
		(await mlRuleTest(rule, '<MyMeta name="a"></MyMeta>', { pretenders: pretendersOf(false) })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message:
				'The "meta" element expects the "charset" or the "http-equiv" or the "itemprop" or the "name" attribute',
			raw: '<MyMeta name="a">',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<MyMeta name="a"></MyMeta>', { pretenders: pretendersOf(true) })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "meta" element expects the "content" attribute',
			raw: '<MyMeta name="a">',
		},
	]);
});

test('[require-attr-076] a severity alone turns on the rule that is off, with its default value', async () => {
	const { violations } = await mlRuleTest(rule, '<img>', {
		rule: false,
		nodeRule: [{ selector: 'img', rule: { severity: 'info' } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'info',
			message: 'The "img" element expects the "src" or the "srcset" attribute',
			line: 1,
			col: 1,
			raw: '<img>',
		},
	]);
});

test.each([
	['<!doctype html><html><html lang="en"><head></head><body></body></html>', []],
	['<!doctype html><html><head></head><body><HTML class="a" LANG=en></body></html>', []],
	[
		'<!doctype html><html><html class="a" title=" lang "><head></head><body></body></html>',
		[
			{
				severity: 'error',
				line: 1,
				col: 16,
				message: 'The "html" element expects the "lang" attribute',
				raw: '<html>',
			},
		],
	],
	[
		'<!doctype html><html><head></head><body><body lang="en"></body></html>',
		[
			{
				severity: 'error',
				line: 1,
				col: 16,
				message: 'The "html" element expects the "lang" attribute',
				raw: '<html>',
			},
		],
	],
	[
		'<!doctype html><html><head></head><body><template><p><html lang="en"></p></template></body></html>',
		[
			{
				severity: 'error',
				line: 1,
				col: 16,
				message: 'The "html" element expects the "lang" attribute',
				raw: '<html>',
			},
		],
	],
	[
		'<!doctype html><html><head></head><body><html lang="en" ',
		[
			{
				severity: 'error',
				line: 1,
				col: 16,
				message: 'The "html" element expects the "lang" attribute',
				raw: '<html>',
			},
		],
	],
])(
	'[require-attr-077] a second start tag gives the element the attributes that it lacks: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, { nodeRule: [{ selector: 'html', rule: 'lang' }] });
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['<img src="x" <% if (a) { %> alt="b" <% } %>>', []],
	['<img src="x" <% if (a) { %> alt="b" <% } else { %> alt="c" <% } %>>', []],
	[
		'<img src="x" <% if (a) { %> class="b" <% } %>>',
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "img" element expects the "alt" attribute',
				raw: '<img src="x" <% if (a) { %> class="b" <% } %>>',
			},
		],
	],
	[
		'<img src="x" <%# alt="b" %>>',
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "img" element expects the "alt" attribute',
				raw: '<img src="x" <%# alt="b" %>>',
			},
		],
	],
	['<img <%- a %>>', []],
])('[require-attr-078] the branches of a template language: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, {
		nodeRule: [{ selector: 'img', rule: 'alt' }],
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual(expected);
});

describe('a directive satisfies the name that it is written with', () => {
	const htmx = { specs: { '.*': '@markuplint/htmx-spec' } };
	const vue = { specs: { '.*': '@markuplint/vue-spec' }, parser: { '.*': '@markuplint/vue-parser' } };
	const astro = { parser: { '.*': '@markuplint/astro-parser' } };

	test.each([
		['hx-on:click', '<b hx-on:click="a">x</b>', htmx],
		['data-hx-on:click', '<b data-hx-on:click="a">x</b>', htmx],
		['data-hx-on:click', '<b DATA-HX-ON:click="a">x</b>', htmx],
		[':title', '<template><b :title="a">x</b></template>', vue],
		['title', '<template><b :title="a">x</b></template>', vue],
		['@click', '<template><b @click="a">x</b></template>', vue],
		['class:list', '<b class:list={a}>x</b>', astro],
		['set:html', '<b set:html={a} />', astro],
	])('[require-attr-079] %s: %s', async (name, code, config) => {
		const nodeRule = [{ selector: 'b', rule: name }];
		expect((await mlRuleTest(rule, code, { ...config, nodeRule })).violations).toStrictEqual([]);
	});

	test('[require-attr-080] is reported when it is not there', async () => {
		const nodeRule = [{ selector: 'b', rule: 'hx-on:click' }];
		const { violations } = await mlRuleTest(rule, '<b hx-get="a">x</b>', { ...htmx, nodeRule });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "b" element expects the "hx-on:click" attribute',
				raw: '<b hx-get="a">',
			},
		]);
	});
});

test('[require-attr-081] the attributes of an ignored `html` tag are not those of a component that stands for an `html`', async () => {
	const { violations } = await mlRuleTest(rule, '<div><x-a>a</x-a><html lang="ja"></div>', {
		nodeRule: [{ selector: 'x-a', rule: 'lang' }],
		pretenders: { data: [{ selector: 'x-a', as: 'html' }] },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "html" element expects the "lang" attribute',
			raw: '<x-a>',
		},
	]);
});

test('[require-attr-082] an `image` is an `img` to the HTML parser', async () => {
	const messages = async (code: string, required: string | boolean = 'alt') =>
		(await mlRuleTest(rule, code, { rule: required })).violations.map(({ message }) => message);
	expect(await messages('<image src="a">')).toStrictEqual(['The "img" element expects the "alt" attribute']);
	expect(await messages('<image src="a" alt="b">')).toStrictEqual([]);
	expect(await messages('<image alt="b">', true)).toStrictEqual([
		'The "img" element expects the "src" or the "srcset" attribute',
	]);
});
