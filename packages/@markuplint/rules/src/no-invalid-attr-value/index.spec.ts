import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[no-invalid-attr-value-001] Type check', async () => {
	const { violations } = await mlRuleTest(rule, '<form name=""></form>');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "name" attribute must not be empty',
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-002] Updated the hidden attribute type to Enum form Boolean', async () => {
	expect((await mlRuleTest(rule, '<div hidden></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden=""></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="hidden"></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="until-found"></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="invalid"></div>')).violations.length).toBe(1);
});

test('[no-invalid-attr-value-003] complex type', async () => {
	const { violations } = await mlRuleTest(rule, '<input autocomplete="section-a section-b"/>');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message:
				'It includes unexpected characters. The "autocomplete" attribute expects autofill field name (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-field)',
			raw: 'section-b',
		},
	]);
});

test('[no-invalid-attr-value-004] disable', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<a invalid-attr referrerpolicy="invalid-value"><img src=":::::"></a>',
		{ rule: false },
	);

	expect(violations.length).toBe(0);
});

test('[no-invalid-attr-value-005] the input element type case-insensitive', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" checked>');

	expect(violations.length).toBe(0);

	const { violations: violations2 } = await mlRuleTest(rule, '<input type="checkBox" checked>');

	expect(violations2.length).toBe(0);
});

test('[no-invalid-attr-value-006] custom rule', async () => {
	const { violations } = await mlRuleTest(rule, '<x-el x-attr="123"></x-el><x-el x-attr="abc"></x-el>', {
		rule: {
			options: {
				allowAttrs: {
					'x-attr': {
						pattern: '/[a-z]+/',
					},
				},
			},
		},
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "x-attr" attribute expects regular expression (/[a-z]+/)',
			raw: '123',
		},
	]);
});

test('[no-invalid-attr-value-007] custom rule', async () => {
	const { violations } = await mlRuleTest(rule, '<x-el x-attr="123"></x-el><x-el x-attr="abc"></x-el>', {
		rule: {
			options: {
				allowAttrs: [
					{
						name: 'x-attr',
						value: {
							pattern: '/[a-z]+/',
						},
					},
				],
			},
		},
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "x-attr" attribute expects regular expression (/[a-z]+/)',
			raw: '123',
		},
	]);
});

test('[no-invalid-attr-value-008] custom rule: type', async () => {
	const { violations } = await mlRuleTest(rule, '<x-el x-attr="123"></x-el><x-el x-attr="abc"></x-el>', {
		rule: {
			options: {
				allowAttrs: {
					'x-attr': 'Int',
				},
			},
		},
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 41,
			message: 'It includes unexpected characters. The "x-attr" attribute expects integer',
			raw: 'abc',
		},
	]);
});

test('[no-invalid-attr-value-009] custom element and custom rule', async () => {
	const { violations } = await mlRuleTest(rule, '<custom-element any-attr="any-string"></custom-element>', {
		nodeRule: [
			{
				selector: 'custom-element',
				rule: {
					options: {
						allowAttrs: {
							'any-attr': 'Int',
						},
					},
				},
			},
		],
	});

	expect(violations.length).toBe(1);
});

test('[no-invalid-attr-value-010] custom element and custom rule', async () => {
	const { violations } = await mlRuleTest(rule, '<custom-element any-attr="any-string"></custom-element>', {
		nodeRule: [
			{
				selector: 'custom-element',
				rule: {
					options: {
						allowAttrs: [
							{
								name: 'any-attr',
								value: 'Int',
							},
						],
					},
				},
			},
		],
	});

	expect(violations.length).toBe(1);
});

test('[no-invalid-attr-value-011] URL attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="https://sample.com/path/to">');
	expect(violations.length).toBe(0);

	const { violations: violations2 } = await mlRuleTest(rule, '<img src="//sample.com/path/to">');
	expect(violations2.length).toBe(0);

	// `//user:pass@sample.com/path/to` has credentials, which the URL Standard reports as
	// invalid-credentials.
	// https://url.spec.whatwg.org/#invalid-credentials
	const { violations: violations3 } = await mlRuleTest(rule, '<img src="//user:pass@sample.com/path/to">');
	expect(violations3.length).toBe(1);

	const { violations: violations4 } = await mlRuleTest(rule, '<img src="/path/to">');
	expect(violations4.length).toBe(0);

	const { violations: violations5 } = await mlRuleTest(rule, '<img src="/path/to?param=value">');
	expect(violations5.length).toBe(0);

	const { violations: violations6 } = await mlRuleTest(rule, '<img src="/?param=value">');
	expect(violations6.length).toBe(0);

	const { violations: violations7 } = await mlRuleTest(rule, '<img src="?param=value">');
	expect(violations7.length).toBe(0);

	const { violations: violations8 } = await mlRuleTest(rule, '<img src="path/to">');
	expect(violations8.length).toBe(0);

	const { violations: violations9 } = await mlRuleTest(rule, '<img src="./path/to">');
	expect(violations9.length).toBe(0);

	const { violations: violations10 } = await mlRuleTest(rule, '<img src="../path/to">');
	expect(violations10.length).toBe(0);

	const { violations: violations11 } = await mlRuleTest(rule, '<img src="/path/to#hash">');
	expect(violations11.length).toBe(0);

	const { violations: violations12 } = await mlRuleTest(rule, '<img src="#hash">');
	expect(violations12.length).toBe(0);
});

test('[no-invalid-attr-value-012] URL Living Standard validation errors', async () => {
	// invalid-credentials with non-empty userinfo (`//user:pass@host`) is
	// already asserted in [no-invalid-attr-value-011] violations3 — we do not
	// duplicate it here. The empty-userinfo variant below exercises a separate
	// regex branch (`SPECIAL_SCHEME_AUTHORITY_HAS_AT_SIGN` matching `@` without
	// any chars before it), so it is covered here.
	// https://url.spec.whatwg.org/#invalid-credentials
	const { violations: emptyUserinfo } = await mlRuleTest(rule, '<a href="http://@example.com"></a>');
	expect(emptyUserinfo.length).toBe(1);

	// special-scheme-missing-following-solidus — `http:foo` (no `//`).
	// https://url.spec.whatwg.org/#special-scheme-missing-following-solidus
	const { violations: missingSolidus } = await mlRuleTest(rule, '<a href="http:foo"></a>');
	expect(missingSolidus.length).toBe(1);

	// special-scheme single-slash variant — `http:/foo` (only one `/`).
	const { violations: singleSlash } = await mlRuleTest(rule, '<a href="http:/foo"></a>');
	expect(singleSlash.length).toBe(1);

	// file-scheme-missing-following-solidus — `file:foo`.
	// https://url.spec.whatwg.org/#file-scheme-missing-following-solidus
	const { violations: fileNoSolidus } = await mlRuleTest(rule, '<a href="file:foo"></a>');
	expect(fileNoSolidus.length).toBe(1);

	// invalid-reverse-solidus — `\` in special-scheme URL.
	// https://url.spec.whatwg.org/#invalid-reverse-solidus
	const { violations: reverseSolidus } = await mlRuleTest(rule, '<a href="http://example.com\\foo"></a>');
	expect(reverseSolidus.length).toBe(1);

	// invalid-URL-unit — `|` is not a URL code point.
	// https://url.spec.whatwg.org/#invalid-url-unit
	const { violations: windowsDrive } = await mlRuleTest(rule, '<a href="file:///C|/foo"></a>');
	expect(windowsDrive.length).toBe(1);

	// multiple `#` — second `#` is invalid-URL-unit in fragment grammar.
	// https://url.spec.whatwg.org/#invalid-url-unit
	const { violations: multipleHash } = await mlRuleTest(rule, '<a href="http://example.com/#a#b"></a>');
	expect(multipleHash.length).toBe(1);
});

test('[no-invalid-attr-value-013] URL types other than a plain URL are validated by the URL Living Standard', async () => {
	// `BaseURL` validates by `checkURL` what passes its data:/javascript: scheme filter.
	// https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url
	const { violations: baseHrefCredentials } = await mlRuleTest(rule, '<base href="http://user:pass@example.com/">');
	expect(baseHrefCredentials.length).toBe(1);

	// `NonEmptyURL` rejects empty / whitespace-only `src` on media elements.
	// https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces
	const { violations: imgSrcEmpty } = await mlRuleTest(rule, '<img src="" alt>');
	expect(imgSrcEmpty.length).toBe(1);
	const { violations: imgSrcWhitespace } = await mlRuleTest(rule, '<img src="   " alt>');
	expect(imgSrcWhitespace.length).toBe(1);
	const { violations: scriptSrcEmpty } = await mlRuleTest(rule, '<script src=""></script>');
	expect(scriptSrcEmpty.length).toBe(1);

	// `AbsoluteURLOrEmpty` — `<input type=url value>` accepts empty but
	// rejects relative URLs (HTML LS §4.10.5.1.7).
	const { violations: inputUrlEmpty } = await mlRuleTest(rule, '<input type="url" value="">');
	expect(inputUrlEmpty.length).toBe(0);
	const { violations: inputUrlRelative } = await mlRuleTest(rule, '<input type="url" value="/relative">');
	expect(inputUrlRelative.length).toBe(1);

	// `[` / `]` outside the IPv6 host position — invalid-URL-unit.
	// https://url.spec.whatwg.org/#invalid-url-unit
	const { violations: brackets } = await mlRuleTest(rule, '<a href="[61:24:74]:98"></a>');
	expect(brackets.length).toBe(1);

	// `data:` URL without `,` — RFC 2397 grammar violation.
	// https://datatracker.ietf.org/doc/html/rfc2397
	const { violations: dataNoComma } = await mlRuleTest(rule, '<a href="data:/example.com/"></a>');
	expect(dataNoComma.length).toBe(1);

	// `AbsoluteURL` validates by `checkURL`, so itemtype tokens get the
	// URL LS validation surface (multi-hash etc.).
	const { violations: itemtypeMultiHash } = await mlRuleTest(
		rule,
		'<div itemscope itemtype="http://example.com/#a#b"></div>',
	);
	expect(itemtypeMultiHash.length).toBe(1);
});

test('[no-invalid-attr-value-014] Overwrite type', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<time datetime="overwrite-type"></time><time datetime="2000-01-01"></time>',
		{
			rule: {
				options: {
					allowAttrs: {
						datetime: {
							enum: ['overwrite-type'],
						},
					},
				},
			},
		},
	);
	const { violations: violations2 } = await mlRuleTest(
		rule,
		'<time datetime="overwrite-type"></time><time datetime="2000-01-01"></time>',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 56,
			message: 'The "datetime" attribute expects "overwrite-type"',
			raw: '2000-01-01',
		},
	]);
	expect(violations2).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message:
				'The year part includes unexpected characters (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
			raw: 'overwrite',
		},
	]);
});

test('[no-invalid-attr-value-015] Overwrite type', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<time datetime="overwrite-type"></time><time datetime="2000-01-01"></time>',
		{
			rule: {
				options: {
					allowAttrs: [
						{
							name: 'datetime',
							value: {
								enum: ['overwrite-type'],
							},
						},
					],
				},
			},
		},
	);
	const { violations: violations2 } = await mlRuleTest(
		rule,
		'<time datetime="overwrite-type"></time><time datetime="2000-01-01"></time>',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 56,
			message: 'The "datetime" attribute expects "overwrite-type"',
			raw: '2000-01-01',
		},
	]);
	expect(violations2).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message:
				'The year part includes unexpected characters (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
			raw: 'overwrite',
		},
	]);
});

test('[no-invalid-attr-value-016] svg', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<svg>
					<rect mask="20px
					hogehoge" />
				</svg>
				`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 3,
			col: 6,
			message:
				'The value part of the "mask" attribute expects the CSS Syntax "<\'mask\'>" (https://csstree.github.io/docs/syntax/#Property:mask)',
			raw: 'hogehoge',
		},
	]);
});

test('[no-invalid-attr-value-017] svg', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<svg>
					<rect transform="translate(300px, 300px)" />
				</svg>
				`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-018] regexSelector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<picture>
	<source srcset="logo-3x.png 3x">
	<source srcset="logo@3x.png 3x">
	<source srcset="logo-2x.png 2x">
	<source srcset="logo@2x.png 2x">
	<img src="logo.png" alt="logo">
</picture>
`,
		{
			nodeRule: [
				{
					regexSelector: {
						nodeName: 'img',
						attrName: 'src',
						attrValue: '/^(?<FileName>.+)\\.(?<Exp>png|jpg|webp|gif)$/',
						combination: {
							combinator: ':has(~)',
							nodeName: 'source',
						},
					},
					rule: {
						options: {
							allowAttrs: {
								srcset: {
									enum: ['{{FileName}}@2x.{{Exp}} 2x', '{{FileName}}@3x.{{Exp}} 3x'],
								},
							},
						},
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 18,
			message: 'The "srcset" attribute expects either "logo@2x.png 2x", "logo@3x.png 3x"',
			raw: 'logo-3x.png 3x',
		},
		{
			severity: 'error',
			line: 4,
			col: 18,
			message: 'The "srcset" attribute expects either "logo@2x.png 2x", "logo@3x.png 3x"',
			raw: 'logo-2x.png 2x',
		},
	]);
});

test('[no-invalid-attr-value-019] regexSelector', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<picture>
	<source srcset="logo-3x.png 3x">
	<source srcset="logo@3x.png 3x">
	<source srcset="logo-2x.png 2x">
	<source srcset="logo@2x.png 2x">
	<img src="logo.png" alt="logo">
</picture>
`,
		{
			nodeRule: [
				{
					regexSelector: {
						nodeName: 'img',
						attrName: 'src',
						attrValue: '/^(?<FileName>.+)\\.(?<Exp>png|jpg|webp|gif)$/',
						combination: {
							combinator: ':has(~)',
							nodeName: 'source',
						},
					},
					rule: {
						options: {
							allowAttrs: [
								{
									name: 'srcset',
									value: {
										enum: ['{{FileName}}@2x.{{Exp}} 2x', '{{FileName}}@3x.{{Exp}} 3x'],
									},
								},
							],
						},
					},
				},
			],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 18,
			message: 'The "srcset" attribute expects either "logo@2x.png 2x", "logo@3x.png 3x"',
			raw: 'logo-3x.png 3x',
		},
		{
			severity: 'error',
			line: 4,
			col: 18,
			message: 'The "srcset" attribute expects either "logo@2x.png 2x", "logo@3x.png 3x"',
			raw: 'logo-2x.png 2x',
		},
	]);
});

test('[no-invalid-attr-value-020] Booleanish', async () => {
	expect((await mlRuleTest(rule, '<div contenteditable></div>')).violations).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<div contentEditable></div>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);

	// No warning because checking by the wai-aria rule
	expect(
		(
			await mlRuleTest(rule, '<div aria-hidden></div>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-021] HTML: contenteditable="inherit" is invalid (no spec override)', async () => {
	const { violations } = await mlRuleTest(rule, '<div contenteditable="inherit"></div>');
	expect(violations.length).toBe(1);
	expect(violations[0]!.raw).toBe('inherit');
	expect(violations[0]!.message).toMatch(/contenteditable/);
});

test('[no-invalid-attr-value-022] React: contentEditable="inherit" is valid via react-spec override', async () => {
	const { violations } = await mlRuleTest(rule, '<div contentEditable="inherit"></div>', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-023] React: contentEditable="banana" is still invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<div contentEditable="banana"></div>', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});
	expect(violations.length).toBe(1);
	expect(violations[0]!.raw).toBe('banana');
	expect(violations[0]!.message).toMatch(/contenteditable/);
});

test('[no-invalid-attr-value-024] Svelte: contentEditable="inherit" is valid via svelte-spec override', async () => {
	const { violations } = await mlRuleTest(rule, '<div contentEditable="inherit"></div>', {
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
		specs: {
			'.*': '@markuplint/svelte-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-025] Svelte: contenteditable="inherit" is valid (lowercase content attribute name)', async () => {
	const { violations } = await mlRuleTest(rule, '<div contenteditable="inherit"></div>', {
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
		specs: {
			'.*': '@markuplint/svelte-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-026] Multiple Type', async () => {
	expect((await mlRuleTest(rule, '<button command="toggle-popover"></button>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<button command="--custom"></button>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<button command="invalid"></button>')).violations).toStrictEqual([
		{
			severity: 'error',
			col: 18,
			line: 1,
			message:
				'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal", "toggle-overscroll", "show-overscroll", "hide-overscroll". Or, the "command" attribute expects the custom command format. Did you mean "--invalid"? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
			raw: 'invalid',
		},
	]);
});

test('[no-invalid-attr-value-027] CSS Functions', async () => {
	expect((await mlRuleTest(rule, '<div style="prop: var(--x)"></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-028] the destinations that as accepts depend on whether rel is preload or modulepreload', async () => {
	// Valid preload destinations
	expect((await mlRuleTest(rule, '<link rel="preload" as="fetch" href="/api" />')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<link rel="preload" as="font" href="/font.woff2" />')).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, '<link rel="preload" as="script" href="/app.js" />')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<link rel="preload" as="style" href="/app.css" />')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<link rel="preload" as="track" href="/sub.vtt" />')).violations).toStrictEqual([]);

	// Valid module preload destinations
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="script" href="/mod.js" />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="worker" href="/worker.js" />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="json" href="/data.json" />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="style" href="/mod.css" />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="audioworklet" href="/audio.js" />')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="modulepreload" as="text" href="/data.txt" />')).violations,
	).toStrictEqual([]);

	// Invalid: values not valid for preload (condition-specific enum)
	expect((await mlRuleTest(rule, '<link rel="preload" as="audio" href="/audio.mp3" />')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "as" attribute expects either "fetch", "font", "image", "script", "style", "track"',
			raw: 'audio',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="preload" as="video" href="/video.mp4" />')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "as" attribute expects either "fetch", "font", "image", "script", "style", "track"',
			raw: 'video',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="preload" as="document" href="/page" />')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "as" attribute expects either "fetch", "font", "image", "script", "style", "track"',
			raw: 'document',
		},
	]);
});

test('[no-invalid-attr-value-029] referrerpolicy is valid on a script and on an img', async () => {
	expect(
		(await mlRuleTest(rule, '<script src="foo.js" referrerpolicy="no-referrer"></script>')).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<img src="foo.png" referrerpolicy="no-referrer"></img>')).violations).toStrictEqual(
		[],
	);
});

test('[no-invalid-attr-value-030] the transform attribute of an SVG element in the legacy syntax, a list of functions, is valid', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><rect transform="translate(300 300) rotate(180)" /></svg>')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-031] command="request-close" is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dialog id="d"><button command="request-close" commandfor="d">Close</button></dialog>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-032] command="close" is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dialog id="d"><button command="close" commandfor="d">Close</button></dialog>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-033] command="invalid-value" is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<dialog id="d"><button command="invalid-value" commandfor="d">Close</button></dialog>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message:
				'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal", "toggle-overscroll", "show-overscroll", "hide-overscroll". Or, the "command" attribute expects the custom command format. Did you mean "--invalid-value"? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
			raw: 'invalid-value',
		},
	]);
});

test('[no-invalid-attr-value-034] headingoffset with valid value is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<section headingoffset="1"><h2>Title</h2></section>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-035] headingoffset="0" is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<div headingoffset="0"><h1>Title</h1></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-036] headingoffset="8" is valid (max)', async () => {
	const { violations } = await mlRuleTest(rule, '<div headingoffset="8"><h1>Title</h1></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-037] headingoffset with non-integer value is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<div headingoffset="abc"><h1>Title</h1></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message:
				'It includes unexpected characters. The "headingoffset" attribute expects integer greater than or equal to 0 less than or equal to 8',
			raw: 'abc',
		},
	]);
});

test('[no-invalid-attr-value-038] headingreset is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<div headingreset><h1>Title</h1></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-039] focusgroup with valid behavior keyword', async () => {
	expect((await mlRuleTest(rule, '<div focusgroup="toolbar"></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-040] focusgroup with multiple valid tokens', async () => {
	expect((await mlRuleTest(rule, '<div focusgroup="tablist inline wrap"></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-041] focusgroup with all valid tokens', async () => {
	expect((await mlRuleTest(rule, '<ul focusgroup="menu block nowrap nomemory"></ul>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-042] focusgroup with invalid token', async () => {
	const { violations } = await mlRuleTest(rule, '<div focusgroup="invalid"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: expect.stringContaining('"focusgroup"'),
			raw: 'invalid',
		},
	]);
});

test('[no-invalid-attr-value-043] focusgroup with valid and invalid tokens mixed', async () => {
	const { violations } = await mlRuleTest(rule, '<div focusgroup="toolbar invalidmod"></div>');
	expect(violations.length).toBe(1);
	expect(violations[0]!.raw).toBe('invalidmod');
});

test('[no-invalid-attr-value-044] focusgroup="none" is valid', async () => {
	expect((await mlRuleTest(rule, '<li focusgroup="none"></li>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-045] focusgroup is case-insensitive', async () => {
	expect((await mlRuleTest(rule, '<div focusgroup="TOOLBAR"></div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div focusgroup="Menu Inline Wrap"></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-046] focusgroup rejects duplicate tokens', async () => {
	const { violations } = await mlRuleTest(rule, '<div focusgroup="toolbar toolbar"></div>');
	expect(violations.length).toBeGreaterThanOrEqual(1);
});

test('[no-invalid-attr-value-047] focusgroup with empty value is valid (zero tokens allowed)', async () => {
	expect((await mlRuleTest(rule, '<div focusgroup=""></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-048] focusgroupstart boolean attribute is valid', async () => {
	expect((await mlRuleTest(rule, '<button focusgroupstart></button>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-049] focusgroup on any element (global attribute)', async () => {
	expect((await mlRuleTest(rule, '<nav focusgroup="menubar"></nav>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<span focusgroupstart></span>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-050] empty lang attribute is valid (language set to unknown)', async () => {
	expect((await mlRuleTest(rule, '<html lang=""></html>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<html lang></html>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div lang=""></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-051] script type="speculationrules" is valid', async () => {
	expect(
		(await mlRuleTest(rule, '<script type="speculationrules">{"prerender":[{"urls":["/page"]}]}</script>'))
			.violations,
	).toStrictEqual([]);
	// `xml:lang` is still a language tag.
	expect(
		(await mlRuleTest(rule, '<svg><defs><font><glyph xml:lang="not a tag!"/></font></defs></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			message:
				'It includes unexpected characters. The "xml:lang" attribute expects the BCP47 format (https://www.rfc-editor.org/info/bcp47)',
			raw: 'not a tag!',
		},
	]);
});

test('[no-invalid-attr-value-052] crossorigin enum value is still validated when a condition overrides the global attribute', async () => {
	// Overriding a global category attribute with a condition must not drop
	// the enum type definition.
	const { violations } = await mlRuleTest(rule, '<script src="app.js" crossorigin="unknown"></script>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			message: 'The "crossorigin" attribute expects either "", "anonymous", "use-credentials"',
			raw: 'unknown',
		},
	]);
});

test('[no-invalid-attr-value-053] fetchpriority enum value is still validated when a condition overrides the global attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<script src="app.js" fetchpriority="urgent"></script>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 37,
			message: 'The "fetchpriority" attribute expects either "high", "low", "auto"',
			raw: 'urgent',
		},
	]);
});

test('[no-invalid-attr-value-054] empty type is a classic script: defer is allowed', async () => {
	// HTML LS: "Omitting the attribute, setting it to the empty string, or
	// setting it to a JavaScript MIME type essence match means that the script
	// is a classic script" — so defer must NOT be flagged here, and neither
	// is the empty type value itself: the type attribute's enum lists the
	// empty string beside the keywords.
	const { violations } = await mlRuleTest(rule, '<script type="" src="app.js" defer></script>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-055] srcset rejects zero width descriptor', async () => {
	const { violations } = await mlRuleTest(rule, '<img srcset="x 0w" sizes="100vw" src=x alt=x>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-056] srcset rejects zero density descriptor', async () => {
	const { violations } = await mlRuleTest(rule, '<img srcset="x 0x" src=x alt=x>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-057] srcset accepts valid width descriptor', async () => {
	expect((await mlRuleTest(rule, '<img srcset="x 100w" sizes="100vw" src=x alt=x>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-058] integrity rejects md5 hash', async () => {
	const { violations } = await mlRuleTest(rule, '<script src="x" integrity="md5-abc123"></script>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-059] integrity accepts sha256 hash', async () => {
	expect((await mlRuleTest(rule, '<script src="x" integrity="sha256-abc123"></script>')).violations).toStrictEqual(
		[],
	);
});

test('[no-invalid-attr-value-060] input[type=color] with a CSS color keyword', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="color" value="red">');
	const valueViolation = violations.find(v => v.raw === 'red');
	expect(valueViolation).toBeUndefined();
});

test('[no-invalid-attr-value-061] input[type=color] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="color" value="#ff0000">');
	expect(violations.some(v => v.raw === '#ff0000')).toBe(false);
});

test('[no-invalid-attr-value-062] input[type=url] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="url" value="http://example.com/path with space">');
	expect(violations.some(v => v.raw === 'http://example.com/path with space')).toBe(true);
});

test('[no-invalid-attr-value-063] input[type=url] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="url" value="https://example.com">');
	expect(violations.some(v => v.raw === 'https://example.com')).toBe(false);
});

test('[no-invalid-attr-value-064] input[type=number] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="number" value="abc">');
	expect(violations.some(v => v.raw === 'abc')).toBe(true);
});

test('[no-invalid-attr-value-065] input[type=number] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="number" value="42">');
	expect(violations.some(v => v.raw === '42')).toBe(false);
});

test('[no-invalid-attr-value-066] input[type=text] value is not validated (Any fallback)', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" value="anything goes">');
	expect(violations.some(v => v.raw === 'anything goes')).toBe(false);
});

test('[no-invalid-attr-value-067] input without type: value is not validated (Any fallback)', async () => {
	const { violations } = await mlRuleTest(rule, '<input value="anything">');
	expect(violations.some(v => v.raw === 'anything')).toBe(false);
});

test('[no-invalid-attr-value-068] input[type=email] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="email" value="not-an-email">');
	expect(violations.some(v => v.raw === 'not-an-email')).toBe(true);
});

test('[no-invalid-attr-value-069] input[type=email] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="email" value="user@example.com">');
	expect(violations.some(v => v.raw === 'user@example.com')).toBe(false);
});

test('[no-invalid-attr-value-070] input[type=date] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="date" value="2024/01/15">');
	expect(violations.some(v => v.raw === '2024/01/15')).toBe(true);
});

test('[no-invalid-attr-value-071] input[type=date] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="date" value="2024-01-15">');
	expect(violations.some(v => v.raw === '2024-01-15')).toBe(false);
});

test('[no-invalid-attr-value-072] input[type=range] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="range" value="50">');
	expect(violations.some(v => v.raw === '50')).toBe(false);
});

test('[no-invalid-attr-value-073] input[type=range] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="range" value="abc">');
	expect(violations.some(v => v.raw === 'abc')).toBe(true);
});

test('[no-invalid-attr-value-074] input[type=time] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="time" value="12:30">');
	expect(violations.some(v => v.raw === '12:30')).toBe(false);
});

test('[no-invalid-attr-value-075] input[type=time] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="time" value="25:99">');
	// Token-based checker reports the first invalid part ("25"), not the whole value.
	expect(violations.some(v => v.message.includes('"value"'))).toBe(true);
});

test('[no-invalid-attr-value-076] input[type=month] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="month" value="2024-01">');
	expect(violations.some(v => v.raw === '2024-01')).toBe(false);
});

test('[no-invalid-attr-value-077] input[type=month] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="month" value="2024-13">');
	expect(violations.some(v => v.message.includes('"value"'))).toBe(true);
});

test('[no-invalid-attr-value-078] input[type=week] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="week" value="2024-W03">');
	expect(violations.some(v => v.raw === '2024-W03')).toBe(false);
});

test('[no-invalid-attr-value-079] input[type=week] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="week" value="2024-03">');
	expect(violations.some(v => v.message.includes('"value"'))).toBe(true);
});

test('[no-invalid-attr-value-080] input[type=datetime-local] with valid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="datetime-local" value="2024-01-15T12:30">');
	expect(violations.some(v => v.raw === '2024-01-15T12:30')).toBe(false);
});

test('[no-invalid-attr-value-081] input[type=datetime-local] with invalid value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="datetime-local" value="2024-01-15">');
	expect(violations.some(v => v.message.includes('"value"'))).toBe(true);
});

test('[no-invalid-attr-value-082] input[type=color] with a value that is no CSS color', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="color" value="not-a-color">');
	const valueViolation = violations.find(v => v.raw === 'not-a-color');
	expect(valueViolation).toBeDefined();
	expect(valueViolation!.message).toContain('CSS color');
});

test('[no-invalid-attr-value-083] input[type=color] with a three-digit hex color', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="color" value="#fff">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-084] input[type=color] with six hex digits but no number sign', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="color" value="ff0000">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message:
				'The "value" attribute expects the CSS color format (https://html.spec.whatwg.org/multipage/input.html#color-state-(type=color))',
			raw: 'ff0000',
		},
	]);
});

