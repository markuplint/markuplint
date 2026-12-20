import { describe, expect, test } from 'vitest';

import type { AttributeEntry, BCDNode, Categories, ElementLike } from './bcd.ts';

import {
	applyBCD,
	fromBCDKey,
	handWrittenExperimentalThatBCDHas,
	loadBCD,
	lookupAttributeStatus,
	readSignals,
	readStatus,
	resolveFlags,
	toBCDKey,
} from './bcd.ts';

const standard = { deprecated: false, experimental: false, standard_track: true };

/**
 * @param status - The `status` block of a feature
 * @returns A BCD node with that status
 */
function feature(status: Partial<typeof standard> = {}, children: Record<string, BCDNode> = {}): BCDNode {
	return { __compat: { status: { ...standard, ...status } }, ...children };
}

const bcd: BCDNode = {
	html: {
		elements: {
			a: feature(
				{},
				{
					ping: feature(),
					// the global `focusgroup` is non-standard and experimental, and on `a` it is not
					focusgroup: feature(),
					foo: feature(),
					attributionsrc: feature({ standard_track: false, experimental: true }),
					// not an attribute: a feature of the element
					text_fragments: feature(),
				},
			),
			img: feature(
				{},
				{
					loading: feature({ experimental: true }),
					border: feature({ deprecated: true, standard_track: false, experimental: true }),
				},
			),
			marquee: feature({ deprecated: true }, { behavior: feature({ deprecated: true, standard_track: false }) }),
			selectedcontent: feature({ experimental: true }),
		},
		global_attributes: {
			focusgroup: feature({ standard_track: false, experimental: true }),
			title: feature(),
			part: feature(),
			data_attributes: feature(),
		},
	},
	svg: {
		elements: {
			a: feature({}, { xlink_href: feature({ deprecated: true }) }),
			image: feature({}, { decoding: feature({ standard_track: false }) }),
		},
		global_attributes: {
			clip: feature({ deprecated: true }),
			xml_lang: feature({ deprecated: true }),
		},
	},
	mathml: {
		elements: {
			mi: feature(),
			mfrac: feature({}, { numalign: feature({ deprecated: true, standard_track: false }) }),
		},
		global_attributes: { href: feature({ standard_track: false, deprecated: true }) },
	},
};

describe('toBCDKey and fromBCDKey', () => {
	test.each([
		['xlink:href', 'xlink_href'],
		['xml:lang', 'xml_lang'],
		['viewBox', 'viewBox'],
		['aria-label', 'aria-label'],
	])('%s is %s in BCD', (name, key) => {
		expect(toBCDKey(name)).toBe(key);
		expect(fromBCDKey(key)).toBe(name);
	});

	test.each(['__compat', 'text_fragments', 'data_attributes', 'type_checkbox', ''])('%s is not an attribute', key => {
		expect(fromBCDKey(key)).toBeNull();
	});
});

describe('readStatus', () => {
	test('reads nothing of a feature that BCD does not have', () => {
		expect(readStatus()).toBeUndefined();
		expect(readStatus({})).toBeUndefined();
	});

	test('writes a flag as true or not at all', () => {
		expect(readStatus(feature())).toStrictEqual({});
		expect(readStatus(feature({ experimental: true }))).toStrictEqual({ experimental: true });
		expect(readStatus(feature({ deprecated: true }))).toStrictEqual({ deprecated: true });
	});

	test('a feature that is not on the standards track is non-standard', () => {
		expect(readStatus(feature({ standard_track: false }))).toStrictEqual({ nonStandard: true });
	});
});

/**
 * BCD spells a few attributes of HTML in camelCase (`manifestId` of `install`), which HTML lowercases; SVG keeps the
 * case of its attributes (`viewBox`).
 */
const cased: BCDNode = {
	html: {
		elements: {
			install: feature(
				{ experimental: true },
				{ manifest: feature({ experimental: true }), manifestId: feature({ experimental: true }) },
			),
		},
		global_attributes: { fooBar: feature({ experimental: true }) },
	},
	svg: {
		elements: { svg: feature({}, { viewBox: feature({ experimental: true }) }) },
		global_attributes: { tabIndex: feature({ experimental: true }) },
	},
};

describe('the case of the BCD key of an attribute', () => {
	test('an attribute of an HTML element matches its key ASCII case-insensitively', () => {
		expect(lookupAttributeStatus(cased, 'html', 'install', 'manifestid')).toStrictEqual({ experimental: true });
		expect(lookupAttributeStatus(cased, 'html', 'install', 'foobar')).toStrictEqual({ experimental: true });
	});

	test('an attribute of an SVG element matches its key exactly', () => {
		expect(lookupAttributeStatus(cased, 'svg', 'svg', 'viewBox')).toStrictEqual({ experimental: true });
		expect(lookupAttributeStatus(cased, 'svg', 'svg', 'viewbox')).toBeUndefined();
		expect(lookupAttributeStatus(cased, 'svg', 'svg', 'tabindex')).toBeUndefined();
	});

	test('an attribute that the sources spell in lowercase takes the flags of its camelCase key, and is not added twice', () => {
		const specs: ElementLike[] = [{ name: 'install', attributes: { manifest: {}, manifestid: {} } }];
		expect(applyBCD(specs, {}, cased, {}).specs[0]?.attributes).toStrictEqual({
			manifest: { experimental: true },
			manifestid: { experimental: true },
		});
	});

	test('an HTML global attribute that the categories spell in lowercase takes the flags of its camelCase key', () => {
		const { globalAttrs } = applyBCD([], { '#HTMLGlobalAttrs': { foobar: {} } }, cased, {});
		expect(globalAttrs).toStrictEqual({ '#HTMLGlobalAttrs': { foobar: { experimental: true } } });
	});

	test('an attribute that a category gives in lowercase takes the flags of the camelCase key of the element', () => {
		const bcdOfDiv: BCDNode = {
			html: { elements: { div: feature({}, { fooBar: feature({ experimental: true }) }) } },
		};
		const specs: ElementLike[] = [{ name: 'div', globalAttrs: { '#HTMLGlobalAttrs': true } }];
		const result = applyBCD(specs, { '#HTMLGlobalAttrs': { foobar: {} } }, bcdOfDiv, {});
		expect(result.specs[0]?.attributes).toStrictEqual({ foobar: { experimental: true } });
		expect(result.globalAttrs).toStrictEqual({ '#HTMLGlobalAttrs': { foobar: {} } });
	});

	test('an element takes back the flag that a camelCase global key gave the category, by its own camelCase key', () => {
		const bcdOfDiv: BCDNode = {
			html: {
				elements: { div: feature({}, { fooBar: feature() }) },
				global_attributes: { fooBar: feature({ experimental: true }) },
			},
		};
		const specs: ElementLike[] = [{ name: 'div', globalAttrs: { '#HTMLGlobalAttrs': true } }];
		const result = applyBCD(specs, { '#HTMLGlobalAttrs': { foobar: {} } }, bcdOfDiv, {});
		expect(result.specs[0]?.attributes).toStrictEqual({ foobar: { experimental: false } });
		expect(result.globalAttrs).toStrictEqual({ '#HTMLGlobalAttrs': { foobar: { experimental: true } } });
	});

	test('the case of a non-ASCII letter is not folded', () => {
		// U+212A KELVIN SIGN lowercases to "k" by `String#toLowerCase`, not by the HTML parser
		expect(lookupAttributeStatus(cased, 'html', 'install', 'manifest\u212Aid')).toBeUndefined();
	});

	test('an SVG attribute that differs in case from its key is another attribute', () => {
		const specs: ElementLike[] = [{ name: 'svg:svg', attributes: { viewbox: {} } }];
		expect(applyBCD(specs, {}, cased, {}).specs[0]?.attributes).toStrictEqual({
			viewbox: {},
		});
	});
});

