import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[permitted-roles-001] permitted role', async () => {
	expect((await mlRuleTest(rule, '<a href="path/to" role="button">text</a>')).violations).toStrictEqual([]);
});

test('[permitted-roles-002] non-permitted role on select', async () => {
	expect((await mlRuleTest(rule, '<select role="textbox"></select>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message:
				'Cannot overwrite the "textbox" role to the "select" element according to ARIA in HTML specification',
			raw: 'textbox',
		},
	]);
});

// > No role other than the role=none or presentation roles, which are NOT RECOMMENDED.
// @see https://www.w3.org/TR/html-aria/#el-img-no-name
test('[permitted-roles-003] img with alt="" may have role=presentation', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="" role="presentation">')).violations).toStrictEqual([]);
});

test('[permitted-roles-004] img with alt="" may have role=none', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="" role="none">')).violations).toStrictEqual([]);
});

test('[permitted-roles-005] img with alt="" must not have role=img', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="" role="img">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'Cannot overwrite the "img" role to the "img" element according to ARIA in HTML specification',
			raw: 'img',
		},
	]);
});

// Explicit non-presentational role on <img alt="">
test('[permitted-roles-006] img with alt="" must not have role=button', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="" role="button">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'Cannot overwrite the "button" role to the "img" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
});

test('[permitted-roles-007] img with alt="" must not have role=link', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="" role="link">')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'Cannot overwrite the "link" role to the "img" element according to ARIA in HTML specification',
			raw: 'link',
		},
	]);
});

// > If the img has no alt attribute or no accessible name: No role other than the role=none or presentation roles.
// @see https://www.w3.org/TR/html-aria/#el-img
test('[permitted-roles-008] img without alt may have role=presentation', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" role="presentation">')).violations).toStrictEqual([]);
});

test('[permitted-roles-009] img with alt="" and no role attribute is valid', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="">')).violations).toStrictEqual([]);
});

// Positive regression: role must still be permitted when alt provides an accessible name.
test('[permitted-roles-010] img with alt text and permitted role is valid', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" alt="photo" role="button">')).violations).toStrictEqual([]);
});

// Positive regression: aria-label provides accname → conditional :not([alt]):aria(has no name)
// does NOT match, so top-level permittedRoles list applies and role="img" is allowed.
test('[permitted-roles-011] img with aria-label and role=img is valid', async () => {
	expect((await mlRuleTest(rule, '<img src="x.png" aria-label="foo" role="img">')).violations).toStrictEqual([]);
});

// Regression pin: the summary of a details takes no role — including the implicit "button" role. Pin
// this so future spec updates do not silently start permitting role on it.
test('[permitted-roles-012] role=button on summary inside details is rejected', async () => {
	const { violations } = await mlRuleTest(rule, '<details><summary role="button">x</summary><p>y</p></details>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message:
				'Cannot overwrite the "button" role to the "summary" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
});

test('[permitted-roles-013] non-implicit role on summary is also rejected', async () => {
	const { violations } = await mlRuleTest(rule, '<details><summary role="generic">x</summary><p>y</p></details>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message:
				'Cannot overwrite the "generic" role to the "summary" element according to ARIA in HTML specification',
			raw: 'generic',
		},
	]);
});

test('[permitted-roles-014] HTML→HTML pretender no-ops: original h1 role restriction still fires', async () => {
	// A `pretenders` config with an HTML element selector is ignored,
	// so `<h1 role="button">` is checked against h1's permitted roles even when the
	// user attempted to mask it with `as: 'div'`.
	const { violations } = await mlRuleTest(rule, '<h1 role="button">x</h1>', {
		pretenders: [{ selector: 'h1', as: 'div' }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'Cannot overwrite the "button" role to the "h1" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
});

describe('a role that code gives in JSX', () => {
	const parser = { '.*': '@markuplint/jsx-parser' };

	test('[permitted-roles-015] JSX: the tokens of a role that code gives are not the roles that the element has', async () => {
		const source = [
			'<>',
			'<img role={props.role} src="a.png" alt="" />',
			'<img role="button" src="a.png" alt="" {...props} />',
			'</>',
		].join('\n');
		expect((await mlRuleTest(rule, source, { parser })).violations).toStrictEqual([]);

		// Control: the role that the markup tells is judged
		const message =
			'Cannot overwrite the "button" role to the "img" element according to ARIA in HTML specification';
		expect(
			(await mlRuleTest(rule, '<img role="button" src="a.png" alt="" />', { parser })).violations,
		).toStrictEqual([{ severity: 'error', line: 1, col: 12, message, raw: 'button' }]);
		// A spread attribute before it leaves the role, and may give the `aria-label` that decides which roles are permitted
		expect(
			(await mlRuleTest(rule, '<img {...props} role="button" src="a.png" alt="" />', { parser })).violations,
		).toStrictEqual([]);
	});

	test('[permitted-roles-016] JSX: a literal that is written as code is a role that the markup tells', async () => {
		const { violations } = await mlRuleTest(rule, '<img role={"button"} src="a.png" alt="" />', { parser });
		expect(violations.map(v => v.message)).toStrictEqual([
			'Cannot overwrite the "button" role to the "img" element according to ARIA in HTML specification',
		]);
	});
});

test('[permitted-roles-017] of two `role` attributes, the one that the element has is checked', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<a href="#" role="tab" role="img" />', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 30,
			message: 'Cannot overwrite the "img" role to the "a" element according to ARIA in HTML specification',
			raw: 'img',
		},
	]);
	// The later `role` is the role in JSX, and the first in the HTML syntax
	expect((await mlRuleTest(rule, '<a href="#" role="img" role="tab" />', { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<a href="#" role="img" role="tab"></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'Cannot overwrite the "img" role to the "a" element according to ARIA in HTML specification',
			raw: 'img',
		},
	]);
});

