import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('non-standard elements/attributes', () => {
	test('[no-nonstandard-features-001] warns about non-standard attributes', async () => {
		// "moz-opaque" on canvas is nonStandard in spec data
		const { violations } = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
			rule: true,
		});
		expect(violations.length).toBe(1);
		expect(violations[0]?.message).toContain('"moz-opaque"');
		expect(violations[0]?.message).toContain('non-standard');
	});
});

describe('ignoreFeatures', () => {
	test('[no-nonstandard-features-002] ignore attribute by pattern', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
			rule: {
				options: {
					ignoreFeatures: ['canvas[moz-opaque]'],
				},
			},
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('default severity', () => {
	test('[no-nonstandard-features-003] severity is warning by default', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
			rule: true,
		});
		expect(violations.length).toBe(1);
		expect(violations[0]?.severity).toBe('warning');
	});
});

describe('attribute name case', () => {
	const message = 'The "MOZ-OPAQUE" attribute is non-standard';

	test('[no-nonstandard-features-004] HTML: an attribute written in upper case is the non-standard one', async () => {
		const { violations } = await mlRuleTest(rule, '<canvas MOZ-OPAQUE></canvas>', { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'MOZ-OPAQUE',
				message,
			},
		]);
	});

	test('[no-nonstandard-features-005] HTML: ignoreFeatures keys match in any spelling', async () => {
		const attrUpper = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
			rule: { options: { ignoreFeatures: ['canvas[MOZ-OPAQUE]'] } },
		});
		expect(attrUpper.violations).toStrictEqual([]);
		const elementUpper = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
			rule: { options: { ignoreFeatures: ['CANVAS[moz-opaque]'] } },
		});
		expect(elementUpper.violations).toStrictEqual([]);
		const sourceUpper = await mlRuleTest(rule, '<CANVAS MOZ-OPAQUE></CANVAS>', {
			rule: { options: { ignoreFeatures: ['canvas[moz-opaque]'] } },
		});
		expect(sourceUpper.violations).toStrictEqual([]);
		const control = await mlRuleTest(rule, '<canvas MOZ-OPAQUE></canvas>', {
			rule: { options: { ignoreFeatures: ['canvas[other]'] } },
		});
		expect(control.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'MOZ-OPAQUE',
				message,
			},
		]);
	});

	test('[no-nonstandard-features-006] HTML: the ignoreFeatures of an element replaces that of the rule, each element keeping its own', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<canvas class="a" MOZ-OPAQUE></canvas><canvas class="b" MOZ-OPAQUE></canvas><canvas class="c" MOZ-OPAQUE></canvas>',
			{
				rule: { options: { ignoreFeatures: ['canvas[moz-opaque]'] } },
				nodeRule: [
					{
						selector: '.b',
						rule: { options: { ignoreFeatures: [] } },
					},
					{
						selector: '.c',
						rule: { options: { ignoreFeatures: ['CANVAS[Moz-Opaque]'] } },
					},
				],
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 57,
				raw: 'MOZ-OPAQUE',
				message,
			},
		]);
	});

	test('[no-nonstandard-features-007] Svelte: the element part is exact and the attribute part folds', async () => {
		const parser = { '.*': '@markuplint/svelte-parser' };
		const elementUpper = await mlRuleTest(rule, '<canvas MOZ-OPAQUE></canvas>', {
			parser,
			rule: { options: { ignoreFeatures: ['CANVAS[moz-opaque]'] } },
		});
		expect(elementUpper.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'MOZ-OPAQUE',
				message,
			},
		]);
		const attrUpper = await mlRuleTest(rule, '<canvas MOZ-OPAQUE></canvas>', {
			parser,
			rule: { options: { ignoreFeatures: ['canvas[Moz-Opaque]'] } },
		});
		expect(attrUpper.violations).toStrictEqual([]);
	});

	test('[no-nonstandard-features-008] JSX: an HTML element folds the attribute names', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		const reported = await mlRuleTest(rule, '<canvas MOZ-OPAQUE />', { parser, rule: true });
		expect(reported.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 9,
				raw: 'MOZ-OPAQUE',
				message,
			},
		]);
		const ignored = await mlRuleTest(rule, '<canvas MOZ-OPAQUE />', {
			parser,
			rule: { options: { ignoreFeatures: ['canvas[moz-opaque]'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
	});
});

describe('SVG and MathML', () => {
	const svgImage = '<svg><image href="a.png" fetchpriority="high"></image></svg>';
	const mathTable = '<math><mtable columnalign="left"><mtr><mtd></mtd></mtr></mtable></math>';

	test('[no-nonstandard-features-009] SVG: an attribute that the data flags non-standard is reported', async () => {
		const { violations } = await mlRuleTest(rule, svgImage, { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 26,
				raw: 'fetchpriority',
				message: 'The "fetchpriority" attribute is non-standard',
			},
		]);
	});

	test('[no-nonstandard-features-010] MathML: an attribute that the data flags non-standard is reported', async () => {
		const { violations } = await mlRuleTest(rule, mathTable, { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 15,
				raw: 'columnalign',
				message: 'The "columnalign" attribute is non-standard',
			},
		]);
	});

	test('[no-nonstandard-features-011] MathML: an element that the data flags non-standard is reported', async () => {
		const { violations } = await mlRuleTest(rule, '<math><mfenced></mfenced></math>', { rule: true });
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 7,
				raw: '<mfenced>',
				message: 'The "mfenced" element is non-standard',
			},
		]);
	});

	test('[no-nonstandard-features-012] a standard feature of SVG and MathML is not reported', async () => {
		const svg = await mlRuleTest(rule, '<svg><image href="a.png" width="10"></image></svg>', { rule: true });
		expect(svg.violations).toStrictEqual([]);
		const math = await mlRuleTest(rule, '<math><mi mathvariant="normal">x</mi></math>', { rule: true });
		expect(math.violations).toStrictEqual([]);
	});

	test('[no-nonstandard-features-013] SVG: ignoreFeatures names the attribute by the local name of the element', async () => {
		const ignored = await mlRuleTest(rule, svgImage, {
			rule: { options: { ignoreFeatures: ['image[fetchpriority]'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
		const other = await mlRuleTest(rule, svgImage, {
			rule: { options: { ignoreFeatures: ['image[decoding]'] } },
		});
		expect(other.violations.map(v => v.raw)).toStrictEqual(['fetchpriority']);
	});

	test('[no-nonstandard-features-014] MathML: ignoreFeatures names the element by its local name', async () => {
		const ignored = await mlRuleTest(rule, '<math><mfenced></mfenced></math>', {
			rule: { options: { ignoreFeatures: ['mfenced'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
	});

	test('[no-nonstandard-features-015] MathML: ignoreFeatures names the attribute by the local name of the element', async () => {
		const ignored = await mlRuleTest(rule, mathTable, {
			rule: { options: { ignoreFeatures: ['mtable[columnalign]'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
		const other = await mlRuleTest(rule, mathTable, {
			rule: { options: { ignoreFeatures: ['mtable[rowalign]'] } },
		});
		expect(other.violations.map(v => v.raw)).toStrictEqual(['columnalign']);
	});

	test('[no-nonstandard-features-016] a name of ignoreFeatures covers the element of that name in every namespace', async () => {
		// `interestfor` is non-standard on both the HTML `a` and the SVG `a`.
		const html = '<a href="#x" interestfor="y"></a><svg><a href="#x" interestfor="y"></a></svg>';
		const reported = await mlRuleTest(rule, html, { rule: true });
		expect(reported.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 14,
				raw: 'interestfor',
				message: 'The "interestfor" attribute is non-standard',
			},
			{
				severity: 'warning',
				line: 1,
				col: 52,
				raw: 'interestfor',
				message: 'The "interestfor" attribute is non-standard',
			},
		]);
		const ignored = await mlRuleTest(rule, html, {
			rule: { options: { ignoreFeatures: ['a[interestfor]'] } },
		});
		expect(ignored.violations).toStrictEqual([]);
	});

	test('[no-nonstandard-features-017] ignoreFeatures of a nodeRule applies to an SVG or MathML element it selects', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<math><mfenced class="a"></mfenced><mfenced class="b"></mfenced></math>',
			{
				rule: true,
				nodeRule: [{ selector: '.b', rule: { options: { ignoreFeatures: ['mfenced'] } } }],
			},
		);
		expect(violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 7,
				raw: '<mfenced class="a">',
				message: 'The "mfenced" element is non-standard',
			},
		]);
	});

	test('[no-nonstandard-features-018] an authored element in MathML is reported when a pretender makes it stand for a flagged element, and not otherwise', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		const pretended = await mlRuleTest(rule, '<math><Formula /></math>', {
			parser,
			pretenders: [{ selector: 'Formula', as: 'mfenced' }],
			rule: true,
		});
		expect(pretended.violations).toStrictEqual([
			{
				severity: 'warning',
				line: 1,
				col: 7,
				raw: '<Formula />',
				message: 'The "mfenced" element is non-standard',
			},
		]);
		const plain = await mlRuleTest(rule, '<math><Formula /></math>', { parser, rule: true });
		expect(plain.violations).toStrictEqual([]);
	});
});

// The bundled spec data has no element or attribute with the flag that the tests below need,
// so they pass a spec of their own.
const specs = { '.*': fileURLToPath(new URL('flagged-fixture.mjs', import.meta.url)) };

test('[no-nonstandard-features-019] an SVG element that the spec flags non-standard is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><circle></circle></svg>', { rule: true, specs });
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			raw: '<circle>',
			message: 'The "circle" element is non-standard',
		},
	]);
});

test('[no-nonstandard-features-020] an attribute that BCD has and no specification defines (BCD-derived: bumping BCD can change this)', async () => {
	const { violations } = await mlRuleTest(rule, '<a href="/" hreftranslate="true">A</a>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 13,
			raw: 'hreftranslate',
			message: 'The "hreftranslate" attribute is non-standard',
		},
	]);
});