describe('lookupAttributeStatus', () => {
	test('reads the attribute of the element by its direct path', () => {
		expect(lookupAttributeStatus(bcd, 'html', 'img', 'loading')).toStrictEqual({ experimental: true });
		expect(lookupAttributeStatus(bcd, 'svg', 'a', 'xlink:href')).toStrictEqual({ deprecated: true });
	});

	test('falls back to the global attributes of the namespace, and to nothing else', () => {
		expect(lookupAttributeStatus(bcd, 'html', 'img', 'focusgroup')).toStrictEqual({
			nonStandard: true,
			experimental: true,
		});
		// `ping` is the attribute of `a`, not of `img`: no other element is looked at
		expect(lookupAttributeStatus(bcd, 'html', 'img', 'ping')).toBeUndefined();
		// the global attributes of HTML are not those of SVG
		expect(lookupAttributeStatus(bcd, 'svg', 'a', 'focusgroup')).toBeUndefined();
	});

	test('an element that BCD lacks falls back to the global attributes of the namespace', () => {
		expect(lookupAttributeStatus(bcd, 'html', 'unknown-element', 'title')).toStrictEqual({});
	});

	test('an attribute that BCD has nowhere has no status', () => {
		expect(lookupAttributeStatus(bcd, 'html', 'unknown-element', 'nope')).toBeUndefined();
	});

	test('a namespace that the BCD tree lacks has no status', () => {
		expect(lookupAttributeStatus({}, 'svg', 'a', 'x')).toBeUndefined();
	});

	test('reads the real BCD that is installed', async () => {
		// A change of the shape of BCD, which the fixtures above cannot show
		const real = await loadBCD();
		expect(lookupAttributeStatus(real, 'html', 'img', 'src')).toBeDefined();
		expect(lookupAttributeStatus(real, 'html', 'marquee', 'behavior')).toMatchObject({ deprecated: true });
	});
});

describe('resolveFlags', () => {
	test('takes the flags of BCD for an attribute that no specification flags', () => {
		expect(resolveFlags({}, { experimental: true, nonStandard: true })).toStrictEqual({
			experimental: true,
			nonStandard: true,
		});
	});

	test('does not add the flags of BCD to an attribute that the specification flags', () => {
		const status = { deprecated: true, nonStandard: true, experimental: true } as const;
		// `obsolete` stays on the entry itself: only the flags of BCD's three are decided here
		expect(resolveFlags({ obsolete: true }, status)).toStrictEqual({});
		expect(resolveFlags({ deprecated: true }, status)).toStrictEqual({ deprecated: true });
	});

	test('an attribute that the specification deprecates for some elements takes no flag of BCD', () => {
		const status = { deprecated: true, nonStandard: true, experimental: true } as const;
		expect(resolveFlags({ deprecatedWhen: "[type='number' i]" }, status)).toStrictEqual({});
	});

	test('keeps a hand-written flag that BCD lacks', () => {
		expect(resolveFlags({ nonStandard: true }, {})).toStrictEqual({ nonStandard: true });
		expect(resolveFlags({ nonStandard: true })).toStrictEqual({ nonStandard: true });
	});

	test('a flag written as false is not overridden by BCD', () => {
		expect(resolveFlags({ experimental: false }, { experimental: true })).toStrictEqual({});
		expect(resolveFlags({ deprecated: false }, { deprecated: true })).toStrictEqual({});
	});

	test('keeps a hand-written flag next to a flag that the specification gives', () => {
		expect(resolveFlags({ obsolete: true, nonStandard: true }, { nonStandard: true })).toStrictEqual({
			nonStandard: true,
		});
	});
});

