import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('experimental elements/attributes', () => {
	test('[no-experimental-features-001] warns about experimental attributes', async () => {
		// "credentialless" on <iframe> is experimental in spec data
		const { violations } = await mlRuleTest(rule, '<iframe credentialless></iframe>', {
			rule: true,
		});
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('experimental');
		expect(violations[0]?.message).toContain('"credentialless"');
	});
});

describe('ignoreFeatures', () => {
	test('[no-experimental-features-002] ignore attribute by pattern', async () => {
		const { violations } = await mlRuleTest(rule, '<iframe credentialless></iframe>', {
			rule: {
				options: {
					ignoreFeatures: ['iframe[credentialless]'],
				},
			},
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('default severity', () => {
	test('[no-experimental-features-003] severity is warning by default', async () => {
		const { violations } = await mlRuleTest(rule, '<iframe credentialless></iframe>', {
			rule: true,
		});
		expect(violations.length).toBe(1);
		expect(violations[0]?.severity).toBe('warning');
	});
});

test('[no-experimental-features-004] web-component pretendered to experimental HTML reports', async () => {
	const { violations } = await mlRuleTest(rule, '<x-iframe credentialless></x-iframe>', {
		pretenders: [{ selector: 'x-iframe', as: { element: 'iframe', inheritAttrs: true } }],
		rule: true,
	});
	expect(violations.length).toBe(1);
	expect(violations[0]?.severity).toBe('warning');
	expect(violations[0]?.message).toContain('"credentialless"');
	expect(violations[0]?.message).toContain('experimental');
	expect(violations[0]?.raw).toBe('credentialless');
});

describe('attribute name case', () => {
	test('[no-experimental-features-005] HTML: an attribute written in upper case is the experimental one', async () => {
		const { violations } = await mlRuleTest(rule, '<iframe CREDENTIALLESS></iframe>', { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'CREDENTIALLESS',
				message: 'The "CREDENTIALLESS" attribute is experimental',
			},
		]);
	});

	test('[no-experimental-features-006] HTML: ignoreFeatures keys match in any spelling', async () => {
		const attrUpper = await mlRuleTest(rule, '<iframe credentialless></iframe>', {
			rule: { options: { ignoreFeatures: ['iframe[CREDENTIALLESS]'] } },
		});
		expect(attrUpper.violations).toStrictEqual([]);
		const elementUpper = await mlRuleTest(rule, '<iframe credentialless></iframe>', {
			rule: { options: { ignoreFeatures: ['IFRAME[credentialless]'] } },
		});
		expect(elementUpper.violations).toStrictEqual([]);
		const sourceUpper = await mlRuleTest(rule, '<IFRAME CREDENTIALLESS></IFRAME>', {
			rule: { options: { ignoreFeatures: ['iframe[credentialless]'] } },
		});
		expect(sourceUpper.violations).toStrictEqual([]);
		const control = await mlRuleTest(rule, '<iframe CREDENTIALLESS></iframe>', {
			rule: { options: { ignoreFeatures: ['iframe[other]'] } },
		});
		expect(control.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'CREDENTIALLESS',
				message: 'The "CREDENTIALLESS" attribute is experimental',
			},
		]);
	});

	test('[no-experimental-features-007] HTML: the ignoreFeatures of an element replaces that of the rule, each element keeping its own', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<iframe class="a" CREDENTIALLESS></iframe><iframe class="b" CREDENTIALLESS></iframe><iframe class="c" CREDENTIALLESS></iframe>',
			{
				rule: { options: { ignoreFeatures: ['iframe[credentialless]'] } },
				nodeRule: [
					{
						selector: '.b',
						rule: { options: { ignoreFeatures: [] } },
					},
					{
						selector: '.c',
						rule: { options: { ignoreFeatures: ['IFRAME[Credentialless]'] } },
					},
				],
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 61,
				raw: 'CREDENTIALLESS',
				message: 'The "CREDENTIALLESS" attribute is experimental',
			},
		]);
	});

	test('[no-experimental-features-008] Svelte: the element part is exact and the attribute part folds', async () => {
		const parser = { '.*': '@markuplint/svelte-parser' };
		const elementUpper = await mlRuleTest(rule, '<iframe CREDENTIALLESS></iframe>', {
			parser,
			rule: { options: { ignoreFeatures: ['IFRAME[credentialless]'] } },
		});
		expect(elementUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'CREDENTIALLESS',
				message: 'The "CREDENTIALLESS" attribute is experimental',
			},
		]);
		const attrUpper = await mlRuleTest(rule, '<iframe CREDENTIALLESS></iframe>', {
			parser,
			rule: { options: { ignoreFeatures: ['iframe[Credentialless]'] } },
		});
		expect(attrUpper.violations).toStrictEqual([]);
	});

	test('[no-experimental-features-009] JSX: an HTML element folds the attribute names', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		const reported = await mlRuleTest(rule, '<iframe CREDENTIALLESS />', { parser, rule: true });
		expect(reported.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'CREDENTIALLESS',
				message: 'The "CREDENTIALLESS" attribute is experimental',
			},
		]);
		const ignored = await mlRuleTest(rule, '<iframe CREDENTIALLESS />', {
			parser,
			rule: { options: { ignoreFeatures: ['iframe[credentialless]'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
	});
});

test('[no-experimental-features-010] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<iframe credentialless></iframe>', { rule: true }, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: '属性「credentialless」は実験的です',
			raw: 'credentialless',
		},
	]);
});

