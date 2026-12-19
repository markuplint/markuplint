import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[no-ineffective-attr-001] script[defer]', async () => {
	const { violations } = await mlRuleTest(rule, '<script defer>const foo = "foo";</script>');

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "defer" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'defer',
		},
	]);
});

// There are no tests of `defer` on `type=module`: HTML LS § 4.12.1 ("Module scripts must not specify
// the defer attribute") is reflected in spec.script.jsonc, so module+defer is disallowed by
// `no-disallowed-attr` and is not flagged as ineffective.

describe('fix', () => {
	test('[no-ineffective-attr-002] remove ineffective defer from inline script', async () => {
		const { fixedCode } = await mlRuleTest(rule, '<script defer>const foo = "foo";</script>', undefined, true);
		expect(fixedCode).toBe('<script>const foo = "foo";</script>');
	});
});

test('[no-ineffective-attr-003] an upper-case name is the attribute in HTML', async () => {
	const { violations } = await mlRuleTest(rule, '<script DEFER>const foo = "foo";</script>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "DEFER" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'DEFER',
		},
	]);
});

test('[no-ineffective-attr-004] an HTML element in JSX folds the name', async () => {
	const options = { parser: { '.*': '@markuplint/jsx-parser' } };
	const upper = await mlRuleTest(rule, '<script DEFER></script>', options);
	expect(upper.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "DEFER" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'DEFER',
		},
	]);
	const lower = await mlRuleTest(rule, '<script defer></script>', options);
	expect(lower.violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "defer" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'defer',
		},
	]);
});

describe('an attribute that the framework outputs or does not output', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	test('[no-ineffective-attr-005] an attribute that the framework renders is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<script defer={true}>const foo = "foo";</script>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				message: 'The "defer" attribute is ineffective. It doesn\'t need the attribute',
				raw: 'defer={true}',
			},
		]);
	});

	test('[no-ineffective-attr-006] code that is not a literal may be rendered, so the attribute is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<script defer={cond}>const foo = "foo";</script>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				message: 'The "defer" attribute is ineffective. It doesn\'t need the attribute',
				raw: 'defer={cond}',
			},
		]);
	});

	test('[no-ineffective-attr-007] an attribute that the framework does not output is not an attribute of the element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<><script defer={false}>const foo = "foo";</script><script defer={null}>const foo = "foo";</script></>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});
});

test.each([
	{ name: 'HTML', code: '<svg flag="x"></svg>', options: {} },
	{ name: 'JSX', code: '<svg flag="x" />', options: { parser: { '.*': '@markuplint/jsx-parser' } } },
])(
	'[no-ineffective-attr-009] a spec passed to mlRuleTest applies to its own call only, not to the runs before or after it ($name)',
	async ({ code, options }) => {
		const specs = { '.*': fileURLToPath(new URL('ineffective-fixture.mjs', import.meta.url)) };
		const expected = [
			{
				severity: 'warning',
				line: 1,
				col: 6,
				message: 'The "flag" attribute is ineffective. It doesn\'t need the attribute',
				raw: 'flag="x"',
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

// > XML also allows the use of the xml:space attribute in the XML namespace on any element in an XML document. This attribute has no effect on HTML elements, as the default behavior in HTML is to preserve whitespace.
// @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
test('[no-ineffective-attr-010] xml:space on an HTML element is ineffective', async () => {
	expect((await mlRuleTest(rule, '<div xml:space="preserve">x</div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "xml:space" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 6,
			raw: 'xml:space="preserve"',
		},
	]);
});

test('[no-ineffective-attr-011] xml:space on an SVG element is not reported by this rule', async () => {
	expect((await mlRuleTest(rule, '<svg xml:space="preserve"></svg>')).violations).toStrictEqual([]);
});

test('[no-ineffective-attr-012] xml:space on a MathML element is not reported by this rule', async () => {
	expect((await mlRuleTest(rule, '<math xml:space="preserve"></math>')).violations).toStrictEqual([]);
});

// > (For SVG's animation elements, if 'media' is specified, the attribute will be ignored.)
// @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
test('[no-ineffective-attr-013] dur, min and max with the value media on an animation element are ineffective', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><animate attributeName="x" dur="media" min="media" max="media"/></svg>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "dur" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 33,
			raw: 'dur="media"',
		},
		{
			severity: 'warning',
			message: 'The "min" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 45,
			raw: 'min="media"',
		},
		{
			severity: 'warning',
			message: 'The "max" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 57,
			raw: 'max="media"',
		},
	]);
});