describe('applyBCD', () => {
	const globals = () => ({
		'#HTMLGlobalAttrs': { title: {}, focusgroup: {} },
		'#SVGCoreAttrs': { 'xml:lang': {} },
		'#MathMLGlobalAttrs': {},
		'#ARIAAttrs': { 'aria-label': {} },
	});

	test('flags an element and its attributes from BCD', () => {
		const specs: ElementLike[] = [
			{ name: 'selectedcontent', attributes: {} },
			{ name: 'img', attributes: { loading: {}, alt: {}, border: { deprecated: true } } },
		];
		const result = applyBCD(specs, globals(), bcd, {});
		expect(result.specs[0]?.experimental).toBe(true);
		expect(result.specs[1]?.attributes).toStrictEqual({
			loading: { experimental: true },
			alt: {},
			border: { deprecated: true },
		});
	});

	test.each([[{ deprecated: true }], [{ obsolete: true }], [{ deprecatedWhen: "[alt='']" }]])(
		'a flag that a specification defines wins over BCD (%o)',
		entry => {
			// BCD says `border` is deprecated, experimental and not on the standards track: none of it is added
			const specs: ElementLike[] = [{ name: 'img', attributes: { border: entry } }];
			expect(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes?.border).toStrictEqual(entry);
		},
	);

	test('a hand-written non-standard flag stays on an attribute that BCD has on the standards track', () => {
		const specs: ElementLike[] = [{ name: 'a', attributes: { ping: { nonStandard: true } } }];
		expect(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes?.ping).toStrictEqual({ nonStandard: true });
	});

	test('an element takes back the flags that BCD gave the global attribute, where BCD says otherwise of the element', () => {
		const specs: ElementLike[] = [
			{ name: 'a', globalAttrs: { '#HTMLGlobalAttrs': ['focusgroup'] }, attributes: {} },
			{ name: 'img', globalAttrs: { '#HTMLGlobalAttrs': ['focusgroup'] }, attributes: {} },
		];
		const { specs: result } = applyBCD(specs, globals(), bcd, {});
		// BCD has `focusgroup` for `a`, with no flag
		expect(result[0]?.attributes?.focusgroup).toStrictEqual({ nonStandard: false, experimental: false });
		// BCD has none for `img`: the global attribute's flags stand, and nothing is written
		expect(result[1]?.attributes?.focusgroup).toBeUndefined();
	});

	test('an element that selects a category by a list of names takes no attribute that BCD would add only with a decision', () => {
		const specs: ElementLike[] = [
			{ name: 'svg:a', globalAttrs: { '#SVGCoreAttrs': ['xml:lang'] }, attributes: {} },
		];
		const [a] = applyBCD(specs, globals(), bcd, {}).specs;
		expect(a?.globalAttrs?.['#SVGCoreAttrs']).toStrictEqual(['xml:lang']);
		// an element that selects the whole category has them without a list
		const whole: ElementLike[] = [{ name: 'svg:a', globalAttrs: { '#SVGCoreAttrs': true }, attributes: {} }];
		expect(applyBCD(whole, globals(), bcd, {}).specs[0]?.globalAttrs?.['#SVGCoreAttrs']).toBe(true);
	});

	test('a flag written as false in a source stays in the output', () => {
		const specs: ElementLike[] = [{ name: 'img', attributes: { loading: { experimental: false } } }];
		expect(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes?.loading).toStrictEqual({
			experimental: false,
		});
	});

	test('an element does not take back a flag that is written in the sources', () => {
		const g = { ...globals(), '#HTMLGlobalAttrs': { foo: { nonStandard: true as const } } };
		const specs: ElementLike[] = [{ name: 'a', globalAttrs: { '#HTMLGlobalAttrs': ['foo'] }, attributes: {} }];
		// BCD has `foo` for `a` as standard, and the category says non-standard by hand
		expect(applyBCD(specs, g, bcd, {}).specs[0]?.attributes?.foo).toBeUndefined();
	});

	test('a category entry that carries a flag of the specification takes nothing from BCD', () => {
		const g = { ...globals(), '#HTMLGlobalAttrs': { focusgroup: { obsolete: true as const } } };
		expect(applyBCD([], g, bcd, {}).globalAttrs['#HTMLGlobalAttrs']?.focusgroup).toStrictEqual({ obsolete: true });
	});

	test('MathML elements are looked up in the mathml namespace', () => {
		const specs: ElementLike[] = [
			{ name: 'mml:mfrac', attributes: {} },
			{ name: 'mml:mi', attributes: { numalign: {} } },
		];
		const result = applyBCD(specs, globals(), bcd, {});
		expect(result.specs[0]?.attributes).toStrictEqual({});
		// `numalign` is not an attribute of `mi` in BCD: the entry is left as it is
		expect(result.specs[1]?.attributes).toStrictEqual({ numalign: {} });
	});

	test('an obsolete element takes no flag of BCD, and nor do its attributes', () => {
		const specs: ElementLike[] = [{ name: 'marquee', obsolete: true, attributes: { behavior: {} } }];
		const [marquee] = applyBCD(specs, globals(), bcd, {}).specs;
		expect(marquee?.deprecated).toBeUndefined();
		expect(marquee?.attributes).toStrictEqual({ behavior: {} });
	});

	test('an attribute that BCD flags for the element and that a category gives it is written as a flagged entry', () => {
		// `ping` is known through the category and BCD has nothing to say of it; `attributionsrc` is flagged
		const g = { ...globals(), '#HTMLLinkAndFetchingAttrs': { ping: {}, attributionsrc: {} } };
		const specs: ElementLike[] = [
			{ name: 'a', globalAttrs: { '#HTMLLinkAndFetchingAttrs': true }, attributes: {} },
		];
		const attributes = applyBCD(specs, g, bcd, {}).specs[0]?.attributes;
		expect(attributes?.attributionsrc).toStrictEqual({ nonStandard: true, experimental: true });
		expect(attributes?.ping).toBeUndefined();
	});

	test('does not repeat on the element a flag that the entry of the category already carries', () => {
		// BCD says `xlink:href` of `a` is deprecated, and the category says so too
		const g = { ...globals(), '#XLinkAttrs': { 'xlink:href': { deprecated: true as const } } };
		const specs = [{ name: 'svg:a', globalAttrs: { '#XLinkAttrs': true as const }, attributes: {} }];
		expect(applyBCD(specs, g, bcd, {}).specs[0]?.attributes).toStrictEqual({});
	});

	test('an attribute that BCD has and that the sources lack is not added without a decision', () => {
		const specs = [{ name: 'svg:image', attributes: {} }];
		expect(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes).toStrictEqual({});
	});

	test('an attribute that BCD has and the sources lack is not added with its vendor deprecation without a decision', () => {
		const specs = [{ name: 'svg:a', attributes: {} }];
		expect(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes).toStrictEqual({});
	});

	test('a feature that is not an attribute is never added', () => {
		const specs = [{ name: 'a', attributes: {} }];
		const names = Object.keys(applyBCD(specs, globals(), bcd, {}).specs[0]?.attributes ?? {});
		expect(names).not.toContain('text_fragments');
		expect(names).not.toContain('__compat');
	});

	test('flags the attributes of a category from the global attributes of its namespace', () => {
		const { globalAttrs } = applyBCD([], globals(), bcd, {});
		expect(globalAttrs['#HTMLGlobalAttrs']?.focusgroup).toStrictEqual({ nonStandard: true, experimental: true });
		expect(globalAttrs['#HTMLGlobalAttrs']?.title).toStrictEqual({});
		expect(globalAttrs['#SVGCoreAttrs']?.['xml:lang']).toStrictEqual({ deprecated: true });
		expect(globalAttrs['#ARIAAttrs']?.['aria-label']).toStrictEqual({});
	});

	test('a global attribute that BCD has and the categories lack is not added to the category of its namespace without a decision', () => {
		const { globalAttrs } = applyBCD([], globals(), bcd, {});
		expect(globalAttrs['#HTMLGlobalAttrs']?.part).toBeUndefined();
		expect(Object.keys(globalAttrs['#HTMLGlobalAttrs'] ?? {})).not.toContain('data_attributes');
		expect(globalAttrs['#SVGCoreAttrs']?.clip).toBeUndefined();
		expect(globalAttrs['#MathMLGlobalAttrs']?.href).toBeUndefined();
	});

	test('does not change what it is given', () => {
		const specs: ElementLike[] = [
			{ name: 'img', attributes: { loading: {} } },
			{ name: 'selectedcontent', attributes: {} },
		];
		const given = globals();
		const before = structuredClone({ specs, given });
		applyBCD(specs, given, bcd, {});
		expect({ specs, given }).toStrictEqual(before);
	});

	test('is idempotent: what it gives, given again, does not change', () => {
		const specs: ElementLike[] = [
			{ name: 'img', attributes: { loading: {}, border: { deprecated: true } } },
			{ name: 'svg:a', attributes: {} },
		];
		const once = applyBCD(specs, globals(), bcd, {});
		const again = applyBCD(once.specs, once.globalAttrs, bcd, {});
		expect({ specs: again.specs, globalAttrs: again.globalAttrs }).toStrictEqual({
			specs: once.specs,
			globalAttrs: once.globalAttrs,
		});
	});
});