test('[no-nonstandard-features-021] the attributes that BCD has on SVG elements and no specification defines for them', async () => {
	// BCD-derived: SVG 2 gives `defs` and `pattern` no conditional processing attributes
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg"><defs systemLanguage="ja"></defs><pattern systemLanguage="ja"></pattern></svg>';
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations.map(v => v.raw)).toStrictEqual(['systemLanguage', 'systemLanguage']);
});

test('[no-nonstandard-features-022] SVG: `async` and `defer` of `script` that no specification defines for it (SVG 2 lists `type`, `href` and `crossorigin`; BCD cites the HTML definition)', async () => {
	const { violations } = await mlRuleTest(rule, '<svg><script async defer href="a.js"></script></svg>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 14,
			raw: 'async',
			message: 'The "async" attribute is non-standard',
		},
		{
			severity: 'warning',
			line: 1,
			col: 20,
			raw: 'defer',
			message: 'The "defer" attribute is non-standard',
		},
	]);
});

test('[no-nonstandard-features-023] HTML: `async` and `defer` of `script` are standard', async () => {
	const { violations } = await mlRuleTest(rule, '<script async defer src="a.js"></script>');
	expect(violations).toStrictEqual([]);
});

test('[no-nonstandard-features-024] HTML: `switch` of `input` and `for` of `template` are standard', async () => {
	// https://html.spec.whatwg.org/multipage/input.html#attr-input-switch
	// https://html.spec.whatwg.org/multipage/scripting.html#attr-template-for
	const html = '<input type="checkbox" switch><template for="a"></template>';
	const { violations } = await mlRuleTest(rule, html);
	expect(violations).toStrictEqual([]);
});