describe('SVG', () => {
	const textPath = '<svg><textPath href="#p" side="left"></textPath></svg>';

	test('[no-experimental-features-011] an attribute that the data flags experimental is reported', async () => {
		const { violations } = await mlRuleTest(rule, textPath, { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 26,
				raw: 'side',
				message: 'The "side" attribute is experimental',
			},
		]);
	});

	test('[no-experimental-features-012] a stable feature is not reported', async () => {
		const { violations } = await mlRuleTest(rule, '<svg><textPath href="#p" startOffset="10"></textPath></svg>', {
			rule: true,
		});
		expect(violations).toStrictEqual([]);
	});

	test.each(['textPath[side]', 'textpath[side]', 'textPath[SIDE]'])(
		'[no-experimental-features-013] ignoreFeatures names the feature by the local name, in any spelling in HTML: %s',
		async key => {
			const { violations } = await mlRuleTest(rule, textPath, { rule: { options: { ignoreFeatures: [key] } } });
			expect(violations).toStrictEqual([]);
		},
	);

	test('[no-experimental-features-014] ignoreFeatures of another attribute of the element does not ignore it', async () => {
		const { violations } = await mlRuleTest(rule, textPath, {
			rule: { options: { ignoreFeatures: ['textPath[startOffset]'] } },
		});
		expect(violations.map(v => v.raw)).toStrictEqual(['side']);
	});

	test.each(['textpath', 'TEXTPATH'])(
		'[no-experimental-features-015] the HTML parser restores the case of the element, so <%s> in an <svg> is textPath',
		async tag => {
			const { violations } = await mlRuleTest(rule, `<svg><${tag} href="#p" side="left"></${tag}></svg>`, {
				rule: true,
			});
			expect(violations).toStrictEqual([
				{
					severity: 'warning',
					line: 1,
					col: 26,
					raw: 'side',
					message: 'The "side" attribute is experimental',
				},
			]);
		},
	);

	test('[no-experimental-features-016] a language that keeps the case of a tag name does not take <textpath> for textPath', async () => {
		const { violations } = await mlRuleTest(rule, '<svg><textpath href="#p" side="left" /></svg>', {
			parser: { '.*': '@markuplint/jsx-parser' },
			rule: true,
		});
		expect(violations).toStrictEqual([]);
	});
});

// The bundled spec data has no element or attribute with the flag that the tests below need,
// so they pass a spec of their own.
const specs = { '.*': fileURLToPath(new URL('flagged-fixture.mjs', import.meta.url)) };