const jsxParser = { parser: { '.*': '@markuplint/jsx-parser' } };

test('[permitted-roles-018] select first-child button must not have a role', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><button type="button" role="button">x</button><option>One</option></select>',
		jsxParser,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 37,
			message:
				'Cannot overwrite the "button" role to the "button" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
});

test('[permitted-roles-019] selectedcontent inside select must not have a role', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<select><button type="button"><selectedcontent role="generic"></selectedcontent></button><option>One</option></select>',
		jsxParser,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 54,
			message:
				'Cannot overwrite the "generic" role to the "selectedcontent" element according to ARIA in HTML specification',
			raw: 'generic',
		},
	]);
});

// Neither ARIA in HTML nor HTML-AAM has a row for these elements, and their specifications give no role:
// > It is yet unclear whether or how the geolocation element fits into the existing set of roles.
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
test('[permitted-roles-020] the capability elements take any role', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<camera role="button"></camera><geolocation role="link"></geolocation><microphone role="switch"></microphone><usermedia role="none"></usermedia>',
			)
		).violations,
	).toStrictEqual([]);
});

/**
 * The roles that ARIA in HTML allows on a button, the semantics that the install element maps to.
 * @see https://wicg.github.io/install-element/#accessibility
 * > A supporting <install> element maps to the accessibility semantics of a button.
 */
test('[permitted-roles-021] the install element takes the roles of a button', async () => {
	expect((await mlRuleTest(rule, '<install role="link"></install>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<install role="none"></install>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message:
				'Cannot overwrite the "none" role to the "install" element according to ARIA in HTML specification',
			raw: 'none',
		},
	]);
});

/**
 * The draft maps no role, so any role is allowed.
 * @see https://immersive-web.github.io/model-element/#accessibility-for-authors
 * > Rules of ARIA attribute usage by HTML element ([HTML-ARIA]) HTML element model Implicit ARIA semantics TBD ARIA roles, states and properties which MAY be used TBD
 */
test('[permitted-roles-022] the model element takes any role', async () => {
	expect((await mlRuleTest(rule, '<model role="img" aria-label="A teapot"></model>')).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<model role="application" aria-label="A teapot"></model>')).violations,
	).toStrictEqual([]);
});

/**
 * Nothing maps the element to a role, so any role is allowed.
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Accessibility considerations: TODO
 */
test('[permitted-roles-023] the fencedframe element takes any role', async () => {
	expect(
		(await mlRuleTest(rule, '<fencedframe role="img" aria-label="An ad"></fencedframe>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<fencedframe role="application" aria-label="An ad"></fencedframe>')).violations,
	).toStrictEqual([]);
});

// > Moved the ‘discard’ element to the split-out SVG Animations module.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// (SVG Animations does not define it; SVG Tiny 1.2 is its only definition)
test('[permitted-roles-024] the discard element takes any role, as the other obsolete SVG elements', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><discard role="img" aria-label="x"></discard></svg>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><discard role="button" aria-label="x"></discard></svg>')).violations,
	).toStrictEqual([]);
});

