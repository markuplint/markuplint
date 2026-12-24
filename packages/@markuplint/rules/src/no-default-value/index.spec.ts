import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[no-default-value-001] canvas', async () => {
	const { violations } = await mlRuleTest(rule, '<canvas width="300" height="150"></canvas>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '300',
			message: 'It is the default value',
		},
		{
			severity: 'warning',
			line: 1,
			col: 29,
			raw: '150',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-002] svg|image', async () => {
	const { violations } = await mlRuleTest(
		rule,
		`<svg>
  <image preserveAspectRatio="xMidYMid meet" />
  <image preserveAspectRatio="xMidYMid   meet" />
  <image preserveAspectRatio=" xMidYMid meet " />
  <image preserveAspectRatio="XMIDYMID MEET" />
  <image preserveAspectRatio="xMidYMid" />
  <image preserveAspectRatio="meet" />
</svg>`,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 2,
			col: 31,
			raw: 'xMidYMid meet',
			message: 'It is the default value',
		},
		{
			severity: 'warning',
			line: 3,
			col: 31,
			raw: 'xMidYMid   meet',
			message: 'It is the default value',
		},
		{
			severity: 'warning',
			line: 4,
			col: 31,
			raw: ' xMidYMid meet ',
			message: 'It is the default value',
		},
		{
			severity: 'warning',
			line: 5,
			col: 31,
			raw: 'XMIDYMID MEET',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-003] Updated the hidden attribute type to Enum form Boolean', async () => {
	expect((await mlRuleTest(rule, '<div hidden></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden=""></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="hidden"></div>')).violations.length).toBe(0);
	expect((await mlRuleTest(rule, '<div hidden="until-found"></div>')).violations.length).toBe(0);
});

test('[no-default-value-004] The `as` attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<x-canvas as="canvas" width="300" height="150"></x-canvas>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 30,
			raw: '300',
			message: 'It is the default value',
		},
		{
			severity: 'warning',
			line: 1,
			col: 43,
			raw: '150',
			message: 'It is the default value',
		},
	]);
});

describe('fix', () => {
	test('[no-default-value-005] remove default value attribute', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<canvas width="300" height="150"></canvas>', undefined, true);
		expect(fixedCode).toBe('<canvas></canvas>');
	});
});

describe('fix with parsers', () => {
	test('[no-default-value-006] fix: Pug remove default value', async () => {
		const { fixedCode } = await mlRuleTest(
			rule,
			'input(type="text")',
			{ parser: { '.*': '@markuplint/pug-parser' } },
			true,
		);
		// Empty parentheses remain after removing the only attribute in Pug
		expect(fixedCode).toBe('input()');
	});
});

test('[no-default-value-007] an upper-case name is the attribute in HTML', async () => {
	const { violations } = await mlRuleTest(rule, '<canvas WIDTH="300"></canvas>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '300',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-008] an HTML element in JSX folds the name', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const upper = await mlRuleTest(rule, '<canvas WIDTH="300" />', options);
	expect(upper.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '300',
			message: 'It is the default value',
		},
	]);
	const lower = await mlRuleTest(rule, '<canvas width="300" />', options);
	expect(lower.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 16,
			raw: '300',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-009] an SVG attribute that the HTML parser reads gets its case back', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><image PRESERVEASPECTRATIO="xMidYMid meet" /></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 34,
			raw: 'xMidYMid meet',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-010] an SVG element in JSX keeps the name as written', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<svg><image PRESERVEASPECTRATIO="xMidYMid meet" /><image preserveAspectRatio="xMidYMid meet" /></svg>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 79,
			raw: 'xMidYMid meet',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-011] a literal that is the default value is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={"text"} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 14, message: 'It is the default value', raw: '"text"' },
	]);
});