describe('applyBCD: the decisions of whether a key of BCD is an attribute', () => {
	const entry = (verdict: 'attribute' | 'not-attribute') => ({
		verdict,
		reason: 'because',
		sources: ['https://example.com/'],
	});
	const globals = () => ({ '#HTMLGlobalAttrs': { title: {} }, '#SVGCoreAttrs': {}, '#MathMLGlobalAttrs': {} });

	test('a key that is decided to be an attribute is added as non-standard, with the flags of BCD', () => {
		const review = {
			'svg.elements.image.decoding': entry('attribute'),
			'svg.elements.a.xlink_href': entry('attribute'),
			'mathml.elements.mfrac.numalign': entry('attribute'),
		};
		const specs: ElementLike[] = [
			{ name: 'svg:image', attributes: {} },
			{ name: 'svg:a', attributes: {} },
			{ name: 'mml:mfrac', attributes: {} },
		];
		const result = applyBCD(specs, globals(), bcd, review);
		expect(result.specs[0]?.attributes).toStrictEqual({ decoding: { nonStandard: true } });
		expect(result.specs[1]?.attributes).toStrictEqual({ 'xlink:href': { nonStandard: true, deprecated: true } });
		expect(result.specs[2]?.attributes).toStrictEqual({ numalign: { nonStandard: true, deprecated: true } });
	});

	test('a decided SVG attribute that differs in case from one that the sources have is added beside it', () => {
		const specs: ElementLike[] = [{ name: 'svg:svg', attributes: { viewbox: {} } }];
		const review = { 'svg.elements.svg.viewBox': entry('attribute') };
		expect(applyBCD(specs, {}, cased, review).specs[0]?.attributes).toStrictEqual({
			viewbox: {},
			viewBox: { experimental: true, nonStandard: true },
		});
	});

	test('a global key that is decided not to be an attribute is a candidate and is not added', () => {
		const review = { 'html.global_attributes.fooBar': entry('not-attribute') };
		const result = applyBCD([], { '#HTMLGlobalAttrs': {} }, cased, review);
		expect(result.globalAttrs).toStrictEqual({ '#HTMLGlobalAttrs': {} });
		expect(result.candidates.map(candidate => candidate.key)).toContain('html.global_attributes.fooBar');
	});

	test('a key that is decided not to be an attribute is not added', () => {
		const specs: ElementLike[] = [{ name: 'svg:image', attributes: {} }];
		const review = { 'svg.elements.image.decoding': entry('not-attribute') };
		expect(applyBCD(specs, globals(), bcd, review).specs[0]?.attributes).toStrictEqual({});
	});

	test('a decision covers the key of one element only', () => {
		const specs: ElementLike[] = [
			{ name: 'a', attributes: {} },
			{ name: 'svg:a', attributes: {} },
		];
		const review = { 'svg.elements.a.xlink_href': entry('attribute') };
		const [html, svg] = applyBCD(specs, globals(), bcd, review).specs;
		expect(Object.keys(html?.attributes ?? {})).not.toContain('xlink:href');
		expect(Object.keys(svg?.attributes ?? {})).toContain('xlink:href');
	});

	test('a global attribute that is decided to be an attribute is added to the category of its namespace, and an element that selects the category by a list takes it', () => {
		const review = {
			'html.global_attributes.part': entry('attribute'),
			'svg.global_attributes.clip': entry('attribute'),
			'mathml.global_attributes.href': entry('attribute'),
		};
		const specs: ElementLike[] = [
			{ name: 'svg:a', globalAttrs: { '#SVGCoreAttrs': ['xml:lang'] }, attributes: {} },
		];
		const { globalAttrs, specs: result } = applyBCD(specs, globals(), bcd, review);
		expect(globalAttrs['#HTMLGlobalAttrs']?.part).toStrictEqual({ nonStandard: true });
		expect(globalAttrs['#SVGCoreAttrs']?.clip).toStrictEqual({ nonStandard: true, deprecated: true });
		expect(globalAttrs['#MathMLGlobalAttrs']?.href).toStrictEqual({ nonStandard: true, deprecated: true });
		expect(result[0]?.globalAttrs?.['#SVGCoreAttrs']).toStrictEqual(['xml:lang', 'clip']);
	});

	test('reports every key that the sources lack as a candidate, the decided ones included', () => {
		const specs: ElementLike[] = [{ name: 'svg:image', attributes: {} }];
		const { candidates } = applyBCD(specs, globals(), bcd, { 'svg.elements.image.decoding': entry('attribute') });
		expect(candidates).toContainEqual({
			key: 'svg.elements.image.decoding',
			name: 'decoding',
			element: 'svg:image',
			namespace: 'svg',
		});
		expect(candidates).toContainEqual({
			key: 'html.global_attributes.part',
			name: 'part',
			element: null,
			namespace: 'html',
		});
	});

	test('is idempotent with the decisions: what it gives, given again, does not change', () => {
		const review = {
			'svg.elements.a.xlink_href': entry('attribute'),
			'svg.global_attributes.clip': entry('attribute'),
		};
		const specs: ElementLike[] = [
			{ name: 'svg:a', globalAttrs: { '#SVGCoreAttrs': ['xml:lang'] }, attributes: {} },
		];
		const once = applyBCD(specs, globals(), bcd, review);
		expect(once.specs[0]?.attributes).toHaveProperty(['xlink:href']);
		const again = applyBCD(once.specs, once.globalAttrs, bcd, review);
		expect({ specs: again.specs, globalAttrs: again.globalAttrs }).toStrictEqual({
			specs: once.specs,
			globalAttrs: once.globalAttrs,
		});
	});

	test('does not report a key that the sources have', () => {
		const specs: ElementLike[] = [{ name: 'img', attributes: { loading: {} } }];
		const keys = applyBCD(specs, globals(), bcd, {}).candidates.map(candidate => candidate.key);
		expect(keys).not.toContain('html.elements.img.loading');
	});
});