test('[permitted-roles-025] a role is judged by the type that is written, and not by the code that gives it', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<input type="text" role="button" />', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 26,
			message:
				'Cannot overwrite the "button" role to the "input" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
	expect((await mlRuleTest(rule, '<input type={t} role="button" />', config)).violations).toStrictEqual([]);
	// No type that the element may have permits it
	expect((await mlRuleTest(rule, '<input type={t} role="banner" />', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message:
				'Cannot overwrite the "banner" role to the "input" element according to ARIA in HTML specification',
			raw: 'banner',
		},
	]);
});

// The explainer says only that the element has the implicit role toolbar, so no other role is refused
test.each(['button', 'group', 'none'])('[permitted-roles-026] the toolbar element accepts role=%s', async role => {
	expect(
		(await mlRuleTest(rule, `<div><toolbar role="${role}"><button>a</button></toolbar></div>`)).violations,
	).toStrictEqual([]);
});

// The control of the test above: the same markup on an element whose roles the data restricts is reported
test('[permitted-roles-027] the fieldset element, unlike the toolbar element, refuses role=button', async () => {
	expect(
		(await mlRuleTest(rule, '<div><fieldset role="button"><button>a</button></fieldset></div>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message:
				'Cannot overwrite the "button" role to the "fieldset" element according to ARIA in HTML specification',
			raw: 'button',
		},
	]);
});

// The draft's accessibility considerations point at placeholders, so no role is refused (report less)
test.each(['none', 'button', 'img'])(
	'[permitted-roles-028] regression pin: the poster element accepts role=%s while no specification restricts it',
	async role => {
		expect(
			(
				await mlRuleTest(
					rule,
					`<div><video src="a.mp4"><poster role="${role}"><img alt="x" src="a" width="1" height="1"></poster></video></div>`,
				)
			).violations,
		).toStrictEqual([]);
	},
);

test('[permitted-roles-029] the roles of the menu elements are not restricted while HTML-ARIA defines none', async () => {
	expect(
		(await mlRuleTest(rule, '<div><menubar role="toolbar"><menuitem role="button">a</menuitem></menubar></div>'))
			.violations,
	).toStrictEqual([]);
});

test('[permitted-roles-030] a role prop that a component whose `as` attribute names the element may take for itself is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<A as="h1" role="button" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[permitted-roles-031] Svelte: a token beside an expression is judged, and the expression is not', async () => {
	const options = {
		parser: { '.*': '@markuplint/svelte-parser' },
		specs: { '.*': '@markuplint/svelte-spec' },
	};
	for (const [code, raws] of [
		['<a role="{a} heading" href="a">a</a>', ['heading']],
		['<meta role="a {b}">', ['a']],
		['<meta role="a{b}">', []],
		['<a role="{a} button" href="a">a</a>', []],
	] as const) {
		const { violations } = await mlRuleTest(rule, code, options);
		expect(
			violations.map(({ raw }) => raw),
			code,
		).toStrictEqual(raws);
	}
});

describe('an img with no name', () => {
	const violation = (role: string, col: number) => ({
		severity: 'error',
		line: 1,
		col,
		message: `Cannot overwrite the "${role}" role to the "img" element according to ARIA in HTML specification`,
		raw: role,
	});

	test.each(['none', 'img', 'image'])('[permitted-roles-032] one without alt may have role=%s', async role => {
		expect((await mlRuleTest(rule, `<img src="x.png" role="${role}">`)).violations).toStrictEqual([]);
	});

	test('[permitted-roles-038] one without alt must not have another role', async () => {
		expect((await mlRuleTest(rule, '<img src="x.png" role="button">')).violations).toStrictEqual([
			violation('button', 24),
		]);
	});

	test('[permitted-roles-033] an alt of white space is an empty one', async () => {
		expect((await mlRuleTest(rule, '<img src="x.png" alt=" " role="presentation">')).violations).toStrictEqual([]);
		expect((await mlRuleTest(rule, '<img src="x.png" alt=" " role="img">')).violations).toStrictEqual([
			violation('img', 32),
		]);
	});

	test('[permitted-roles-034] an empty alt with another attribute that names it permits the roles of a named img', async () => {
		expect(
			(await mlRuleTest(rule, '<img src="x.png" alt="" aria-label="a" role="button">')).violations,
		).toStrictEqual([]);
		expect(
			(await mlRuleTest(rule, '<img src="x.png" alt="" aria-label="a" role="presentation">')).violations,
		).toStrictEqual([violation('presentation', 46)]);
	});

	test('[permitted-roles-035] an img that its alt names must not have role=none', async () => {
		expect((await mlRuleTest(rule, '<img src="x.png" alt="a" role="none">')).violations).toStrictEqual([
			violation('none', 32),
		]);
	});

	test.each([
		'<img src="x.png" alt="a" aria-hidden="true" role="button">',
		'<img src="x.png" alt="" aria-label="a" hidden role="button">',
		'<img src="x.png" aria-label="a" hidden role="button">',
		'<img src="x.png" title="a" hidden role="button">',
		'<div><p id="p">a</p><img src="x.png" aria-labelledby="p" hidden role="button"></div>',
		'<div><p id="p">a</p><img src="x.png" alt="" aria-labelledby="p" aria-hidden="true" role="button"></div>',
		'<figure><img src="x.png" hidden role="button"><figcaption>a</figcaption></figure>',
	])(
		'[permitted-roles-036] an img that has no name for being hidden may have the roles of a named one: %s',
		async source => {
			expect((await mlRuleTest(rule, source)).violations).toStrictEqual([]);
		},
	);

	test.each(['none', 'button'])(
		'[permitted-roles-037] JSX: with an alt that is not known, role=%s, permitted with some value of it, is not reported',
		async role => {
			const parser = { '.*': '@markuplint/jsx-parser' };
			const source = `<img src="x.png" alt={x} role="${role}" />`;
			expect((await mlRuleTest(rule, source, { parser })).violations).toStrictEqual([]);
		},
	);

	test.each(['aria-label=" "', 'aria-label="  "', 'title=" "'])(
		'[permitted-roles-039] a blank attribute does not name an img: %s',
		async attr => {
			const source = `<img src="x.png" ${attr} role="none"><img src="x.png" ${attr} role="button">`;
			expect((await mlRuleTest(rule, source)).violations.map(v => v.raw)).toStrictEqual(['button']);
		},
	);

	test('[permitted-roles-040] JSX: with an alt that is not known, a role that is permitted with no value of it is reported', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		expect(
			(await mlRuleTest(rule, '<img src="x.png" alt={x} role="list" />', { parser })).violations.map(v => v.raw),
		).toStrictEqual(['list']);
	});
});

