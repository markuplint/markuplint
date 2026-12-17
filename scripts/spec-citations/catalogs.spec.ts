import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import type { CatalogException, CatalogItem, CatalogTracked, WebrefIndex } from './catalogs.ts';
import type { PageResult } from './types.ts';

import { bcdItems, CATALOG_EXCEPTIONS, checkCatalogs, loadWebref, WEBREF_BASE, webrefItems } from './catalogs.ts';

const DATA = JSON.stringify({
	def: {
		'#globalAttrs': {
			'#HTMLGlobalAttrs': { id: {}, hidden: {} },
			'#GlobalEventAttrs': { onclick: {} },
			'#SVGCoreAttrs': { id: {}, tabindex: {} },
			'#SVGFilterPrimitiveAttrs': { result: {} },
		},
	},
	specs: [
		{
			name: 'a',
			attributes: { href: {}, attributionsrc: { nonStandard: true } },
			globalAttrs: { '#HTMLGlobalAttrs': true, '#GlobalEventAttrs': true },
		},
		{ name: 'button', attributes: { formaction: {} }, globalAttrs: { '#HTMLGlobalAttrs': true } },
		{ name: 'mml:math', attributes: { display: {} } },
		{ name: 'svg:a', attributes: { href: {} }, globalAttrs: { '#SVGCoreAttrs': ['id'] } },
		{ name: 'svg:feBlend', attributes: { mode: {} }, globalAttrs: { '#SVGFilterPrimitiveAttrs': true } },
		{ name: 'svg:svg' },
	],
});

const spec = (overrides: Partial<WebrefIndex['results'][number]>): WebrefIndex['results'][number] => ({
	shortname: 'html',
	title: 'HTML Standard',
	url: 'https://html.spec.whatwg.org/multipage/',
	organization: 'WHATWG',
	groups: [{ name: 'HTML Workstream' }],
	categories: ['browser'],
	...overrides,
});

const keys = (items: readonly CatalogItem[]) => items.map(item => item.key).toSorted();

describe('bcdItems', () => {
	test('[catalogs-001] names the elements of each namespace as the data does, with their status', () => {
		const items = bcdItems({
			html: {
				elements: {
					a: { __compat: { status: { standard_track: true } } },
					geolocation: { __compat: { status: { experimental: true, standard_track: true } } },
				},
			},
			svg: { elements: { feBlend: { __compat: {} } } },
			mathml: { elements: { math: { __compat: {} } } },
		});
		expect(keys(items)).toStrictEqual(['a', 'geolocation', 'mml:math', 'svg:feBlend']);
		expect(items.find(item => item.key === 'geolocation')?.note).toBe('experimental');
	});

	test('[catalogs-002] notes every flag of the status, and says when there is none', () => {
		const items = bcdItems({
			html: {
				elements: {
					blink: { __compat: { status: { deprecated: true, standard_track: false } } },
					fencedframe: { __compat: { status: { experimental: true, deprecated: true } } },
					p: { __compat: { status: { standard_track: true } } },
				},
			},
		});
		expect(items.map(item => [item.key, item.note])).toStrictEqual([
			['blink', 'deprecated, not on the standards track'],
			['fencedframe', 'experimental, deprecated'],
			['p', 'no flag'],
		]);
	});
});