describe('handWrittenExperimentalThatBCDHas', () => {
	const none = {};
	test.each<[string, ElementLike[], Record<string, Record<string, Record<string, unknown>>>, string[]]>([
		['an element', [{ name: 'selectedcontent', experimental: true }], none, ['selectedcontent']],
		[
			'an attribute of an element',
			[{ name: 'img', attributes: { loading: { experimental: true } } }],
			none,
			['img[loading]'],
		],
		[
			'an attribute of an element that BCD has among the global attributes of its namespace',
			[{ name: 'img', attributes: { part: { experimental: true } } }],
			none,
			['img[part]'],
		],
		[
			'an entry of a global category',
			[],
			{ '#HTMLGlobalAttrs': { title: { experimental: true } } },
			['#HTMLGlobalAttrs[title]'],
		],
		[
			'an entry of a category, by the BCD key of its name',
			[],
			{ '#SVGCoreAttrs': { 'xml:lang': { experimental: true } } },
			['#SVGCoreAttrs[xml:lang]'],
		],
		[
			'an entry of an element category that an element selects, by the attribute of that element',
			[{ name: 'a', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['ping'] } }],
			{ '#HTMLLinkAndFetchingAttrs': { ping: { experimental: true } } },
			['#HTMLLinkAndFetchingAttrs[ping]'],
		],
		[
			'an entry of a global category that BCD has for an element that selects it only',
			[{ name: 'img', globalAttrs: { '#HTMLGlobalAttrs': true } }],
			{ '#HTMLGlobalAttrs': { loading: { experimental: true } } },
			['#HTMLGlobalAttrs[loading]'],
		],
		[
			'an attribute whatever BCD says of experimental: BCD decides the flag once it has the feature',
			[{ name: 'a', attributes: { ping: { experimental: true } } }],
			none,
			['a[ping]'],
		],
		[
			'SVG in its own namespace',
			[{ name: 'svg:image', attributes: { decoding: { experimental: true } } }],
			{ '#SVGCoreAttrs': { clip: { experimental: true } } },
			['#SVGCoreAttrs[clip]', 'svg:image[decoding]'],
		],
		['MathML in its own namespace', [{ name: 'mml:mi', experimental: true }], none, ['mml:mi']],
	])('names a hand-written experimental of %s that BCD has', (_, specs, categories, expected) => {
		expect(handWrittenExperimentalThatBCDHas(specs, categories as Categories, bcd)).toStrictEqual(expected);
	});

	test('names an entry of a category once, though BCD has it among the global attributes and for each element', () => {
		const specs: ElementLike[] = [
			{ name: 'a', globalAttrs: { '#HTMLGlobalAttrs': true } },
			{ name: 'img', globalAttrs: { '#HTMLGlobalAttrs': ['focusgroup'] } },
		];
		const categories = { '#HTMLGlobalAttrs': { focusgroup: { experimental: true } } };
		expect(handWrittenExperimentalThatBCDHas(specs, categories, bcd)).toStrictEqual([
			'#HTMLGlobalAttrs[focusgroup]',
		]);
	});

	test('matches the name of an HTML attribute ASCII case-insensitively, as applyBCD does', () => {
		const specs: ElementLike[] = [
			{
				name: 'install',
				attributes: { manifestid: { experimental: true } },
				globalAttrs: { '#HTMLGlobalAttrs': true },
			},
		];
		const categories = { '#HTMLGlobalAttrs': { foobar: { experimental: true } } };
		expect(handWrittenExperimentalThatBCDHas(specs, categories, cased)).toStrictEqual([
			'#HTMLGlobalAttrs[foobar]',
			'install[manifestid]',
		]);
	});

	test.each<[string, ElementLike[], Record<string, Record<string, Record<string, unknown>>>]>([
		[
			'a feature that BCD does not have',
			[{ name: 'toolbar', experimental: true, attributes: { orientation: { experimental: true } } }],
			none,
		],
		[
			'an attribute that BCD does not have of an element that it has',
			[{ name: 'img', attributes: { priority: { experimental: true } } }],
			none,
		],
		[
			// BCD has `title` among the global attributes of HTML only, as it has `elementtiming`
			'a copy in SVG and MathML of a global attribute that BCD has for HTML only',
			[],
			{
				'#SVGCoreAttrs': { title: { experimental: true } },
				'#MathMLGlobalAttrs': { title: { experimental: true } },
			},
		],
		[
			'an entry that carries no hand-written experimental, or carries it as false',
			[{ name: 'img', attributes: { loading: { experimental: false }, border: {} } }],
			{ '#HTMLGlobalAttrs': { focusgroup: { nonStandard: true } } },
		],
		[
			'an element category that no element selects',
			[],
			{ '#HTMLLinkAndFetchingAttrs': { ping: { experimental: true } } },
		],
	])('passes %s', (_, specs, categories) => {
		expect(handWrittenExperimentalThatBCDHas(specs, categories as Categories, bcd)).toStrictEqual([]);
	});

	/**
	 * Where applyBCD gives no flag of BCD, the hand-written one is not waiting for BCD: it stays.
	 */
	test.each<[string, ElementLike[], Record<string, Record<string, Record<string, unknown>>>]>([
		[
			'an obsolete element, its attributes and what it selects',
			[
				{
					name: 'img',
					obsolete: true,
					experimental: true,
					attributes: { loading: { experimental: true } },
					globalAttrs: { '#HTMLGlobalAttrs': ['border'] },
				},
			],
			{ '#HTMLGlobalAttrs': { border: { experimental: true } } },
		],
		[
			'an entry that carries a flag of the specification',
			[
				{
					name: 'a',
					attributes: {
						ping: { deprecated: true, experimental: true },
						attributionsrc: { obsolete: true, experimental: true },
						foo: { deprecatedWhen: [], experimental: true },
					},
				},
			],
			none,
		],
		[
			'an entry of a category that the attribute of the element itself shadows',
			[{ name: 'a', attributes: { ping: {} }, globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['ping'] } }],
			{ '#HTMLLinkAndFetchingAttrs': { ping: { experimental: true } } },
		],
	])('passes %s, to which applyBCD gives no flag of BCD', (_, specs, categories) => {
		expect(handWrittenExperimentalThatBCDHas(specs, categories as Categories, bcd)).toStrictEqual([]);
	});
});