test('[no-experimental-features-017] an SVG or MathML element and a MathML attribute that the spec flags experimental are reported', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><circle></circle></svg><math><mi flag="x">x</mi></math>', {
		rule: true,
		specs,
	});
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			raw: '<circle>',
			message: 'The "circle" element is experimental',
		},
		{
			severity: 'warning',
			line: 1,
			col: 35,
			raw: '<mi flag="x">',
			message: 'The "mi" element is experimental',
		},
		{
			severity: 'warning',
			line: 1,
			col: 39,
			raw: 'flag',
			message: 'The "flag" attribute is experimental',
		},
	]);
});

test("[no-experimental-features-018] the experimental flag of an attribute is BCD's (BCD-derived: bumping BCD can change this)", async () => {
	// BCD does not flag `html.global_attributes.headingoffset` as experimental, so the attribute is not reported.
	const { violations } = await mlRuleTest(rule, '<div headingoffset="1"></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-experimental-features-019] customelementregistry is not experimental', async () => {
	// The HTML Standard defines the attribute and BCD has no entry for it, so it takes no flag.
	// @see https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	const { violations } = await mlRuleTest(rule, '<div customelementregistry></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-experimental-features-020] elementtiming is experimental on an SVG element as it is on an HTML element', async () => {
	// > Elements that have a "elementtiming" content attribute are reported in the report image element timing and the report text element timing algorithms.
	// @see https://w3c.github.io/element-timing/#sec-elements-exposed
	const { violations } = await mlRuleTest(rule, '<svg><image href="a.png" elementtiming="c"></image></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 26,
			raw: 'elementtiming',
			message: 'The "elementtiming" attribute is experimental',
		},
	]);
});

test("[no-experimental-features-021] an attribute that the sources define takes BCD's experimental flag (BCD-derived: bumping BCD can change this)", async () => {
	// The sources define `virtualkeyboardpolicy` without a flag; BCD has it as experimental.
	// @see https://www.w3.org/TR/virtual-keyboard/#dom-elementcontenteditable-virtualkeyboardpolicy
	const { violations } = await mlRuleTest(rule, '<div contenteditable virtualkeyboardpolicy="manual"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 22,
			raw: 'virtualkeyboardpolicy',
			message: 'The "virtualkeyboardpolicy" attribute is experimental',
		},
	]);
});

test.each(['div[virtualkeyboardpolicy=manual]', 'div span'])(
	// The engine reports an error of a rule as the one violation of the file (its message has the stack)
	'[no-experimental-features-022] an ignoreFeatures key %j that is not a feature name is an error, not a key that matches nothing',
	async key => {
		const { violations } = await mlRuleTest(rule, '<div virtualkeyboardpolicy="manual"></div>', {
			rule: { options: { ignoreFeatures: [key] } },
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 0,
				col: 0,
				message: expect.stringContaining(`"${key}" of "ignoreFeatures" is not a feature`),
				raw: '',
			},
		]);
	},
);

test('[no-experimental-features-023] the csp attribute of iframe is experimental', async () => {
	// BCD gives it `experimental: true` (shipped by Chromium only); CSP: Embedded Enforcement defines it.
	// @see https://w3c.github.io/webappsec-cspee/#csp-attribute
	expect(
		(await mlRuleTest(rule, `<iframe csp="script-src 'none'"></iframe>`, { rule: true })).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "csp" attribute is experimental',
			raw: 'csp',
		},
	]);
});

test('[no-experimental-features-024] the capability elements are experimental (BCD-derived: bumping BCD can change this)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<geolocation></geolocation><camera></camera><microphone></microphone><usermedia></usermedia>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "geolocation" element is experimental',
			raw: '<geolocation>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 28,
			message: 'The "camera" element is experimental',
			raw: '<camera>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 45,
			message: 'The "microphone" element is experimental',
			raw: '<microphone>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 70,
			message: 'The "usermedia" element is experimental',
			raw: '<usermedia>',
		},
	]);
});