test.each([
	{
		html: '<svg><set attributeName="x" to="1" max="media"/></svg>',
		name: 'max',
		col: 36,
		raw: 'max="media"',
	},
	{
		html: '<svg><animate attributeName="x" dur=" media "/></svg>',
		name: 'dur',
		col: 33,
		raw: 'dur=" media "',
	},
	// An invalid value is ignored too; the selector takes media as a word of the value
	{
		html: '<svg><animate attributeName="x" dur="media 5s"/></svg>',
		name: 'dur',
		col: 33,
		raw: 'dur="media 5s"',
	},
])(
	'[no-ineffective-attr-014] the value that has media as a word is ineffective: $html',
	async ({ html, name, col, raw }) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'warning',
				message: `The "${name}" attribute is ineffective. It doesn't need the attribute`,
				line: 1,
				col,
				raw,
			},
		]);
	},
);

test.each([
	'<svg><animate attributeName="x" dur="5s"/></svg>',
	'<svg><animate attributeName="x" dur="indefinite" max="indefinite" min="0s"/></svg>',
	'<svg><animate attributeName="x" dur="Media"/></svg>',
	'<svg><animate attributeName="x" dur="media;5s"/></svg>',
	'<svg><animate attributeName="x" dur="foo 5s"/></svg>',
])('[no-ineffective-attr-015] a value other than media is not reported by this rule: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-ineffective-attr-016] the fix removes dur="media"', async () => {
	const { fixedCode } = await mlRuleTest(
		rule,
		'<svg><animate attributeName="x" dur="media"/></svg>',
		undefined,
		true,
	);
	expect(fixedCode).toBe('<svg><animate attributeName="x"/></svg>');
});

test.each([
	{ html: '<svg><animate attributeName="x" dur={media} /></svg>', parser: '@markuplint/jsx-parser' },
	{ html: '<svg><animate attributeName="x" dur={media} /></svg>', parser: '@markuplint/svelte-parser' },
])(
	'[no-ineffective-attr-017] a value known only at run time is not taken for the value that the condition names: $html ($parser)',
	async ({ html, parser }) => {
		const { violations, fixedCode } = await mlRuleTest(rule, html, { parser: { '.*': parser } }, true);
		expect(violations).toStrictEqual([]);
		expect(fixedCode).toBe(html);
	},
);

test('[no-ineffective-attr-018] a literal written as code is its value; a Vue binding is not', async () => {
	expect(
		(
			await mlRuleTest(rule, '<svg><animate attributeName="x" dur={"media"} /></svg>', {
				parser: { '.*': '@markuplint/jsx-parser' },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "dur" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 33,
			raw: 'dur={"media"}',
		},
	]);
	expect(
		(
			await mlRuleTest(rule, '<template><svg><animate attributeName="x" :dur="media" /></svg></template>', {
				parser: { '.*': '@markuplint/vue-parser' },
				specs: { '.*': '@markuplint/vue-spec' },
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-ineffective-attr-020] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<script defer>const foo = "foo";</script>', config)).violations.length).toBe(1);
	expect(
		(await mlRuleTest(rule, '<Script defer as="script">const foo = "foo";</Script>', config)).violations,
	).toStrictEqual([]);
});

test('[no-ineffective-attr-021] a condition on the value of another attribute is not known to hold for a value that is known only when it is rendered', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	// `t` may be "module", for which `async` is effective
	expect(
		(await mlRuleTest(rule, '<script type={t} async>const foo = "foo";</script>', config)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><feComposite operator={op} k1="1" /></svg>', config)).violations,
	).toStrictEqual([]);
	// Control: the value is known
	expect(
		(await mlRuleTest(rule, '<script type="text/javascript" async>const foo = "foo";</script>', config)).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			message: 'The "async" attribute is ineffective. It doesn\'t need the attribute',
			line: 1,
			col: 32,
			raw: 'async',
		},
	]);
});

test('[no-ineffective-attr-022] a condition on an attribute that a spread attribute may set is not known to hold', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	// `{...props}` may carry `type="module"`, or `src`
	expect(
		(await mlRuleTest(rule, '<script async {...props}>const foo = "foo";</script>', config)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<script type="text/javascript" async {...props}>const foo = "foo";</script>', config))
			.violations,
	).toStrictEqual([]);
	// An attribute that is not written may be set by the spread attribute wherever it is: `src` decides it too
	expect(
		(await mlRuleTest(rule, '<script {...props} type="text/javascript" async>const foo = "foo";</script>', config))
			.violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<script defer={cond} {...props}>a</script>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<script defer src={url}></script>', config)).violations).toStrictEqual([]);
});

test('[no-ineffective-attr-023] a namespaced attribute whose value is known only when it is rendered is judged as one that is written', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<div xml:space={s}>x</div>', config)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The "xml:space" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'xml:space={s}',
		},
	]);
});