test('[no-invalid-attr-value-085] rel=preload with valid as value', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="preload" href="/a.js" as="script">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-086] rel=preload with invalid as value (json is modulepreload-only)', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="preload" href="/a.json" as="json">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 40,
			message: 'The "as" attribute expects either "fetch", "font", "image", "script", "style", "track"',
			raw: 'json',
		},
	]);
});

test('[no-invalid-attr-value-087] rel=modulepreload with valid as value', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="modulepreload" href="/a.js" as="script">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-088] rel=modulepreload with valid as=json', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="modulepreload" href="/a.json" as="json">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-089] rel=modulepreload with invalid as value (track is preload-only)', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="modulepreload" href="/a.vtt" as="track">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 45,
			message:
				'The "as" attribute expects either "audioworklet", "json", "paintworklet", "script", "serviceworker", "sharedworker", "style", "text", "worker"',
			raw: 'track',
		},
	]);
});

test('[no-invalid-attr-value-090] rel=preload with all valid preload destinations', async () => {
	for (const dest of ['fetch', 'font', 'image', 'script', 'style', 'track']) {
		const { violations } = await mlRuleTest(rule, `<link rel="preload" href="/a" as="${dest}">`);
		expect(violations).toStrictEqual([]);
	}
});

test('[no-invalid-attr-value-091] rel=modulepreload with all valid module destinations', async () => {
	for (const dest of [
		'json',
		'style',
		'text',
		'audioworklet',
		'paintworklet',
		'script',
		'serviceworker',
		'sharedworker',
		'worker',
	]) {
		const { violations } = await mlRuleTest(rule, `<link rel="modulepreload" href="/a" as="${dest}">`);
		expect(violations).toStrictEqual([]);
	}
});

test('[no-invalid-attr-value-092] rel=preload with completely bogus as value', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="preload" href="/a" as="bogus">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			message: 'The "as" attribute expects either "fetch", "font", "image", "script", "style", "track"',
			raw: 'bogus',
		},
	]);
});

test('[no-invalid-attr-value-093] rel with multiple tokens: preload + stylesheet', async () => {
	// condition uses ~= (space-separated token match), so "preload stylesheet" must match
	const { violations } = await mlRuleTest(rule, '<link rel="preload stylesheet" href="/a.css" as="style">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-094] rel=modulepreload as=fetch is invalid (fetch is preload-only)', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="modulepreload" href="/a" as="fetch">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 41,
			message:
				'The "as" attribute expects either "audioworklet", "json", "paintworklet", "script", "serviceworker", "sharedworker", "style", "text", "worker"',
			raw: 'fetch',
		},
	]);
});

test('[no-invalid-attr-value-095] case-insensitive rel matching: rel=PRELOAD', async () => {
	const { violations } = await mlRuleTest(rule, '<link rel="PRELOAD" href="/a.js" as="script">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-096] C1 control U+0080 in href', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\u0080">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-097] C1 control U+009F in href', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\u009F">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-098] BMP noncharacter U+FDD0 in href', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\uFDD0">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-099] BMP noncharacter U+FFFE in href', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\uFFFE">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-100] supplementary plane noncharacter U+1FFFE in href', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\u{1FFFE}">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-101] trailing vertical tab U+000B in href is not silently stripped', async () => {
	// Regression for JavaScript String.prototype.trim() stripping U+000B
	// before the forbidden-code-point check.
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\u000B">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(true);
});

test('[no-invalid-attr-value-102] PUA code point in href is accepted', async () => {
	// Guard against over-broad regex: U+E000 (BMP PUA) is not forbidden.
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\uE000">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(false);
});

test('[no-invalid-attr-value-103] emoji (U+1F4A9) in href is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="http://example.com/\u{1F4A9}">x</a>');
	expect(violations.some(v => v.message.includes('unexpected characters'))).toBe(false);
});

test('[no-invalid-attr-value-104] refresh: bare integer is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="refresh" content="30">');
	expect(violations.some(v => v.raw === '30')).toBe(false);
});

test('[no-invalid-attr-value-105] refresh: integer + "; URL=<url>" is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="refresh" content="0; URL=https://example.com/">');
	expect(violations.some(v => v.raw === '0; URL=https://example.com/')).toBe(false);
});

test('[no-invalid-attr-value-106] refresh: empty content is invalid', async () => {
	// Fixture: html/elements/meta/refresh-empty-novalid.html.
	// Assert on `raw` rather than on a substring of the message — the
	// human wording comes from the type registration and is subject to
	// wording changes, whereas `raw` is the concrete value the rule
	// flagged.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="refresh" content="">');
	expect(violations.some(v => v.raw === '')).toBe(true);
});

test('[no-invalid-attr-value-107] refresh: missing separator is invalid', async () => {
	// Fixture: html/elements/meta/refresh-missing-semicolon-novalid.html
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="refresh" content="5 url=http://example.com">');
	expect(violations.some(v => v.raw === '5 url=http://example.com')).toBe(true);
});

test('[no-invalid-attr-value-108] refresh: whitespace after ";" is optional (nu over-detects)', async () => {
	// Fixture: html/elements/meta/refresh-missing-space-novalid.html.
	// HTML LS §4.2.5.3 clause 3.2 marks the whitespace optional — this
	// fixture is a nu over-detection recorded in excluded-ids.json.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="refresh" content="5;url=http://example.com">');
	expect(violations.some(v => v.raw === '5;url=http://example.com')).toBe(false);
});

test('[no-invalid-attr-value-109] content-type: canonical form is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-type" content="text/html; charset=utf-8">',
	);
	expect(violations.some(v => v.raw === 'text/html; charset=utf-8')).toBe(false);
});

test('[no-invalid-attr-value-110] content-type: malformed MIME is invalid', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="content-type" content="not a mime">');
	expect(violations.some(v => v.raw === 'not a mime')).toBe(true);
});

test('[no-invalid-attr-value-111] content-type: wrong MIME type is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-type" content="text/plain; charset=utf-8">',
	);
	expect(violations.some(v => v.raw === 'text/plain; charset=utf-8')).toBe(true);
});

test('[no-invalid-attr-value-112] x-ua-compatible: "IE=edge" is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="x-ua-compatible" content="IE=edge">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-113] x-ua-compatible: ASCII case-insensitive match is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="x-ua-compatible" content="ie=EDGE">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-114] x-ua-compatible: "IE=10" is invalid', async () => {
	// Fixture: html/elements/meta/x-ua-compatible-not-ie-edge-novalid.html.
	// The comparison is ASCII case-insensitive. The reported raw is the authored text.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="x-ua-compatible" content="IE=10">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "content" attribute expects "IE=edge"',
			line: 1,
			col: 45,
			raw: 'IE=10',
		},
	]);
});

test('[no-invalid-attr-value-115] x-ua-compatible: http-equiv attribute value match is ASCII case-insensitive', async () => {
	// Reflects the shape of the bench fixture, which uses the mixed-case
	// `X-UA-Compatible`. spec.meta.jsonc's condition is
	// `[http-equiv='x-ua-compatible' i]`; the `i` flag must flow through so
	// the enum still fires on mixed-case http-equiv values.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="X-UA-Compatible" content="IE=10">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "content" attribute expects "IE=edge"',
			line: 1,
			col: 45,
			raw: 'IE=10',
		},
	]);
});

test('[no-invalid-attr-value-116] x-ua-compatible: empty content is invalid', async () => {
	// Boundary case: the enum requires exactly `IE=edge`; the empty string
	// is not that. `disallowToSurroundBySpaces` (default true on the enum
	// checker) does not apply here because the value has no content to
	// surround — the empty string fails the enum equality on its own.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="x-ua-compatible" content="">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message: 'The "content" attribute expects "IE=edge"',
			line: 1,
			col: 45,
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-117] http-equiv="default-style" content falls through to Any', async () => {
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="default-style" content="preferred">');
	expect(violations.length).toBe(0);
});

test('[no-invalid-attr-value-118] name= variants fall through to Any', async () => {
	// name=viewport / description / keywords — ConditionalAttributeType
	// array does not match, Any applies, anything passes.
	const { violations } = await mlRuleTest(rule, '<meta name="description" content="arbitrary description text">');
	expect(violations.length).toBe(0);
});

test('[no-invalid-attr-value-119] itemprop= variants fall through to Any', async () => {
	// itemprop is the third <meta> identifier besides name / http-equiv
	// / charset. ConditionalAttributeType[] array does not match, Any
	// applies, anything passes.
	const { violations } = await mlRuleTest(
		rule,
		'<div itemscope><meta itemprop="version" content="anything goes"></div>',
	);
	expect(violations.length).toBe(0);
});

test('[no-invalid-attr-value-120] http-equiv value match is ASCII case-insensitive', async () => {
	// spec.meta.jsonc condition uses `[http-equiv='refresh' i]`. Legacy
	// HTML commonly writes `<META HTTP-EQUIV="REFRESH">`; the `i` flag
	// must flow through the selector engine so the refresh validator
	// still fires and we do not silently miss these elements.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="REFRESH" content="garbage">');
	expect(violations.some(v => v.raw === 'garbage')).toBe(true);
});

test('[no-invalid-attr-value-121] content-type value match is ASCII case-insensitive', async () => {
	// Same guarantee on the content-type branch.
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="Content-Type" content="not a mime">');
	expect(violations.some(v => v.raw === 'not a mime')).toBe(true);
});

test('[no-invalid-attr-value-122] a single keyword-source directive is valid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="default-src \'self\'">',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-123] an unrecognized directive name is invalid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-invalid-directive-haswarn.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="default-src \'self\'; invalid-directive \'none\'">',
	);
	// `raw`/`col` point at the specific offending token
	// (`invalid-directive`), not the whole content value — the checker
	// tracks real offsets via `Token`, the same as its sibling
	// `check-serialized-permissions-policy.ts`.
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The directive-name part of the "content" attribute expects registered CSP directive name (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 73,
			raw: 'invalid-directive',
		},
	]);
});

test('[no-invalid-attr-value-124] an unrecognized source-expression is invalid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-invalid-source-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="default-src \'invalid-keyword\'">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The source-expression part includes unexpected characters. It expects the source-expression format (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 65,
			raw: "'invalid-keyword'",
		},
	]);
});

test('[no-invalid-attr-value-125] a non-ASCII host authority is invalid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-non-ascii-novalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="default-src \'self\'; img-src https://例え.com">',
	);
	// `raw` is the single offending non-ASCII character (`例`) — the ASCII
	// guard reports the first code point that fails, not the whole
	// multi-byte host label.
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The "content" attribute expects the ASCII-only Content Security Policy format (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 89,
			raw: '例',
		},
	]);
});

test('[no-invalid-attr-value-126] the http-equiv attribute value match is ASCII case-insensitive', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="Content-Security-Policy" content="default-src \'invalid-keyword\'">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The source-expression part includes unexpected characters. It expects the source-expression format (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 65,
			raw: "'invalid-keyword'",
		},
	]);
});

test('[no-invalid-attr-value-127] an empty policy is valid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-empty-isvalid.html
	const { violations } = await mlRuleTest(rule, '<meta http-equiv="content-security-policy" content="">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-128] a comma-separated policy list is invalid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-policy-list-isvalid.html
	// > Let policy be the result of executing Content Security Policy's parse a serialized Content Security Policy algorithm on the meta element's content attribute's value, with a source of "meta", and a disposition of "enforce".
	// @see https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="default-src \'self\', script-src \'unsafe-inline\'">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'Found unexpected comma. The "content" attribute expects the Content Security Policy (a semicolon-separated list of directives) format (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 71,
			raw: ',',
		},
	]);
});

test('[no-invalid-attr-value-129] the sandbox directive is invalid in meta', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-sandbox-isvalid.html
	// > For meta elements with an http-equiv attribute in the Content security policy state, the content attribute must have a value consisting of a valid Content Security Policy, but must not contain any report-uri, frame-ancestors, or sandbox directives.
	// @see https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="sandbox allow-forms allow-popups allow-scripts">',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The directive-name part of the "content" attribute expects a directive other than report-uri, frame-ancestors and sandbox (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 53,
			raw: 'sandbox',
		},
	]);
});

test('[no-invalid-attr-value-130] trusted-types with allow-duplicates is valid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-trusted-types-isvalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="trusted-types myPolicy \'allow-duplicates\'">',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-131] a hash-source directive is valid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-with-hash-isvalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="script-src \'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=\'">',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-132] a nonce-source directive is valid', async () => {
	// Fixture: html/elements/meta/content-security-policy/csp-with-nonce-isvalid.html
	const { violations } = await mlRuleTest(
		rule,
		'<meta http-equiv="content-security-policy" content="script-src \'nonce-rAnd0m123\'">',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-133] nodeRule allowAttrs permits property/content on meta[property]', async () => {
	// Reproduces the structure of preset.rdfa.jsonc: an unnamed nodeRule
	// whose options reach the base `invalid-attr` rule so spec validation
	// treats `property` and `content` as allowed on meta[property].
	const { violations } = await mlRuleTest(rule, '<meta property="og:title" content="Hello">', {
		nodeRule: [
			{
				selector: ':where(meta[property])',
				rule: {
					options: {
						allowAttrs: [
							{ name: 'property', value: 'NoEmptyAny' },
							{ name: 'content', value: 'NoEmptyAny' },
						],
					},
				},
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-134] empty property value is still flagged as NoEmptyAny violation', async () => {
	// The allowAttrs override uses `NoEmptyAny`, not `Any`: empty values
	// must still be flagged so we do not silently allow `<meta property="">`.
	const { violations } = await mlRuleTest(rule, '<meta property="" content="Hello">', {
		nodeRule: [
			{
				selector: ':where(meta[property])',
				rule: {
					options: {
						allowAttrs: [
							{ name: 'property', value: 'NoEmptyAny' },
							{ name: 'content', value: 'NoEmptyAny' },
						],
					},
				},
			},
		],
	});
	// Still reports on the empty property value via attrCheck
	expect(violations.length).toBeGreaterThan(0);
	expect(violations.some(v => v.raw === '')).toBe(true);
});

test('[no-invalid-attr-value-135] bdo dir="auto" is forbidden', async () => {
	const { violations } = await mlRuleTest(rule, '<bdo dir="auto">x</bdo>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'The "dir" attribute expects either "ltr", "rtl"',
			raw: 'auto',
		},
	]);
});

test('[no-invalid-attr-value-136] bdo dir="ltr" and dir="rtl" are accepted', async () => {
	expect((await mlRuleTest(rule, '<bdo dir="ltr">x</bdo>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<bdo dir="rtl">x</bdo>')).violations.length).toBe(0);
});

test('[no-invalid-attr-value-137] input[type=date][min] rejects out-of-range month', async () => {
	// Mirrors html/datatypes/date-month-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="date" min="2024-13-01">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('month part');
});

test('[no-invalid-attr-value-138] input[type=date][min] rejects out-of-range day', async () => {
	// Mirrors html/datatypes/date-day-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="date" min="2024-02-30">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('date part');
});

test('[no-invalid-attr-value-139] input[type=date][min] rejects wrong format', async () => {
	// Mirrors html/datatypes/date-invalid-format-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="date" min="12-31-2024">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('year part');
});

test('[no-invalid-attr-value-140] input[type=time][min] rejects out-of-range hour', async () => {
	// Mirrors html/datatypes/time-hour-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="time" min="25:00">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('hour part');
});

test('[no-invalid-attr-value-141] input[type=month][min] rejects month 0', async () => {
	// Mirrors html/datatypes/month-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="month" min="2024-00">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('month part');
});

test('[no-invalid-attr-value-142] input[type=week][min] rejects week 54', async () => {
	// Mirrors html/datatypes/week-invalid-format-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="week" min="2024-W54">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('week part');
});