describe('applyBCD: the experimental keywords of an attribute', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: {
				link: feature(
					{},
					{
						rel: feature(
							{},
							{
								preload: feature(),
								prefetch: feature({ experimental: true }),
								dns: feature({ deprecated: true, standard_track: false }),
							},
						),
					},
				),
				div: feature(),
				span: feature({}, { dir: feature({}, { rtl: feature({ experimental: true }) }) }),
			},
			global_attributes: { dir: feature({}, { auto: feature(), rtl: feature() }) },
		},
	};

	test.each<[string, ElementLike, string, AttributeEntry]>([
		[
			"keeps a keyword that BCD lacks, keeps one that BCD marks experimental, and takes out one that BCD has as shipped, beneath the element's attribute",
			{ name: 'link', attributes: { rel: { experimentalTokens: ['messages', 'prefetch', 'preload'] } } },
			'rel',
			{ experimentalTokens: ['messages', 'prefetch'] },
		],
		[
			'takes out a keyword that BCD has deprecated or off the standards track but not experimental',
			{ name: 'link', attributes: { rel: { experimentalTokens: ['dns', 'messages'] } } },
			'rel',
			{ experimentalTokens: ['messages'] },
		],
		[
			'takes the field out when no keyword is left',
			{ name: 'link', attributes: { rel: { experimentalValues: ['preload'] } } },
			'rel',
			{},
		],
		[
			'reads the global attribute when BCD has no feature of the attribute beneath the element',
			{ name: 'div', attributes: { dir: { experimentalValues: ['auto', 'new'] } } },
			'dir',
			{ experimentalValues: ['new'] },
		],
		[
			'reads the feature beneath the element before the global attribute, and the global attribute for a keyword that the element has not',
			{ name: 'span', attributes: { dir: { experimentalValues: ['auto', 'rtl'] } } },
			'dir',
			{ experimentalValues: ['rtl'] },
		],
		[
			'keeps every keyword when BCD has neither the element nor the attribute',
			{ name: 'unknown', attributes: { foo: { experimentalValues: ['a', 'b'] } } },
			'foo',
			{ experimentalValues: ['a', 'b'] },
		],
		[
			'keeps the keywords of an attribute of an obsolete element, which takes nothing from BCD',
			{ name: 'link', obsolete: true, attributes: { rel: { experimentalTokens: ['preload'] } } },
			'rel',
			{ experimentalTokens: ['preload'] },
		],
	])('%s', (_, el, attr, expected) => {
		expect(applyBCD([el], {}, keywordBCD, {}).specs[0]?.attributes?.[attr]).toStrictEqual(expected);
	});

	test('reads the global attribute for an entry of a category', () => {
		const { globalAttrs } = applyBCD(
			[],
			{ '#HTMLGlobalAttrs': { dir: { experimentalValues: ['auto', 'new'] } } },
			keywordBCD,
			{},
		);
		expect(globalAttrs['#HTMLGlobalAttrs']?.dir).toStrictEqual({ experimentalValues: ['new'] });
	});
});