test('[no-default-value-012] code that is not a literal is not the default value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={cond} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-013] an attribute that the framework does not output is not the default value', async () => {
	const { violations } = await mlRuleTest(rule, '<input type={null} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-014] ASCII white space between the tokens of the default value is not told from a space', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><image preserveAspectRatio="xMidYMid\t meet" /></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 34,
			raw: 'xMidYMid\t meet',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-015] U+00A0 between the tokens of the default value is not a separator', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><image preserveAspectRatio="xMidYMid\u00A0meet" /></svg>');
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-016] x and y of svg|text have no initial value, so 0 is not the default value', async () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/text.html#TextElementXAttribute
	const { violations } = await mlRuleTest(rule, '<svg><text x="0" y="0">a</text></svg>');
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-017] type of svg|script and type and media of svg|style have no initial value', async () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/interact.html#ScriptElementTypeAttribute
	// @see https://w3c.github.io/svgwg/svg2-draft/styling.html#StyleElementTypeAttribute
	const { violations } = await mlRuleTest(
		rule,
		'<svg><script type="application/ecmascript"></script><style type="text/css" media="all"></style></svg>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-018] the initial value of alignment-baseline is baseline, as CSS Inline 3 defines it', async () => {
	// @see https://drafts.csswg.org/css-inline-3/#propdef-alignment-baseline
	const { violations } = await mlRuleTest(
		rule,
		'<svg><text alignment-baseline="baseline">a</text><text alignment-baseline="auto">a</text></svg>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 32,
			raw: 'baseline',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-019] the initial value of fx and fy of svg|radialGradient is 50%, not the value of cx and cy', async () => {
	// @see https://w3c.github.io/svgwg/svg2-draft/pservers.html#RadialGradientElementFXAttribute
	// > initial value 50%
	const { violations } = await mlRuleTest(rule, '<svg><radialGradient fx="50%" fy="30%"></radialGradient></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 26,
			raw: '50%',
			message: 'It is the default value',
		},
	]);
});

test('[no-default-value-020] the initial values of mask-type and text-overflow are those of Masking 1 and Overflow 3', async () => {
	// @see https://drafts.csswg.org/css-masking-1/#propdef-mask-type
	// > Initial: luminance
	// @see https://drafts.csswg.org/css-overflow-3/#propdef-text-overflow
	// > Initial: clip
	const { violations } = await mlRuleTest(
		rule,
		'<svg><mask mask-type="luminance"></mask><text text-overflow="clip">a</text><mask mask-type="alpha"></mask><text text-overflow="ellipsis">a</text></svg>',
	);
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 23, raw: 'luminance', message: 'It is the default value' },
		{ severity: 'warning', line: 1, col: 62, raw: 'clip', message: 'It is the default value' },
	]);
});

test('[no-default-value-021] the value of an inherited property that equals its initial value is not reported', async () => {
	// An element that leaves out an inherited property takes its parent's value, so the attribute is not redundant.
	// @see https://drafts.csswg.org/css-color-4/#propdef-color
	// > Inherited: yes
	// @see https://w3c.github.io/svgwg/svg2-draft/painting.html#FillProperty
	// > Inherited: yes
	const { violations } = await mlRuleTest(
		rule,
		'<svg><g color="red" fill="red"><path color="CanvasText" fill="black" d="M0 0"></path></g></svg>',
	);
	expect(violations).toStrictEqual([]);
});

test('[no-default-value-022] the value of a property that is not inherited and equals its initial value is reported', async () => {
	// @see https://drafts.csswg.org/css-color-4/#propdef-opacity
	// > Inherited: no
	const { violations } = await mlRuleTest(rule, '<svg><g opacity="0.5"><path opacity="1" d="M0 0"></path></g></svg>');
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 38, raw: '1', message: 'It is the default value' },
	]);
});

test.each([
	['clip-rule', 'nonzero'],
	['color', 'CanvasText'],
	['color-interpolation', 'sRGB'],
	['color-interpolation-filters', 'linearRGB'],
	['cursor', 'auto'],
	['direction', 'ltr'],
	['dominant-baseline', 'auto'],
	['fill', 'black'],
	['fill-opacity', '1'],
	['fill-rule', 'nonzero'],
	['font-size', 'medium'],
	['font-size-adjust', 'none'],
	['font-stretch', 'normal'],
	['font-style', 'normal'],
	['font-variant', 'normal'],
	['font-weight', 'normal'],
	['glyph-orientation-horizontal', '0deg'],
	['image-rendering', 'auto'],
	['letter-spacing', 'normal'],
	['marker-end', 'none'],
	['marker-mid', 'none'],
	['marker-start', 'none'],
	['paint-order', 'normal'],
	['pointer-events', 'auto'],
	['shape-rendering', 'auto'],
	['stroke', 'none'],
	['stroke-dasharray', 'none'],
	['stroke-dashoffset', '0'],
	['stroke-linecap', 'butt'],
	['stroke-linejoin', 'miter'],
	['stroke-miterlimit', '4'],
	['stroke-opacity', '1'],
	['stroke-width', '1px'],
	['text-anchor', 'start'],
	['text-rendering', 'auto'],
	['visibility', 'visible'],
	['white-space', 'normal'],
	['word-spacing', 'normal'],
	['writing-mode', 'horizontal-tb'],
	['color-profile', 'auto'],
	['color-rendering', 'auto'],
	['kerning', 'auto'],
])(
	'[no-default-value-023] the value of the inherited property %s that equals its initial value is not reported',
	async (name, value) => {
		// Every inherited presentation attribute that has a default value (`inherited` of the attribute data).
		const { violations } = await mlRuleTest(rule, `<svg><path ${name}="${value}" d="M0 0"></path></svg>`);
		expect(violations).toStrictEqual([]);
	},
);