test('[no-invalid-attr-value-143] input[type=date][min] rejects Feb 29 in non-leap year', async () => {
	// markuplint-only edge: no dedicated bench fixture, pin the leap-year branch.
	const { violations } = await mlRuleTest(rule, '<input type="date" min="2023-02-29">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('date part');
});

test('[no-invalid-attr-value-144] input[type=datetime-local][min] rejects out-of-range month', async () => {
	// Mirrors html/datatypes/datetime-local-invalid-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="datetime-local" min="2024-13-01T12:00">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('month part');
});

test('[no-invalid-attr-value-145] input[type=time][min] rejects out-of-range minute', async () => {
	// Mirrors html/datatypes/time-minute-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="time" min="12:60">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('minute part');
});

test('[no-invalid-attr-value-146] input[type=time][min] rejects out-of-range second', async () => {
	// Mirrors html/datatypes/time-second-out-of-range-novalid.html
	const { violations } = await mlRuleTest(rule, '<input type="time" min="12:30:60">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('second part');
});

test('[no-invalid-attr-value-147] input[type=date] min/max accepts well-formed values', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="date" min="2024-01-01" max="2024-12-31">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-148] input[type=month] min/max accepts well-formed values', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="month" min="2024-01" max="2024-12">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-149] input[type=week] min/max accepts well-formed values', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="week" min="2024-W01" max="2024-W52">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-150] input[type=time] min/max accepts well-formed values', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="time" min="00:00" max="23:59">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-151] input[type=datetime-local] min/max accepts well-formed values', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<input type="datetime-local" min="2024-01-01T00:00" max="2024-12-31T23:59">',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-152] input[type=number] min/max accepts integer floats', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="number" min="0" max="100">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-153] input[type=range] min/max accepts negative floats', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="range" min="-5" max="5">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-154] input[type=date][min] accepts Feb 29 in leap year', async () => {
	// Pin the leap-year branch of datetimeTokenCheck.date so a future refactor
	// that drops the year-aware day-of-month calculation is caught here.
	const { violations } = await mlRuleTest(rule, '<input type="date" min="2024-02-29">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-155] progress max="0" is rejected', async () => {
	// Mirrors html/datatypes/float-positive-zero-novalid.html
	const { violations } = await mlRuleTest(rule, '<progress max="0"></progress>');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('greater than 0');
});

test('[no-invalid-attr-value-156] progress max="-5" is rejected', async () => {
	// Mirrors html/datatypes/float-positive-negative-novalid.html
	const { violations } = await mlRuleTest(rule, '<progress max="-5"></progress>');
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toContain('greater than 0');
});

test('[no-invalid-attr-value-157] progress max="1" is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<progress max="1"></progress>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-158] progress max="100" is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<progress max="100"></progress>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-159] progress max="0.5" is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<progress max="0.5"></progress>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-160] itemref token list rejects duplicate ids (HTML LS §5.2.2 Items)', async () => {
	// Mirrors html/microdata/itemref-redundant-novalid.html. Locks down the
	// `unique: true` flag added to the itemref token spec.
	// Uses substring-only `.some(...)` (matches the pattern of [no-invalid-attr-value-167])
	// so the test stays stable when invalid-attr's surrounding wording is
	// tuned elsewhere.
	const { violations } = await mlRuleTest(
		rule,
		'<div itemscope itemref="ref1 ref1"></div><div id="ref1" itemprop="name">x</div>',
	);
	expect(
		violations.some(v => v.raw === 'ref1' && typeof v.message === 'string' && v.message.includes('duplicated')),
	).toBe(true);
});

test('[no-invalid-attr-value-161] itemtype="" rejects empty token set (HTML LS §5.2.2 Items)', async () => {
	// Mirrors html/microdata/itemtype-empty-novalid.html. Locks down the
	// `allowEmpty: false` flag added to the itemtype token spec.
	// Uses substring-only match (see [no-invalid-attr-value-168] for rationale).
	const { violations } = await mlRuleTest(rule, '<div itemtype="" itemscope></div>');
	expect(
		violations.some(
			v =>
				typeof v.message === 'string' &&
				v.message.includes('itemtype') &&
				v.message.includes('must not be empty'),
		),
	).toBe(true);
});

test('[no-invalid-attr-value-162] del[datetime] accepts a valid date string', async () => {
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-11-12">x</del>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-163] del[datetime] accepts a valid global date and time string', async () => {
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-11-12T14:54:39.929+0000">x</del>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-164] del[datetime] rejects a date string without hyphens', async () => {
	// Mirrors html/elements/del/date-iso8601-YYYYMMDD-no-hyphen-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="20020929">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-165] del[datetime] rejects a duration P-form string', async () => {
	// Mirrors html/elements/del/duration-P-form-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="PT4H18M3S">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-166] del[datetime] rejects a duration component-list string', async () => {
	// Mirrors html/elements/del/duration-time-component-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="4h 18m 3s">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-167] del[datetime] rejects a comma fraction separator', async () => {
	// Mirrors html/elements/del/global-date-and-time-bad-fraction-separator-novalid.html.
	// `checkGlobalDateAndTimeString` rejects it too, so the catch-all `DateTime`
	// type does not accept a comma as a fraction separator.
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-11-12T14:54:39,929+0000">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-168] del[datetime] rejects a local date and time string', async () => {
	// Mirrors html/elements/del/local-date-and-time-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-11-12T14:54">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-169] del[datetime] rejects a month-only string', async () => {
	// Mirrors html/elements/del/month-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-11">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-170] del[datetime] rejects a time-only string', async () => {
	// Mirrors html/elements/del/time-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="14:54:39">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-171] del[datetime] rejects a week string', async () => {
	// Mirrors html/elements/del/week-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="2011-W46">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-172] del[datetime] rejects a year-only string', async () => {
	// Mirrors html/elements/del/year-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="2006">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-173] del[datetime] rejects a yearless date string', async () => {
	// Mirrors html/elements/del/yearless-date-novalid.html.
	const { violations } = await mlRuleTest(rule, '<del datetime="07-15">x</del>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-174] ins[datetime] applies the same narrowed type', async () => {
	// Spec-level mirror of `<del>`; one ins sample keeps the parallel coverage
	// honest without duplicating all 9 reject cases.
	const { violations } = await mlRuleTest(rule, '<ins datetime="2011-11">x</ins>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-175] form[action] accepts a regular URL', async () => {
	const { violations } = await mlRuleTest(rule, '<form action="/submit"></form>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-176] button[formaction] accepts a regular URL', async () => {
	const { violations } = await mlRuleTest(rule, '<button formaction="/submit"></button>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-177] object[data] accepts a regular URL', async () => {
	const { violations } = await mlRuleTest(rule, '<object data="resource.swf"></object>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-178] link[href] accepts a regular URL', async () => {
	const { violations } = await mlRuleTest(rule, '<link href="/style.css" rel="stylesheet">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-179] video[poster] accepts a regular URL', async () => {
	const { violations } = await mlRuleTest(rule, '<video poster="/poster.jpg" src="movie.mp4"></video>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-180] form[action] rejects empty string', async () => {
	// Mirrors html/elements/form/action-empty-novalid.html.
	const { violations } = await mlRuleTest(rule, '<form action=""></form>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-181] form[action] rejects whitespace-only', async () => {
	// Mirrors html/elements/form/action-whitespace-only-novalid.html.
	const { violations } = await mlRuleTest(rule, '<form action="\t \n"></form>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-182] button[formaction] rejects empty string', async () => {
	// Mirrors html/elements/button/formaction-empty-novalid.html.
	const { violations } = await mlRuleTest(rule, '<button formaction=""></button>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-183] input[formaction] rejects empty string', async () => {
	// Mirrors html/elements/input/type-image-formaction-empty-novalid.html.
	const { violations } = await mlRuleTest(rule, '<input type="image" alt="foo" formaction="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-184] object[data] rejects empty string', async () => {
	// Mirrors html/elements/object/data-empty-novalid.html.
	const { violations } = await mlRuleTest(rule, '<object data=""></object>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-185] link[href] rejects empty string', async () => {
	// Mirrors html/elements/link/href-empty-novalid.html.
	const { violations } = await mlRuleTest(rule, '<link href="" rel>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-186] video[poster] rejects empty string', async () => {
	// HTML LS §4.8.9 video: poster must be a "valid non-empty URL".
	// Same bug class as the other URL→NonEmptyURL reclassifications;
	// no nu fixture covers it directly but the spec wording is identical.
	const { violations } = await mlRuleTest(rule, '<video poster="" src="movie.mp4"></video>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-187] progress value="0.5" max="1" is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="0.5" max="1">50%</progress>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-188] progress value="-10" is rejected', async () => {
	// Mirrors html/elements/progress/value-negative-novalid.html.
	const { violations } = await mlRuleTest(rule, '<progress value="-10" max="100">-10%</progress>');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-189] img with srcset+sizes is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="x.jpg" srcset="x.jpg 1x" sizes="100vw" alt="x">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-190] picture > source with srcset+sizes is accepted', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<picture><source srcset="x.jpg 100w" sizes="100vw"><img src="x.jpg" alt="x"></picture>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-191] autocomplete="name webauthn" is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<input autocomplete="name webauthn">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-192] autocomplete="webauthn" alone is rejected', async () => {
	// Mirrors html/elements/input/autocomplete-webauthn-only-novalid.html.
	// Spec: "the webauthn token must appear along with at least one other
	// token; an autocomplete attribute whose value consists solely of the
	// webauthn token is non-conforming."
	const { violations } = await mlRuleTest(rule, '<input autocomplete="webauthn">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-193] input[name="username"] is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="text" name="username">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-194] input[name="Isindex"] is accepted (case-sensitive per spec literal)', async () => {
	// Spec uses the literal value `isindex` without an ASCII
	// case-insensitive qualifier, so capitalised variants are allowed.
	const { violations } = await mlRuleTest(rule, '<input type="text" name="Isindex">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-195] input[name="isindex"] is rejected', async () => {
	// Mirrors html/elements/input/name-isindex-novalid.html.
	// Spec: input element's name attribute "must not be the value isindex".
	const { violations } = await mlRuleTest(rule, '<input type="text" name="isindex">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-196] input[name=""] is rejected (empty preserved by Pattern override)', async () => {
	// The Pattern override drops the inherited NoEmptyAny; the `.+` arm of
	// the regex must keep the empty case rejected. Pin this so a future
	// rewrite of the Pattern does not silently widen the contract.
	const { violations } = await mlRuleTest(rule, '<input type="text" name="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-197] srcset with distinct densities is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="x.jpg" srcset="a.jpg 1x, b.jpg 2x" alt="">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-198] srcset with duplicate density (omitted + 1x) is rejected', async () => {
	// Mirrors html/elements/picture/srcset-microsyntax-unique-descriptors-1x-and-omitted-novalid.html.
	// Omitted descriptor implies density 1x; pairing with explicit 1x is a duplicate.
	const { violations } = await mlRuleTest(rule, '<img srcset="x 1x, y" src="x" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-199] srcset with duplicate explicit density is rejected', async () => {
	// Mirrors html/elements/picture/srcset-microsyntax-unique-descriptors-2x-novalid.html.
	const { violations } = await mlRuleTest(rule, '<img srcset="x 2x, y 2x" src="x" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-200] srcset with integer and decimal density equal in value is rejected', async () => {
	// Mirrors html/elements/picture/srcset-microsyntax-unique-descriptors-integer-and-decimals-x-novalid.html.
	// 1x and 1.0x normalise to the same numeric pixel density.
	const { violations } = await mlRuleTest(rule, '<img srcset="x 1x, y 1.0x" src="x" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-201] srcset with duplicate width descriptor is rejected', async () => {
	// Mirrors html/elements/picture/srcset-microsyntax-unique-descriptors-w-novalid.html.
	const { violations } = await mlRuleTest(rule, '<img srcset="x 1w, y 1w" sizes="100vw" src="x" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-202] srcset with explicit "1x, 1x" duplicate is rejected', async () => {
	// The simplest duplicate-density case — most common shape that real
	// projects accidentally hit. No nu fixture pins this directly (only
	// `1x, y` / `2x, 2x` / `1x, 1.0x` are in the corpus), but the rule
	// guarantee should fire on the canonical shape too.
	const { violations } = await mlRuleTest(rule, '<img srcset="a.jpg 1x, b.jpg 1x" src="a.jpg" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-203] srcset with decimal-only duplicate density is rejected', async () => {
	// Pins the decimal-equality branch independently from the
	// integer-vs-decimal normalisation case ([no-invalid-attr-value-200]).
	const { violations } = await mlRuleTest(rule, '<img srcset="a.jpg 0.5x, b.jpg 0.5x" src="a.jpg" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-204] srcset with duplicate density at end of 3-entry list is rejected', async () => {
	// Duplicate detection must trip on the third entry, not only on the
	// adjacent pair. Pins that the Set is checked for every entry.
	const { violations } = await mlRuleTest(rule, '<img srcset="a.jpg 1x, b.jpg 2x, c.jpg 1x" src="a.jpg" alt="">');
	expect(violations.length).toBeGreaterThan(0);
});

test('[no-invalid-attr-value-205] link rel="alternate stylesheet" with empty title is rejected', async () => {
	// HTML LS §4.6.7.4 mandates a **non-empty** title. Pins the
	// conditional NoEmptyAny type override on link[title].
	const { violations } = await mlRuleTest(rule, '<link rel="alternate stylesheet" href="x.css" title="">');
	expect(violations.some(v => typeof v.message === 'string' && v.message.toLowerCase().includes('title'))).toBe(true);
});

test('[no-invalid-attr-value-206] template[shadowrootslotassignment="named"] is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<template shadowrootslotassignment="named"></template>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-207] template[shadowrootslotassignment="manual"] is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<template shadowrootslotassignment="manual"></template>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-208] template[shadowrootslotassignment="auto"] is rejected (not in enum)', async () => {
	const { violations } = await mlRuleTest(rule, '<template shadowrootslotassignment="auto"></template>');
	expect(violations).toHaveLength(1);
	expect(violations[0]).toMatchObject({
		severity: 'error',
		message: 'The "shadowrootslotassignment" attribute expects either "named", "manual"',
		raw: 'auto',
	});
});

test('[no-invalid-attr-value-209] template[shadowrootcustomelementregistry] Boolean attribute is accepted', async () => {
	const { violations } = await mlRuleTest(rule, '<template shadowrootcustomelementregistry></template>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-210] select autocomplete containing webauthn is rejected', async () => {
	// HTML LS §attr-fe-autocomplete-webauthn: "webauthn is only valid
	// for input and textarea elements." Mirrors bench fixture
	// html/elements/select/autocomplete-with-webauthn-novalid.html.
	const { violations } = await mlRuleTest(
		rule,
		'<select autocomplete="section-blue billing work tel-country-code webauthn"><option>1</option></select>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 66,
			message:
				'It includes unexpected characters. The "autocomplete" attribute expects autofill field name (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)',
			raw: 'webauthn',
		},
	]);
});

test('[no-invalid-attr-value-211] input[type=hidden] autocomplete="on" is rejected', async () => {
	// HTML LS §autofill-anchor-mantle: "the 'on' and 'off' keywords are
	// not allowed." Mirrors bench fixture
	// html/elements/input/type-hidden-autocomplete-on-novalid.html.
	const { violations } = await mlRuleTest(rule, '<input type="hidden" autocomplete="on">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message:
				'It includes unexpected characters. The "autocomplete" attribute expects autofill field name (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle)',
			raw: 'on',
		},
	]);
});

test('[no-invalid-attr-value-212] input[type=hidden] autocomplete="off" is rejected', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="hidden" autocomplete="off">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message:
				'It includes unexpected characters. The "autocomplete" attribute expects autofill field name (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle)',
			raw: 'off',
		},
	]);
});

test('[no-invalid-attr-value-213] input[TYPE=HIDDEN] autocomplete="on" is rejected (case-insensitive)', async () => {
	// The `[type='hidden' i]` selector must match uppercase HTML too;
	// pin so a refactor that drops the `i` flag doesn't slip past.
	const { violations } = await mlRuleTest(rule, '<input TYPE="HIDDEN" autocomplete="on">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message:
				'It includes unexpected characters. The "autocomplete" attribute expects autofill field name (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle)',
			raw: 'on',
		},
	]);
});

test('[no-invalid-attr-value-214] input[type=text] autocomplete="on" stays valid', async () => {
	// Non-hidden inputs wear the expectation mantle; on/off remain
	// legal. Regression guard for the `:not([type='hidden' i])`
	// branch of the ConditionalAttributeType[].
	const { violations } = await mlRuleTest(rule, '<input type="text" autocomplete="on">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-215] input (no type) autocomplete="on" stays valid', async () => {
	// Missing `type` defaults to Text state per HTML LS, i.e.
	// expectation mantle. The `:not([type='hidden' i])` selector
	// must match an element that has no `type` attribute at all.
	const { violations } = await mlRuleTest(rule, '<input autocomplete="on">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-216] input[type=hidden] autocomplete="name" stays valid', async () => {
	// Detail tokens are still allowed under the anchor mantle.
	const { violations } = await mlRuleTest(rule, '<input type="hidden" autocomplete="name">');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-217] textarea autocomplete="name webauthn" stays valid', async () => {
	// Regression guard: webauthn remains legal on <textarea> because
	// its autocomplete continues to use the permissive AutoComplete
	// type (unchanged by this branch).
	const { violations } = await mlRuleTest(rule, '<textarea autocomplete="name webauthn"></textarea>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-218] select autocomplete="name" stays valid', async () => {
	// The AutoCompleteNoWebauthn override on <select> must not
	// regress the base grammar; only webauthn-bearing values are
	// rejected.
	const { violations } = await mlRuleTest(rule, '<select autocomplete="name"><option>1</option></select>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-219] a value is never checked for an attribute disallowed for other reasons', async () => {
	// Complement of [no-disallowed-attr-053]: itemtype without
	// itemscope is disallowed by an unmet condition regardless of its own
	// value, and this rule only ever checks a value once
	// resolveAttrEligibility resolves to 'ok' — which never happens here, so
	// this rule stays silent and no-disallowed-attr owns the report.
	const { violations } = await mlRuleTest(rule, '<div itemtype="not-absolute"></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-220] HTML: allowAttrs checks the value of the name in any spelling the DOM makes the same', async () => {
	const violation = {
		severity: 'error',
		line: 1,
		col: 14,
		message: 'It includes unexpected characters. The "X-ATTR" attribute expects integer',
		raw: 'a',
	};
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="a"></div>', {
				rule: { options: { allowAttrs: [{ name: 'x-attr', value: 'Int' }] } },
			})
		).violations,
	).toStrictEqual([violation]);
	expect(
		(await mlRuleTest(rule, '<div X-ATTR="a"></div>', { rule: { options: { allowAttrs: { 'x-attr': 'Int' } } } }))
			.violations,
	).toStrictEqual([violation]);
	expect(
		(
			await mlRuleTest(rule, '<div x-attr="a"></div>', {
				rule: { options: { allowAttrs: [{ name: 'X-ATTR', value: 'Int' }] } },
			})
		).violations,
	).toStrictEqual([
		{ ...violation, message: 'It includes unexpected characters. The "x-attr" attribute expects integer' },
	]);
	expect(
		(await mlRuleTest(rule, '<div X-ATTR="1"></div>', { rule: { options: { allowAttrs: { 'x-attr': 'Int' } } } }))
			.violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-221] HTML: a bare name of allowAttrs accepts any value whatever its spelling', async () => {
	expect(
		(await mlRuleTest(rule, '<div X-ATTR="a"></div>', { rule: { options: { allowAttrs: ['x-attr'] } } }))
			.violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-222] HTML: the value of an upper-case spec attribute is checked', async () => {
	expect((await mlRuleTest(rule, '<input TYPE="bogus">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'The "TYPE" attribute expects either "hidden", "text", "search", "tel", "url", "email", "password", "date", "month", "week", "time", "datetime-local", "number", "range", "color", "checkbox", "radio", "file", "submit", "image", "reset", "button"',
			raw: 'bogus',
		},
	]);
});

test('[no-invalid-attr-value-223] JSX: allowAttrs folds the name on an HTML element', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="1" />', {
				parser,
				rule: { options: { allowAttrs: { 'x-attr': 'Int' } } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR="a" />', {
				parser,
				rule: { options: { allowAttrs: { 'x-attr': 'Int' } } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'It includes unexpected characters. The "X-ATTR" attribute expects integer',
			raw: 'a',
		},
	]);
});

test('[no-invalid-attr-value-224] JSX: allowAttrs keeps the name as written on an SVG element', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(
			await mlRuleTest(rule, '<svg X-ATTR="a" />', {
				parser,
				rule: { options: { allowAttrs: { 'x-attr': 'Int' } } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<svg X-ATTR="a" />', {
				parser,
				rule: { options: { allowAttrs: { 'X-ATTR': 'Int' } } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'It includes unexpected characters. The "X-ATTR" attribute expects integer',
			raw: 'a',
		},
	]);
});

// https://html.spec.whatwg.org/multipage/images.html#sizes-attributes
// > The auto keyword may be specified in the sizes attribute of source elements and sizes
// > attribute of img elements, if the following conditions are met. Otherwise, auto must not be
// > specified.
test('[no-invalid-attr-value-309] link: imagesizes does not accept "auto"', async () => {
	const link = (sizes: string) =>
		`<link rel="preload" as="image" href="a.png" imagesrcset="a.png 480w" imagesizes="${sizes}">`;
	const message =
		'It includes unexpected characters. The "imagesizes" attribute expects the source size list without "auto" format (https://html.spec.whatwg.org/multipage/images.html#sizes-attributes)';
	expect((await mlRuleTest(rule, link('100vw'))).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, link('auto'))).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 82, message, raw: 'auto' },
	]);
	expect((await mlRuleTest(rule, link('auto, 100vw'))).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 82, message, raw: 'auto' },
	]);
	expect((await mlRuleTest(rule, link(String.raw` \61 uto, 100vw`))).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 83, message, raw: String.raw`\61 uto` },
	]);
});

// https://html.spec.whatwg.org/multipage/embedded-content.html#attr-img-sizes
// > If the srcset attribute is not specified, and the loading attribute is in the Lazy state, the
// > sizes attribute may be specified with the value "auto" (ASCII case-insensitive).
test('[no-invalid-attr-value-225] img: without srcset, sizes accepts "auto" in any case', async () => {
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes="auto">')).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes="AUTO">')).violations).toStrictEqual(
		[],
	);
});

test('[no-invalid-attr-value-226] img: without srcset, sizes accepts no value but "auto"', async () => {
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes="100vw">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'The "sizes" attribute expects "auto"',
			raw: '100vw',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes="auto, 100vw">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'The "sizes" attribute expects "auto"',
			raw: 'auto, 100vw',
		},
	]);
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes="">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'The "sizes" attribute expects "auto"',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" loading="lazy" sizes>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 45,
			message: 'The "sizes" attribute expects "auto"',
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-227] img: with srcset, sizes still takes a source size list', async () => {
	expect(
		(await mlRuleTest(rule, '<img src="a.png" srcset="a.png 100w" alt="" loading="lazy" sizes="auto, 100vw">'))
			.violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-228] JSX: without srcset, a sizes value but "auto" is reported even when loading is dynamic', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(await mlRuleTest(rule, '<img src="a.png" alt="" loading={loading} sizes="100vw" />', { parser })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 50,
			message: 'The "sizes" attribute expects "auto"',
			raw: '100vw',
		},
	]);
});

test('[no-invalid-attr-value-229] img: a sizes that no-disallowed-attr reports is not reported again for its value', async () => {
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" sizes="100vw">')).violations).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/links.html#link-type-modulepreload
// > A module preload destination is "json", "style", "text", or a script-like destination.
test('[no-invalid-attr-value-230] rel=modulepreload accepts as=text', async () => {
	expect((await mlRuleTest(rule, '<link rel="modulepreload" href="a.txt" as="text">')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-231] rel=modulepreload accepts as=TEXT (ASCII case-insensitive)', async () => {
	expect((await mlRuleTest(rule, '<link rel="modulepreload" href="a.txt" as="TEXT">')).violations).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/media.html#attr-media-preload
// > The attribute's empty value default is the Automatic state.
// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
// > The empty string and the attribute must have an empty value default defined.
test('[no-invalid-attr-value-232] video[preload=""] is the Automatic state', async () => {
	expect((await mlRuleTest(rule, '<video src="a.mp4" preload=""></video>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-233] audio[preload=""] is the Automatic state', async () => {
	expect((await mlRuleTest(rule, '<audio src="a.mp3" preload=""></audio>')).violations).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/scripting.html#attr-script-type
// > Omitting the attribute, setting it to the empty string, or setting it to a JavaScript MIME type
// > essence match means that the script is a classic script
test('[no-invalid-attr-value-234] script[type=""] is a classic script', async () => {
	expect((await mlRuleTest(rule, '<script type=""></script>')).violations).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/input.html#email-state-(type=email)
// > The value attribute, if specified, must have a value that is a valid email address list.
// @see https://html.spec.whatwg.org/multipage/input.html#valid-e-mail-address-list
// > A valid email address list is a set of comma-separated tokens, where each token is itself a valid email address.
test('[no-invalid-attr-value-235] input[type=email][multiple] accepts comma-separated addresses', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value="a@example.com,b@example.com">')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-236] input[type=email][multiple] accepts spaces around the commas', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value="a@example.com, b@example.com">')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-237] input[type=email][multiple] accepts a single address', async () => {
	expect((await mlRuleTest(rule, '<input type="email" multiple value="a@example.com">')).violations).toStrictEqual(
		[],
	);
});

// @see https://html.spec.whatwg.org/multipage/input.html#email-state-(type=email)
// > The value attribute, if specified and not empty, must have a value that is a single valid email address.
test('[no-invalid-attr-value-238] input[value=""] is valid for the types that qualify the value requirement with not empty', async () => {
	expect((await mlRuleTest(rule, '<input type="email" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="email" multiple value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="color" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="url" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="number" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="date" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="month" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="week" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="time" value="">')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<input type="datetime-local" value="">')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-239] input[type=email][multiple] reports the address that is not valid', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value="a@example.com,not-an-email">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 51,
			message:
				'The "value" attribute expects comma-separated list. The content of the list expects the email address format (https://html.spec.whatwg.org/multipage/input.html#valid-e-mail-address)',
			raw: 'not-an-email',
		},
	]);
});

test('[no-invalid-attr-value-240] input[type=email][multiple] reports a trailing comma', async () => {
	expect((await mlRuleTest(rule, '<input type="email" multiple value="a@example.com,">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 50,
			message: 'The "value" attribute expects comma-separated list. Found extra token ","',
			raw: ',',
		},
	]);
});

test('[no-invalid-attr-value-241] input[type=email][multiple] reports consecutive commas', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value="a@example.com,,b@example.com">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 51,
			message: 'The "value" attribute expects comma-separated list. Found unexpected comma',
			raw: ',',
		},
	]);
});

test('[no-invalid-attr-value-242] input[type=email] without multiple reports a comma-separated list', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" value="a@example.com,b@example.com">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message:
				'The "value" attribute expects the email address format (https://html.spec.whatwg.org/multipage/input.html#valid-e-mail-address)',
			raw: 'a@example.com,b@example.com',
		},
	]);
});

test('[no-invalid-attr-value-243] script[type] still reports a value that is not a MIME type', async () => {
	expect((await mlRuleTest(rule, '<script type="not a mime"></script>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message:
				'The "type" attribute expects the MIME Type format (https://mimesniff.spec.whatwg.org/#valid-mime-type). Or, the "type" attribute expects either "", "module", "importmap", "speculationrules", "messages"',
			raw: 'not a mime',
		},
	]);
});

test('[no-invalid-attr-value-244] video[preload] still reports an unknown keyword', async () => {
	expect((await mlRuleTest(rule, '<video src="a.mp4" preload="foo"></video>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "preload" attribute expects either "", "none", "metadata", "auto"',
			raw: 'foo',
		},
	]);
});

// @see https://html.spec.whatwg.org/multipage/input.html#number-state-(type=number)
// > The value attribute, if specified and not empty, must have a value that is a valid floating-point number.
test('[no-invalid-attr-value-245] input[type=number] still reports a whitespace-only value', async () => {
	expect((await mlRuleTest(rule, '<input type="number" value=" ">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'It includes unexpected characters. The "value" attribute expects float',
			raw: ' ',
		},
	]);
});

// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#comma-separated-tokens
// > A set of comma-separated tokens is a string containing zero or more tokens each separated from the next by a single U+002C COMMA character (,) […]
// > and optionally surrounded by ASCII whitespace.
test('[no-invalid-attr-value-246] input[type=email][multiple] accepts whitespace around the whole list and each token', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value=" a@example.com , b@example.com ">')).violations,
	).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
// > An ASCII case-insensitive match for one of the conforming keywords for that attribute, with no leading or trailing whitespace.
test('[no-invalid-attr-value-247] video[preload] still reports a whitespace-only value', async () => {
	expect((await mlRuleTest(rule, '<video src="a.mp4" preload=" "></video>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "preload" attribute expects either "", "none", "metadata", "auto"',
			raw: ' ',
		},
	]);
});

// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
// > The empty string and the attribute must have an empty value default defined.
// The enumerated attributes that define an empty value default are preload, contenteditable, popover,
// hidden, translate, the CORS settings attributes, spellcheck, writingsuggestions and autocorrect.
test('[no-invalid-attr-value-248] the enumerated attributes that define an empty value default still accept the empty string', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div contenteditable="" popover="" hidden="" translate="" spellcheck="" writingsuggestions="" autocorrect=""></div>',
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" crossorigin="">')).violations).toStrictEqual([]);
});

// @see https://html.spec.whatwg.org/multipage/input.html#range-state-(type=range)
// > The value attribute, if specified, must have a value that is a valid floating-point number.
test('[no-invalid-attr-value-249] input[type=range] still reports an empty value', async () => {
	expect((await mlRuleTest(rule, '<input type="range" value="">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: 'The "value" attribute must not be empty. It expects float',
			raw: '',
		},
	]);
});

// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
// > An ASCII case-insensitive match for one of the conforming keywords for that attribute, with no leading or trailing whitespace.
test('[no-invalid-attr-value-250] input[type=RANGE] still reports an empty value (the type is matched ASCII case-insensitively)', async () => {
	expect((await mlRuleTest(rule, '<input type="RANGE" value="">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: 'The "value" attribute must not be empty. It expects float',
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-251] input[type=EMAIL][MULTIPLE] accepts comma-separated addresses', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="EMAIL" MULTIPLE value="a@example.com,b@example.com">')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-252] script[type] still reports a whitespace-only value', async () => {
	expect((await mlRuleTest(rule, '<script type=" "></script>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message:
				'The "type" attribute expects the MIME Type format (https://mimesniff.spec.whatwg.org/#valid-mime-type). Or, the "type" attribute expects either "", "module", "importmap", "speculationrules", "messages"',
			raw: ' ',
		},
	]);
});

test('[no-invalid-attr-value-253] input[type=email][multiple] reports a trailing comma after whitespace', async () => {
	expect((await mlRuleTest(rule, '<input type="email" multiple value="a@example.com , ">')).violations).toStrictEqual(
		[
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: 'The "value" attribute expects comma-separated list. Found extra token ","',
				raw: ',',
			},
		],
	);
});

test('[no-invalid-attr-value-254] input[type=email][multiple] reports an address with a display name', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="email" multiple value="Foo <a@example.com>">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 41,
			message:
				'The "value" attribute expects comma-separated list. Missing a comma. Did you mean ",<a@example.com>"?',
			raw: '<a@example.com>',
		},
	]);
});

test('[no-invalid-attr-value-255] React: the value of acceptCharset is checked as that of the accept-charset attribute', async () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	expect(
		(await mlRuleTest(rule, '<form action="/submit" acceptCharset="UTF-8"></form>', react)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<form action="/submit" acceptCharset="shift_jis"></form>', react)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 39,
			message: 'The "accept-charset" attribute expects "utf-8"',
			raw: 'shift_jis',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<form action="/submit" accept-charset="shift_jis"></form>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 40,
			message: 'The "accept-charset" attribute expects "utf-8"',
			raw: 'shift_jis',
		},
	]);
});

// The time zones themselves are covered by @markuplint/types (check-datetime/max-week.runtime.spec.ts),
// which runs the check in a process started in each zone.
test('[no-invalid-attr-value-256] input[type=week]: 2021 has 52 weeks', async () => {
	expect((await mlRuleTest(rule, '<input type="week" value="2021-W53">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message:
				'The week part of the "value" attribute expects integer greater than or equal to one less than or equal to 52 (https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#weeks)',
			raw: '53',
		},
	]);
	expect((await mlRuleTest(rule, '<input type="week" value="2026-W53">')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-257] input[type=week]: the week part is named in Japanese', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="week" value="2021-W53">', { rule: true }, false, 'ja')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message:
				'属性「value」の週の部分は1以上で52以下の整数である必要があります (https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#weeks)',
			raw: '53',
		},
	]);
});

test('[no-invalid-attr-value-258] the allowed values are shown as written (`time` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="foo">', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'属性「type」は「hidden」「text」「search」「tel」「url」「email」「password」「date」「month」「week」「time」「datetime-local」「number」「range」「color」「checkbox」「radio」「file」「submit」「image」「reset」「button」のいずれかである必要があります',
			raw: 'foo',
		},
	]);
});

test('[no-invalid-attr-value-259] a URL with a code point that is not a URL code point is rejected', async () => {
	// `|` is not a URL code point: invalid-URL-unit in the path, the query and the fragment.
	// https://url.spec.whatwg.org/#url-code-points
	const path = await mlRuleTest(rule, '<a href="file:///C|/foo"></a>');
	expect(path.violations.length).toBe(1);
	const query = await mlRuleTest(rule, '<a href="http://example.com/?q=a|b"></a>');
	expect(query.violations.length).toBe(1);
	const fragment = await mlRuleTest(rule, '<img src="/a#b{c}" alt="">');
	expect(fragment.violations.length).toBe(1);
});

test('[no-invalid-attr-value-260] a drive letter as the host of a file URL is rejected', async () => {
	// https://url.spec.whatwg.org/#file-invalid-windows-drive-letter-host
	const { violations } = await mlRuleTest(rule, '<a href="file://C:/foo"></a>');
	expect(violations).toMatchObject([{ severity: 'error', line: 1, col: 10, raw: 'file://C:/foo' }]);
});

test('[no-invalid-attr-value-261] JSX: a URL written as an expression is not judged, a literal with braces is', async () => {
	// A value that the parser reads as code (`isDynamicValue`) is skipped; a string literal is the value itself,
	// and `{` and `}` are not URL code points.
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const dynamic = await mlRuleTest(rule, '<a href={`/p/${id}?q=a|b`}></a>', options);
	expect(dynamic.violations).toStrictEqual([]);
	const literal = await mlRuleTest(rule, '<a href="/p/{id}"></a>', options);
	expect(literal.violations.length).toBe(1);
});

test('[no-invalid-attr-value-262] input: capture takes the keywords of HTML Media Capture and the empty string', async () => {
	// https://www.w3.org/TR/html-media-capture/#the-capture-attribute
	for (const html of [
		'<input type="file" accept="image/*" capture="user">',
		'<input type="file" accept="image/*" capture="environment">',
		'<input type="file" accept="image/*" capture="">',
		'<input type="file" accept="image/*" capture>',
		'<input type="file" accept="image/*" capture="USER">',
		'<input type="FILE" accept="image/*" capture="user">',
		'<input type="file" webkitdirectory>',
		'<input type="FILE" webkitdirectory>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

test('[no-invalid-attr-value-263] SVG: x, y, width and height of pattern take a length or a percentage', async () => {
	// https://w3c.github.io/svgwg/svg2-draft/pservers.html#PatternElementXAttribute
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg"><pattern x="10" y="5%" width="20px" height="2em"></pattern></svg>';
	expect((await mlRuleTest(rule, svg)).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-264] input: capture does not take a keyword other than user and environment', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="file" accept="image/*" capture="front">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 46,
			message: 'The "capture" attribute expects either "", "user", "environment"',
			raw: 'front',
		},
	]);
});

test('[no-invalid-attr-value-265] SVG: x and width of pattern do not take a value that is not a length', async () => {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg"><pattern x="left" width="wide"></pattern></svg>';
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 53,
			message:
				'The "x" attribute expects the CSS Syntax "<svg-length>" (https://csstree.github.io/docs/syntax/#Type:svg-length). Or, the "x" attribute expects the CSS Syntax "<percentage>" (https://csstree.github.io/docs/syntax/#Type:percentage)',
			raw: 'left',
		},
		{
			severity: 'error',
			line: 1,
			col: 66,
			message:
				'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
			raw: 'wide',
		},
	]);
});

test('[no-invalid-attr-value-266] audio and video: controlslist takes the tokens of the WICG controls-list', async () => {
	const video = await mlRuleTest(rule, '<video controlslist="nodownload nothing"></video>');
	expect(video.violations.map(v => v.raw)).toStrictEqual(['nothing']);
	const { violations } = await mlRuleTest(rule, '<audio controlslist="nodownload nothing"></audio>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message:
				'The "controlslist" attribute expects space-separated list. The content of the list expects either "nodownload", "nofullscreen", "noremoteplayback"',
			raw: 'nothing',
		},
	]);
});

test('[no-invalid-attr-value-267] SVG: mask-type of the mask element takes luminance or alpha', async () => {
	// https://drafts.csswg.org/css-masking-1/#propdef-mask-type
	const svg = '<svg xmlns="http://www.w3.org/2000/svg"><mask mask-type="foo"></mask></svg>';
	expect((await mlRuleTest(rule, svg)).violations.map(v => v.raw)).toStrictEqual(['foo']);
	expect(
		(await mlRuleTest(rule, '<svg xmlns="http://www.w3.org/2000/svg"><mask mask-type="alpha"></mask></svg>'))
			.violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-268] SVG: decoding of the image element takes sync, async or auto', async () => {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg"><image href="a.png" decoding="fast"></image></svg>';
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations.map(v => v.raw)).toStrictEqual(['fast']);
});

test('[no-invalid-attr-value-269] input: the keywords of capture and the type of the input are ASCII case-insensitive', async () => {
	// https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes
	for (const html of [
		'<input type="file" capture="USER">',
		'<input type="file" capture="Environment">',
		'<input type="FILE" accept="image/*" capture="user">',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

test('[no-invalid-attr-value-270] SVG: in and in2 of feDisplacementMap take a keyword of the filter primitive input or a result name', async () => {
	// https://drafts.csswg.org/filter-effects-1/#feDisplacementMapElement
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg"><filter><feDisplacementMap in="SourceGraphic" in2="map"></feDisplacementMap></filter></svg>';
	expect((await mlRuleTest(rule, svg)).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-271] SVG: in of feDisplacementMap does not take two words', async () => {
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg"><filter><feDisplacementMap in="junk junk"></feDisplacementMap></filter></svg>';
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 72,
			message:
				'The "in" attribute expects either "SourceGraphic", "SourceAlpha", "BackgroundImage", "BackgroundAlpha", "FillPaint", "StrokePaint"',
			raw: 'junk junk',
		},
		{
			severity: 'error',
			line: 1,
			col: 77,
			message:
				'The value part of the "in" attribute expects the CSS Syntax "<custom-ident>" (https://csstree.github.io/docs/syntax/#Type:custom-ident)',
			raw: 'junk',
		},
	]);
});

// https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes
test('[no-invalid-attr-value-272] the value of a boolean attribute is the empty string or the name of the attribute, in any case', async () => {
	for (const html of [
		'<input disabled>',
		'<input disabled="">',
		'<input disabled="disabled">',
		'<input disabled="DISABLED">',
		'<INPUT DISABLED="Disabled">',
		'<img src="a.png" alt="photo" controls="controls">',
		'<video disablepictureinpicture="disablepictureinpicture"></video>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

test('[no-invalid-attr-value-273] a boolean attribute does not take a value other than the empty string and its name', async () => {
	const { violations } = await mlRuleTest(rule, '<img src="foo.jpg" alt="foo" controls="invalid">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 40,
			message: 'The "controls" attribute expects either "", "controls"',
			raw: 'invalid',
		},
	]);
});

test('[no-invalid-attr-value-274] disabled="true" and disabled="false" are reported, since the value is not the name', async () => {
	for (const value of ['true', 'false', '1']) {
		const { violations } = await mlRuleTest(rule, `<button disabled="${value}"></button>`);
		expect(
			violations.map(v => v.raw),
			value,
		).toStrictEqual([value]);
	}
});

test('[no-invalid-attr-value-275] a boolean attribute does not take a name with leading or trailing whitespace', async () => {
	const { violations } = await mlRuleTest(rule, '<input disabled=" disabled ">');
	expect(violations.length).toBe(1);
	expect(violations[0]?.raw).toBe(' disabled ');
});

test('[no-invalid-attr-value-276] the value that the HTML Standard allows for an obsolete but conforming attribute', async () => {
	// https://html.spec.whatwg.org/multipage/obsolete.html#obsolete-but-conforming-features
	const html =
		'<img src="a.png" alt="" border="0"><style type="TEXT/CSS"></style><script src="a.js" charset="UTF-8" language="javascript"></script>';
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-277] any other value of an obsolete but conforming attribute is non-conforming', async () => {
	const html = '<img src="a.png" alt="" border="1"><style type="text/plain"></style>';
	const { violations } = await mlRuleTest(rule, html);
	expect(violations.map(v => v.raw)).toStrictEqual(['1', 'text/plain']);
});

test('[no-invalid-attr-value-278] exportparts takes part mappings, which do not nest a mapping in a mapping', async () => {
	// https://drafts.csswg.org/css-shadow-1/#exportparts-attr
	const { violations } = await mlRuleTest(rule, '<div exportparts="a:b:c"></div>');
	expect(violations.map(v => v.raw)).toStrictEqual(['a:b:c']);
});

test('[no-invalid-attr-value-279] xml:lang has to have the value of lang, ASCII case-insensitive', async () => {
	// https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes
	const { violations } = await mlRuleTest(rule, '<div lang="en" xml:lang="fr"></div><div lang="en" xml:lang></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "xml:lang" attribute expects "en"',
			raw: 'fr',
		},
		{
			severity: 'error',
			line: 1,
			col: 59,
			message: 'The "xml:lang" attribute expects "en"',
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-280] xml:lang with the same value as lang, in any ASCII case', async () => {
	expect((await mlRuleTest(rule, '<div lang="en" xml:lang="EN"></div>')).violations).toStrictEqual([]);
	// without lang the attribute is not allowed, which is no-disallowed-attr's to say
	expect((await mlRuleTest(rule, '<div xml:lang="en"></div>')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-281] xml:lang is not compared with a lang that is code', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<div lang={l} xml:lang="fr" />', options)).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-282] a literal in {…} is reported as the string is, at the start of the value that is written', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={"bogus"} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'The "type" attribute expects either "hidden", "text", "search", "tel", "url", "email", "password", "date", "month", "week", "time", "datetime-local", "number", "range", "color", "checkbox", "radio", "file", "submit", "image", "reset", "button"',
			raw: '"bogus"',
		},
	]);
});

test('[no-invalid-attr-value-283] a position in a value that has an escape is not an offset of the source', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={"bo\\u0067us"} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'The "type" attribute expects either "hidden", "text", "search", "tel", "url", "email", "password", "date", "month", "week", "time", "datetime-local", "number", "range", "color", "checkbox", "radio", "file", "submit", "image", "reset", "button"',
			raw: '"bo\\u0067us"',
		},
	]);
});

test('[no-invalid-attr-value-284] a string value is reported in JSX', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="bogus" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'The "type" attribute expects either "hidden", "text", "search", "tel", "url", "email", "password", "date", "month", "week", "time", "datetime-local", "number", "range", "color", "checkbox", "radio", "file", "submit", "image", "reset", "button"',
			raw: 'bogus',
		},
	]);
});