test('[no-nonstandard-features-025] customelementregistry is not non-standard', async () => {
	// The HTML Standard defines the attribute and BCD has no entry for it, so it takes no flag.
	// @see https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	const { violations } = await mlRuleTest(rule, '<div customelementregistry></div>');
	expect(violations).toStrictEqual([]);
});

test('[no-nonstandard-features-026] the MathML a element and its href are standard, and href of the other elements is not', async () => {
	// > The href, target, download, ping, rel, hreflang, type and referrerpolicy attributes have the same syntax and semantics as defined for the HTML <a> element.
	// @see https://w3c.github.io/mathml-core/#the-a-element
	expect((await mlRuleTest(rule, '<math><a href="/x"><mi>x</mi></a></math>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<math><mi href="/x">x</mi></math>')).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 11, message: 'The "href" attribute is non-standard', raw: 'href' },
	]);
});

test('[no-nonstandard-features-027] referrerpolicy is standard on the SVG image and script elements and non-standard on feImage', async () => {
	// SVG 2 defines the attribute for `image` and `script`; no specification defines it for `feImage`.
	// @see https://w3c.github.io/svgwg/svg2-draft/embedded.html#ImageElementReferrerpolicyAttribute
	// @see https://w3c.github.io/svgwg/svg2-draft/interact.html#ScriptElementReferrerpolicyAttribute
	const { violations } = await mlRuleTest(
		rule,
		'<svg><image href="a.png" referrerpolicy="no-referrer"></image><script href="a.js" referrerpolicy="origin"></script><filter><feImage href="a.png" referrerpolicy="origin"></feImage></filter></svg>',
		{ rule: true },
	);
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 146,
			raw: 'referrerpolicy',
			message: 'The "referrerpolicy" attribute is non-standard',
		},
	]);
});