test('[no-experimental-features-025] the install element and its attributes are experimental (BCD-derived: bumping BCD can change this)', async () => {
	expect((await mlRuleTest(rule, '<install manifest="/m.json" manifestid="/a"></install>')).violations).toStrictEqual(
		[
			{
				severity: 'warning',
				line: 1,
				col: 1,
				message: 'The "install" element is experimental',
				raw: '<install manifest="/m.json" manifestid="/a">',
			},
			{
				severity: 'warning',
				line: 1,
				col: 10,
				message: 'The "manifest" attribute is experimental',
				raw: 'manifest',
			},
			{
				severity: 'warning',
				line: 1,
				col: 29,
				message: 'The "manifestid" attribute is experimental',
				raw: 'manifestid',
			},
		],
	);
});

test('[no-experimental-features-026] the model element and its attributes are experimental (the flags are BCD flags for those it has, the source flags for crossorigin and poster)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<model src="a.glb" autoplay loop stagemode="orbit" crossorigin="anonymous" width="1" height="1" poster="a.png"></model>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "model" element is experimental',
			raw: '<model src="a.glb" autoplay loop stagemode="orbit" crossorigin="anonymous" width="1" height="1" poster="a.png">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 8,
			message: 'The "src" attribute is experimental',
			raw: 'src',
		},
		{
			severity: 'warning',
			line: 1,
			col: 20,
			message: 'The "autoplay" attribute is experimental',
			raw: 'autoplay',
		},
		{
			severity: 'warning',
			line: 1,
			col: 29,
			message: 'The "loop" attribute is experimental',
			raw: 'loop',
		},
		{
			severity: 'warning',
			line: 1,
			col: 34,
			message: 'The "stagemode" attribute is experimental',
			raw: 'stagemode',
		},
		{
			severity: 'warning',
			line: 1,
			col: 52,
			message: 'The "crossorigin" attribute is experimental',
			raw: 'crossorigin',
		},
		{
			severity: 'warning',
			line: 1,
			col: 76,
			message: 'The "width" attribute is experimental',
			raw: 'width',
		},
		{
			severity: 'warning',
			line: 1,
			col: 86,
			message: 'The "height" attribute is experimental',
			raw: 'height',
		},
		{
			severity: 'warning',
			line: 1,
			col: 97,
			message: 'The "poster" attribute is experimental',
			raw: 'poster',
		},
	]);
});