test('[no-ineffective-attr-024] template[src], a proposal, without for is ineffective', async () => {
	expect((await mlRuleTest(rule, '<template src="/a.fragment"></template>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 11,
			message: 'The "src" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'src="/a.fragment"',
		},
	]);
});

test.each([
	'<template for="a" src="/a.fragment" crossorigin referrerpolicy="no-referrer" integrity="sha256-abc" fetchpriority="low" sanitizer="unsafe"></template>',
	'<template shadowrootmode="open"><?marker name="w"><template for="w" src="w.fragment"></template></template>',
	'<section><?start name="feed"><p>Loading</p><?end></section><template for="feed" src="/partials/feed.fragment"></template>',
])('[no-ineffective-attr-025] template[src] with for is effective: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	'crossorigin',
	'referrerpolicy="no-referrer"',
	'integrity="sha256-abc"',
	'fetchpriority="low"',
	'sanitizer="unsafe"',
])('[no-ineffective-attr-026] %s without for is ineffective', async attr => {
	const name = attr.split('=')[0];
	const { violations } = await mlRuleTest(rule, `<template src="/a" ${attr}></template>`);
	expect(violations.filter(v => v.message.includes(`"${name}"`))).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 20,
			message: `The "${name}" attribute is ineffective. It doesn't need the attribute`,
			raw: attr,
		},
	]);
});

test('[no-ineffective-attr-027] src beside a shadow root and without for is disallowed and ineffective, each by its own rule', async () => {
	const html = '<template shadowrootmode="open" src="/a" crossorigin></template>';
	expect((await mlRuleTest(rule, html)).violations.map(v => v.raw)).toStrictEqual(['src="/a"', 'crossorigin']);
});

test.each([
	['<a href="/a" target="_self" windowfeatures="popup">a</a>', 'windowfeatures="popup"', 29],
	['<a href="/a" target="_PARENT" windowfeatures="popup">a</a>', 'windowfeatures="popup"', 31],
	['<area href="/a" target="_top" windowfeatures="popup" alt="x">', 'windowfeatures="popup"', 31],
])(
	'[no-ineffective-attr-028] windowfeatures, a proposal, is ineffective for a target that is an existing navigable: %s',
	async (html, raw, col) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				message: 'The "windowfeatures" attribute is ineffective. It doesn\'t need the attribute',
				raw,
			},
		]);
	},
);

test.each([
	'<a href="/a" windowfeatures="popup">a</a>',
	'<a href="/a" target="_blank" windowfeatures="popup">a</a>',
	'<a href="/a" target="details" windowfeatures="split">a</a>',
	'<form action="/r" target="_self" windowfeatures="popup"></form>',
	'<form action="/r" method="dialog" windowfeatures="popup"></form>',
	'<area href="/a" target="_blank" windowfeatures="popup" alt="x">',
	'<a target="" href="/a" windowfeatures="popup">a</a>',
	'<a href="/a" target=" _self" windowfeatures="popup">a</a>',
	'<base target="_self"><a href="/a" windowfeatures="popup">a</a>',
])(
	'[no-ineffective-attr-029] windowfeatures is not reported without target (a base may give one), with a new context, or on a form: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-ineffective-attr-030] windowfeatures is ineffective for an existing navigable also where it is disallowed without href', async () => {
	expect((await mlRuleTest(rule, '<a target="_self" windowfeatures="popup">a</a>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 19,
			message: 'The "windowfeatures" attribute is ineffective. It doesn\'t need the attribute',
			raw: 'windowfeatures="popup"',
		},
	]);
});