test('handWrittenExperimentalThatBCDHas names a keyword that BCD has without marking it experimental', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: {
				link: feature(
					{},
					{ rel: feature({}, { preload: feature(), prefetch: feature({ experimental: true }) }) },
				),
				div: feature(),
			},
			global_attributes: { dir: feature({}, { auto: feature() }) },
		},
	};
	const specs: ElementLike[] = [
		{ name: 'link', attributes: { rel: { experimentalTokens: ['messages', 'prefetch', 'preload'] } } },
		{ name: 'div', attributes: { dir: { experimentalValues: ['auto'] } } },
	];
	const categories = { '#HTMLGlobalAttrs': { dir: { experimentalValues: ['auto', 'new'] } } };
	// No element selects the category, so its keyword is decided nowhere
	expect(handWrittenExperimentalThatBCDHas(specs, categories, keywordBCD)).toStrictEqual([
		'div[dir=auto]',
		'link[rel=preload]',
	]);
});

describe('applyBCD: the experimental keywords of a category, for each element that selects it', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: {
				a: feature({}, { rel: feature({}, { foo: feature() }) }),
				span: feature({}, { dir: feature({ experimental: true }, { new: feature() }) }),
				div: feature(),
			},
			global_attributes: { dir: feature({}, { new: feature({ experimental: true }) }) },
		},
	};

	test("a category that is no namespace's global attributes is decided beneath the element", () => {
		const result = applyBCD(
			[
				{ name: 'a', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['rel'] } },
				{ name: 'link', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['rel'] } },
			],
			{ '#HTMLLinkAndFetchingAttrs': { rel: { experimentalTokens: ['foo', 'bar'] } } },
			keywordBCD,
			{},
		);
		expect(result.specs.map((el: ElementLike) => el.attributes)).toStrictEqual([
			{ rel: { experimentalTokens: ['bar'] } },
			{},
		]);
		expect(result.globalAttrs['#HTMLLinkAndFetchingAttrs']?.rel).toStrictEqual({
			experimentalTokens: ['foo', 'bar'],
		});
	});

	test("what BCD says beneath the element decides over the global attribute, merged with the element's flags", () => {
		const result = applyBCD(
			[
				{ name: 'span', globalAttrs: { '#HTMLGlobalAttrs': ['dir'] } },
				{ name: 'div', globalAttrs: { '#HTMLGlobalAttrs': ['dir'] } },
			],
			{ '#HTMLGlobalAttrs': { dir: { experimentalValues: ['new'] } } },
			keywordBCD,
			{},
		);
		expect(result.specs.map((el: ElementLike) => el.attributes)).toStrictEqual([
			{ dir: { experimentalValues: [], experimental: true } },
			{},
		]);
	});

	test('handWrittenExperimentalThatBCDHas names the keyword that BCD has beneath an element that selects the category', () => {
		expect(
			handWrittenExperimentalThatBCDHas(
				[{ name: 'a', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['rel'] } }],
				{ '#HTMLLinkAndFetchingAttrs': { rel: { experimentalTokens: ['foo', 'bar'] } } },
				keywordBCD,
			),
		).toStrictEqual(['#HTMLLinkAndFetchingAttrs[rel=foo]']);
	});

	test('handWrittenExperimentalThatBCDHas does not name a keyword of a category that an element selecting it still lacks', () => {
		expect(
			handWrittenExperimentalThatBCDHas(
				[
					{ name: 'a', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['rel'] } },
					{ name: 'link', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['rel'] } },
				],
				{ '#HTMLLinkAndFetchingAttrs': { rel: { experimentalTokens: ['foo', 'bar'] } } },
				keywordBCD,
			),
		).toStrictEqual([]);
	});
});

describe('applyBCD: the keywords of an entry that a specification flags', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: { e: feature({}, { x: feature({}, { k: feature() }) }) },
			global_attributes: { y: feature({}, { k: feature() }) },
		},
	};

	test('are kept, as the entry takes nothing from BCD', () => {
		const result = applyBCD(
			[{ name: 'e', attributes: { x: { deprecated: true, experimentalValues: ['k'] } } }],
			{ '#HTMLGlobalAttrs': { y: { obsolete: true, experimentalValues: ['k'] } } },
			keywordBCD,
			{},
		);
		expect(result.specs[0]?.attributes?.x).toStrictEqual({ deprecated: true, experimentalValues: ['k'] });
		expect(result.globalAttrs['#HTMLGlobalAttrs']?.y).toStrictEqual({ obsolete: true, experimentalValues: ['k'] });
		expect(
			handWrittenExperimentalThatBCDHas(
				[{ name: 'e', attributes: { x: { deprecated: true, experimentalValues: ['k'] } } }],
				{ '#HTMLGlobalAttrs': { y: { obsolete: true, experimentalValues: ['k'] } } },
				keywordBCD,
			),
		).toStrictEqual([]);
	});
});

describe('applyBCD: the keywords of a category for an element with its own entry of the attribute', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: { e: feature({}, { x: feature({}, { k: feature() }) }), f: feature() },
			global_attributes: {},
		},
	};

	test("an own entry without the field takes the category's keywords, decided beneath the element", () => {
		const result = applyBCD(
			[
				{ name: 'e', attributes: { x: { type: 'Any' } }, globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] } },
				{ name: 'f', attributes: { x: { type: 'Any' } }, globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] } },
			],
			{ '#HTMLLinkAndFetchingAttrs': { x: { experimentalValues: ['k', 'n'] } } },
			keywordBCD,
			{},
		);
		expect(result.specs.map((el: ElementLike) => el.attributes?.x)).toStrictEqual([
			{ type: 'Any', experimentalValues: ['n'] },
			{ type: 'Any', experimentalValues: ['k', 'n'] },
		]);
	});

	test('an empty list stands for none, where every keyword of the category is shipped beneath the element', () => {
		const result = applyBCD(
			[{ name: 'e', attributes: { x: { type: 'Any' } }, globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] } }],
			{ '#HTMLLinkAndFetchingAttrs': { x: { experimentalValues: ['k'] } } },
			keywordBCD,
			{},
		);
		expect(result.specs[0]?.attributes?.x).toStrictEqual({ type: 'Any', experimentalValues: [] });
	});

	test('handWrittenExperimentalThatBCDHas names the keyword of a category that an own entry without the field takes', () => {
		expect(
			handWrittenExperimentalThatBCDHas(
				[
					{
						name: 'e',
						attributes: { x: { type: 'Any' } },
						globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] },
					},
				],
				{ '#HTMLLinkAndFetchingAttrs': { x: { experimentalValues: ['k', 'n'] } } },
				keywordBCD,
			),
		).toStrictEqual(['#HTMLLinkAndFetchingAttrs[x=k]']);
	});
});