test('[no-experimental-features-027] the fencedframe element is not experimental (BCD-derived: bumping BCD can change this)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<fencedframe allow="fullscreen" sandbox="allow-scripts" width="300" height="150"></fencedframe>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-experimental-features-028] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' }, rule: true };
	expect((await mlRuleTest(rule, '<iframe credentialless></iframe>', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<Frame credentialless as="iframe"></Frame>', config)).violations).toStrictEqual([]);
});

// The bundled spec data has no attribute with `experimentalValues` / `experimentalTokens`: the fixture says why.
const valueSpecs = { '.*': fileURLToPath(new URL('value-flagged-fixture.mjs', import.meta.url)) };

describe('a value that the spec flags experimental', () => {
	test('[no-experimental-features-029] a value that experimentalValues lists is reported at the value', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode="b">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'b',
				message: 'The "b" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-030] a value that experimentalValues does not list is not reported', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode="a">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-experimental-features-031] an attribute that is experimental itself is reported once, not again for its value', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi flag="x">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 11,
				raw: 'flag',
				message: 'The "flag" attribute is experimental',
			},
		]);
	});

	test('[no-experimental-features-032] ignoreFeatures of the attribute ignores its value too', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode="b">x</mi></math>', {
			rule: { options: { ignoreFeatures: ['mi[mode]'] } },
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-experimental-features-033] experimentalValues does not judge an attribute whose value is code that is not a literal', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode={b}>x</mi></math>', {
			rule: true,
			specs: valueSpecs,
			parser: { '.*': '@markuplint/jsx-parser' },
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-experimental-features-034] a token that experimentalTokens lists is reported at the token, ASCII case-insensitively', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi tokens="old NEW\r\n  new">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 23,
				raw: 'NEW',
				message: 'The "NEW" value is experimental',
			},
			{
				severity: 'warning',
				line: 2,
				col: 3,
				raw: 'new',
				message: 'The "new" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-035] a value written with a character reference is reported where it is written', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode="&#98;">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: '&#98;',
				message: 'The "b" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-036] a literal of JSX is judged by its value and reported at the value that is written', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		const single = await mlRuleTest(rule, '<math><mi mode={"b"}>x</mi></math>', {
			rule: true,
			specs: valueSpecs,
			parser,
		});
		expect(single.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: '"b"',
				message: 'The "b" value is experimental',
			},
		]);
		const tokens = await mlRuleTest(rule, '<math><mi tokens={"old new"}>x</mi></math>', {
			rule: true,
			specs: valueSpecs,
			parser,
		});
		expect(tokens.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 19,
				raw: '"old new"',
				message: 'The "new" value is experimental',
			},
		]);
	});

	test.each([
		['b c', []],
		[' b', [{ severity: 'warning', line: 1, col: 18, raw: 'b', message: 'The "b" value is experimental' }]],
		['B ', [{ severity: 'warning', line: 1, col: 17, raw: 'B', message: 'The "B" value is experimental' }]],
	])(
		'[no-experimental-features-037] experimentalValues compares the whole value stripped of leading and trailing ASCII whitespace: %j',
		async (value, expected) => {
			const { violations } = await mlRuleTest(rule, `<math><mi mode="${value}">x</mi></math>`, {
				rule: true,
				specs: valueSpecs,
			});
			expect(violations).toStrictEqual(expected);
		},
	);

	test('[no-experimental-features-038] experimentalValues compares the whole value ASCII case-insensitively', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi mode="B">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'B',
				message: 'The "B" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-039] an attribute with no value or an empty value is not reported', async () => {
		for (const markup of ['<math><mi mode>x</mi></math>', '<math><mi mode="" tokens="">x</mi></math>']) {
			expect((await mlRuleTest(rule, markup, { rule: true, specs: valueSpecs })).violations).toStrictEqual([]);
		}
	});

	test('[no-experimental-features-040] a value of an experimental element is reported as the element is', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mo mode="b">x</mo></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 7,
				raw: '<mo mode="b">',
				message: 'The "mo" element is experimental',
			},
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'b',
				message: 'The "b" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-041] a keyword that an extended spec adds to an attribute of the bundled spec is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<link rel="stylesheet messages" href="a.css">', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 23,
				raw: 'messages',
				message: 'The "messages" value is experimental',
			},
		]);
	});

	test('[no-experimental-features-042] a value of one token that both lists have is reported once', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mi both="b">x</mi></math>', {
			rule: true,
			specs: valueSpecs,
		});
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 17,
				raw: 'b',
				message: 'The "b" value is experimental',
			},
		]);
	});
});

const patternSpecs = { '.*': fileURLToPath(new URL('../name-pattern-fixture.mjs', import.meta.url)) };

test('[no-experimental-features-043] a member of an experimental family of names is reported by its written name', async () => {
	const { violations } = await mlRuleTest(rule, '<div foo-name></div>', { rule: true, specs: patternSpecs });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			raw: 'foo-name',
			message: 'The "foo-name" attribute is experimental',
		},
	]);
});

test('[no-experimental-features-044] a key of ignoreFeatures with a family of names ignores every member', async () => {
	const ignored = await mlRuleTest(rule, '<div foo-name foo-x></div>', {
		rule: { options: { ignoreFeatures: ['div[foo-*]'] } },
		specs: patternSpecs,
	});
	expect(ignored.violations).toStrictEqual([]);
});