test.each([
	['<time calendar="gregory" datetime="2026-06-17">t</time>', 7, 'calendar', 'calendar="gregory"'],
	['<time datefields="year-month" datetime="2026-06-17">t</time>', 7, 'datefields', 'datefields="year-month"'],
	['<time datelength="short" datetime="2026-06-17">t</time>', 7, 'datelength', 'datelength="short"'],
	[
		'<time datetime="2026-06-17T08:13:41Z" timeprecision="hour">t</time>',
		39,
		'timeprecision',
		'timeprecision="hour"',
	],
	['<time datetime="2026-06-17T08:13:41Z" timezone="input">t</time>', 39, 'timezone', 'timezone="input"'],
	[
		'<time datetime="2026-06-17T08:13:41Z" timezonestyle="short">t</time>',
		39,
		'timezonestyle',
		'timezonestyle="short"',
	],
	['<time datetime="2026-06-17T08:13:41Z" hour12>t</time>', 39, 'hour12', 'hour12'],
	[
		'<time datefields="year-month" datetime="2026-06-17" format="time">t</time>',
		7,
		'datefields',
		'datefields="year-month"',
	],
	[
		'<time datefields="year-month" datetime="2026-06-17" format="TIME">t</time>',
		7,
		'datefields',
		'datefields="year-month"',
	],
	['<time datelength="short" datetime="2026-06-17" format="time">t</time>', 7, 'datelength', 'datelength="short"'],
	[
		'<time datetime="2026-06-17T08:13:41Z" format="date" timeprecision="hour">t</time>',
		53,
		'timeprecision',
		'timeprecision="hour"',
	],
	[
		'<time datetime="2026-06-17T08:13:41Z" format="DATE" timeprecision="hour">t</time>',
		53,
		'timeprecision',
		'timeprecision="hour"',
	],
])(
	'[no-ineffective-attr-031] the formatting attribute of the time proposal is ineffective without the format that reads it: %s',
	async (html, col, name, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				message: `The "${name}" attribute is ineffective. It doesn't need the attribute`,
				raw,
			},
		]);
	},
);

test.each([
	'<time datefields="year-month" datetime="2026-06-17" format="date">t</time>',
	'<time datefields="year-month" datetime="2026-06-17" format="datetime">t</time>',
	'<time datefields="year-month" datetime="2026-06-17" format="date time">t</time>',
	'<time datelength="short" datetime="2026-06-17" format="date">t</time>',
	'<time datelength="short" datetime="2026-06-17" format="datetime">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="time" timeprecision="hour">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="datetime" timeprecision="hour">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="date time" timeprecision="hour">t</time>',
	'<time calendar="gregory" datetime="2026-06-17" format="date">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="datetime" timezone="input">t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="time" hour12>t</time>',
	'<time datetime="2026-06-17T08:13:41Z" format="DATE TIME" timezonestyle="short">t</time>',
	'<time datefields="year-month" format="">t</time>',
	'<time datefields="year-month" format="x">t</time>',
	'<time format="" timeprecision="hour">t</time>',
	'<time format="x" timeprecision="hour">t</time>',
])(
	'[no-ineffective-attr-032] the formatting attribute of the time proposal is not reported where a format reads it or the format is not valid: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	['<template shadowrootdelegatesfocus></template>', 'shadowrootdelegatesfocus', 'shadowrootdelegatesfocus', 11],
	[
		'<template shadowrootslotassignment="named"></template>',
		'shadowrootslotassignment',
		'shadowrootslotassignment="named"',
		11,
	],
	['<template shadowrootclonable></template>', 'shadowrootclonable', 'shadowrootclonable', 11],
	['<template shadowrootserializable></template>', 'shadowrootserializable', 'shadowrootserializable', 11],
	[
		'<template shadowrootcustomelementregistry></template>',
		'shadowrootcustomelementregistry',
		'shadowrootcustomelementregistry',
		11,
	],
	[
		'<template shadowrootreferencetarget="i"></template>',
		'shadowrootreferencetarget',
		'shadowrootreferencetarget="i"',
		11,
	],
	['<template shadowrootmode="x" shadowrootclonable></template>', 'shadowrootclonable', 'shadowrootclonable', 30],
	['<template shadowrootmode="" shadowrootclonable></template>', 'shadowrootclonable', 'shadowrootclonable', 29],
	['<template shadowrootmode shadowrootclonable></template>', 'shadowrootclonable', 'shadowrootclonable', 26],
])(
	'[no-ineffective-attr-033] an attribute of a declarative shadow root is ineffective without a shadowrootmode that attaches it: %s',
	async (html, name, raw, col) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				message: `The "${name}" attribute is ineffective. It doesn't need the attribute`,
				raw,
			},
		]);
	},
);

test.each([
	'<div><template shadowrootmode="open" shadowrootdelegatesfocus></template></div>',
	'<div><template shadowrootmode="closed" shadowrootclonable shadowrootserializable></template></div>',
	'<div><template shadowrootmode="OPEN" shadowrootslotassignment="manual"></template></div>',
	'<div><template shadowrootmode="open" shadowrootcustomelementregistry></template></div>',
	'<div><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i"></template></div>',
])(
	'[no-ineffective-attr-034] an attribute of a declarative shadow root is effective beside shadowrootmode: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-ineffective-attr-035] an attribute of a declarative shadow root is not judged where shadowrootmode is known only when it is rendered', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect(
		(await mlRuleTest(rule, '<div><template shadowrootmode={mode} shadowrootclonable></template></div>', config))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div><template {...props} shadowrootserializable></template></div>', config))
			.violations,
	).toStrictEqual([]);
});