test.each(['canvas[moz-opaque=x]', '.canvas'])(
	// The engine reports an error of a rule as the one violation of the file (its message has the stack)
	'[no-nonstandard-features-028] an ignoreFeatures key %j that is not a feature name is an error, not a key that matches nothing',
	async key => {
		const { violations } = await mlRuleTest(rule, '<canvas moz-opaque></canvas>', {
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

test('[no-nonstandard-features-029] actiontype and selection of the MathML maction element are standard', async () => {
	// > The <maction> element accepts the attributes described in Global Attributes as well as the following attributes:
	//
	// > This specification does not define any observable behavior that is specific to the actiontype and selection attributes.
	// @see https://www.w3.org/TR/mathml-core/#enlivening-expressions
	// `[no-deprecated-attr-022]` shows that both attributes are in the data.
	expect(
		(
			await mlRuleTest(
				rule,
				'<math><maction actiontype="toggle" selection="1"><mi>x</mi><mi>y</mi></maction></math>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-nonstandard-features-030] the csp attribute of iframe is standard', async () => {
	// > iframe elements have a csp attribute, which specifies the policy that an embedded document must agree to enforce upon itself.
	// @see https://w3c.github.io/webappsec-cspee/#csp-attribute
	expect((await mlRuleTest(rule, `<iframe csp="script-src 'none'"></iframe>`)).violations).toStrictEqual([]);
});

test('[no-nonstandard-features-031] the connectionallowlist attribute of iframe is non-standard', async () => {
	// A Community Group report defines it:
	// > It is not a W3C Standard nor is it on the W3C Standards Track.
	// @see https://w3c.github.io/connection-allowlists/#status
	expect(
		(await mlRuleTest(rule, '<iframe connectionallowlist="(response-origin)"></iframe>')).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 9,
			message: 'The "connectionallowlist" attribute is non-standard',
			raw: 'connectionallowlist',
		},
	]);
});

// > This specification was published by the Web Platform Incubator Community Group. It is not a W3C Standard nor is
// > it on the W3C Standards Track.
// @see https://wicg.github.io/PEPC/geolocation-element.html#status
test('[no-nonstandard-features-032] the geolocation element is non-standard by its source, the camera element is not (the camera half is BCD-derived: bumping BCD can change this)', async () => {
	expect((await mlRuleTest(rule, '<geolocation autolocate></geolocation>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "geolocation" element is non-standard',
			raw: '<geolocation autolocate>',
		},
	]);
	expect((await mlRuleTest(rule, '<camera></camera>')).violations).toStrictEqual([]);
});

// The install element is non-standard by its source (a Community Group report); its manifestid attribute, which BCD
// spells manifestId, is the same attribute, not one that BCD alone has.
// @see https://wicg.github.io/install-element/#sotd
// > This specification was published by the Web Platform Incubator Community Group. It is not a W3C Standard nor is it on the W3C Standards Track.
test('[no-nonstandard-features-033] the install element is non-standard by its source, its attributes are not (the attribute half is BCD-derived: bumping BCD can change this)', async () => {
	expect((await mlRuleTest(rule, '<install manifest="/m.json" manifestId="/a"></install>')).violations).toStrictEqual(
		[
			{
				severity: 'warning',
				line: 1,
				col: 1,
				message: 'The "install" element is non-standard',
				raw: '<install manifest="/m.json" manifestId="/a">',
			},
		],
	);
});

// @see https://www.w3.org/standards/types/#reports
// > These reports have not received formal review and are not endorsed by W3C. These reports MUST NOT be cited as W3C standards.
test('[no-nonstandard-features-034] the model element is non-standard by its source (a Community Group report), its attributes are not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<model src="a.glb" autoplay loop stagemode="orbit" crossorigin="anonymous" width="1" height="1" poster="a.png"><source src="b.glb"></model>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "model" element is non-standard',
			raw: '<model src="a.glb" autoplay loop stagemode="orbit" crossorigin="anonymous" width="1" height="1" poster="a.png">',
		},
	]);
});

// @see https://wicg.github.io/fenced-frame/#status
// > It is not a W3C Standard nor is it on the W3C Standards Track.
test('[no-nonstandard-features-035] the fencedframe element and the onfencedtreeclick attribute are non-standard by their source (a Community Group report)', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<fencedframe onfencedtreeclick="f()"></fencedframe><div onfencedtreeclick="f()"></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "fencedframe" element is non-standard',
			raw: '<fencedframe onfencedtreeclick="f()">',
		},
		{
			severity: 'warning',
			line: 1,
			col: 14,
			message: 'The "onfencedtreeclick" attribute is non-standard',
			raw: 'onfencedtreeclick',
		},
		{
			severity: 'warning',
			line: 1,
			col: 57,
			message: 'The "onfencedtreeclick" attribute is non-standard',
			raw: 'onfencedtreeclick',
		},
	]);
});