test('[no-experimental-features-045] the markup of DOM Localization, a proposal, is experimental', async () => {
	expect(
		(await mlRuleTest(rule, '<h1 msg="greeting" msg-username="John"></h1>', { rule: true })).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 5, message: 'The "msg" attribute is experimental', raw: 'msg' },
		{
			severity: 'warning',
			line: 1,
			col: 20,
			message: 'The "msg-username" attribute is experimental',
			raw: 'msg-username',
		},
	]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<link rel="stylesheet messages" hreftemplate="/l/:lang.msg" langavailable="ar fr" langfallback="fr">',
				{ rule: true },
			)
		).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 23, message: 'The "messages" value is experimental', raw: 'messages' },
		{
			severity: 'warning',
			line: 1,
			col: 33,
			message: 'The "hreftemplate" attribute is experimental',
			raw: 'hreftemplate',
		},
		{
			severity: 'warning',
			line: 1,
			col: 61,
			message: 'The "langavailable" attribute is experimental',
			raw: 'langavailable',
		},
		{
			severity: 'warning',
			line: 1,
			col: 83,
			message: 'The "langfallback" attribute is experimental',
			raw: 'langfallback',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<script type="messages">greeting = Hi</script>', { rule: true })).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 15, message: 'The "messages" value is experimental', raw: 'messages' },
	]);
});

test('[no-experimental-features-046] the attributes of Declarative Overscroll Actions, a proposal, are experimental', async () => {
	expect(
		(
			await mlRuleTest(rule, '<div overscrollcontainer><nav overscrollarea id="m"></nav></div>', {
				rule: true,
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The "overscrollcontainer" attribute is experimental',
			raw: 'overscrollcontainer',
		},
		{
			severity: 'warning',
			line: 1,
			col: 31,
			message: 'The "overscrollarea" attribute is experimental',
			raw: 'overscrollarea',
		},
	]);
});

test.each(['toggle-overscroll', 'show-overscroll', 'hide-overscroll'])(
	'[no-experimental-features-047] the command %s of Declarative Overscroll Actions is experimental',
	async value => {
		expect(
			(await mlRuleTest(rule, `<button commandfor="m" command="${value}">x</button>`, { rule: true })).violations,
		).toStrictEqual([
			{ severity: 'warning', line: 1, col: 33, message: `The "${value}" value is experimental`, raw: value },
		]);
	},
);

test('[no-experimental-features-048] an overscroll command is matched ASCII case-insensitively and without ASCII whitespace around it', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<button commandfor="m" command="TOGGLE-OVERSCROLL">x</button><button commandfor="m" command=" show-overscroll ">x</button>',
				{ rule: true },
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 33,
			message: 'The "TOGGLE-OVERSCROLL" value is experimental',
			raw: 'TOGGLE-OVERSCROLL',
		},
		{
			severity: 'warning',
			line: 1,
			col: 95,
			message: 'The "show-overscroll" value is experimental',
			raw: 'show-overscroll',
		},
	]);
});

test('[no-experimental-features-049] the event handlers of HTML-in-Canvas, a proposal, are experimental', async () => {
	expect(
		(await mlRuleTest(rule, '<canvas onpaint="draw()" onelementgeometryupdate="f()"></canvas>', { rule: true }))
			.violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 9, message: 'The "onpaint" attribute is experimental', raw: 'onpaint' },
		{
			severity: 'warning',
			line: 1,
			col: 26,
			message: 'The "onelementgeometryupdate" attribute is experimental',
			raw: 'onelementgeometryupdate',
		},
	]);
});

test('[no-experimental-features-050] canvas[content] and drawable keep the experimental flag of BCD', async () => {
	expect(
		(await mlRuleTest(rule, '<canvas content="drawable"><p drawable>x</p></canvas>', { rule: true })).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 9, message: 'The "content" attribute is experimental', raw: 'content' },
		{ severity: 'warning', line: 1, col: 31, message: 'The "drawable" attribute is experimental', raw: 'drawable' },
	]);
});

test('[no-experimental-features-051] defaultindeterminate, a proposal, is experimental', async () => {
	expect(
		(await mlRuleTest(rule, '<input type="checkbox" defaultindeterminate>', { rule: true })).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 24,
			message: 'The "defaultindeterminate" attribute is experimental',
			raw: 'defaultindeterminate',
		},
	]);
});