// @see https://w3c.github.io/svgwg/specs/animations/#FillAttribute
test.each([
	['animate', 21],
	['set', 17],
	['animateMotion', 27],
	['animateTransform', 30],
])(
	'[no-default-value-024] the fill of an animation element (%s) is the animation attribute: its initial value is remove',
	async (name, col) => {
		const { violations } = await mlRuleTest(rule, `<svg><${name} fill="remove" /><${name} fill="freeze" /></svg>`);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				raw: 'remove',
				message: 'It is the default value',
			},
		]);
	},
);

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
// > (The default value.) Indicates that resources external to the current document are optional.
// @see https://www.w3.org/TR/SVG11/struct.html#ExternalResourcesRequiredAttribute
test('[no-default-value-025] a value in another letter case is not the default of an attribute whose values are matched exactly', async () => {
	expect((await mlRuleTest(rule, '<svg><text xml:space="DEFAULT">x</text></svg>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div xml:space="DEFAULT">x</div>')).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><clipPath externalResourcesRequired="FALSE"></clipPath></svg>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><clipPath externalResourcesRequired="true"></clipPath></svg>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><clipPath externalResourcesRequired="false"></clipPath></svg>')).violations,
	).toStrictEqual([{ severity: 'warning', line: 1, col: 43, raw: 'false', message: 'It is the default value' }]);
	expect(
		(await mlRuleTest(rule, '<svg><text><tref xlink:type="SIMPLE" xlink:show="REPLACE"/></text></svg>')).violations,
	).toStrictEqual([]);
	// A keyword that matches in any letter case is the default in any letter case.
	expect(
		(await mlRuleTest(rule, '<svg><linearGradient spreadMethod="PAD"></linearGradient></svg>')).violations,
	).toStrictEqual([{ severity: 'warning', line: 1, col: 36, raw: 'PAD', message: 'It is the default value' }]);
	expect((await mlRuleTest(rule, '<svg><text xml:space="default">x</text></svg>')).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 23, raw: 'default', message: 'It is the default value' },
	]);
});

test('[no-default-value-026] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<canvas width="300" height="150"></canvas>', config)).violations.length).toBe(2);
	expect(
		(await mlRuleTest(rule, '<Canvas width="300" height="150" as="canvas"></Canvas>', config)).violations,
	).toStrictEqual([]);
});

test('[no-default-value-027] referrerpolicy of a template include keeps the default of its category', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<template for="a" src="/a" referrerpolicy="strict-origin-when-cross-origin"></template>',
			)
		).violations.map(v => v.raw),
	).toStrictEqual(['strict-origin-when-cross-origin']);
});

test('[no-default-value-028] priority="normal" of the button proposal is not reported while its values are open', async () => {
	expect((await mlRuleTest(rule, '<button priority="normal">b</button>')).violations).toStrictEqual([]);
});

test.each([
	'<time datelength="long" datetime="2026-06-17" format="date">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="datetime" timeprecision="second">t</time>',
	'<time datetime="2026-06-17" datefields="year-month-day" format="date">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="datetime" timezonestyle="">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="datetime" timezonestyle="short">t</time>',
])(
	'[no-default-value-029] the defaults of the time proposal are not reported while its values are open: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-default-value-030] aria-checked of a menuitemcheckbox is no default whatever defaultchecked says', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitemcheckbox aria-checked="false">a</menuitemcheckbox><menuitemcheckbox aria-checked="true" defaultchecked>b</menuitemcheckbox></menubar></div>',
			)
		).violations,
	).toStrictEqual([]);
});