describe('as of a link that has both preload and modulepreload', () => {
	const intersection = 'The "as" attribute expects either "script", "style"';

	test('[no-invalid-attr-value-285] both keywords accept the destinations they share', async () => {
		for (const dest of ['script', 'style', 'Script']) {
			expect(
				(await mlRuleTest(rule, `<link rel="preload modulepreload" href="a.js" as="${dest}">`)).violations,
				dest,
			).toStrictEqual([]);
		}
	});

	test('[no-invalid-attr-value-286] as=fetch is not a module preload destination', async () => {
		const { violations } = await mlRuleTest(rule, '<link rel="preload modulepreload" href="a.js" as="fetch">');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: intersection,
				raw: 'fetch',
			},
		]);
	});

	test('[no-invalid-attr-value-287] as=text is not a preload destination', async () => {
		const { violations } = await mlRuleTest(rule, '<link rel="preload modulepreload" href="a.txt" as="text">');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 52,
				message: intersection,
				raw: 'text',
			},
		]);
	});

	test('[no-invalid-attr-value-288] a destination only one keyword allows is not offered', async () => {
		for (const dest of ['font', 'image', 'track', 'json', 'worker']) {
			const { violations } = await mlRuleTest(
				rule,
				`<link rel="preload modulepreload" href="a.js" as="${dest}">`,
			);
			expect(violations, dest).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 51,
					message: intersection,
					raw: dest,
				},
			]);
		}
	});

	test('[no-invalid-attr-value-289] keyword order does not change the accepted set', async () => {
		expect(
			(await mlRuleTest(rule, '<link rel="modulepreload preload" href="a.js" as="script">')).violations,
		).toStrictEqual([]);
		const { violations } = await mlRuleTest(rule, '<link rel="modulepreload preload" href="a.js" as="text">');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: intersection,
				raw: 'text',
			},
		]);
	});

	test('[no-invalid-attr-value-290] another case of both keywords is accepted', async () => {
		expect(
			(await mlRuleTest(rule, '<link rel="PRELOAD MODULEPRELOAD" href="a.js" as="SCRIPT">')).violations,
		).toStrictEqual([]);
		const { violations } = await mlRuleTest(rule, '<link rel="PRELOAD MODULEPRELOAD" href="a.js" as="FETCH">');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: intersection,
				raw: 'FETCH',
			},
		]);
	});

	test('[no-invalid-attr-value-291] an empty as and surrounding spaces are not in the intersection', async () => {
		const empty = await mlRuleTest(rule, '<link rel="preload modulepreload" href="a.js" as="">');
		expect(empty.violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: intersection,
				raw: '',
			},
		]);
		const spaced = await mlRuleTest(rule, '<link rel="preload modulepreload" href="a.js" as=" script ">');
		expect(spaced.violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 51,
				message: intersection,
				raw: ' script ',
			},
		]);
	});

	test('[no-invalid-attr-value-292] an enum that allows surrounding spaces reports them in raw', async () => {
		const { violations } = await mlRuleTest(rule, '<svg><text lengthAdjust=" Bad ">x</text></svg>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 26,
				message: 'The "lengthAdjust" attribute expects either "spacing", "spacingAndGlyphs"',
				raw: ' Bad ',
			},
		]);
	});
});