test.each([
	['<template for="a" src="/a"></template>', 'src', 19],
	['<template for="a" src="/a" crossorigin></template>', 'crossorigin', 28],
	['<template for="a" src="/a" referrerpolicy="no-referrer"></template>', 'referrerpolicy', 28],
	['<template for="a" src="/a" integrity="sha256-abc"></template>', 'integrity', 28],
	['<template for="a" src="/a" fetchpriority="low"></template>', 'fetchpriority', 28],
	['<template for="a" src="/a" sanitizer="unsafe"></template>', 'sanitizer', 28],
])(
	'[no-experimental-features-052] template include attribute, a proposal, is experimental: %s',
	async (html, name, col) => {
		const { violations } = await mlRuleTest(rule, html, { rule: true });
		expect(violations.filter(v => v.raw === name)).toStrictEqual([
			{ severity: 'warning', line: 1, col, message: `The "${name}" attribute is experimental`, raw: name },
		]);
	},
);

test.each([
	['<a href="/a" windowfeatures="split">a</a>', 14, 'windowfeatures'],
	['<area href="/a" windowfeatures="split" alt="x">', 17, 'windowfeatures'],
	['<form windowfeatures="split"></form>', 7, 'windowfeatures'],
	['<a href="/a" WINDOWFEATURES="split">a</a>', 14, 'WINDOWFEATURES'],
])('[no-experimental-features-053] windowfeatures, a proposal, is experimental: %s', async (html, col, name) => {
	const { violations } = await mlRuleTest(rule, html, { rule: true });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col,
			message: `The "${name}" attribute is experimental`,
			raw: name,
		},
	]);
});

test.each([
	['<button priority="higher">b</button>', 9, 'priority'],
	['<button hint="destructive">b</button>', 9, 'hint'],
	['<button PRIORITY="lower">b</button>', 9, 'PRIORITY'],
])(
	'[no-experimental-features-054] priority and hint of the button proposal are experimental: %s',
	async (html, col, name) => {
		const { violations } = await mlRuleTest(rule, html, { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col,
				message: `The "${name}" attribute is experimental`,
				raw: name,
			},
		]);
	},
);

test.each(['<div priority="higher"></div>', '<input type="button" hint="destructive">'])(
	'[no-experimental-features-055] priority and hint of the button proposal are not experimental features of another element: %s',
	async html => {
		expect((await mlRuleTest(rule, html, { rule: true })).violations).toStrictEqual([]);
	},
);

test.each([
	['calendar', 'gregory'],
	['datefields', 'year-month'],
	['datelength', 'short'],
	['format', 'date'],
	['hour12', ''],
	['timeprecision', 'hour'],
	['timezone', 'input'],
	['timezonestyle', 'long'],
])('[no-experimental-features-056] %s of the time proposal is experimental', async (name, value) => {
	const html = `<time ${name}="${value}">t</time>`;
	expect((await mlRuleTest(rule, html, { rule: true })).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 7, message: `The "${name}" attribute is experimental`, raw: name },
	]);
});

test.each([
	['<link import="foo" rel="stylesheet">', 7],
	['<link href="/a.css" import="foo" rel="stylesheet">', 21],
])(
	'[no-experimental-features-057] import of the module stylesheet link proposal is experimental: %s',
	async (html, col) => {
		expect((await mlRuleTest(rule, html, { rule: true })).violations).toStrictEqual([
			{ severity: 'warning', line: 1, col, message: 'The "import" attribute is experimental', raw: 'import' },
		]);
	},
);