describe('webrefItems', () => {
	test('[catalogs-003] maps the elements of an SVG or MathML specification to the namespace of the data, and the svg and math of HTML to theirs', () => {
		const items = webrefItems(
			[
				spec({ shortname: 'html', elements: 'elements/html.json' }),
				spec({
					shortname: 'SVG2',
					title: 'SVG 2',
					organization: 'W3C',
					groups: [{ name: 'SVG Working Group' }],
					elements: 'elements/SVG2.json',
				}),
				spec({
					shortname: 'mathml-core',
					organization: 'W3C',
					groups: [{ name: 'Math Working Group' }],
					elements: 'elements/mathml-core.json',
				}),
			],
			new Map([
				[
					'elements/html.json',
					{
						elements: [
							{ name: 'a', href: 'https://html.spec.whatwg.org/#the-a-element' },
							{ name: 'svg', href: 'https://html.spec.whatwg.org/#svg-0' },
						],
					},
				],
				['elements/SVG2.json', { elements: [{ name: 'a', href: 'https://svg.example/#a' }] }],
				['elements/mathml-core.json', { elements: [{ name: 'math', href: 'https://mathml.example/#math' }] }],
			]),
		);
		expect(keys(items)).toStrictEqual(['a', 'mml:math', 'svg:a', 'svg:svg']);
	});

	test('[catalogs-004] reads the attributes of an element and of a group of global attributes from the definitions', () => {
		const items = webrefItems(
			[
				spec({
					shortname: 'filter-effects-1',
					organization: 'W3C',
					groups: [{ name: 'Cascading Style Sheets (CSS) Working Group' }],
					dfns: 'dfns/filter-effects-1.json',
				}),
				spec({ shortname: 'html', dfns: 'dfns/html.json' }),
			],
			new Map([
				[
					'dfns/filter-effects-1.json',
					{
						dfns: [
							{
								type: 'element-attr',
								linkingText: ['no-composite'],
								for: ['feBlend'],
								href: 'https://fx.example/#no-composite',
							},
							{ type: 'element', linkingText: ['feBlend'], for: [], href: 'https://fx.example/#feBlend' },
						],
					},
				],
				[
					'dfns/html.json',
					{
						dfns: [
							{
								type: 'element-attr',
								linkingText: ['hidden'],
								for: ['html-global'],
								href: 'https://html.example/#hidden',
							},
						],
					},
				],
			]),
		);
		expect(keys(items)).toStrictEqual(['html-global[hidden]', 'svg:feBlend[no-composite]']);
	});

	test('[catalogs-005] leaves out a specification that is not for browsers', () => {
		const items = webrefItems(
			[spec({ shortname: 'epub-33', categories: [], elements: 'elements/epub-33.json' })],
			new Map([['elements/epub-33.json', { elements: [{ name: 'package', href: 'https://epub.example/' }] }]]),
		);
		expect(items).toStrictEqual([]);
	});

	test('[catalogs-006] says which kind of body defines the feature', () => {
		const items = webrefItems(
			[
				spec({
					shortname: 'geolocation-element',
					title: 'The HTML Geolocation Element',
					organization: 'W3C',
					groups: [{ name: 'Web Platform Incubator Community Group' }],
					elements: 'elements/geolocation-element.json',
				}),
			],
			new Map([
				[
					'elements/geolocation-element.json',
					{ elements: [{ name: 'geolocation', href: 'https://wicg.example/#geolocation' }] },
				],
			]),
		);
		expect(items[0]?.note).toBe('The HTML Geolocation Element, a W3C Community Group report');
		expect(items[0]?.standard).toBeUndefined();
	});

	test('[catalogs-007] marks what the WHATWG or a Working Group defines as standard, and nothing else', () => {
		const items = webrefItems(
			[
				spec({ shortname: 'html', elements: 'elements/html.json' }),
				spec({
					shortname: 'mathml-core',
					title: 'MathML Core',
					organization: 'W3C',
					groups: [{ name: 'Math Working Group' }],
					elements: 'elements/mathml-core.json',
				}),
				spec({
					shortname: 'other',
					title: 'Other',
					organization: 'Ecma',
					groups: [],
					elements: 'elements/other.json',
				}),
			],
			new Map([
				['elements/html.json', { elements: [{ name: 'p', href: 'h' }] }],
				['elements/mathml-core.json', { elements: [{ name: 'mi', href: 'h' }] }],
				['elements/other.json', { elements: [{ name: 'x-other', href: 'h' }] }],
			]),
		);
		expect(items.map(item => [item.key, item.note, item.standard])).toStrictEqual([
			['p', 'HTML Standard, a WHATWG standard', true],
			['mml:mi', 'MathML Core, a specification of the Math Working Group', true],
			['x-other', 'Other, a document of Ecma', undefined],
		]);
	});

	test('[catalogs-008] reads SVG elements from the specifications of SVG, Filter Effects and CSS Masking', () => {
		const items = webrefItems(
			['SVG2', 'svg-animations', 'css-masking-1', 'filter-effects-1'].map(shortname =>
				spec({ shortname, elements: `elements/${shortname}.json` }),
			),
			new Map([
				['elements/SVG2.json', { elements: [{ name: 'rect', href: 'h' }] }],
				['elements/svg-animations.json', { elements: [{ name: 'set', href: 'h' }] }],
				['elements/css-masking-1.json', { elements: [{ name: 'mask', href: 'h' }] }],
				['elements/filter-effects-1.json', { elements: [{ name: 'feBlend', href: 'h' }] }],
			]),
		);
		expect(keys(items)).toStrictEqual(['svg:feBlend', 'svg:mask', 'svg:rect', 'svg:set']);
	});
});