describe('the pattern attribute and the v flag', () => {
	const message =
		'The "pattern" attribute expects regular expression (https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)';

	const verify = async (value: string, prefix = '') =>
		(await mlRuleTest(rule, `<input ${prefix}pattern="${value}">`)).violations;

	const reported = (raw: string, col = 17) => [{ severity: 'error', line: 1, col, message, raw }];

	test('[no-invalid-attr-value-293] `[(]` is not compiled with the `v` flag', async () => {
		expect(await verify('[(]')).toStrictEqual(reported('[(]'));
	});

	test('[no-invalid-attr-value-294] `a{` is not compiled with the `v` flag', async () => {
		expect(await verify('a{')).toStrictEqual(reported('a{'));
	});

	test('[no-invalid-attr-value-295] `{` is not compiled with the `v` flag', async () => {
		expect(await verify('{')).toStrictEqual(reported('{'));
	});

	test('[no-invalid-attr-value-296] an escaped hyphen outside a class is not compiled with the `v` flag', async () => {
		expect(await verify(String.raw`\-`)).toStrictEqual(reported(String.raw`\-`));
	});

	test('[no-invalid-attr-value-297] a trailing hyphen in a class is not compiled with the `v` flag', async () => {
		expect(await verify('[a-]')).toStrictEqual(reported('[a-]'));
	});

	test('[no-invalid-attr-value-298] a trailing hyphen after a class escape is not compiled with the `v` flag', async () => {
		expect(await verify(String.raw`[\w.-]+`)).toStrictEqual(reported(String.raw`[\w.-]+`));
	});

	test('[no-invalid-attr-value-299] a negated class of a lone hyphen is not compiled with the `v` flag', async () => {
		expect(await verify('[^-]')).toStrictEqual(reported('[^-]'));
	});

	test('[no-invalid-attr-value-300] a reserved double punctuator in a class is not compiled with the `v` flag', async () => {
		expect(await verify('[a-z&&[aeiou]]')).toStrictEqual(reported('[a-z&&[aeiou]]'));
	});

	test('[no-invalid-attr-value-301] a value with an unmatched parenthesis is reported although wrapping balances it', async () => {
		expect(await verify('a)|(b')).toStrictEqual(reported('a)|(b'));
	});

	test('[no-invalid-attr-value-302] the violation points at the value after another attribute', async () => {
		expect(await verify('[(]', 'type="text" ')).toStrictEqual(reported('[(]', 29));
	});

	test('[no-invalid-attr-value-303] set subtraction in a class is compiled with the `v` flag', async () => {
		expect(await verify(String.raw`[\p{L}--[a-z]]`)).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-304] set intersection in a class is compiled with the `v` flag', async () => {
		expect(await verify(String.raw`[\p{L}&&\p{ASCII}]`)).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-305] a string literal in a class is compiled with the `v` flag', async () => {
		expect(await verify(String.raw`[\q{abc}]`)).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-306] a trailing escaped hyphen in a class is accepted', async () => {
		expect(await verify(String.raw`[\w.\-]+`)).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-307] a plain pattern is accepted', async () => {
		expect(await verify(String.raw`\d{3}-\d{4}`)).toStrictEqual([]);
	});
});

test('[no-invalid-attr-value-308] customelementregistry is a boolean attribute', async () => {
	// https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	for (const html of [
		'<div customelementregistry></div>',
		'<section customelementregistry=""></section>',
		'<p customelementregistry="customelementregistry"></p>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
	const { violations } = await mlRuleTest(rule, '<div customelementregistry="scoped"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "customelementregistry" attribute expects either "", "customelementregistry"',
			raw: 'scoped',
		},
	]);
});

test.each([
	'<input type="&#99;heckbox">',
	'<button type="&#115;ubmit">a</button>',
	'<div dir="&#108;tr"></div>',
	'<a href="x" rel="&#110;oopener">a</a>',
])('[no-invalid-attr-value-310] a value is read with its character references decoded: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-311] a part of a value after a character reference is reported where it is written', async () => {
	const { violations } = await mlRuleTest(rule, '<script src="a.js" blocking="&#114;ender bogus"></script>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'The "blocking" attribute expects space-separated list. The content of the list expects "render"',
			raw: 'bogus',
		},
	]);
});

test('[no-invalid-attr-value-312] a value with a character reference is reported as it is written', async () => {
	const { violations } = await mlRuleTest(rule, '<div translate="&#121;es x"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'The "translate" attribute expects either "", "yes", "no"',
			raw: '&#121;es x',
		},
	]);
});

test('[no-invalid-attr-value-313] a keyword is compared ASCII case-insensitively: the Kelvin sign is not `k`', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="chec\u212Abox">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message:
				'The "type" attribute expects either "hidden", "text", "search", "tel", "url", "email", "password", "date", "month", "week", "time", "datetime-local", "number", "range", "color", "checkbox", "radio", "file", "submit", "image", "reset", "button"',
			raw: 'chec\u212Abox',
		},
	]);
});

test('[no-invalid-attr-value-314] a navigable target keyword is compared ASCII case-insensitively', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="x" target="_blan\u212A">a</a>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message:
				'It includes unexpected characters. The "target" attribute expects either "_blank", "_self", "_parent", "_top", "navigable target name". Did you mean "_blank"? (https://html.spec.whatwg.org/multipage/document-sequences.html#valid-navigable-target-name-or-keyword)',
			raw: '_blan\u212A',
		},
	]);
});

test('[no-invalid-attr-value-315] the scheme of a base URL is read without the tabs and newlines in it', async () => {
	const { violations } = await mlRuleTest(rule, '<base href="java&#9;script:alert(1)">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message:
				'It includes unexpected characters (https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url)',
			raw: 'java&#9;script:alert(1)',
		},
	]);
});

test.each([
	'<div customelementregistry="CUSTOMELEMENTREGISTRY"></div>',
	'<my-element customelementregistry></my-element>',
	'<my-element customelementregistry="CustomElementRegistry"></my-element>',
])('[no-invalid-attr-value-316] customelementregistry takes the name of the attribute in any case: %s', async html => {
	// > All HTML elements may have the customelementregistry content attribute set. It is a boolean attribute.
	// @see https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	//
	// > If the attribute is present, its value must either be the empty string or a value that is an ASCII case-insensitive match for the attribute's canonical name, with no leading or trailing ASCII whitespace.
	// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each(['true', 'false', 'foo', ' customelementregistry '])(
	'[no-invalid-attr-value-317] customelementregistry takes no value other than the empty string and its name: %j',
	async value => {
		// > If the attribute is present, its value must either be the empty string or a value that is an ASCII case-insensitive match for the attribute's canonical name, with no leading or trailing ASCII whitespace.
		// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes
		expect((await mlRuleTest(rule, `<div customelementregistry="${value}"></div>`)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 29,
				message: 'The "customelementregistry" attribute expects either "", "customelementregistry"',
				raw: value,
			},
		]);
	},
);

test('[no-invalid-attr-value-318] xml:lang of an SVG element has the value of lang, and needs no lang', async () => {
	// > If both the ‘lang’ attribute in no namespace and the ‘lang’ attribute in the XML namespace are specified on the same element, they must have exactly the same value when compared in an ASCII case-insensitive manner.
	// @see https://w3c.github.io/svgwg/svg2-draft/struct.html#LangSpaceAttrs
	expect(
		(await mlRuleTest(rule, '<svg lang="en" xml:lang="fr"><g lang="en" xml:lang="fr"></g></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "xml:lang" attribute expects "en"',
			raw: 'fr',
		},
		{
			severity: 'error',
			line: 1,
			col: 53,
			message: 'The "xml:lang" attribute expects "en"',
			raw: 'fr',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg lang="en" xml:lang="EN"><g xml:lang="fr"></g></svg>')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-319] referrerpolicy of the SVG image and script elements takes a referrer policy', async () => {
	// > The referrerpolicy attribute is a referrer policy attribute, and unless otherwise specified follows the
	// > same processing rules as for the HTML img element [HTML].
	// @see https://w3c.github.io/svgwg/svg2-draft/embedded.html#ImageElementReferrerpolicyAttribute
	// @see https://w3c.github.io/svgwg/svg2-draft/interact.html#ScriptElementReferrerpolicyAttribute
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><image href="a.png" referrerpolicy="no-referrer"></image><script href="a.js" referrerpolicy="origin"></script></svg>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><image href="a.png" referrerpolicy="none"></image></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			raw: 'none',
			message:
				'The "referrerpolicy" attribute expects either "", "no-referrer", "no-referrer-when-downgrade", "same-origin", "origin", "strict-origin", "origin-when-cross-origin", "strict-origin-when-cross-origin", "unsafe-url"',
		},
	]);
});

test('[no-invalid-attr-value-320] color-interpolation takes a <color-interpolation-method> besides the keywords', async () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#ColorInterpolationProperty
	// > Value: auto | sRGB | linearRGB | <color-interpolation-method>
	const valid = await mlRuleTest(
		rule,
		'<svg><circle color-interpolation="auto" /><circle color-interpolation="sRGB" /><circle color-interpolation="linearRGB" /><circle color-interpolation="in oklab" /><circle color-interpolation="in oklch longer hue" /></svg>',
	);
	expect(valid.violations).toStrictEqual([]);
	const { violations } = await mlRuleTest(rule, '<svg><circle color-interpolation="in" /></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 35,
			raw: 'in',
			message: 'The "color-interpolation" attribute expects either "auto", "sRGB", "linearRGB"',
		},
		{
			severity: 'error',
			line: 1,
			col: 37,
			raw: '',
			message:
				'The "color-interpolation" attribute expects the CSS Syntax "<color-interpolation-method>" (https://csstree.github.io/docs/syntax/#Type:color-interpolation-method)',
		},
	]);
});

describe('SVG attributes that take 0 or more', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/geometry.html#R
	// > A negative length or percentage for r is invalid
	test.each([
		[
			'<svg><circle r="-1" /></svg>',
			[
				{
					col: 17,
					raw: '-1',
					message:
						'The "r" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
			],
		],
		[
			'<svg><ellipse rx="-1" ry="-2%" /></svg>',
			[
				{
					col: 19,
					raw: '-1',
					message:
						'The "rx" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "rx" attribute expects "auto"',
				},
				{
					col: 27,
					raw: '-2%',
					message:
						'The "ry" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "ry" attribute expects "auto"',
				},
			],
		],
		[
			'<svg><rect rx="-1" ry="-1" /></svg>',
			[
				{
					col: 16,
					raw: '-1',
					message:
						'The "rx" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "rx" attribute expects "auto"',
				},
				{
					col: 24,
					raw: '-1',
					message:
						'The "ry" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "ry" attribute expects "auto"',
				},
			],
		],
		[
			'<svg><rect width="-1" height="-1px" /></svg>',
			[
				{
					col: 19,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
				{
					col: 31,
					raw: '-1px',
					message:
						'The "height" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "height" attribute expects the CSS Syntax "<\'height\'>" (https://csstree.github.io/docs/syntax/#Property:height)',
				},
			],
		],
		[
			'<svg width="-1"></svg>',
			[
				{
					col: 13,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
			],
		],
		[
			'<svg><image width="-1" height="-1" href="a.png" /></svg>',
			[
				{
					col: 20,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
				{
					col: 32,
					raw: '-1',
					message:
						'The "height" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "height" attribute expects the CSS Syntax "<\'height\'>" (https://csstree.github.io/docs/syntax/#Property:height)',
				},
			],
		],
		[
			'<svg><use width="-1" href="#a" /></svg>',
			[
				{
					col: 18,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
			],
		],
		[
			'<svg><symbol width="-1" /></svg>',
			[
				{
					col: 21,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
			],
		],
		[
			'<svg><foreignObject width="-1" height="-1" /></svg>',
			[
				{
					col: 28,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "width" attribute expects the CSS Syntax "<\'width\'>" (https://csstree.github.io/docs/syntax/#Property:width)',
				},
				{
					col: 40,
					raw: '-1',
					message:
						'The "height" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R). Or, the "height" attribute expects the CSS Syntax "<\'height\'>" (https://csstree.github.io/docs/syntax/#Property:height)',
				},
			],
		],
	])(
		'[no-invalid-attr-value-321] a negative length or percentage is out of range for r, rx, ry, width and height: %s',
		async (html, expected) => {
			const { violations } = await mlRuleTest(rule, html);
			expect(violations).toStrictEqual(expected.map(v => ({ severity: 'error', line: 1, ...v })));
		},
	);

	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#MarkerElement
	// @see https://w3c.github.io/svgwg/svg2-draft/pservers.html#PatternElement
	// @see https://w3c.github.io/svgwg/svg2-draft/text.html#TextElement
	// @see https://w3c.github.io/svgwg/svg2-draft/paths.html#PathElement
	// > A negative value is out of range, so the attribute is treated as its initial value
	// @see https://w3c.github.io/svgwg/svg2-draft/pservers.html#RadialGradientElement
	// > A negative value is an error
	test.each([
		[
			'<svg><marker markerWidth="-1" markerHeight="-2" /></svg>',
			[
				{
					col: 27,
					raw: '-1',
					message:
						'The "markerWidth" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
				{
					col: 45,
					raw: '-2',
					message:
						'The "markerHeight" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
			],
		],
		[
			'<svg><pattern width="-1" height="-1" /></svg>',
			[
				{
					col: 22,
					raw: '-1',
					message:
						'The "width" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
				{
					col: 34,
					raw: '-1',
					message:
						'The "height" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
			],
		],
		[
			'<svg><text textLength="-1">a</text></svg>',
			[
				{
					col: 24,
					raw: '-1',
					message:
						'The "textLength" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
			],
		],
		[
			'<svg><radialGradient r="-1" fr="-1" /></svg>',
			[
				{
					col: 25,
					raw: '-1',
					message:
						'The "r" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
				{
					col: 33,
					raw: '-1',
					message:
						'The "fr" attribute expects the CSS Syntax "<non-negative-svg-length>" (https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)',
				},
			],
		],
		[
			'<svg><path d="M0 0" pathLength="-1" /></svg>',
			[
				{
					col: 33,
					raw: '-1',
					message:
						'The "pathLength" attribute expects the CSS Syntax "<non-negative-number>" (https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute)',
				},
			],
		],
		[
			'<svg><path d="M0 0" pathLength="auto" /></svg>',
			[
				{
					col: 33,
					raw: 'auto',
					message:
						'The "pathLength" attribute expects the CSS Syntax "<non-negative-number>" (https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute)',
				},
			],
		],
	])(
		'[no-invalid-attr-value-322] a negative value is out of range for markerWidth, markerHeight, pattern, textLength, pathLength and the radii of a gradient: %s',
		async (html, expected) => {
			const { violations } = await mlRuleTest(rule, html);
			expect(violations).toStrictEqual(expected.map(v => ({ severity: 'error', line: 1, ...v })));
		},
	);

	test('[no-invalid-attr-value-323] zero, positive values, a math function and auto are in range', async () => {
		// @see https://w3c.github.io/svgwg/svg2-draft/geometry.html
		// > A negative result of a math function, such as calc(-5px), is not invalid, in a presentation attribute or in a CSS declaration
		const { violations } = await mlRuleTest(
			rule,
			[
				'<svg width="100%" height="1.5em">',
				'<circle r="0" /><circle r="5" /><circle r="5px" /><circle r="50%" /><circle r="calc(-5px)" />',
				'<ellipse rx="auto" ry="3" /><rect width="auto" height="0" />',
				'<marker markerWidth="0" markerHeight="3" /><pattern width="10" height="10" />',
				'<text textLength="100">a</text><radialGradient r="50%" fr="0%" />',
				'<path d="M0 0" pathLength="+5" /><path d="M0 0" pathLength="0" /><path d="M0 0" pathLength="1e2" /><path d="M0 0" pathLength=" 5 " />',
				'</svg>',
			].join(''),
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-325] the size of filter and mask is not limited to 0 or more', async () => {
		// @see https://drafts.csswg.org/css-masking-1/#element-attrdef-mask-width
		// > The width of the largest possible offscreen buffer. A negative value or a value of zero disables rendering of the element.
		// The Filter Effects specification gives the `width` and `height` of `filter` no range either.
		const { violations } = await mlRuleTest(
			rule,
			'<svg><filter width="-1" height="-1" /><mask width="-1" height="-1" /></svg>',
		);
		expect(violations).toStrictEqual([]);
	});

	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth
	// > A negative value is invalid.
	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing
	// > If any value in the list is negative, the <dasharray> value is invalid.
	test.each([
		[
			'<svg><circle stroke-width="-1" /></svg>',
			[
				{
					col: 28,
					raw: '-1',
					message:
						'The "stroke-width" attribute expects the CSS Syntax "<svg-stroke-width>" (https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth)',
				},
			],
		],
		[
			'<svg><circle stroke-dasharray="5 -1" /></svg>',
			[
				{
					col: 34,
					raw: '-1',
					message:
						'The value part of the "stroke-dasharray" attribute expects the CSS Syntax "<svg-stroke-dasharray>" (https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing)',
				},
			],
		],
		['<svg><circle stroke-width="0" /><circle stroke-width="1.5px" /><circle stroke-width="10%" /></svg>', []],
		[
			'<svg><circle stroke-dasharray="none" /><circle stroke-dasharray="5, 3" /><circle stroke-dasharray="5px 3px 1" /><circle stroke-dasharray="calc(-1px) 3" /></svg>',
			[],
		],
	])(
		'[no-invalid-attr-value-324] a negative stroke-width, and a negative value in stroke-dasharray, are invalid: %s',
		async (html, expected) => {
			const { violations } = await mlRuleTest(rule, html);
			expect(violations).toStrictEqual(expected.map(v => ({ severity: 'error', line: 1, ...v })));
		},
	);
});

describe('CSS-wide keywords on the presentation attributes of SVG', () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
	// > These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a
	// > value of that property.
	// @see https://drafts.csswg.org/css-cascade-5/#defaulting-keywords
	// > As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.
	test.each([
		'<svg><circle fill="inherit" /></svg>',
		'<svg><circle stroke-width="initial" /></svg>',
		'<svg><circle r="inherit" /></svg>',
		'<svg><circle opacity="unset" /></svg>',
		'<svg><circle fill="revert" /></svg>',
		'<svg><circle fill="revert-layer" /></svg>',
		'<svg><circle fill="INHERIT" /></svg>',
		'<svg><circle fill="Revert-Layer" /></svg>',
		'<svg><circle fill=" inherit " /></svg>',
		'<svg><circle fill="\tinherit\n" /></svg>',
		'<svg><circle fill="/* c */inherit" /></svg>',
		'<svg><circle fill="inherit/* c */ " /></svg>',
		'<svg><feFlood flood-color="inherit" /></svg>',
		'<svg><stop stop-color="initial" /></svg>',
		'<svg width="inherit" height="inherit"></svg>',
		'<svg><rect x="inherit" y="inherit" width="inherit" height="inherit" rx="inherit" ry="inherit" /></svg>',
		'<svg><ellipse cx="inherit" cy="inherit" /></svg>',
		'<svg><path d="inherit" /></svg>',
		'<svg><g transform="inherit" transform-origin="initial" /></svg>',
		'<svg><pattern patternTransform="inherit"></pattern></svg>',
		'<svg><linearGradient gradientTransform="unset"></linearGradient></svg>',
		'<svg><radialGradient gradientTransform="unset"></radialGradient></svg>',
	])('[no-invalid-attr-value-326] a CSS-wide keyword is valid for a presentation attribute: %s', async html => {
		const { violations } = await mlRuleTest(rule, html);
		expect(violations).toStrictEqual([]);
	});

	test.each([
		['<svg><circle fill="inherit red" /></svg>', 'inherit'],
		['<svg><circle fill="inherit !important" /></svg>', 'inherit'],
		['<svg><circle fill=" inherit" /></svg>', ' inherit'],
		['<svg><circle fill="　inherit" /></svg>', '　inherit'],
		['<svg><circle fill="inherits" /></svg>', 'inherits'],
		['<svg><circle fill="inh/**/erit" /></svg>', 'inh'],
		['<svg><circle fill="/* c inherit" /></svg>', '/* c inherit'],
	])(
		'[no-invalid-attr-value-327] a value that is not exactly a CSS-wide keyword is invalid for a presentation attribute: %s',
		async (html, raw) => {
			const { violations } = await mlRuleTest(rule, html);
			expect(violations.map(v => v.raw)).toStrictEqual([raw]);
		},
	);

	// @see https://w3c.github.io/svgwg/specs/animations/#FillAttribute
	test.each([
		['<svg><animate fill="freeze" /></svg>', []],
		['<svg><animate fill="remove" /></svg>', []],
		['<svg><animate fill="REMOVE" /></svg>', []],
		['<svg><set fill="freeze" /></svg>', []],
		['<svg><animateMotion fill="freeze" /></svg>', []],
		['<svg><animate fill="red" /></svg>', ['red']],
		['<svg><animate fill="inherit" /></svg>', ['inherit']],
	])('[no-invalid-attr-value-328] the fill of animate is the animation attribute: %s', async (html, raws) => {
		const { violations } = await mlRuleTest(rule, html);
		expect(violations.map(v => v.raw)).toStrictEqual(raws);
	});

	// @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
	// > Note that ‘cx’, ‘cy’, ‘r’, ‘x’, ‘y’, ‘width’ and ‘height’ attributes are not always presentation attributes.
	// > For example, the ‘x’ attribute on ‘text’ and ‘tspan’ is not a presentation attribute for the x property, and the
	// > ‘r’ attribute on a ‘radialGradient’ is not a presentation attribute for the r property.
	test.each([
		'<svg><text x="inherit"></text></svg>',
		'<svg><text><tspan y="inherit"></tspan></text></svg>',
		'<svg><radialGradient r="inherit"></radialGradient></svg>',
		'<svg><radialGradient cx="inherit"></radialGradient></svg>',
		'<svg><pattern x="inherit"></pattern></svg>',
		'<svg><pattern width="inherit"></pattern></svg>',
		'<svg><filter width="inherit"></filter></svg>',
		'<svg><mask x="inherit"></mask></svg>',
		'<svg><linearGradient x1="inherit"></linearGradient></svg>',
	])(
		'[no-invalid-attr-value-329] a CSS-wide keyword is invalid for an attribute that is not a presentation attribute: %s',
		async html => {
			const { violations } = await mlRuleTest(rule, html);
			expect(violations.map(v => v.raw)).toStrictEqual(['inherit']);
		},
	);
});

describe('the content of a template that patches a range', () => {
	// @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	// > Set template's template content namespace to targetNamespace.
	test.each([
		['<svg><?start name="x"?><?end?></svg><template for="x"><circle r="-1"></circle></template>', ['-1']],
		['<svg><?marker name="x"?></svg><template for="x"><circle r="-1"></circle></template>', ['-1']],
		['<svg><circle r="-1"></circle></svg>', ['-1']],
		['<p><?marker name="x"?></p><template for="x"><circle r="-1"></circle></template>', []],
		['<template><circle r="-1"></circle></template>', []],
	])('[no-invalid-attr-value-330] the content of a template that patches into SVG is SVG: %s', async (html, raws) => {
		const { violations } = await mlRuleTest(rule, html);
		expect(violations.map(v => v.raw)).toStrictEqual(raws);
	});
});

describe('an attribute of Pug that is written in another way', () => {
	// @see https://pugjs.org/language/attributes.html#unescaped-attributes
	// > If you need to use special characters, use != instead of =.
	test.each([
		['a(href="x y")', ['"x y"']],
		['a(href!="x y")', ['"x y"']],
		['a(\'href\'="x y")', ['"x y"']],
		['a(href!="a&amp;b c")', ['"a&amp;b c"']],
		["a(href!='a\"b c')", []],
		['a(href!=foo)', []],
		['a(href!="https://example.com/")', []],
	])(
		'[no-invalid-attr-value-331] the value of a name in quotes and of an unescaped value in Pug is read: %s',
		async (code, raws) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/pug-parser' } });
			expect(violations.map(v => v.raw)).toStrictEqual(raws);
		},
	);
});

test('[no-invalid-attr-value-332] SVG: the value of no-composite on feBlend is the keyword no-composite', async () => {
	// > no-composite = "no-composite"
	// @see https://drafts.csswg.org/filter-effects-1/#element-attrdef-feblend-no-composite
	// The value is held to this grammar. The specification also defines what the attribute does when it is present,
	// which is a requirement on implementations, not a value that the author may write: the HTML-syntax form with no
	// value has the empty string as its value.
	expect(
		(await mlRuleTest(rule, '<svg><feBlend no-composite="no-composite"></feBlend></svg>')).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><feBlend no-composite></feBlend></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "no-composite" attribute expects "no-composite"',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<svg><feBlend no-composite=""></feBlend></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "no-composite" attribute expects "no-composite"',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<svg><feBlend no-composite="false"></feBlend></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "no-composite" attribute expects "no-composite"',
			raw: 'false',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg><feBlend no-composite=" no-composite "></feBlend></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "no-composite" attribute expects "no-composite"',
			raw: ' no-composite ',
		},
	]);
});

test('[no-invalid-attr-value-333] the csp attribute of iframe is one serialized policy without report-uri and report-to', async () => {
	// > A string (value) is a valid attribute value for a given element (element)'s csp attribute if all of the following statements are true:
	// @see https://w3c.github.io/webappsec-cspee/#csp-attribute
	expect(
		(await mlRuleTest(rule, `<iframe csp="script-src 'self'; object-src 'none'; sandbox"></iframe>`)).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<iframe csp=""></iframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The "csp" attribute must not be empty. It expects the serialized Content Security Policy format (https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value)',
			line: 1,
			col: 14,
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<iframe csp="report-to x"></iframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The directive-name part of the "csp" attribute expects a directive other than report-uri and report-to (https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value)',
			line: 1,
			col: 14,
			raw: 'report-to',
		},
	]);
	expect((await mlRuleTest(rule, `<iframe csp="script-src 'none', img-src *"></iframe>`)).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'Found unexpected comma. The "csp" attribute expects the serialized Content Security Policy format (https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value)',
			line: 1,
			col: 31,
			raw: ',',
		},
	]);
	expect((await mlRuleTest(rule, `<iframe csp="a ${'b'.repeat(4095)}"></iframe>`)).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The "csp" attribute expects 4096 or fewer characters (https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value)',
			line: 1,
			col: 14,
			raw: `a ${'b'.repeat(4095)}`,
		},
	]);
});

test('[no-invalid-attr-value-334] the content of a meta CSP takes LF as white space and must not contain report-uri or frame-ancestors', async () => {
	// > For meta elements with an http-equiv attribute in the Content security policy state, the content attribute must have a value consisting of a valid Content Security Policy, but must not contain any report-uri, frame-ancestors, or sandbox directives.
	// @see https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy
	// > required-ascii-whitespace = 1*( %x09 / %x0A / %x0C / %x0D / %x20 )
	// @see https://www.w3.org/TR/CSP3/#framework-infrastructure
	expect(
		(await mlRuleTest(rule, `<meta http-equiv="content-security-policy" content="default-src 'self';\nimg-src *">`))
			.violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				`<meta http-equiv="content-security-policy" content="default-src 'self'; report-uri /r">`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'The directive-name part of the "content" attribute expects a directive other than report-uri, frame-ancestors and sandbox (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 73,
			raw: 'report-uri',
		},
	]);
	expect(
		(await mlRuleTest(rule, `<meta http-equiv="content-security-policy" content="frame-ancestors 'none'">`))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'The directive-name part of the "content" attribute expects a directive other than report-uri, frame-ancestors and sandbox (https://www.w3.org/TR/CSP3/#framework-policy)',
			line: 1,
			col: 53,
			raw: 'frame-ancestors',
		},
	]);
});