test('[no-nonstandard-features-036] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' }, rule: true };
	expect((await mlRuleTest(rule, '<canvas moz-opaque></canvas>', config)).violations.length).toBe(1);
	expect((await mlRuleTest(rule, '<Canvas moz-opaque as="canvas"></Canvas>', config)).violations).toStrictEqual([]);
});

test('[no-nonstandard-features-037] a member of a non-standard family of names is reported by its written name, and a key of ignoreFeatures with the family ignores every member', async () => {
	const specs = { '.*': fileURLToPath(new URL('../name-pattern-fixture.mjs', import.meta.url)) };
	const { violations } = await mlRuleTest(rule, '<div ns-name></div>', { rule: true, specs });
	expect(violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 6, raw: 'ns-name', message: 'The "ns-name" attribute is non-standard' },
	]);
	const ignored = await mlRuleTest(rule, '<div ns-name ns-x></div>', {
		rule: { options: { ignoreFeatures: ['div[ns-*]'] } },
		specs,
	});
	expect(ignored.violations).toStrictEqual([]);
});

test('[no-nonstandard-features-038] canvas[content] and drawable keep the non-standard flag of BCD; the event handlers of HTML-in-Canvas have none', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<canvas content="drawable" onpaint="draw()" onelementgeometryupdate="f()"><p drawable>x</p></canvas>',
			)
		).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 9, message: 'The "content" attribute is non-standard', raw: 'content' },
		{ severity: 'warning', line: 1, col: 78, message: 'The "drawable" attribute is non-standard', raw: 'drawable' },
	]);
});