test("[no-experimental-features-058] shadowrootreferencetarget of the reference target proposal is experimental (BCD's flag)", async () => {
	expect(
		(
			await mlRuleTest(rule, '<template shadowrootmode="open" shadowrootreferencetarget="i"></template>', {
				rule: true,
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 33,
			message: 'The "shadowrootreferencetarget" attribute is experimental',
			raw: 'shadowrootreferencetarget',
		},
	]);
});

/**
 * @see https://immersive-web.github.io/model-element/#surfacecolor-attribute
 * > If present, its value MUST be a CSS <color> as defined in [CSS-COLOR-4].
 */
test('[no-experimental-features-059] the attributes of the model element that BCD lacks are experimental by the source: surfacecolor, poster, crossorigin', async () => {
	expect(
		(await mlRuleTest(rule, '<model crossorigin="anonymous" poster="a.png" surfacecolor="red"></model>'))
			.violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "model" element is experimental',
			raw: '<model crossorigin="anonymous" poster="a.png" surfacecolor="red">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 8,
			message: 'The "crossorigin" attribute is experimental',
			raw: 'crossorigin',
		},
		{
			severity: 'warning',
			line: 1,
			col: 32,
			message: 'The "poster" attribute is experimental',
			raw: 'poster',
		},
		{
			severity: 'warning',
			line: 1,
			col: 47,
			message: 'The "surfacecolor" attribute is experimental',
			raw: 'surfacecolor',
		},
	]);
});

test.each(['img', 'video', 'audio', 'script', 'link'])(
	'[no-experimental-features-060] crossorigin is experimental only on the model element, not on %s',
	async name => {
		expect((await mlRuleTest(rule, `<${name} crossorigin="anonymous"></${name}>`)).violations).toStrictEqual([]);
	},
);

test('[no-experimental-features-061] the toolbar element, and disabled of it, are experimental', async () => {
	expect((await mlRuleTest(rule, '<toolbar><button>a</button></toolbar>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "toolbar" element is experimental',
			raw: '<toolbar>',
		},
	]);
	expect((await mlRuleTest(rule, '<toolbar disabled><button>a</button></toolbar>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "toolbar" element is experimental',
			raw: '<toolbar disabled>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 10,
			message: 'The "disabled" attribute is experimental',
			raw: 'disabled',
		},
	]);
});

test('[no-experimental-features-062] the poster element is experimental, the poster attribute of video is not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<video src="a.mp4" poster="a.jpg"><poster><img alt="x" src="a.jpg" width="1" height="1"></poster></video>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 35,
			message: 'The "poster" element is experimental',
			raw: '<poster>',
		},
	]);
});

test('[no-experimental-features-063] the menu elements and their attributes are experimental', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitem command="show-modal" commandfor="d" disabled>a</menuitem><menuitemcheckbox defaultchecked disabled>b</menuitemcheckbox></menubar><menulist></menulist><submenu></submenu></div>',
			)
		).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 6, message: 'The "menubar" element is experimental', raw: '<menubar>' },
		{
			severity: 'warning',
			line: 1,
			col: 15,
			message: 'The "menuitem" element is experimental',
			raw: '<menuitem command="show-modal" commandfor="d" disabled>',
		},
		{ severity: 'warning', line: 1, col: 25, message: 'The "command" attribute is experimental', raw: 'command' },
		{
			severity: 'warning',
			line: 1,
			col: 46,
			message: 'The "commandfor" attribute is experimental',
			raw: 'commandfor',
		},
		{ severity: 'warning', line: 1, col: 61, message: 'The "disabled" attribute is experimental', raw: 'disabled' },
		{
			severity: 'warning',
			line: 1,
			col: 82,
			message: 'The "menuitemcheckbox" element is experimental',
			raw: '<menuitemcheckbox defaultchecked disabled>',
		},
		{
			severity: 'warning',
			line: 1,
			col: 100,
			message: 'The "defaultchecked" attribute is experimental',
			raw: 'defaultchecked',
		},
		{
			severity: 'warning',
			line: 1,
			col: 115,
			message: 'The "disabled" attribute is experimental',
			raw: 'disabled',
		},
		{
			severity: 'warning',
			line: 1,
			col: 154,
			message: 'The "menulist" element is experimental',
			raw: '<menulist>',
		},
		{ severity: 'warning', line: 1, col: 175, message: 'The "submenu" element is experimental', raw: '<submenu>' },
	]);
});