describe('checkCatalogs', () => {
	const item = (overrides: Partial<CatalogItem>): CatalogItem => ({
		key: 'geolocation',
		kind: 'element',
		source: 'webref',
		note: 'The HTML Geolocation Element, a W3C Community Group report',
		href: 'https://wicg.example/#geolocation',
		...overrides,
	});
	const run = (
		items: readonly CatalogItem[],
		exceptions: readonly CatalogException[] = [],
		tracked: readonly CatalogTracked[] = [],
		issues: ReadonlyMap<number, boolean | null> = new Map(),
	) => checkCatalogs(DATA, items, { exceptions, tracked, issueOpen: n => issues.get(n) ?? null });

	test('[catalogs-009] reports an element that the data does not have, once for every source that lists it', () => {
		const problems = run([item({}), item({ source: 'bcd', note: 'experimental', href: undefined })]);
		expect(problems).toHaveLength(1);
		expect(problems[0]?.kind).toBe('catalog-missing');
		expect(problems[0]?.message).toContain('`geolocation`');
		expect(problems[0]?.message).toContain('webref');
		expect(problems[0]?.message).toContain('BCD');
	});

	test('[catalogs-010] finds an attribute among what the element lists and the categories it selects', () => {
		const problems = run([
			item({ key: 'a[href]', kind: 'attribute' }),
			item({ key: 'a[onclick]', kind: 'attribute' }),
			item({ key: 'svg:feBlend[result]', kind: 'attribute' }),
			item({ key: 'svg:a[id]', kind: 'attribute' }),
		]);
		expect(problems).toStrictEqual([]);
	});

	test('[catalogs-011] does not take an attribute of a category that the element does not select', () => {
		const problems = run([item({ key: 'svg:a[tabindex]', kind: 'attribute' })]);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-missing']);
	});

	test('[catalogs-012] compares the attributes of HTML elements without regard to ASCII case, and those of SVG with it', () => {
		const problems = run([
			item({ key: 'a[HREF]', kind: 'attribute' }),
			item({ key: 'svg:feBlend[Mode]', kind: 'attribute' }),
		]);
		expect(problems.map(p => p.message)).toStrictEqual([expect.stringContaining('`svg:feBlend[Mode]`')]);
	});

	test('[catalogs-013] finds a global attribute in the categories of its group', () => {
		const problems = run([
			item({ key: 'html-global[hidden]', kind: 'attribute', group: true }),
			item({ key: 'html-global[popover]', kind: 'attribute', group: true }),
		]);
		expect(problems.map(p => p.message)).toStrictEqual([expect.stringContaining('`html-global[popover]`')]);
	});

	test('[catalogs-014] does not report an attribute of an element that the data does not have, which the element itself stands for', () => {
		const problems = run([item({}), item({ key: 'geolocation[watch]', kind: 'attribute' })]);
		expect(problems.map(p => p.message)).toStrictEqual([expect.stringContaining('`geolocation`')]);
	});

	test('[catalogs-015] reports a group of global attributes that it cannot map to the data', () => {
		const problems = run([item({ key: 'unknown-group[x]', kind: 'attribute', group: true })]);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-unmapped']);
	});

	test('[catalogs-016] answers a difference with an exception, and reports an exception that answers nothing', () => {
		const problems = run(
			[item({ key: 'button[action]', kind: 'attribute' })],
			[
				{ key: 'button[action]', reason: 'r', passage: 'https://html.example/#attr-fs-action' },
				{ key: 'button[method]', reason: 'r', passage: 'https://html.example/#attr-fs-method' },
			],
		);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-entry-stale']);
		expect(problems[0]?.message).toContain('`button[method]`');
	});

	test('[catalogs-017] lists a tracked difference apart from the findings while its issue is open', () => {
		const problems = run([item({})], [], [{ key: 'geolocation', issue: 7 }], new Map([[7, true]]));
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-tracked']);
		expect(problems[0]?.message).toContain('#7');
	});

	test('[catalogs-018] reports a tracked entry whose issue is closed or whose difference is gone', () => {
		const problems = run(
			[item({})],
			[],
			[
				{ key: 'geolocation', issue: 7 },
				{ key: 'install', issue: 8 },
			],
			new Map([
				[7, false],
				[8, true],
			]),
		);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-entry-stale', 'catalog-entry-stale']);
		expect(problems.map(p => p.message).join('\n')).toContain('#7 is closed');
		expect(problems.map(p => p.message).join('\n')).toContain('`install`');
	});

	test('[catalogs-019] keeps a tracked difference out of the findings while the state of its issue is unknown', () => {
		const problems = run([item({})], [], [{ key: 'geolocation', issue: 7 }]);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-tracked']);
	});

	test('[catalogs-020] reports an attribute given to a name that is neither an element nor a group', () => {
		const problems = run([item({ key: 'not-an-element[x]', kind: 'attribute' })]);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-unmapped']);
	});

	test('[catalogs-021] needs a global attribute of both HTML and SVG on both sides, and maps a group that the data has no element for to nothing', () => {
		const problems = run([
			item({ key: 'htmlsvg-global[id]', kind: 'attribute', group: true }),
			item({ key: 'htmlsvg-global[hidden]', kind: 'attribute', group: true }),
			item({ key: 'form-associated custom elements[disabled]', kind: 'attribute', group: true }),
		]);
		expect(problems.map(p => p.subject)).toStrictEqual(['htmlsvg-global[hidden]']);
	});

	test('[catalogs-022] compares the names of a category without regard to ASCII case', () => {
		expect(run([item({ key: 'html-global[HIDDEN]', kind: 'attribute', group: true })])).toStrictEqual([]);
	});

	test('[catalogs-023] reports an attribute that a standard defines and the data has only as BCD gave it, and not one that a Community Group report defines', () => {
		const problems = run([
			item({ key: 'a[attributionsrc]', kind: 'attribute', standard: true }),
			item({
				key: 'a[attributionsrc]',
				kind: 'attribute',
				note: 'Attribution Reporting, a W3C Community Group report',
			}),
		]);
		expect(problems.map(p => p.kind)).toStrictEqual(['catalog-missing']);
		expect(problems[0]?.message).toContain('only as BCD gives it (`nonStandard`)');
		expect(run([item({ key: 'a[attributionsrc]', kind: 'attribute' })])).toStrictEqual([]);
	});

	test('[catalogs-024] keys a finding by what it is about, whatever the catalogs say of it', () => {
		const [problem] = run([item({ source: 'bcd', note: 'experimental, deprecated', href: undefined })]);
		expect(problem?.subject).toBe('geolocation');
	});

	test('[catalogs-025] judges no entry stale when a catalog could not be read whole', () => {
		const problems = checkCatalogs(DATA, [], {
			exceptions: [{ key: 'button[action]', reason: 'r', passage: 'p' }],
			tracked: [{ key: 'model', issue: 7 }],
			issueOpen: () => true,
			complete: false,
		});
		expect(problems).toStrictEqual([]);
	});
});