test('[no-nonstandard-features-039] defaultindeterminate, a proposal of the HTML Standard, is not non-standard', async () => {
	expect((await mlRuleTest(rule, '<input type="checkbox" defaultindeterminate>')).violations).toStrictEqual([]);
});

test('[no-nonstandard-features-040] the template include attributes, a proposal, are not non-standard', async () => {
	expect(
		(await mlRuleTest(rule, '<template for="a" src="/a" crossorigin sanitizer="unsafe"></template>')).violations,
	).toStrictEqual([]);
});

test('[no-nonstandard-features-041] windowfeatures, a proposal of the HTML Standard, is not non-standard', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<a href="/a" windowfeatures="popup">a</a><area href="/a" windowfeatures="popup" alt="x"><form windowfeatures="popup"></form>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-nonstandard-features-042] priority and hint, a proposal of the HTML Standard, stay unreported as non-standard', async () => {
	expect(
		(await mlRuleTest(rule, '<button hint="destructive" priority="higher">b</button>')).violations,
	).toStrictEqual([]);
});

test('[no-nonstandard-features-043] three of the formatting attributes of the time proposal stay unreported as non-standard', async () => {
	expect(
		(await mlRuleTest(rule, '<time datetime="2026-06-17" format="date" datefields="year-month" hour12>t</time>'))
			.violations,
	).toStrictEqual([]);
});

test('[no-nonstandard-features-044] regression pin: import, a proposal of the HTML Standard, is not reported as non-standard', async () => {
	expect((await mlRuleTest(rule, '<link import="foo" rel="stylesheet">')).violations).toStrictEqual([]);
});

test("[no-nonstandard-features-045] shadowrootreferencetarget is non-standard while its pull request is not merged (BCD's flag)", async () => {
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
			message: 'The "shadowrootreferencetarget" attribute is non-standard',
			raw: 'shadowrootreferencetarget',
		},
	]);
});

test('[no-nonstandard-features-046] surfacecolor of the model element is not flagged by itself: the element is non-standard', async () => {
	expect((await mlRuleTest(rule, '<model src="a.glb" surfacecolor="red"></model>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The "model" element is non-standard',
			raw: '<model src="a.glb" surfacecolor="red">',
		},
	]);
});

// A regression pin: the toolbar element is a proposal on its way into the HTML Standard, not a Community Group report only
test('[no-nonstandard-features-047] the toolbar element is not non-standard', async () => {
	expect((await mlRuleTest(rule, '<toolbar disabled><button>a</button></toolbar>')).violations).toStrictEqual([]);
});

// A regression pin: the poster element is a change to the HTML Standard itself, not a Community Group report
test('[no-nonstandard-features-048] regression pin: the poster element is not non-standard', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<video src="a.mp4"><poster><img alt="x" src="a" width="1" height="1"></poster></video>',
			)
		).violations,
	).toStrictEqual([]);
});

// A regression pin: the menu elements are a change to the HTML Standard itself, not a Community Group report
test('[no-nonstandard-features-049] regression pin: the menu elements are not non-standard', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitem command="show-modal" commandfor="d" disabled>a</menuitem></menubar></div>',
			)
		).violations,
	).toStrictEqual([]);
});