// https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute
// > These special states are the invalid value default, the missing value default, and the empty value default.
test.each([
	['<form method="get"></form>', 15, 'get'],
	['<form method="GET"></form>', 15, 'GET'],
	['<form enctype="application/x-www-form-urlencoded"></form>', 16, 'application/x-www-form-urlencoded'],
	['<form autocomplete="on"></form>', 21, 'on'],
	['<map name="m"><area shape="rect" coords="0,0,1,1" href="/" alt="a"></map>', 28, 'rect'],
	['<img src="a.png" alt="" loading="eager">', 34, 'eager'],
	['<img src="a.png" alt="" decoding="auto">', 35, 'auto'],
	['<img src="a.png" alt="" fetchpriority="auto">', 40, 'auto'],
	['<textarea wrap="soft"></textarea>', 17, 'soft'],
	['<video><track kind="subtitles" src="a.vtt"></video>', 21, 'subtitles'],
	['<button popovertargetaction="toggle">b</button>', 30, 'toggle'],
	['<input type="submit" popovertargetaction="toggle">', 43, 'toggle'],
	['<p autocorrect="on">p</p>', 17, 'on'],
	// The empty value default is the same state as the missing value default (`sameStates`)
	['<p autocorrect="">p</p>', 17, ''],
])(
	'[no-default-value-031] the keyword of the missing value default of an enumerated attribute is reported: %s',
	async (html, col, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col, raw, message: 'It is the default value' },
		]);
	},
);

// The missing value default of these is a state that no keyword of the attribute names, or one that the attribute
// takes only in part of the cases
test.each([
	// Auto state: a submit button unless `command` or `commandfor` is present or the parent is a `select`
	'<form><button type="submit">b</button></form>',
	'<button type="submit" commandfor="x" command="show-modal">b</button>',
	// No CORS state, which no keyword names (`crossorigin=""` is the Anonymous state)
	'<img src="a.png" alt="" crossorigin="anonymous">',
	'<img src="a.png" alt="" crossorigin="">',
	// The HTML Standard gives `type` of `ol` no missing value default: `decimal` of the data is no keyword of the attribute
	'<ol type="1"><li>a</li></ol>',
	// The missing value default of these is the Auto state, which has no keyword
	'<th scope="auto">t</th>',
	// No Popover state
	'<div popover="auto">d</div>',
	// The empty string is an empty value default, not a keyword that an author chooses to leave out
	'<input type="file" accept="image/*" capture="">',
])('[no-default-value-032] a state that no keyword of the attribute names is not reported: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	'<form method="post"></form>',
	'<form method="dialog"></form>',
	'<img src="a.png" alt="" loading="lazy">',
	'<textarea wrap="hard"></textarea>',
	'<video><track kind="metadata" src="a.vtt"></video>',
	'<video><track kind="captions" src="a.vtt"></video>',
])('[no-default-value-033] a keyword other than the missing value default is not reported: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-default-value-034] the missing value default of an attribute of a proposal whose values are open is not read', async () => {
	expect((await mlRuleTest(rule, '<canvas content="fallback" width="300"></canvas>')).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 35, raw: '300', message: 'It is the default value' },
	]);
});

test('[no-default-value-035] the fix removes the attribute of a keyword default', async () => {
	const { fixedCode } = await mlRuleTest(
		rule,
		'<video><track kind="subtitles" src="a.vtt"></video>',
		undefined,
		true,
	);
	expect(fixedCode).toBe('<video><track src="a.vtt"></video>');
});

// https://html.spec.whatwg.org/multipage/input.html#attr-input-size
// > The size attribute gives the number of characters that, in a visual rendering, the user agent is to allow the user
// > to see while editing the element's value.
// https://html.spec.whatwg.org/multipage/input.html#attr-input-colorspace
// > The colorspace attribute only applies to inputs whose type attribute is in the Color state.
test.each([
	'<input colorspace="limited-srgb">',
	'<input type="checkbox" size="20">',
	'<input type="email" popovertargetaction="toggle">',
	'<input type="range" colorspace="limited-srgb">',
])(
	'[no-default-value-036] an attribute that its condition does not allow on the element is not reported: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	['<input type="email" size="20">', 27, '20'],
	['<input size="20">', 14, '20'],
	['<input type="button" popovertargetaction="toggle">', 43, 'toggle'],
])(
	'[no-default-value-037] an attribute that its condition allows on the element is reported: %s',
	async (html, col, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col, raw, message: 'It is the default value' },
		]);
	},
);