describe('loadWebref', () => {
	const ok = (body: unknown): PageResult => ({ status: 'ok', html: JSON.stringify(body) });

	test('[catalogs-026] reads the index first and then the extracts of the specifications for browsers', async () => {
		const asked: string[][] = [];
		const index: WebrefIndex = {
			results: [
				spec({ shortname: 'html', elements: 'elements/html.json', dfns: 'dfns/html.json' }),
				spec({ shortname: 'epub', categories: [], dfns: 'dfns/epub.json' }),
			],
		};
		const pages: Record<string, PageResult> = {
			[`${WEBREF_BASE}index.json`]: ok(index),
			[`${WEBREF_BASE}elements/html.json`]: ok({ elements: [{ name: 'x-new', href: 'h' }] }),
			[`${WEBREF_BASE}dfns/html.json`]: ok({ dfns: [] }),
		};
		const loaded = await loadWebref(urls => {
			const list = [...urls];
			asked.push(list);
			return Promise.resolve(
				new Map(list.map(url => [url, pages[url] ?? { status: 'failed', message: 'unexpected' }])),
			);
		});
		expect(asked).toStrictEqual([
			[`${WEBREF_BASE}index.json`],
			[`${WEBREF_BASE}elements/html.json`, `${WEBREF_BASE}dfns/html.json`],
		]);
		expect(keys(loaded.items)).toStrictEqual(['x-new']);
		expect(loaded.failures).toStrictEqual([]);
	});

	test('[catalogs-027] turns what could not be fetched or read into failures to fetch', async () => {
		const loaded = await loadWebref(urls =>
			Promise.resolve(new Map([...urls].map(url => [url, { status: 'ok', html: 'not json' } as PageResult]))),
		);
		expect(loaded.items).toStrictEqual([]);
		expect(loaded.failures.map(p => p.kind)).toStrictEqual(['fetch-failed']);
	});

	test('[catalogs-028] reads an index or an extract of the wrong shape as a failure to fetch, and keeps the rest', async () => {
		const index: WebrefIndex = {
			results: [spec({ elements: 'elements/html.json', dfns: 'dfns/html.json' })],
		};
		const pages: Record<string, PageResult> = {
			[`${WEBREF_BASE}index.json`]: ok(index),
			[`${WEBREF_BASE}elements/html.json`]: ok({ elements: [{ name: 'x-new', href: 'h' }] }),
			[`${WEBREF_BASE}dfns/html.json`]: ok({ error: 'not found' }),
		};
		const loaded = await loadWebref(urls =>
			Promise.resolve(new Map([...urls].map(url => [url, pages[url] ?? { status: 'failed', message: 'x' }]))),
		);
		expect(keys(loaded.items)).toStrictEqual(['x-new']);
		expect(loaded.failures.map(p => p.message)).toStrictEqual([
			`${WEBREF_BASE}dfns/html.json: not an extract of webref`,
		]);

		const wrongIndex = await loadWebref(urls =>
			Promise.resolve(new Map([...urls].map(url => [url, ok({ results: 'none' })]))),
		);
		expect(wrongIndex.failures.map(p => p.message)).toStrictEqual([
			`${WEBREF_BASE}index.json: not the index of webref`,
		]);

		const nullIndex = await loadWebref(urls =>
			Promise.resolve(new Map([...urls].map(url => [url, { status: 'ok', html: 'null' } as PageResult]))),
		);
		expect(nullIndex.failures.map(p => p.message)).toStrictEqual([
			`${WEBREF_BASE}index.json: the response is not a JSON object`,
		]);
	});
});

describe('CATALOG_EXCEPTIONS', () => {
	test('[catalogs-029] names elements that the data does not have, and attributes of elements that it has and does not give them', () => {
		const data = JSON.parse(
			readFileSync(new URL('../../packages/@markuplint/html-spec/index.json', import.meta.url), 'utf8'),
		) as { specs: { name: string; attributes?: Record<string, unknown> }[] };
		const specs = new Map(data.specs.map(entry => [entry.name, entry]));
		const keys = CATALOG_EXCEPTIONS.map(({ key }) => key);
		expect(keys.filter(key => !key.includes('[') && specs.has(key))).toStrictEqual([]);
		const pairs = keys
			.map(key => /^([^[]+)\[([^\]]+)\]$/.exec(key))
			.filter(match => match !== null)
			.map(([, element = '', attribute = '']) => [element, attribute] as const);
		expect(pairs.filter(([element = '']) => !specs.has(element))).toStrictEqual([]);
		expect(
			pairs.filter(([element = '', attribute = '']) =>
				Object.hasOwn(specs.get(element)?.attributes ?? {}, attribute),
			),
		).toStrictEqual([]);
	});
});