test('[no-invalid-attr-value-335] the connectionallowlist attribute of iframe is a structured header list of inner lists of URL pattern strings and response-origin', async () => {
	// > These Connection Allowlist headers are structured headers whose values are a list of inner lists.
	//
	// > The inner list can contain either URL Patterns serialized as strings, or the token response-origin which represents a pattern matching the response’s URL’s origin.
	// @see https://w3c.github.io/connection-allowlists/#headers
	expect(
		(
			await mlRuleTest(
				rule,
				`<iframe connectionallowlist='("https://example.com/*" response-origin);redirects=block'></iframe>`,
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, `<iframe connectionallowlist=''></iframe>`)).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The "connectionallowlist" attribute must not be empty. It expects the structured header list of inner lists format (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 30,
			raw: '',
		},
	]);
	expect(
		(await mlRuleTest(rule, `<iframe connectionallowlist='response-origin'></iframe>`)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'It includes unexpected characters. The "connectionallowlist" attribute expects an inner list (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 30,
			raw: 'response-origin',
		},
	]);
	// An unquoted URL pattern is a Token, which a browser drops.
	expect(
		(await mlRuleTest(rule, `<iframe connectionallowlist='(https://example.com/*)'></iframe>`)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'It includes unexpected characters. The "connectionallowlist" attribute expects a URL pattern string or response-origin (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 31,
			raw: 'https://example.com/*',
		},
	]);
	expect(
		(await mlRuleTest(rule, `<iframe connectionallowlist='(response-origin'></iframe>`)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'Missing a token. The "connectionallowlist" attribute needs the structured header list of inner lists format (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 46,
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, `<iframe connectionallowlist=' '></iframe>`)).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'Missing a token. The "connectionallowlist" attribute needs an inner list (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 30,
			raw: '',
		},
	]);
	// > value’s length is less than or equal to 4096.
	// @see https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking
	const long = `("${'a'.repeat(4093)}")`;
	expect((await mlRuleTest(rule, `<iframe connectionallowlist='${long}'></iframe>`)).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The "connectionallowlist" attribute expects 4096 or fewer characters (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 30,
			raw: long,
		},
	]);
	// > If key is redirects and value is a token:
	// @see https://w3c.github.io/connection-allowlists/#parsing
	expect(
		(await mlRuleTest(rule, `<iframe connectionallowlist='(response-origin);redirects="block"'></iframe>`))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'It includes unexpected characters. The "connectionallowlist" attribute expects a token (https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value)',
			line: 1,
			col: 58,
			raw: '"block"',
		},
	]);
});

// > lang = "%LanguageCodes;"
//
// > The attribute value is a comma-separated list of language names as defined in BCP 47 [BCP47].
// @see https://www.w3.org/TR/SVG11/fonts.html#GlyphElement
test('[no-invalid-attr-value-336] the lang of the SVG 1.1 glyph is a list of language names', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><defs><font><glyph lang="en, fr" xml:lang="en"/></font></defs></svg>'))
			.violations,
	).toStrictEqual([]);
});

// > If the boolean attribute watch is set to true, the onlocation event is called every time the position changes
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
test('[no-invalid-attr-value-337] autolocate and watch of geolocation are boolean attributes', async () => {
	expect((await mlRuleTest(rule, '<geolocation watch></geolocation>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<geolocation autolocate="true"></geolocation>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message: 'The "autolocate" attribute expects either "", "autolocate"',
			raw: 'true',
		},
	]);
	expect((await mlRuleTest(rule, '<geolocation watch="true"></geolocation>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "watch" attribute expects either "", "watch"',
			raw: 'true',
		},
	]);
});

/**
 * @see https://wicg.github.io/install-element/#activation-behavior
 * > Let manifestValue be the result of stripping leading and trailing ASCII whitespace from the manifest attribute's value. If manifestValue is the empty string, queue an install result of invalid-data at this and return.
 */
test('[no-invalid-attr-value-338] manifest and manifestid of install are non-empty URLs', async () => {
	expect((await mlRuleTest(rule, '<install manifest="" manifestid=""></install>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message:
				'The "manifest" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
			raw: '',
		},
		{
			severity: 'error',
			line: 1,
			col: 34,
			message:
				'The "manifestid" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<install manifest="   "></install>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message:
				'The "manifest" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
			raw: '   ',
		},
	]);
	expect((await mlRuleTest(rule, '<install manifest="/m.json"></install>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<install manifest="  /m.json  "></install>')).violations).toStrictEqual([]);
});

/**
 * @see https://immersive-web.github.io/model-element/#stagemode-attribute
 * > The stagemode attribute determines the model’s stage mode. It is an enumerated attribute. The none keyword selects the none mode, and the orbit keyword selects the orbit mode. Its missing value default and invalid value default are the none state.
 */
test('[no-invalid-attr-value-339] the attributes of model take the values that the draft gives', async () => {
	expect((await mlRuleTest(rule, '<model stagemode="spin"></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "stagemode" attribute expects either "none", "orbit"',
			raw: 'spin',
		},
	]);
	expect((await mlRuleTest(rule, '<model stagemode=""></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "stagemode" attribute expects either "none", "orbit"',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<model stagemode=" orbit "></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "stagemode" attribute expects either "none", "orbit"',
			raw: ' orbit ',
		},
	]);
	expect((await mlRuleTest(rule, '<model width="-1"></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'It includes unexpected characters. The "width" attribute expects non-negative integer',
			raw: '-1',
		},
	]);
	expect((await mlRuleTest(rule, '<model height="1.5"></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'It includes unexpected characters. The "height" attribute expects non-negative integer',
			raw: '1.5',
		},
	]);
	expect((await mlRuleTest(rule, '<model src=""></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message:
				'The "src" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<model poster=""></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message:
				'The "poster" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
			raw: '',
		},
	]);
	expect((await mlRuleTest(rule, '<model stagemode="ORBIT" src="  a.glb  "></model>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<model crossorigin="foo"></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "crossorigin" attribute expects either "", "anonymous", "use-credentials"',
			raw: 'foo',
		},
	]);
	expect((await mlRuleTest(rule, '<model autoplay="x"></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: 'The "autoplay" attribute expects either "", "autoplay"',
			raw: 'x',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<model crossorigin="use-credentials" autoplay loop="loop"></model>')).violations,
	).toStrictEqual([]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#element-attrdef-fencedframe-sandbox
 * > Its value must be an unordered set of unique space-separated tokens that are ASCII case-insensitive.
 */
test('[no-invalid-attr-value-340] the sandbox of fencedframe takes its own tokens, its allow a serialized permissions policy, and its width and height non-negative integers', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<fencedframe sandbox="allow-top-navigation-to-custom-protocols allow-scripts"></fencedframe>',
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<fencedframe sandbox="ALLOW-SCRIPTS"></fencedframe>')).violations).toStrictEqual(
		[],
	);
	expect(
		(await mlRuleTest(rule, '<fencedframe sandbox="allow-storage-access-by-user-activation"></fencedframe>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'The "sandbox" attribute expects space-separated list. The content of the list expects either "allow-downloads", "allow-forms", "allow-modals", "allow-orientation-lock", "allow-pointer-lock", "allow-popups", "allow-popups-to-escape-sandbox", "allow-presentation", "allow-same-origin", "allow-scripts", "allow-top-navigation", "allow-top-navigation-by-user-activation", "allow-top-navigation-to-custom-protocols"',
			raw: 'allow-storage-access-by-user-activation',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<fencedframe sandbox="allow-scripts allow-scripts"></fencedframe>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 37,
			message:
				'The "sandbox" attribute expects space-separated list. The content of the list is duplicated. It expects either "allow-downloads", "allow-forms", "allow-modals", "allow-orientation-lock", "allow-pointer-lock", "allow-popups", "allow-popups-to-escape-sandbox", "allow-presentation", "allow-same-origin", "allow-scripts", "allow-top-navigation", "allow-top-navigation-by-user-activation", "allow-top-navigation-to-custom-protocols"',
			raw: 'allow-scripts',
		},
	]);
	expect((await mlRuleTest(rule, '<fencedframe width="-1"></fencedframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'It includes unexpected characters. The "width" attribute expects non-negative integer',
			raw: '-1',
		},
	]);
	expect((await mlRuleTest(rule, '<fencedframe height="-1"></fencedframe>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message: 'It includes unexpected characters. The "height" attribute expects non-negative integer',
			raw: '-1',
		},
	]);
	expect((await mlRuleTest(rule, '<fencedframe sandbox=""></fencedframe>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<fencedframe allow="fullscreen \'bogus"></fencedframe>')).violations).toStrictEqual(
		[
			{
				severity: 'error',
				line: 1,
				col: 32,
				message:
					'The allow-list part includes unexpected characters. It expects either "*", "\'self\'", "\'src\'", "\'none\'", "serialized-origin" (https://w3c.github.io/webappsec-permissions-policy/#serialized-permissions-policy)',
				raw: "'bogus",
			},
		],
	);
});

/**
 * @see https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox
 * > The allowed values are: allow-downloads allow-forms allow-modals allow-orientation-lock allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts allow-top-navigation allow-top-navigation-by-user-activation allow-top-navigation-to-custom-protocols
 *
 * > The allow-top-navigation and allow-top-navigation-by-user-activation keywords must not both be specified, as doing so is redundant; only allow-top-navigation will have an effect in such non-conformant markup.
 *
 * > Similarly, the allow-top-navigation-to-custom-protocols keyword must not be specified if either allow-top-navigation or allow-popups are specified, as doing so is redundant.
 */
test('[no-invalid-attr-value-341] the sandbox of iframe takes allow-top-navigation-to-custom-protocols, and a keyword that another one makes redundant is reported', async () => {
	expect(
		(await mlRuleTest(rule, '<iframe sandbox="allow-top-navigation-to-custom-protocols"></iframe>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<iframe sandbox="allow-custom-protocols-navigation"></iframe>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message:
				'The "sandbox" attribute expects space-separated list. The content of the list expects either "allow-downloads", "allow-forms", "allow-modals", "allow-orientation-lock", "allow-pointer-lock", "allow-popups", "allow-popups-to-escape-sandbox", "allow-presentation", "allow-same-origin", "allow-scripts", "allow-top-navigation", "allow-top-navigation-by-user-activation", "allow-top-navigation-to-custom-protocols"',
			raw: 'allow-custom-protocols-navigation',
		},
	]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<iframe sandbox="allow-top-navigation allow-top-navigation-by-user-activation"></iframe>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 39,
			message:
				'The "sandbox" attribute expects space-separated list. Found an illegal combination. The content of the list expects "allow-top-navigation-by-user-activation" to be absent when "allow-top-navigation" is present',
			raw: 'allow-top-navigation-by-user-activation',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<iframe sandbox="allow-top-navigation-to-custom-protocols allow-popups"></iframe>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message:
				'The "sandbox" attribute expects space-separated list. Found an illegal combination. The content of the list expects "allow-top-navigation-to-custom-protocols" to be absent when "allow-popups" is present',
			raw: 'allow-top-navigation-to-custom-protocols',
		},
	]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<iframe sandbox="ALLOW-TOP-NAVIGATION allow-top-navigation-by-user-activation"></iframe>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 39,
			message:
				'The "sandbox" attribute expects space-separated list. Found an illegal combination. The content of the list expects "allow-top-navigation-by-user-activation" to be absent when "allow-top-navigation" is present',
			raw: 'allow-top-navigation-by-user-activation',
		},
	]);
	// The note on allow-scripts beside allow-same-origin is advice, not a requirement.
	expect(
		(await mlRuleTest(rule, '<iframe sandbox="allow-scripts allow-same-origin"></iframe>')).violations,
	).toStrictEqual([]);
	// `iframe[csp]` checks the grammar of a policy, not the values of its directives.
	expect(
		(await mlRuleTest(rule, '<iframe csp="sandbox allow-top-navigation-to-custom-protocols"></iframe>')).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<iframe sandbox="allow-top-navigation allow-top-navigation-to-custom-protocols"></iframe>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 39,
			message:
				'The "sandbox" attribute expects space-separated list. Found an illegal combination. The content of the list expects "allow-top-navigation-to-custom-protocols" to be absent when "allow-top-navigation" is present',
			raw: 'allow-top-navigation-to-custom-protocols',
		},
	]);
	// The pairs that no passage rules out
	expect(
		(await mlRuleTest(rule, '<iframe sandbox="allow-popups allow-top-navigation-by-user-activation"></iframe>'))
			.violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<iframe sandbox="allow-top-navigation-by-user-activation allow-top-navigation-to-custom-protocols"></iframe>',
			)
		).violations,
	).toStrictEqual([]);
	// Fenced Frame states no such rule for its own sandbox attribute
	expect(
		(
			await mlRuleTest(
				rule,
				'<fencedframe sandbox="allow-top-navigation allow-top-navigation-by-user-activation"></fencedframe>',
			)
		).violations,
	).toStrictEqual([]);
	// The ja message keeps the expected text in English, as the other `common` values do
	expect(
		(
			await mlRuleTest(
				rule,
				'<iframe sandbox="allow-top-navigation-to-custom-protocols allow-popups"></iframe>',
				undefined,
				false,
				'ja',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message:
				'属性「sandbox」は空白区切りのリストである必要があります。不正な組み合わせが発見されました。リストの内容は"allow-top-navigation-to-custom-protocols" to be absent when "allow-popups" is presentである必要があります',
			raw: 'allow-top-navigation-to-custom-protocols',
		},
	]);
});

// > The only possible values are the strings 'default' and 'preserve', without white space.
// @see https://w3c.github.io/svgwg/svg2-draft/struct.html#WhitespaceProcessingXMLSpaceAttribute
// > Validity constraint: Enumeration
// > Values of this type MUST match one of the Nmtoken tokens in the declaration.
// @see https://www.w3.org/TR/xml/#sec-attribute-types
// > No case folding is performed.
// @see https://www.w3.org/TR/xml/#dt-match
// > If a value is supplied for the type attribute, its value must be one of "simple", "extended", "locator", "arc", "resource", "title", or "none".
// @see https://www.w3.org/TR/xlink11/#link-types
// > If a value is supplied for a show attribute, it must be one of the values "new", "replace", "embed", "other", and "none".
// @see https://www.w3.org/TR/xlink11/#show-att
// > externalResourcesRequired = "false | true"
// @see https://www.w3.org/TR/SVG11/struct.html#ExternalResourcesRequiredAttribute
test('[no-invalid-attr-value-342] the values of xml:space and the XLink attributes are matched in their letter case', async () => {
	expect((await mlRuleTest(rule, '<svg><text xml:space="preserve">x</text></svg>')).violations).toStrictEqual([]);
	// The HTML copy of `xml:space` (an XML document's HTML element) matches the same way; #5211 may make it ineffective.
	expect((await mlRuleTest(rule, '<div xml:space="PRESERVE">x</div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'The "xml:space" attribute expects either "default", "preserve"',
			raw: 'PRESERVE',
		},
	]);
	expect((await mlRuleTest(rule, '<svg><text xml:space="PRESERVE">x</text></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message: 'The "xml:space" attribute expects either "default", "preserve"',
			raw: 'PRESERVE',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg><text><tref xlink:type="simple" xlink:show="replace"/></text></svg>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><text><tref xlink:type="SIMPLE" xlink:show="REPLACE"/></text></svg>')).violations,
	).toStrictEqual([
		{ severity: 'error', line: 1, col: 30, message: 'The "xlink:type" attribute expects "simple"', raw: 'SIMPLE' },
		{
			severity: 'error',
			line: 1,
			col: 50,
			message: 'The "xlink:show" attribute expects either "new", "replace", "embed", "other", "none"',
			raw: 'REPLACE',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg><clipPath externalResourcesRequired="true"></clipPath></svg>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><clipPath externalResourcesRequired="TRUE"></clipPath></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 43,
			message: 'The "externalResourcesRequired" attribute expects either "true", "false"',
			raw: 'TRUE',
		},
	]);
});

// > Using the CSS Value Definition Syntax [css-values]. This is the notation used to define the syntax for most attributes in this specification and is the default.
//
// > When any other attribute defined using the CSS Value Definition Syntax is parsed, this is done by parsing the attribute’s value according to the grammar given in attribute definition table.
// @see https://w3c.github.io/svgwg/svg2-draft/types.html#syntax
// > Keywords are identifiers and are interpreted ASCII case-insensitively (i.e., [a-z] and [A-Z] are equivalent).
// @see https://drafts.csswg.org/css-values-4/#keywords
test('[no-invalid-attr-value-343] the keywords of an SVG attribute defined with the CSS Value Definition Syntax match in any letter case', async () => {
	// Keyword types of the data: `spreadMethod` (SVG 2), `no-composite` (Filter Effects), `calcMode` (SVG Animations).
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><linearGradient spreadMethod="PAD"></linearGradient><filter><feBlend in2="SourceGraphic" no-composite="NO-COMPOSITE"/></filter><animate attributeName="x" calcMode="LINEAR" values="0;1"/></svg>',
			)
		).violations,
	).toStrictEqual([]);
	// A presentation attribute, checked by the grammar of its CSS property.
	expect((await mlRuleTest(rule, '<svg><path fill-rule="EVENODD"/></svg>')).violations).toStrictEqual([]);
});