describe('applyBCD: a flag of a specification, read apart from the flags of BCD', () => {
	const keywordBCD: BCDNode = {
		html: {
			elements: {
				e: feature({}, { x: feature({ deprecated: true }, { k: feature() }) }),
				f: feature({}, { x: feature({}, { k: feature() }) }),
			},
			global_attributes: {},
		},
	};

	test('an own entry that only BCD deprecates still has its keywords decided by BCD', () => {
		const specs: ElementLike[] = [{ name: 'e', attributes: { x: { experimentalValues: ['k', 'n'] } } }];
		expect(applyBCD(specs, {}, keywordBCD, {}).specs[0]?.attributes?.x).toStrictEqual({
			deprecated: true,
			experimentalValues: ['n'],
		});
		expect(handWrittenExperimentalThatBCDHas(specs, {}, keywordBCD)).toStrictEqual(['e[x=k]']);
	});

	test("an own entry beside a category's entry that a specification flags has its own keywords decided, the category's kept", () => {
		const specs: ElementLike[] = [
			{
				name: 'f',
				attributes: { x: { experimentalTokens: ['k', 'n'] } },
				globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] },
			},
		];
		const categories = {
			'#HTMLLinkAndFetchingAttrs': { x: { obsolete: true as const, experimentalValues: ['k'] } },
		};
		expect(applyBCD(specs, categories, keywordBCD, {}).specs[0]?.attributes?.x).toStrictEqual({
			experimentalTokens: ['n'],
			experimentalValues: ['k'],
		});
		expect(handWrittenExperimentalThatBCDHas(specs, categories, keywordBCD)).toStrictEqual(['f[x=k]']);
	});

	test("a category's keyword is not named while an element's own entry that a specification flags keeps it", () => {
		const specs: ElementLike[] = [
			{ name: 'e', attributes: { x: { obsolete: true } }, globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] } },
			{ name: 'f', globalAttrs: { '#HTMLLinkAndFetchingAttrs': ['x'] } },
		];
		const categories = { '#HTMLLinkAndFetchingAttrs': { x: { experimentalValues: ['k'] } } };
		const result = applyBCD(specs, categories, keywordBCD, {});
		expect(result.specs[0]?.attributes?.x).toStrictEqual({ obsolete: true, experimentalValues: ['k'] });
		expect(handWrittenExperimentalThatBCDHas(specs, categories, keywordBCD)).toStrictEqual([]);
	});
});

test('the keywords of an attribute that a specification deprecates some values of are decided by BCD', () => {
	const keywordBCD: BCDNode = {
		html: { elements: { e: feature({}, { x: feature({}, { k: feature() }) }) }, global_attributes: {} },
	};
	const specs: ElementLike[] = [
		{ name: 'e', attributes: { x: { deprecatedWhen: "[x='old']", experimentalValues: ['k', 'n'] } } },
	];
	expect(applyBCD(specs, {}, keywordBCD, {}).specs[0]?.attributes?.x).toStrictEqual({
		deprecatedWhen: "[x='old']",
		experimentalValues: ['n'],
	});
	expect(handWrittenExperimentalThatBCDHas(specs, {}, keywordBCD)).toStrictEqual(['e[x=k]']);
});

describe('readSignals', () => {
	const described = (description?: string): BCDNode => ({
		html: {
			elements: {
				a: {
					__compat: { status: standard },
					attribute: {
						__compat: {
							...(description === undefined ? {} : { description }),
							spec_url: 'https://example.com/spec',
							mdn_url: 'https://example.com/mdn',
							status: { deprecated: true, experimental: false, standard_track: false },
						},
					},
				},
			},
		},
	});

	test.each([
		[undefined, false],
		['attribute', false],
		['<code>attribute</code>', false],
		['<code>attribute</code> attribute', false],
		['Attribute attributes', false],
		['cross-origin top-navigation requires user-activation', true],
		['<code>svgView()</code> fragment identifier', true],
	])('the description %j names another thing: %s', (description, expected) => {
		const signals = readSignals(described(description), 'html.elements.a.attribute', 'attribute');
		expect(signals?.describesAnotherThing).toBe(expected);
	});

	test('reads the description without its markup, the links and the status', () => {
		expect(readSignals(described('<code>x</code> y'), 'html.elements.a.attribute', 'attribute')).toStrictEqual({
			description: 'x y',
			specUrls: ['https://example.com/spec'],
			mdnUrl: 'https://example.com/mdn',
			status: ['not on the standards track', 'deprecated'],
			describesAnotherThing: true,
		});
	});

	test.each([
		[
			['https://a.example/', 'https://b.example/'],
			['https://a.example/', 'https://b.example/'],
		],
		[undefined, []],
	])('reads the spec_url %j as the links %j', (specUrl, expected) => {
		const node: BCDNode = {
			html: { elements: { a: { __compat: { status: standard }, x: { __compat: { spec_url: specUrl } } } } },
		};
		const signals = readSignals(node, 'html.elements.a.x', 'x');
		expect(signals?.specUrls).toStrictEqual(expected);
		expect(signals).not.toHaveProperty('mdnUrl');
	});

	test('reads experimental as a status, and a name with a colon against its description', () => {
		const node: BCDNode = {
			svg: {
				elements: {
					a: {
						__compat: { status: standard },
						xlink_href: {
							__compat: { description: '<code>xlink:href</code>', status: { experimental: true } },
						},
					},
				},
			},
		};
		const signals = readSignals(node, 'svg.elements.a.xlink_href', 'xlink:href');
		expect(signals?.status).toStrictEqual(['experimental']);
		expect(signals?.describesAnotherThing).toBe(false);
	});

	test('is undefined for a path that BCD lacks', () => {
		expect(readSignals(described(), 'html.elements.a.nothing', 'nothing')).toBeUndefined();
	});
});