test.each([
	['<input type={t} size="20" />', '20'],
	['<input type={t} popovertargetaction="toggle" />', 'toggle'],
	['<input {...p} size="20" />', '20'],
])(
	'[no-default-value-038] an attribute whose condition the markup does not decide is reported: %s',
	async (html, raw) => {
		const { violations } = await mlRuleTest(rule, html, { parser: { '.*': '@markuplint/jsx-parser' } });
		expect(violations.map(v => v.raw)).toStrictEqual([raw]);
	},
);

// https://html.spec.whatwg.org/multipage/input.html#attr-input-colorspace
// > The attribute's missing value default and invalid value default are both the Limited sRGB state.
// https://html.spec.whatwg.org/multipage/scripting.html#attr-template-shadowrootslotassignment
// > The attribute's missing value default and invalid value default are both the Named state.
// https://immersive-web.github.io/model-element/#stagemode-attribute
// > Its missing value default and invalid value default are the none state.
test.each([
	['<input type="color" colorspace="limited-srgb">', 33, 'limited-srgb'],
	['<model stagemode="none"></model>', 19, 'none'],
	['<template shadowrootmode="open" shadowrootslotassignment="named"></template>', 59, 'named'],
])(
	'[no-default-value-039] the keyword default of an experimental attribute whose specification states it outright is reported: %s',
	async (html, col, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col, raw, message: 'It is the default value' },
		]);
	},
);

test.each([
	'<canvas content="fallback"></canvas>',
	'<button priority="normal">b</button>',
	'<template src="/a" for="a" crossorigin="anonymous"></template>',
	'<time datetime="2026-06-17" format="date" datelength="long">t</time>',
])('[no-default-value-040] the keyword default of a proposal whose values are open is not reported: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

// The attribute is allowed, but the data says it has no effect there (`ineffective`): that is what `no-ineffective-attr`
// reports, so there is no default to be the same as.
test.each([
	['<template shadowrootslotassignment="named"></template>', []],
	['<svg><feComposite operator="over" k1="0" /></svg>', ['over']],
])('[no-default-value-041] an attribute that has no effect on the element is not reported: %s', async (html, raws) => {
	expect((await mlRuleTest(rule, html)).violations.map(v => v.raw)).toStrictEqual(raws);
});

test.each([
	['<template shadowrootmode="open" shadowrootslotassignment="named"></template>', 'named'],
	['<svg><feComposite operator="arithmetic" k1="0" /></svg>', '0'],
])('[no-default-value-042] an attribute that has an effect on the element is reported: %s', async (html, raw) => {
	expect((await mlRuleTest(rule, html)).violations.map(v => v.raw)).toContain(raw);
});

test('[no-default-value-043] an attribute whose ineffectiveness the markup does not decide is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<template shadowrootmode={m} shadowrootslotassignment="named" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations.map(v => v.raw)).toStrictEqual(['named']);
});

test.each([
	['<form method="get"class="a"></form>', '<form class="a"></form>'],
	['<form class=a method="get"></form>', '<form class=a></form>'],
	['<img src=a loading="eager"/>', '<img src=a />'],
	['<img loading="eager"/>', '<img/>'],
	['<form method="get",class="a"></form>', '<form ,class="a"></form>'],
])('[no-default-value-044] a fix does not join what is around the attribute: %s', async (code, fixed) => {
	const { fixedCode } = await mlRuleTest(rule, code, undefined, true);
	expect(fixedCode).toBe(fixed);
});

test.each([
	['input(type="text",name="a")', 'input(name="a")'],
	['input(name="a", type="text", id="b")', 'input(name="a", id="b")'],
	['input(name="a" type="text",id="b")', 'input(name="a" ,id="b")'],
	['input(name="a", type="text")', 'input(name="a", )'],
])('[no-default-value-045] a fix leaves no comma without an attribute in Pug: %s', async (code, fixed) => {
	const { fixedCode } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/pug-parser' } }, true);
	expect(fixedCode).toBe(fixed);
});