// > externalResourcesRequired = "false | true"
// @see https://www.w3.org/TR/SVG11/struct.html#ExternalResourcesRequiredAttribute
// SVG 2 removed the attribute, and its values are still checked against the only definition left.
test.each([
	['<svg><clipPath externalResourcesRequired="maybe"></clipPath></svg>', 43],
	['<svg><filter externalResourcesRequired="maybe"></filter></svg>', 41],
	['<svg><feImage externalResourcesRequired="maybe"></feImage></svg>', 42],
] as const)(
	'[no-invalid-attr-value-344] the value of the obsolete externalResourcesRequired is still checked: %s',
	async (html, col) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "externalResourcesRequired" attribute expects either "true", "false"',
				raw: 'maybe',
			},
		]);
	},
);

// > edgeMode = "duplicate | wrap | mirror | none"
// @see https://drafts.csswg.org/filter-effects-1/#element-attrdef-feconvolvematrix-edgemode
// @see https://drafts.csswg.org/filter-effects-1/#element-attrdef-fegaussianblur-edgemode
test('[no-invalid-attr-value-345] edgeMode of feConvolveMatrix and feGaussianBlur takes mirror', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><filter><feConvolveMatrix order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" edgeMode="mirror"/><feGaussianBlur stdDeviation="2" edgeMode="mirror"/></filter></svg>',
			)
		).violations,
	).toStrictEqual([]);
});

// > begin-value-list ::= begin-value (S? ";" S? begin-value-list )?
// @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
// > Clock-value | "media" | "indefinite"
// @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
test.each([
	'<svg><animate attributeName="x" dur="5s" begin="0s; foo.click+1s" end="indefinite" values="1;2"/></svg>',
	'<svg><animate attributeName="x" dur="00:01.5" repeatDur="02:30:03" min="media" max="indefinite"/></svg>',
	'<svg><animate attributeName="x" dur="indefinite" repeatDur="indefinite" min="0s" max="10min" repeatCount="2.5"/></svg>',
	'<svg><set attributeName="x" to="1" begin="x.end-5s; wallclock(1997-07-16T19:20:30Z); accessKey(a); y.repeat(2)"/></svg>',
	'<svg><discard begin="2s"/></svg>',
	'<svg><animate attributeName="x" dur="media" max="media"/></svg>',
	// > No embedded white space is allowed in clock values, although leading and trailing white space characters will be ignored.
	// @see https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax
	'<svg><animate attributeName="x" dur=" indefinite " min=" 1s " max=" media " repeatDur=" indefinite "/></svg>',
	// An ID with a "-" is referred to with the sign escaped.
	'<svg><animate attributeName="x" begin="fade\\-in.end"/></svg>',
	// > If the host language allows dynamically created events (as supported by DOM-Level2-Events [DOM2Events]), all possible Event-symbol names cannot be specified and so unrecognized names may not be considered errors.
	// @see https://www.w3.org/TR/smil-animation/#Timing-EventValueSyntax
	// A name that is not "indefinite" or "x.begin" exactly is an event name.
	'<svg><animate attributeName="x" begin="baz; Indefinite; x.Begin" end="qux"/></svg>',
])('[no-invalid-attr-value-346] the values of the SVG animation timing attributes are valid: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	[
		'<svg><animate attributeName="x" dur="foo"/></svg>',
		38,
		'foo',
		'It includes unexpected characters. The "dur" attribute expects a clock value (https://w3c.github.io/svgwg/specs/animations/#DurAttribute). Or, the "dur" attribute expects either "media", "indefinite"',
	],
	// > Specifies the length of the simple duration in presentation time. Value must be greater than 0.
	// @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
	[
		'<svg><animate attributeName="x" dur="0s"/></svg>',
		38,
		'0s',
		'The "dur" attribute expects a clock value greater than 0 (https://w3c.github.io/svgwg/specs/animations/#DurAttribute). Or, the "dur" attribute expects either "media", "indefinite"',
	],
	// The keywords are quoted strings of the EBNF, matched exactly.
	[
		'<svg><animate attributeName="x" dur="Indefinite"/></svg>',
		38,
		'Indefinite',
		'It includes unexpected characters. The "dur" attribute expects a clock value (https://w3c.github.io/svgwg/specs/animations/#DurAttribute). Or, the "dur" attribute expects either "media", "indefinite"',
	],
	[
		'<svg><animate attributeName="x" repeatDur="bar"/></svg>',
		44,
		'bar',
		'It includes unexpected characters. The "repeatDur" attribute expects a clock value (https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax). Or, the "repeatDur" attribute expects "indefinite"',
	],
	[
		'<svg><animate attributeName="x" min="-1s"/></svg>',
		38,
		'-1s',
		'It includes unexpected characters. The "min" attribute expects a clock value (https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax). Or, the "min" attribute expects "media"',
	],
	// > Value must be greater than 0.
	// @see https://www.w3.org/TR/smil-animation/#MinMax
	[
		'<svg><animate attributeName="x" max="0s"/></svg>',
		38,
		'0s',
		'The "max" attribute expects a clock value greater than 0 (https://w3c.github.io/svgwg/specs/animations/#DurAttribute). Or, the "max" attribute expects either "media", "indefinite"',
	],
	[
		'<svg><animate attributeName="x" begin="baz baz"/></svg>',
		43,
		' baz',
		'It includes unexpected characters. The "begin" attribute expects an ID or an event name without white space (https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)',
	],
	[
		'<svg><animate attributeName="x" begin="0s;"/></svg>',
		43,
		'',
		'The "begin" attribute must not be empty. It expects a timing value (https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)',
	],
	[
		'<svg><animate attributeName="x" end="5S"/></svg>',
		39,
		'S',
		'It includes unexpected characters. The "end" attribute expects a metric (h, min, s or ms) (https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax)',
	],
	[
		'<svg><animate attributeName="x" begin="wallclock(24:00)"/></svg>',
		50,
		'24',
		'The "begin" attribute expects 00 to 23 (https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)',
	],
	[
		'<svg><animate attributeName="x" values=""/></svg>',
		41,
		'',
		'The "values" attribute must not be empty. It expects a semicolon-separated list of one or more values (https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute)',
	],
	// > Values must be greater than 0.
	// @see https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute
	[
		'<svg><animate attributeName="x" repeatCount="0"/></svg>',
		46,
		'0',
		'The "repeatCount" attribute expects a number greater than 0 (https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute). Or, the "repeatCount" attribute expects "indefinite"',
	],
	[
		'<svg><discard begin="1:60"/></svg>',
		22,
		'1:60',
		'It includes unexpected characters. The "begin" attribute expects a clock value (https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)',
	],
] as const)(
	'[no-invalid-attr-value-347] an invalid value of an SVG animation timing attribute is reported: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', message, line: 1, col, raw },
		]);
	},
);

test('[no-invalid-attr-value-348] an edgeMode that is not a keyword of Filter Effects is reported with mirror among the expected values', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><filter><feGaussianBlur edgeMode="foo"/></filter></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message: 'The "edgeMode" attribute expects either "duplicate", "wrap", "mirror", "none"',
			line: 1,
			col: 40,
			raw: 'foo',
		},
	]);
});

// SMIL Animation cuts a timing value before its first sign ("Parsing timing specifiers").
// @see https://www.w3.org/TR/smil-animation/#:~:text=Parsing%20timing%20specifiers
test('[no-invalid-attr-value-349] an ID with an unescaped "-" in begin is cut at the sign and its rest is read as an offset', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><animate attributeName="x" begin="fade-in.end"/></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message:
				'It includes unexpected characters. The "begin" attribute expects a clock value (a "+" or "-" ends an ID or an event name and starts an offset) (https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)',
			line: 1,
			col: 45,
			raw: 'in.end',
		},
	]);
});

// > If both min and max attributes are specified then the max value must be greater than or equal to the min value. If this requirement is not fulfilled then both attributes are ignored.
// @see https://www.w3.org/TR/smil-animation/#MinMax
test('[no-invalid-attr-value-350] min greater than max is reported on min', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><animate attributeName="x" dur="10s" min="5s" max="2s"/></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message: 'The value of the "min" attribute must be less than or equal to the value of the "max" attribute',
			line: 1,
			col: 48,
			raw: '5s',
		},
	]);
});

test.each([
	'<svg><animate attributeName="x" min="2s" max="5s"/></svg>',
	'<svg><animate attributeName="x" min="1min" max="60s"/></svg>',
	'<svg><animate attributeName="x" min="1.1h" max="3960s"/></svg>',
	'<svg><animate attributeName="x" min="5s" max="indefinite"/></svg>',
	'<svg><animate attributeName="x" min="media" max="2s"/></svg>',
	'<svg><animate attributeName="x" min="5s" max="media"/></svg>',
	'<svg><animate attributeName="x" min="5s"/></svg>',
	'<svg><animate attributeName="x" max="2s"/></svg>',
	'<svg><set attributeName="x" to="1" min="00:02" max="00:00:03"/></svg>',
])('[no-invalid-attr-value-351] min not greater than max, or nothing to compare: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	{
		html: '<svg><animate attributeName="x" min="5 s" max="2s"/></svg>',
		violations: [
			{
				severity: 'error',
				message:
					'It includes unexpected characters. The "min" attribute expects the CSS Syntax "<clock-value>" (https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax)',
				line: 1,
				col: 39,
				raw: ' s',
			},
			{
				severity: 'error',
				message: 'The "min" attribute expects "media"',
				line: 1,
				col: 38,
				raw: '5 s',
			},
		],
	},
	{
		html: '<svg><animate attributeName="x" min="5s" max="0s"/></svg>',
		violations: [
			{
				severity: 'error',
				message:
					'The "max" attribute expects a clock value greater than 0 (https://w3c.github.io/svgwg/specs/animations/#DurAttribute). Or, the "max" attribute expects either "media", "indefinite"',
				line: 1,
				col: 47,
				raw: '0s',
			},
		],
	},
	{
		html: '<svg><animate attributeName="x" min="5s" max="2 s"/></svg>',
		violations: [
			{
				severity: 'error',
				message:
					'It includes unexpected characters. The "max" attribute expects the CSS Syntax "<positive-clock-value>" (https://w3c.github.io/svgwg/specs/animations/#DurAttribute)',
				line: 1,
				col: 48,
				raw: ' s',
			},
			{
				severity: 'error',
				message: 'The "max" attribute expects either "media", "indefinite"',
				line: 1,
				col: 47,
				raw: '2 s',
			},
		],
	},
])(
	'[no-invalid-attr-value-352] an invalid min or max is reported for its value alone: $html',
	async ({ html, violations }) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual(violations);
	},
);

test.each([
	'<svg><animate attributeName="x" min="5s" max={x} /></svg>',
	'<svg><animate attributeName="x" min="5s" max={undefined} /></svg>',
	'<svg><animate attributeName="x" min={x} max="2s" /></svg>',
	'<svg><animate attributeName="x" min="5s" max="2s" {...props} /></svg>',
	'<svg><animate attributeName="x" min="5s" {...props} max="2s" /></svg>',
])(
	'[no-invalid-attr-value-353] a max that is code, or that a spread attribute may set, is not compared: %s',
	async html => {
		expect(
			(
				await mlRuleTest(rule, html, {
					parser: {
						'.*': '@markuplint/jsx-parser',
					},
				})
			).violations,
		).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-354] a value written as an expression and a spread attribute before both are compared', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><animate attributeName="x" min={"5s"} max="2s" /><animate attributeName="x" {...props} min="5s" max="2s" /></svg>',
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
			message: 'The value of the "min" attribute must be less than or equal to the value of the "max" attribute',
			line: 1,
			col: 38,
			raw: '"5s"',
		},
		{
			severity: 'error',
			message: 'The value of the "min" attribute must be less than or equal to the value of the "max" attribute',
			line: 1,
			col: 98,
			raw: '5s',
		},
	]);
});

test('[no-invalid-attr-value-355] a description of what a link type is expected to be is not quoted', async () => {
	expect((await mlRuleTest(rule, '<a href="/" rel="next next">x</a>')).violations).toStrictEqual([
		{
			severity: 'error',
			message:
				'The content of the list is duplicated. It expects Link types allowed in `a` and `area` elements (https://html.spec.whatwg.org/multipage/links.html#linkTypes)',
			line: 1,
			col: 23,
			raw: 'next',
		},
	]);
});

test.each([
	'<template><svg><animate attributeName="x" min="5s" max="2s" v-bind="obj" /></svg></template>',
	'<template><svg><animate attributeName="x" min="5s" :max="m" /></svg></template>',
])('[no-invalid-attr-value-356] Vue: a max that a binding or an object may set is not compared: %s', async html => {
	expect(
		(
			await mlRuleTest(rule, html, {
				parser: { '.*': '@markuplint/vue-parser' },
				specs: { '.*': '@markuplint/vue-spec' },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-357] min and max are compared as the DOM has them: a name in any case, the first of two of one name', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><animate attributeName="x" MIN="5s" MAX="2s"/></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			message: 'The value of the "MIN" attribute must be less than or equal to the value of the "max" attribute',
			line: 1,
			col: 38,
			raw: '5s',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg><animate attributeName="x" min="5s" max="10s" max="2s"/></svg>')).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-358] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<img src="a.png" alt="" width="100px" height="1" />', config)).violations.length,
	).toBe(1);
	expect(
		(await mlRuleTest(rule, '<Img src="a.png" alt="" width="100px" height="1" as="img" />', config)).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-359] a value is validated even when whether the attribute applies is known only when it is rendered', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	const message =
		'The "k1" attribute expects the CSS Syntax "<number>" (https://csstree.github.io/docs/syntax/#Type:number)';
	expect(
		(await mlRuleTest(rule, '<svg><feComposite operator="arithmetic" k1="abc" /></svg>', config)).violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 45, message, raw: 'abc' }]);
	expect(
		(await mlRuleTest(rule, '<svg><feComposite operator={op} k1="abc" /></svg>', config)).violations,
	).toStrictEqual([{ severity: 'error', line: 1, col: 37, message, raw: 'abc' }]);
});

const patternSpecs = { '.*': fileURLToPath(new URL('../name-pattern-fixture.mjs', import.meta.url)) };

test('[no-invalid-attr-value-360] the type of a family of names checks the value of each member, and the longest prefix decides', async () => {
	const { violations } = await mlRuleTest(rule, '<div bar-x="a" bar-baz-y="a"></div>', { specs: patternSpecs });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			raw: 'a',
			message: 'It includes unexpected characters. The "bar-x" attribute expects integer',
		},
	]);
});

test('[no-invalid-attr-value-361] the values of DOM Localization, a proposal', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<link rel="messages" hreftemplate="/l/{:lang_lang}_{:lang_region}.msg" langavailable="ar ar-ae fr it" langfallback="und"><script type="messages"></script>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="messages" href="m.msg" langavailable="ar AR" langfallback="12">'))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 53,
			message:
				'The "langavailable" attribute expects space-separated list. The content of the list is duplicated',
			raw: 'AR',
		},
		{
			severity: 'error',
			line: 1,
			col: 71,
			message:
				'It includes unexpected characters. The "langfallback" attribute expects the BCP47 format (https://www.rfc-editor.org/info/bcp47)',
			raw: '12',
		},
	]);
});

test('[no-invalid-attr-value-362] the edge values of the link attributes of DOM Localization', async () => {
	expect(
		(await mlRuleTest(rule, '<link rel="messages" href="m.msg" langfallback="" langavailable="ar ar">')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 69,
			message:
				'The "langavailable" attribute expects space-separated list. The content of the list is duplicated',
			raw: 'ar',
		},
	]);
	expect((await mlRuleTest(rule, '<link rel="messages" hreftemplate="" langavailable="">')).violations).toStrictEqual(
		[{ severity: 'error', line: 1, col: 36, message: 'The "hreftemplate" attribute must not be empty', raw: '' }],
	);
	expect((await mlRuleTest(rule, '<form rel="messages"></form>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message:
				'The content of the list expects either "external", "help", "license", "next", "nofollow", "noopener", "noreferrer", "opener", "prev", "search" (https://html.spec.whatwg.org/multipage/links.html#linkTypes)',
			raw: 'messages',
		},
	]);
});

test('[no-invalid-attr-value-363] the commands of Declarative Overscroll Actions are valid', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<button commandfor="m" command="toggle-overscroll">x</button><button commandfor="m" command="show-overscroll">x</button><button commandfor="m" command="hide-overscroll">x</button>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-invalid-attr-value-364] an overscroll command is matched ASCII case-insensitively, and not with ASCII whitespace around it', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<button commandfor="m" command="TOGGLE-OVERSCROLL">x</button><button commandfor="m" command=" show-overscroll ">x</button>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 94,
			message:
				'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal", "toggle-overscroll", "show-overscroll", "hide-overscroll". Or, the "command" attribute expects the custom command format. Did you mean "-- show-overscroll "? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
			raw: ' show-overscroll ',
		},
	]);
});

test('[no-invalid-attr-value-365] overscrollcontainer and overscrollarea take any value', async () => {
	expect(
		(await mlRuleTest(rule, '<div overscrollcontainer="overlay"><nav overscrollarea="x"></nav></div>')).violations,
	).toStrictEqual([]);
});

test.each(['drawable', 'fallback', 'DRAWABLE'])(
	'[no-invalid-attr-value-366] %s is a valid value of canvas[content] of HTML-in-Canvas',
	async value => {
		expect((await mlRuleTest(rule, `<canvas content="${value}"></canvas>`)).violations).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-367] another value of canvas[content] is invalid', async () => {
	expect((await mlRuleTest(rule, '<canvas content="x"></canvas>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: 'The "content" attribute expects either "fallback", "drawable"',
			raw: 'x',
		},
	]);
});

test('[no-invalid-attr-value-368] an empty canvas[content] is invalid', async () => {
	expect((await mlRuleTest(rule, '<canvas content=""></canvas>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: 'The "content" attribute expects either "fallback", "drawable"',
			raw: '',
		},
	]);
});

test('[no-invalid-attr-value-369] drawable is a boolean attribute', async () => {
	expect((await mlRuleTest(rule, '<div drawable="x"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "drawable" attribute expects either "", "drawable"',
			raw: 'x',
		},
	]);
});

test.each(['', 'defaultindeterminate', 'DEFAULTINDETERMINATE'])(
	'[no-invalid-attr-value-370] "%s" is a valid value of defaultindeterminate',
	async value => {
		expect(
			(await mlRuleTest(rule, `<input type="checkbox" defaultindeterminate="${value}">`)).violations,
		).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-371] defaultindeterminate is a boolean attribute', async () => {
	expect((await mlRuleTest(rule, '<input type="checkbox" defaultindeterminate="x">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 46,
			message: 'The "defaultindeterminate" attribute expects either "", "defaultindeterminate"',
			raw: 'x',
		},
	]);
});

test.each([
	'<template for="a" src="  /a.fragment  "></template>',
	'<template for="a" src="/a" crossorigin="use-credentials"></template>',
	'<template for="a" src="/a" CROSSORIGIN="USE-CREDENTIALS" FETCHPRIORITY="HIGH" SANITIZER="UNSAFE"></template>',
	'<template for="a" src="/a" integrity="sha256-abc"></template>',
])('[no-invalid-attr-value-372] template include values are valid: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	[
		'<template for="a" src=""></template>',
		'',
		'The "src" attribute must not be empty (https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)',
		24,
	],
	['<template for="a" src="/a" sanitizer="x"></template>', 'x', 'The "sanitizer" attribute expects "unsafe"', 39],
	['<template for="a" src="/a" sanitizer></template>', '', 'The "sanitizer" attribute expects "unsafe"', 37],
	[
		'<template for="a" src="/a" fetchpriority="x"></template>',
		'x',
		'The "fetchpriority" attribute expects either "high", "low", "auto"',
		43,
	],
])('[no-invalid-attr-value-373] template include value is invalid: %s', async (html, raw, message, col) => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col, message, raw },
	]);
});

test('[no-invalid-attr-value-374] referrerpolicy and integrity of a template include are checked as of the other elements', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template for="a" src="/a" referrerpolicy="x" integrity=""></template>',
	);
	expect(violations.map(v => [v.col, v.raw])).toStrictEqual([
		[44, 'x'],
		[58, ''],
	]);
});

test('[no-invalid-attr-value-375] an invalid shadowrootmode is reported, and src beside it is still known', async () => {
	expect(
		(await mlRuleTest(rule, '<template shadowrootmode="x" for="a" src="/a"></template>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "shadowrootmode" attribute expects either "open", "closed"',
			raw: 'x',
		},
	]);
});