// ARIA in HTML lets a summary that is not the summary of its details take any role
// (https://www.w3.org/TR/html-aria/#el-summary)
test.each([
	'<details><summary>a</summary><summary role="note">b</summary></details>',
	'<summary role="note">a</summary>',
	'<div><summary role="button">a</summary></div>',
])('[permitted-roles-041] a summary that is not the summary of its details takes a role: %s', async code => {
	const { violations } = await mlRuleTest(rule, code);
	expect(violations).toStrictEqual([]);
});

test('[permitted-roles-042] a summary that may be the first one is not reported', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<details>{a && <summary>a</summary>}<summary role="note">b</summary></details>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[permitted-roles-043] an a without href takes any role in ARIA 1.1', async () => {
	const { violations } = await mlRuleTest(rule, '<a role="heading">t</a>', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([]);
});

// > alt attribute value, when trimmed of whitespace, is the empty string
// @see https://w3c.github.io/html-aam/#el-img-empty-alt
test.each([
	['alt="  "', 1, 33],
	['alt="\t"', 1, 32],
	['alt="\n"', 2, 9],
	['alt=" \r\n\f"', 2, 10],
	['alt="  " hidden', 1, 40],
	['alt="  " aria-hidden="true"', 1, 52],
])(
	'[permitted-roles-044] an img whose alt is white space alone takes no role but none and presentation: %s',
	async (attrs, line, col) => {
		expect((await mlRuleTest(rule, `<img src="a.png" ${attrs} role="button">`)).violations).toStrictEqual([
			{
				severity: 'error',
				line,
				col,
				message:
					'Cannot overwrite the "button" role to the "img" element according to ARIA in HTML specification',
				raw: 'button',
			},
		]);
		expect((await mlRuleTest(rule, `<img src="a.png" ${attrs} role="none">`)).violations).toStrictEqual([]);
	},
);

test.each(['alt="\u00A0"', 'alt="\u3000"', 'alt=" a "', 'alt="  " aria-label="a"'])(
	'[permitted-roles-045] an img whose alt holds a character or that another attribute names takes the role button: %s',
	async attrs => {
		expect((await mlRuleTest(rule, `<img src="a.png" ${attrs} role="button">`)).violations).toStrictEqual([]);
	},
);

test('[permitted-roles-046] JSX: an alt that code gives is not taken for white space', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<img src="a.png" alt={x} role="button" />', { parser });
	expect(violations).toStrictEqual([]);
});

test('[permitted-roles-047] JSX: an img whose alt a spread attribute may replace is not taken for decoration', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const { violations } = await mlRuleTest(rule, '<img src="a.png" alt="  " {...props} role="button" />', { parser });
	expect(violations).toStrictEqual([]);
});