test.each(['', 'popup', 'bogus', 'SPLIT,SplitPosition=RIGHT,splitsize=40', 'split,split'])(
	'[no-invalid-attr-value-376] the value of windowfeatures, which has no type until its list grammar is settled, is not checked: "%s"',
	async value => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<a href="/a" windowfeatures="${value}">a</a><area href="/a" windowfeatures="${value}" alt="x"><form windowfeatures="${value}"></form>`,
				)
			).violations,
		).toStrictEqual([]);
	},
);

test.each(['higher', 'normal', 'lower', 'Higher', 'LOWER'])(
	'[no-invalid-attr-value-377] priority of the button proposal accepts %s',
	async value => {
		expect((await mlRuleTest(rule, `<button priority="${value}">b</button>`)).violations).toStrictEqual([]);
	},
);

const PRIORITY_MESSAGE = 'The "priority" attribute expects either "higher", "normal", "lower"';
const HINT_MESSAGE = 'The "hint" attribute expects "destructive"';

test.each([
	['<button priority="primary">b</button>', 19, 'primary', PRIORITY_MESSAGE],
	['<button priority="">b</button>', 19, '', PRIORITY_MESSAGE],
	['<button priority=" higher ">b</button>', 19, ' higher ', PRIORITY_MESSAGE],
	['<button hint="other">b</button>', 15, 'other', HINT_MESSAGE],
	['<button hint="">b</button>', 15, '', HINT_MESSAGE],
	['<button priority>b</button>', 17, '', PRIORITY_MESSAGE],
	['<button hint="destructive priority">b</button>', 15, 'destructive priority', HINT_MESSAGE],
])(
	'[no-invalid-attr-value-378] the value of priority and hint of the button proposal is invalid: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<button hint="destructive">b</button>',
	'<button hint="DESTRUCTIVE">b</button>',
	'<button disabled hint="destructive" priority="lower" type="button">b</button>',
	'<button hint="destructive" priority="higher" type="reset">b</button>',
])(
	'[no-invalid-attr-value-379] hint of the button proposal accepts destructive, alone or with priority: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-380] the hint keyword of popover is untouched by hint of the button proposal', async () => {
	expect((await mlRuleTest(rule, '<div popover="hint"></div>')).violations).toStrictEqual([]);
});

test.each([
	'<time format="date">t</time>',
	'<time format="time">t</time>',
	'<time format="datetime">t</time>',
	'<time format="date time">t</time>',
	'<time format="DATE">t</time>',
	'<time datefields="weekday">t</time>',
	'<time datefields="day-weekday">t</time>',
	'<time datefields="month-day">t</time>',
	'<time datefields="month-day-weekday">t</time>',
	'<time datefields="year-month">t</time>',
	'<time datefields="year-month-day">t</time>',
	'<time datefields="year-month-day-weekday">t</time>',
	'<time datelength="long">t</time>',
	'<time datelength="medium">t</time>',
	'<time datelength="short">t</time>',
	'<time timeprecision="hour">t</time>',
	'<time timeprecision="minute">t</time>',
	'<time timeprecision="second">t</time>',
	'<time timezonestyle="long">t</time>',
	'<time timezonestyle="short">t</time>',
	'<time timezonestyle="">t</time>',
	'<time hour12>t</time>',
	'<time hour12="">t</time>',
	'<time hour12="true">t</time>',
	'<time hour12="false">t</time>',
	'<time calendar="japanese" timezone="Europe/Amsterdam">t</time>',
	'<time calendar="" timezone="">t</time>',
	'<time calendar="input" timezone="input">t</time>',
	'<time hour12="maybe">t</time>',
])('[no-invalid-attr-value-381] the value of a formatting attribute of the time proposal is valid: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

const FORMAT_MESSAGE = 'The "format" attribute expects either "date", "time", "datetime", "date time"';
const FIELDS_MESSAGE =
	'The "datefields" attribute expects either "weekday", "day-weekday", "month-day", "month-day-weekday", "year-month", "year-month-day", "year-month-day-weekday"';
const LENGTH_MESSAGE = 'The "datelength" attribute expects either "long", "medium", "short"';
const PRECISION_MESSAGE = 'The "timeprecision" attribute expects either "hour", "minute", "second"';
const STYLE_MESSAGE = 'The "timezonestyle" attribute expects either "long", "short", ""';

test.each([
	['<time format="">t</time>', 15, '', FORMAT_MESSAGE],
	['<time format>t</time>', 13, '', FORMAT_MESSAGE],
	['<time format="x">t</time>', 15, 'x', FORMAT_MESSAGE],
	['<time datefields="">t</time>', 19, '', FIELDS_MESSAGE],
	['<time datefields="year">t</time>', 19, 'year', FIELDS_MESSAGE],
	['<time datelength="">t</time>', 19, '', LENGTH_MESSAGE],
	['<time datelength="narrow">t</time>', 19, 'narrow', LENGTH_MESSAGE],
	['<time timeprecision="">t</time>', 22, '', PRECISION_MESSAGE],
	['<time timeprecision="millisecond">t</time>', 22, 'millisecond', PRECISION_MESSAGE],
	['<time timezonestyle=" long ">t</time>', 22, ' long ', STYLE_MESSAGE],
	['<time timezonestyle="x">t</time>', 22, 'x', STYLE_MESSAGE],
])(
	'[no-invalid-attr-value-382] the value of a formatting attribute of the time proposal is invalid: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<time datetime="2026-06-23T20:37:07.255570068+02:00[Europe/Amsterdam]" format="datetime" timezone="input">fallback</time>',
	'<time datetime="2026-06-23[u-ca=japanese]" format="date">t</time>',
	'<time datetime="2026-06-23T20:37:07.255570068Z" format="datetime">t</time>',
	'<time datetime="2026-06-23">t</time>',
	'<time datetime="2026-06-23T20:37:07.255Z">t</time>',
	'<time datetime="garbage" format="date">t</time>',
	'<time datetime="" format="date">t</time>',
])(
	'[no-invalid-attr-value-383] datetime is read as the HTML grammar without format, and as anything with it: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

const FRACTION_MESSAGE =
	'The fractional part part of the "datetime" attribute expects one to three digits (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)';
const EXTRA_TOKEN_MESSAGE =
	'Found extra token "[u-ca=japanese]". The "datetime" attribute expects the date time format (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)';
const ZONE_MESSAGE =
	'The time-zone part includes unexpected characters. It expects either "+", "-" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)';
const EMPTY_MESSAGE =
	'The "datetime" attribute must not be empty. It expects time (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)';

test.each([
	[
		'<time datetime="2026-06-23T20:37:07.255570068+02:00[Europe/Amsterdam]">t</time>',
		37,
		'255570068',
		FRACTION_MESSAGE,
	],
	['<time datetime="2026-06-23[u-ca=japanese]">t</time>', 27, '[u-ca=japanese]', EXTRA_TOKEN_MESSAGE],
	['<time datetime="garbage">t</time>', 17, 'g', ZONE_MESSAGE],
	['<time datetime="">t</time>', 17, '', EMPTY_MESSAGE],
])(
	'[no-invalid-attr-value-384] datetime without format is invalid by the HTML grammar: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<time {...props} dateTime="garbage" />',
	'<time dateTime="garbage" {...props} />',
	'<time format={format} dateTime="garbage" />',
])(
	'[no-invalid-attr-value-385] datetime is not checked where the format of the time proposal may be set: %s',
	async code => {
		expect((await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } })).violations).toStrictEqual(
			[],
		);
	},
);

test.each([
	['<time datetime="garbage" format="">t</time>', 34, ''],
	['<time datetime="garbage" format="x">t</time>', 34, 'x'],
])(
	'[no-invalid-attr-value-386] only an invalid format is reported, not the datetime that it would read: %s',
	async (html, col, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: FORMAT_MESSAGE, raw },
		]);
	},
);

test.each([
	'<link import="foo" rel="stylesheet">',
	'<link import="./foo.css" rel="stylesheet">',
	'<link import="https://example.com/foo.css" rel="stylesheet">',
	'<link import="#foo" rel="stylesheet">',
	'<link import rel="stylesheet">',
])(
	'[no-invalid-attr-value-387] a module specifier of the module stylesheet link proposal is not checked: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	'<link import="foo bar" rel="stylesheet">',
	'<link import="  foo " rel="stylesheet">',
	'<link import="" rel="stylesheet">',
])(
	'[no-invalid-attr-value-388] the value of import is no URL and may be empty while the proposal is open: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-389] referrerpolicy that an import allows is still checked', async () => {
	expect(
		(await mlRuleTest(rule, '<link import="foo" referrerpolicy="bogus" rel="stylesheet">')).violations.map(v => [
			v.col,
			v.raw,
		]),
	).toStrictEqual([[36, 'bogus']]);
});

test.each([
	'<template shadowrootreferencetarget="real-input"></template>',
	'<template shadowrootreferencetarget="a:b"></template>',
	'<template shadowrootreferencetarget="1"></template>',
	'<template shadowrootreferencetarget="a\u00A0b"></template>',
])('[no-invalid-attr-value-390] the reference target of a declarative shadow root is an ID: valid %j', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	[
		'<template shadowrootreferencetarget=""></template>',
		38,
		'',
		'The "shadowrootreferencetarget" attribute must not be empty. It expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
	],
	[
		'<template shadowrootreferencetarget></template>',
		36,
		'',
		'The "shadowrootreferencetarget" attribute must not be empty. It expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
	],
	[
		'<template shadowrootreferencetarget="a b"></template>',
		39,
		' ',
		'Found unexpected whitespace. The "shadowrootreferencetarget" attribute expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
	],
	[
		'<template shadowrootreferencetarget="a\tb"></template>',
		39,
		'\t',
		'Found unexpected whitespace. The "shadowrootreferencetarget" attribute expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
	],
])(
	'[no-invalid-attr-value-391] the reference target of a declarative shadow root is an ID: invalid %j',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message,
				raw,
			},
		]);
	},
);

test.each([
	'red',
	'RED',
	'#f00',
	'rgb(255 0 0 / 50%)',
	'transparent',
	'currentcolor',
	'light-dark(red, blue)',
	' red ',
])('[no-invalid-attr-value-392] surfacecolor of the model element is a CSS <color>: valid %j', async value => {
	expect((await mlRuleTest(rule, `<model surfacecolor="${value}"></model>`)).violations).toStrictEqual([]);
});

test.each([
	[
		'<model surfacecolor=""></model>',
		22,
		'',
		'The "surfacecolor" attribute expects the CSS Syntax "<color>" (https://csstree.github.io/docs/syntax/#Type:color)',
	],
	[
		'<model surfacecolor></model>',
		20,
		'',
		'The "surfacecolor" attribute expects the CSS Syntax "<color>" (https://csstree.github.io/docs/syntax/#Type:color)',
	],
	[
		'<model surfacecolor="bogus"></model>',
		22,
		'bogus',
		'The "surfacecolor" attribute expects the CSS Syntax "<color>" (https://csstree.github.io/docs/syntax/#Type:color)',
	],
	[
		'<model surfacecolor="red blue"></model>',
		26,
		'blue',
		'The value part of the "surfacecolor" attribute expects the CSS Syntax "<color>" (https://csstree.github.io/docs/syntax/#Type:color)',
	],
])(
	'[no-invalid-attr-value-393] surfacecolor of the model element is a CSS <color>: invalid %j',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test('[no-invalid-attr-value-394] disabled of the toolbar element is a boolean attribute', async () => {
	expect((await mlRuleTest(rule, '<toolbar disabled></toolbar>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<toolbar disabled="disabled"></toolbar>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<toolbar disabled="x"></toolbar>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message: 'The "disabled" attribute expects either "", "disabled"',
			raw: 'x',
		},
	]);
});

test.each([
	'<div><menubar><menuitem command="--custom" commandfor="d">a</menuitem><menuitem command="TOGGLE-POPOVER">a</menuitem></menubar></div>',
	'<div><menubar><menuitem command="show-modal" commandfor="d">a</menuitem></menubar></div>',
])(
	'[no-invalid-attr-value-395] the command of a menuitem takes the keywords of button and a custom command: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	[
		'<div><menubar><menuitem command="bogus">b</menuitem></menubar></div>',
		34,
		'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal". Or, the "command" attribute expects the custom command format. Did you mean "--bogus"? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
		'bogus',
	],
	[
		'<div><menubar><menuitem command="">c</menuitem></menubar></div>',
		34,
		'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal". Or, the "command" attribute expects the custom command format. Did you mean "--"? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
		'',
	],
	[
		'<div><menubar><menuitem command="toggle-overscroll">f</menuitem></menubar></div>',
		34,
		'The "command" attribute expects either "toggle-popover", "show-popover", "hide-popover", "close", "request-close", "show-modal". Or, the "command" attribute expects the custom command format. Did you mean "--toggle-overscroll"? (https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)',
		'toggle-overscroll',
	],
	[
		'<div><menubar><menuitem commandfor="">d</menuitem></menubar></div>',
		37,
		'The "commandfor" attribute must not be empty. It expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
		'',
	],
	[
		'<div><menubar><menuitem commandfor="a b">e</menuitem></menubar></div>',
		38,
		'Found unexpected whitespace. The "commandfor" attribute expects the ID format (https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)',
		' ',
	],
])(
	'[no-invalid-attr-value-396] the command and commandfor of a menuitem are checked as those of button: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<math><mtable columnalign=""><mtr><mtd></mtd></mtr></mtable></math>',
	'<math><mtable rowlines=" "><mtr><mtd></mtd></mtr></mtable></math>',
	'<math><mtable><mtr columnalign=""><mtd></mtd></mtr></mtable></math>',
])(
	'[no-invalid-attr-value-397] a list of MathML 3 that must have a keyword does not accept an empty value: %s',
	async html => {
		const { violations } = await mlRuleTest(rule, html);
		expect(violations).toHaveLength(1);
		expect(violations[0]?.severity).toBe('error');
	},
);

test.each([
	'<math><mtable columnalign="left center" rowlines="none solid"><mtr columnalign="right"><mtd></mtd></mtr></mtable></math>',
])('[no-invalid-attr-value-398] a list of MathML 3 takes its keywords: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	[
		'10:00:00.123x',
		'Found extra token "x". The "datetime" attribute expects the date time format (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		29,
		'x',
	],
	[
		'10:00:00.123 junk',
		'Found extra token " junk". The "datetime" attribute expects the date time format (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		29,
		' junk',
	],
	[
		'10:00:00.123Z',
		'Found extra token "Z". The "datetime" attribute expects the date time format (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		29,
		'Z',
	],
	[
		'1wxy2d 3h 4m 5.5s',
		'Missing the time-zone part. The time-zone part of the "datetime" attribute needs either "Z", "+", "-" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		17,
		'1wxy2d 3h 4m 5.5s',
	],
	[
		'xx1w 2d 3h 4m 5.5s',
		'The time-zone part includes unexpected characters. It expects either "+", "-" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		17,
		'x',
	],
	[
		'10:00:00x',
		'The second part includes unexpected characters (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		23,
		'00x',
	],
	[
		'2024-01-05T10:00:00.123x',
		'Found extra token "x". The "datetime" attribute expects the date time format (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		40,
		'x',
	],
	[
		'1wxy2d',
		'Missing the time-zone part. The time-zone part of the "datetime" attribute needs either "Z", "+", "-" (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
		17,
		'1wxy2d',
	],
])(
	'[no-invalid-attr-value-399] what is beside a time or a duration is reported: %s',
	async (value, message, col, raw) => {
		const { violations } = await mlRuleTest(rule, `<time datetime="${value}"></time>`);
		expect(violations).toStrictEqual([{ severity: 'error', line: 1, col, message, raw }]);
	},
);

test.each(['10:00:00.123', '2024-01-05T10:00:00.123Z', '1w 2d 3h 4m 5.5s', '4H 18M 3S', 'P1D', '--01-05'])(
	'[no-invalid-attr-value-400] a time, a date and a duration that are valid: %s',
	async value => {
		expect((await mlRuleTest(rule, `<time datetime="${value}"></time>`)).violations).toStrictEqual([]);
	},
);

test('[no-invalid-attr-value-401] an offset of zero is not negative', async () => {
	const { violations } = await mlRuleTest(rule, '<time datetime="2024-01-05T10:00-00:00"></time>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message:
				'The minute part includes unexpected characters (https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)',
			raw: '00-00',
		},
	]);
	const { violations: valid } = await mlRuleTest(rule, '<time datetime="2024-01-05T10:00+00:00"></time>');
	expect(valid).toStrictEqual([]);
});

test('[no-invalid-attr-value-404] `usemap` of an `img` at the top of a file is a hash name reference', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" usemap="#" alt="">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message:
				'It includes unexpected characters. The "usemap" attribute expects the hash name format (https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-hash-name-reference)',
			raw: '#',
		},
	]);
	expect((await mlRuleTest(rule, '<img src="x.png" usemap="#a" alt="">')).violations).toStrictEqual([]);
});

test('[no-invalid-attr-value-405] the value of an attribute is checked where the markup does not tell what the element is in', async () => {
	expect((await mlRuleTest(rule, '<li value="a">b</li>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'It includes unexpected characters. The "value" attribute expects integer',
			raw: 'a',
		},
	]);
});

test('[no-invalid-attr-value-406] the number of items of a list that a configuration declares', async () => {
	const list = (min: number, max: number) => {
		const value = { token: 'Number', separator: 'space', number: { min, max } } as const;
		return { rule: { options: { allowAttrs: [{ name: 'x-a', value }] } } };
	};
	const twoToThree = list(2, 3);
	expect((await mlRuleTest(rule, '<div x-a="1 2"></div>', twoToThree)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div x-a="1 2 3"></div>', twoToThree)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div x-a="1 2 3 4 5"></div>', twoToThree)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message:
				'The "x-a" attribute expects space-separated list. The content of the list expects two to three items',
			raw: '4',
		},
	]);
	expect((await mlRuleTest(rule, '<div x-a="1"></div>', twoToThree, false, 'ja')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message:
				'属性「x-a」は空白区切りのリストである必要があります。リストの内容は2から3個の項目である必要があります',
			raw: '1',
		},
	]);
	expect((await mlRuleTest(rule, '<div x-a="1"></div>', list(2, 2), false, 'ja')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: '属性「x-a」は空白区切りのリストである必要があります。リストの内容は2個の項目である必要があります',
			raw: '1',
		},
	]);
	expect((await mlRuleTest(rule, '<div x-a=""></div>', twoToThree)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'The "x-a" attribute expects space-separated list. The content of the list must not be empty',
			raw: '',
		},
	]);
});

test.each(['<a href="/" rel="">x</a>', '<link rel="" href="/a.css">', '<form rel=""></form>'])(
	'[no-invalid-attr-value-407] rel takes a set of tokens, which may be empty: %s',
	async code => {
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
	},
);

describe('the values that htmx takes', () => {
	const htmx = { specs: { '.*': '@markuplint/htmx-spec' } };

	test.each([
		'<div hx-boost="true"></div>',
		'<div data-hx-boost="true"></div>',
		'<div hx-boost="false"></div>',
		'<div hx-boost="unset"></div>',
		'<input hx-validate="true">',
		'<input data-hx-validate="true">',
		'<div id="a" hx-preserve></div>',
		'<div id="a" hx-preserve="true"></div>',
		'<div id="a" data-hx-preserve="true"></div>',
		'<div hx-disable></div>',
		'<div hx-disable="true"></div>',
		'<div data-hx-disable="true"></div>',
		'<div hx-history-elt></div>',
		'<div data-hx-history-elt="true"></div>',
		'<div data-hx-get="/a" data-hx-foo="b"></div>',
	])('[no-invalid-attr-value-408] are valid: %s', async code => {
		expect((await mlRuleTest(rule, code, htmx)).violations).toStrictEqual([]);
	});

	// htmx compares the value with `'true'`, so any other value does nothing
	test.each([
		['<div hx-boost></div>', 14, 'The "hx-boost" attribute expects either "true", "false", "unset"'],
		['<div hx-boost="TRUE"></div>', 16, 'The "hx-boost" attribute expects either "true", "false", "unset"'],
		[
			'<div data-hx-boost="yes"></div>',
			21,
			'The "data-hx-boost" attribute expects either "true", "false", "unset"',
		],
		['<input hx-validate>', 19, 'The "hx-validate" attribute expects either "true", "false"'],
		[
			'<div id="a" hx-preserve="false"></div>',
			26,
			'The "hx-preserve" attribute expects either "", "hx-preserve". Or, the "hx-preserve" attribute expects "true"',
		],
	])('[no-invalid-attr-value-409] any other value is reported: %s', async (code, col, message) => {
		const { violations } = await mlRuleTest(rule, code, htmx);
		expect(violations.map(v => ({ line: v.line, col: v.col, message: v.message }))).toStrictEqual([
			{ line: 1, col, message },
		]);
	});

	test('[no-invalid-attr-value-410] an attribute that is only looked for is valid without a value in JSX', async () => {
		const jsx = { ...htmx, parser: { '.*': '@markuplint/jsx-parser' } };
		const code = '<div id="a" data-hx-history-elt data-hx-preserve data-hx-disable />';
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});
});

test('[no-invalid-attr-value-411] Svelte: a value that has an expression in it is not judged', async () => {
	const options = { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } };
	for (const code of [
		'<a href="/blog/{slug}">a</a>',
		'<a href="//{host}/a">a</a>',
		'<a href={base}/{slug}>a</a>',
		'<img src="/{n}.png" alt="" width="{w}0" height={h}0>',
		'<button type="{b ? "submit" : "button"}">a</button>',
		'<p lang="en-{b}">a</p>',
		'<p lang="\'{b}\'">a</p>',
		'<p lang="`{b}`">a</p>',
	]) {
		expect((await mlRuleTest(rule, code, options)).violations, code).toStrictEqual([]);
	}
	expect((await mlRuleTest(rule, '<img src="a.png" alt="" width="a">', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'It includes unexpected characters. The "width" attribute expects non-negative integer',
			raw: 'a',
		},
	]);
});

// The value of `encoding` may be a media type or a string that describes itself
// (https://w3c.github.io/mathml/#mixing_annotation_attributes)
test.each([
	'<math><semantics><mi>x</mi><annotation encoding="MathML"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation encoding="MathML-Presentation"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation encoding="MathML-Content"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation encoding="TeX"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation encoding="application/x-tex"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation encoding="text/html"></annotation></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="MathML"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="MathML-Presentation"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="MathML-Content"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="TeX"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="application/x-tex"></annotation-xml></semantics></math>',
	'<math><semantics><mi>x</mi><annotation-xml encoding="text/html"></annotation-xml></semantics></math>',
])('[no-invalid-attr-value-412] an encoding of an annotation: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test.each([
	['<math><semantics><mi>x</mi><annotation encoding=""></semantics></math>', 50],
	['<math><semantics><mi>x</mi><annotation-xml encoding=""></semantics></math>', 54],
])('[no-invalid-attr-value-413] an empty encoding: %s', async (code, col) => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col, message: 'The "encoding" attribute must not be empty', raw: '' },
	]);
});
