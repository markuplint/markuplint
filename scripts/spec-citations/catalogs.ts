import type { PageResult, Problem } from './types.ts';

/**
 * The elements and attributes that other catalogs list and the data of `@markuplint/html-spec` lacks.
 *
 * The data holds an element only when it has a source file (`html-spec/src/spec.<name>.jsonc`), and BCD gives the
 * generator the flags of what the sources hold, never a new element. Nothing else compares the data with what the
 * specifications define outside the index of the HTML Standard (`index-tables.ts` covers that one), so an element
 * that a browser ships, or an attribute that SVG or Filter Effects defines, stayed unknown without a word. Two
 * catalogs are compared, by name only:
 *
 * - BCD, the pinned `@mdn/browser-compat-data`: the elements of `html`, `svg` and `mathml`. It lists what browsers
 *   implement, so it notices an element that shipped before any specification is read. Its attributes are not
 *   compared: the generator adds an attribute that BCD has and the sources lack with `nonStandard` (`generator/bcd.ts`).
 * - webref (`w3c/webref`, the extracts of the specifications that browsers implement): the elements of every
 *   specification, and the attributes that their definitions (`element-attr`) give an element or a group of global
 *   attributes. It notices what a specification defines before a browser ships it, which BCD does not
 *   (`no-composite` of `feBlend`). It is read live from its repository: no package carries the definitions, and the
 *   index of the extracts does not say which of them define an attribute, so every specification for browsers is
 *   fetched.
 *
 * A difference is reported on every run until the data answers it, or an entry does:
 *
 * - `CATALOG_EXCEPTIONS`: a difference that is not a gap, with the passage that shows it (the definition of a catalog
 *   names more elements than the specification gives the attribute).
 * - `CATALOG_TRACKED`: a gap that an issue of markuplint tracks. It is listed apart from the findings while the issue
 *   is open, so that a known gap does not keep the report open and bury the next one.
 *
 * An entry that answers nothing any more is reported, so that the lists cannot outlive what they answer. What a
 * difference is not checked for is a flag: an element that the data has is not compared with the status that a
 * catalog gives it.
 */

/** The catalogs, as the report names them. */
export type CatalogSource = 'bcd' | 'webref';

/** An element or an attribute that a catalog lists, named as the data names it. */
export type CatalogItem = {
	/**
	 * `<element>` or `<element>[<attribute>]`, the element as the data names it (`svg:feBlend`, `mml:math`). An
	 * attribute of a group of global attributes is `<group>[<attribute>]`, with the name that webref gives the group.
	 */
	readonly key: string;
	readonly kind: 'element' | 'attribute';
	/** The key names a group of global attributes, not an element. */
	readonly group?: boolean;
	readonly source: CatalogSource;
	/** What the catalog says of the feature: the status of BCD, or the specification that defines it. */
	readonly note: string;
	/** The definition in the specification. */
	readonly href?: string | undefined;
	/**
	 * A specification of the WHATWG or of a W3C Working Group defines it. The data then has to define it as well: an
	 * attribute that the data has only as BCD gave it (`nonStandard`, which the generator gives an attribute of BCD
	 * that the sources lack) is a gap.
	 */
	readonly standard?: boolean;
};

/** A difference that is not a gap. */
export type CatalogException = {
	readonly key: string;
	/** Why the catalog lists what the specification does not give the element. */
	readonly reason: string;
	/** The passage that shows it. */
	readonly passage: string;
};

/** A gap that an issue of markuplint tracks. */
export type CatalogTracked = { readonly key: string; readonly issue: number };

/** The same reason and passage for several keys. */
function except(keys: readonly string[], reason: string, passage: string): CatalogException[] {
	return keys.map(key => ({ key, reason, passage }));
}

/**
 * The differences that are not gaps.
 *
 * The definitions of webref give an attribute every element that its `for` names, which is sometimes wider than the
 * elements that the specification gives it: one definition of the HTML Standard serves the form-submission attributes
 * of `form` and the `form*` ones of `button`, another the attributes of every listed element. The data gives each
 * attribute the elements of the specification, and for the HTML Standard `index-tables.ts` holds it to the index.
 */
export const CATALOG_EXCEPTIONS: readonly CatalogException[] = [
	...except(
		[
			'button[action]',
			'button[enctype]',
			'button[method]',
			'button[novalidate]',
			'button[target]',
			'form[formaction]',
			'form[formenctype]',
			'form[formmethod]',
			'form[formnovalidate]',
			'form[formtarget]',
		],
		'One definition serves the form-submission attributes of `form` and the `form*` attributes of `button` and `input`; the index gives `action` and its kin to `form` alone and `formaction` and its kin to `button` and `input`.',
		'https://html.spec.whatwg.org/multipage/indices.html#attributes-3',
	),
	...except(
		['object[disabled]', 'output[disabled]'],
		'The definition is shared by the listed elements; the index gives `disabled` to `button`, `fieldset`, `input`, `optgroup`, `option`, `select`, `textarea` and `link`, not to `object` and `output`.',
		'https://html.spec.whatwg.org/multipage/indices.html#attributes-3',
	),
	...except(
		['button[autocomplete]', 'fieldset[autocomplete]', 'object[autocomplete]', 'output[autocomplete]'],
		'The definition is shared by the listed elements; the index gives `autocomplete` to `form`, `input`, `select` and `textarea`.',
		'https://html.spec.whatwg.org/multipage/indices.html#attributes-3',
	),
	...except(
		['svg:animate[keyPoints]', 'svg:animate[origin]', 'svg:animate[rotate]'],
		'SVG Animations defines `keyPoints`, `origin` and `rotate` among the attributes of `animateMotion`, which the data gives them to.',
		'https://w3c.github.io/svgwg/specs/animations/#AnimateMotionElement',
	),
	...except(
		['svg:discard[onbegin]', 'svg:discard[onend]', 'svg:discard[onrepeat]'],
		'SVG 2 gives the animation event attributes to the animation elements (15.8.1; `animate`, `animateMotion`, `animateTransform` and `set`, as SVG Animations names them), which "have no effect on other elements" (15.2.1, #RelationshipWithUIEVENTS). The `for` of the definition also names `discard`, which neither SVG 2 nor SVG Animations defines any more; SVG Tiny 1.2, which the data follows for `discard`, gives it none of them, and no shipping browser implements the element (BCD `api.SVGDiscardElement`: removed in Chrome 81 and Firefox 139).',
		'https://w3c.github.io/svgwg/svg2-draft/interact.html#AnimationEvents',
	),
	...except(
		[
			'svg:feComponentTransfer[amplitude]',
			'svg:feComponentTransfer[exponent]',
			'svg:feComponentTransfer[intercept]',
			'svg:feComponentTransfer[offset]',
			'svg:feComponentTransfer[slope]',
			'svg:feComponentTransfer[tableValues]',
			'svg:feComponentTransfer[type]',
		],
		'Filter Effects defines the transfer function attributes in the section of `feComponentTransfer`, for the transfer function elements `feFuncR`, `feFuncG`, `feFuncB` and `feFuncA` that it holds; the data gives them to those (`#SVGTransferFunctionAttrs`).',
		'https://drafts.csswg.org/filter-effects-1/#feFuncAElement',
	),
	...except(
		['link[header-integrity]', 'link[variant-key]', 'link[variants]'],
		'Loading Signed Exchanges defines them as parameters of the `Link` header of HTTP (its target attributes), not as content attributes of the `link` element of HTML, although its definitions are marked as attributes of `link`.',
		'https://wicg.github.io/webpackage/loading.html#element-attrdef-link-header-integrity',
	),
	...except(
		['portal'],
		'The Portals proposal is not pursued any more ("The Portals proposal is not currently being actively pursued", the README of WICG/portals), no browser ships the element, and BCD has no entry for it.',
		'https://github.com/WICG/portals#readme',
	),
	...except(
		['mml:mover[accentunder]', 'mml:munder[accent]'],
		'MathML Core gives `accent` to `mover` and `munderover`, and `accentunder` to `munder` and `munderover`; the one definition of each names all three elements.',
		'https://www.w3.org/TR/mathml-core/#underscripts-and-overscripts-munder-mover-munderover',
	),
];

/** The same issue for several keys. */
function track(keys: readonly string[], issue: number): CatalogTracked[] {
	return keys.map(key => ({ key, issue }));
}

/** The gaps that issues of markuplint track. */
export const CATALOG_TRACKED: readonly CatalogTracked[] = [
	...track(['camera', 'geolocation', 'microphone', 'usermedia'], 5148),
	...track(['install'], 5149),
	...track(['model'], 5150),
	...track(['fencedframe'], 5151),
	// The elements of SVG 1.1 that SVG 2 removed, which the data is to flag obsolete.
	...track(
		[
			'svg:tref',
			'svg:altGlyph',
			'svg:altGlyphDef',
			'svg:altGlyphItem',
			'svg:glyphRef',
			'svg:color-profile',
			'svg:cursor',
			'svg:animateColor',
			'svg:font',
			'svg:glyph',
			'svg:missing-glyph',
			'svg:hkern',
			'svg:vkern',
			'svg:font-face',
			'svg:font-face-src',
			'svg:font-face-uri',
			'svg:font-face-format',
			'svg:font-face-name',
		],
		5152,
	),
	...track(['svg:feBlend[no-composite]'], 5154),
	...track(['iframe[connectionAllowlist]'], 5155),
	...track(['mml:maction[actiontype]', 'mml:maction[selection]'], 5156),
	...track(['iframe[csp]'], 5157),
];

/** Where the extracts of webref are read from: the branch that its crawler publishes to. */
export const WEBREF_BASE = 'https://raw.githubusercontent.com/w3c/webref/main/ed/';

/** The part of `ed/index.json` of webref that is read. */
export type WebrefIndex = {
	readonly results: readonly {
		readonly shortname: string;
		readonly title: string;
		readonly url: string;
		readonly organization?: string;
		readonly groups?: readonly { readonly name: string }[];
		readonly categories?: readonly string[];
		/** The path of the extract under `ed/`. */
		readonly elements?: string;
		readonly dfns?: string;
	}[];
};

type WebrefSpec = WebrefIndex['results'][number];
type ElementsExtract = { readonly elements: readonly { readonly name: string; readonly href: string }[] };
type DfnsExtract = {
	readonly dfns: readonly {
		readonly type: string;
		readonly linkingText: readonly string[];
		readonly for?: readonly string[];
		readonly href: string;
	}[];
};

/**
 * The groups of global attributes that the definitions of webref name in `for`, with the categories of the data that
 * stand for each: an attribute of the group is in the data when one category of every side has it. `null` is a group
 * that the data has nothing for.
 */
const GROUPS: ReadonlyMap<string, readonly (readonly string[])[] | null> = new Map([
	['html-global', [['#HTMLGlobalAttrs', '#GlobalEventAttrs']]],
	['global', [['#HTMLGlobalAttrs', '#GlobalEventAttrs']]],
	['htmlsvg-global', [['#HTMLGlobalAttrs', '#GlobalEventAttrs'], ['#SVGCoreAttrs']]],
	['core-attributes', [['#SVGCoreAttrs']]],
	['conditional processing', [['#SVGConditionalProcessingAttrs']]],
	['filter-primitive', [['#SVGFilterPrimitiveAttrs']]],
	['aria', [['#ARIAAttrs']]],
	// The attributes that a form-associated custom element takes: the data has no custom element to give them to.
	['form-associated custom elements', null],
]);

/** The elements of HTML that stand for the root of another namespace. */
const NAMESPACED: ReadonlyMap<string, string> = new Map([
	['math', 'mml:math'],
	['svg', 'svg:svg'],
]);

/**
 * The namespace of the elements of a specification, by its short name. A specification that defines SVG elements and
 * is not named here is read as HTML, and its elements are reported as missing, so a new one is seen, not lost.
 */
function prefixOf(shortname: string): string {
	if (/^(?:svg\d*|svg-.+|filter-effects-\d+|css-masking-\d+)$/i.test(shortname)) {
		return 'svg:';
	}
	return /^mathml/i.test(shortname) ? 'mml:' : '';
}

function bodyOf(spec: WebrefSpec): { readonly text: string; readonly standard: boolean } {
	if (spec.organization === 'WHATWG') {
		return { text: 'a WHATWG standard', standard: true };
	}
	const groups = (spec.groups ?? []).map(group => group.name);
	if (groups.some(name => name.includes('Community Group'))) {
		return { text: 'a W3C Community Group report', standard: false };
	}
	if (groups.some(name => name.includes('Working Group'))) {
		return { text: `a specification of the ${groups.join(', ')}`, standard: true };
	}
	return { text: `a document of ${spec.organization ?? 'an unknown body'}`, standard: false };
}

type BCDNode = { readonly __compat?: { readonly status?: Readonly<Record<string, boolean>> } };
/** The part of BCD that is read. */
export type BCDTree = Readonly<
	Record<string, { readonly elements?: Readonly<Record<string, BCDNode>> } | undefined | unknown>
>;

/**
 * The elements that BCD lists, named as the data names them.
 *
 * @param bcd - The tree of `@mdn/browser-compat-data`
 * @returns One item for each element of `html`, `svg` and `mathml`
 */
export function bcdItems(bcd: BCDTree): CatalogItem[] {
	const items: CatalogItem[] = [];
	for (const [namespace, prefix] of [
		['html', ''],
		['svg', 'svg:'],
		['mathml', 'mml:'],
	] as const) {
		const elements = (bcd[namespace] as { elements?: Readonly<Record<string, BCDNode>> } | undefined)?.elements;
		for (const [name, node] of Object.entries(elements ?? {})) {
			const status = node.__compat?.status ?? {};
			const flags = [
				status['experimental'] === true ? 'experimental' : null,
				status['deprecated'] === true ? 'deprecated' : null,
				status['standard_track'] === false ? 'not on the standards track' : null,
			].filter(flag => flag !== null);
			items.push({
				key: `${prefix}${name}`,
				kind: 'element',
				source: 'bcd',
				note: flags.length === 0 ? 'no flag' : flags.join(', '),
			});
		}
	}
	return items;
}

/**
 * The elements and attributes that the extracts of webref list, named as the data names them.
 *
 * @param specs - The specifications of the index of webref
 * @param extracts - The extracts that were read, by their path under `ed/`
 * @returns The items of the specifications for browsers
 */
export function webrefItems(specs: readonly WebrefSpec[], extracts: ReadonlyMap<string, unknown>): CatalogItem[] {
	const items: CatalogItem[] = [];
	for (const spec of specs) {
		if (!(spec.categories ?? []).includes('browser')) {
			continue;
		}
		const prefix = prefixOf(spec.shortname);
		const name = (element: string) =>
			prefix === '' ? (NAMESPACED.get(element) ?? element) : `${prefix}${element}`;
		const body = bodyOf(spec);
		const note = `${spec.title}, ${body.text}`;
		const standard = body.standard ? { standard: true } : {};
		const elements = spec.elements === undefined ? undefined : (extracts.get(spec.elements) as ElementsExtract);
		for (const element of elements?.elements ?? []) {
			items.push({
				key: name(element.name),
				kind: 'element',
				source: 'webref',
				note,
				href: element.href,
				...standard,
			});
		}
		const dfns = spec.dfns === undefined ? undefined : (extracts.get(spec.dfns) as DfnsExtract);
		for (const dfn of dfns?.dfns ?? []) {
			if (dfn.type !== 'element-attr') {
				continue;
			}
			for (const target of dfn.for ?? []) {
				const group = GROUPS.has(target);
				for (const attribute of dfn.linkingText) {
					items.push({
						key: `${group ? target : name(target)}[${attribute}]`,
						kind: 'attribute',
						...(group ? { group: true } : {}),
						source: 'webref',
						note,
						href: dfn.href,
						...standard,
					});
				}
			}
		}
	}
	return items;
}

/**
 * Reads the index of webref and the extracts of the specifications for browsers.
 *
 * @param fetchPages - Fetches the URLs, as `fetch.ts` does
 * @returns The items, and what could not be read as `fetch-failed`
 */
export async function loadWebref(
	fetchPages: (urls: Iterable<string>) => Promise<ReadonlyMap<string, PageResult>>,
): Promise<{ readonly items: CatalogItem[]; readonly failures: Problem[] }> {
	const failures: Problem[] = [];
	const read = (url: string, result: PageResult | undefined): unknown => {
		if (result?.status !== 'ok') {
			failures.push({
				kind: 'fetch-failed',
				citation: null,
				message: `${url}: ${result?.status === 'failed' ? result.message : 'not fetched'}`,
			});
			return null;
		}
		// The `catch` does not guard with `isFatalError()`, deliberately: the `try` holds `JSON.parse` of a body that
		// came over the network and nothing else, so a parse error is the body's (a proxy's page).
		try {
			const parsed = JSON.parse(result.html) as unknown;
			if (typeof parsed !== 'object' || parsed === null) {
				failures.push({
					kind: 'fetch-failed',
					citation: null,
					message: `${url}: the response is not a JSON object`,
				});
				return null;
			}
			return parsed;
		} catch {
			failures.push({ kind: 'fetch-failed', citation: null, message: `${url}: the response is not JSON` });
			return null;
		}
	};
	const indexUrl = `${WEBREF_BASE}index.json`;
	const indexResults = await fetchPages([indexUrl]);
	const index = read(indexUrl, indexResults.get(indexUrl)) as WebrefIndex | null;
	if (index === null || !Array.isArray(index.results)) {
		if (index !== null) {
			failures.push({ kind: 'fetch-failed', citation: null, message: `${indexUrl}: not the index of webref` });
		}
		return { items: [], failures };
	}
	const specs = index.results.filter(spec => (spec.categories ?? []).includes('browser'));
	const paths = specs.flatMap(spec => [spec.elements, spec.dfns]).filter(path => path !== undefined);
	const results = await fetchPages(paths.map(path => `${WEBREF_BASE}${path}`));
	const extracts = new Map<string, unknown>();
	for (const path of paths) {
		const url = `${WEBREF_BASE}${path}`;
		const extract = read(url, results.get(url));
		if (extract === null) {
			continue;
		}
		// A body that parses and is not an extract (an error of a proxy in JSON) would stop the run where it is read.
		const list = (extract as Record<string, unknown>)[path.startsWith('elements/') ? 'elements' : 'dfns'];
		if (!Array.isArray(list)) {
			failures.push({ kind: 'fetch-failed', citation: null, message: `${url}: not an extract of webref` });
			continue;
		}
		extracts.set(path, extract);
	}
	return { items: webrefItems(specs, extracts), failures };
}

type DataSpec = {
	readonly name: string;
	readonly attributes?: Readonly<Record<string, unknown>>;
	readonly globalAttrs?: Readonly<Record<string, boolean | readonly string[]>>;
};
type Data = {
	readonly def?: { readonly '#globalAttrs'?: Readonly<Record<string, Readonly<Record<string, unknown>>>> };
	readonly specs?: readonly DataSpec[];
};

/** The generator's mark of an attribute that it took from BCD for want of a definition in the sources. */
function isNonStandard(value: unknown): boolean {
	return typeof value === 'object' && value !== null && (value as Record<string, unknown>)['nonStandard'] === true;
}

/** HTML compares attribute names without regard to ASCII case; SVG and MathML do not. */
const fold = (element: string, attribute: string) =>
	/^(?:svg|mml):/.test(element) ? attribute : attribute.toLowerCase();

/**
 * Compares the items with the data, and the entries with the items.
 *
 * @param indexJson - The text of `@markuplint/html-spec`'s `index.json`
 * @param items - What the catalogs list
 * @param lists - The exceptions, the tracked gaps, and whether the issue of a tracked gap is open (`null`: unknown)
 * @returns `catalog-missing` for each gap, `catalog-tracked` for a tracked one, `catalog-unmapped` for a group of
 *   global attributes that has no categories of the data, and `catalog-entry-stale` for an entry that answers nothing
 */
export function checkCatalogs(
	indexJson: string,
	items: readonly CatalogItem[],
	lists: {
		readonly exceptions: readonly CatalogException[];
		readonly tracked: readonly CatalogTracked[];
		readonly issueOpen: (issue: number) => boolean | null;
		/**
		 * Every catalog was read whole. Left out, `true`. A catalog that could not be read lists less than it would,
		 * so an entry that nothing seems to need is not judged stale then (the failure is reported).
		 */
		readonly complete?: boolean;
	},
): Problem[] {
	const data = JSON.parse(indexJson) as Data;
	const categories = data.def?.['#globalAttrs'] ?? {};
	const specs = new Map((data.specs ?? []).map(spec => [spec.name, spec]));
	// An attribute that the data has only as BCD gave it is `false`: there for a catalog of browsers, missing for a
	// specification that defines it.
	const attributesOf = (spec: DataSpec) => {
		const names = new Map<string, boolean>();
		for (const [name, value] of Object.entries(spec.attributes ?? {})) {
			names.set(fold(spec.name, name), !isNonStandard(value));
		}
		for (const [category, selection] of Object.entries(spec.globalAttrs ?? {})) {
			const all = Object.keys(categories[category] ?? {});
			for (const name of Array.isArray(selection) ? selection : selection === true ? all : []) {
				names.set(fold(spec.name, name), !isNonStandard(categories[category]?.[name]));
			}
		}
		return names;
	};

	const gaps = new Map<string, CatalogItem[]>();
	const unmapped = new Set<string>();
	const bcdOnly = new Set<string>();
	const listedElements = new Set(items.filter(item => item.kind === 'element').map(item => item.key));
	for (const item of items) {
		const match = /^([^[]+)\[([^\]]+)\]$/.exec(item.key);
		let present: boolean;
		if (match === null) {
			present = specs.has(item.key);
		} else if (item.group === true) {
			const sides = GROUPS.get(match[1] ?? '');
			if (sides === undefined) {
				unmapped.add(match[1] ?? '');
				continue;
			}
			// The names of a category are compared as the elements that select it compare them: HTML ones without
			// regard to ASCII case.
			const wanted = (match[2] ?? '').toLowerCase();
			present =
				sides === null ||
				sides.every(side =>
					side.some(category =>
						Object.keys(categories[category] ?? {}).some(name => name.toLowerCase() === wanted),
					),
				);
		} else {
			const spec = specs.get(match[1] ?? '');
			if (spec === undefined) {
				// An element that a catalog lists is the gap, and an attribute of it says nothing more. A name that is
				// neither an element nor a known group is a group that `GROUPS` lacks.
				if (!listedElements.has(match[1] ?? '')) {
					unmapped.add(match[1] ?? '');
				}
				continue;
			}
			const own = attributesOf(spec).get(fold(spec.name, match[2] ?? ''));
			present = own === true || (own === false && item.standard !== true);
			if (own === false && !present) {
				bcdOnly.add(item.key);
			}
		}
		if (!present) {
			gaps.set(item.key, [...(gaps.get(item.key) ?? []), item]);
		}
	}

	const problems: Problem[] = [];
	for (const group of unmapped) {
		problems.push({
			kind: 'catalog-unmapped',
			citation: null,
			message: `webref gives attributes to \`${group}\`, which is neither an element of the data or of a catalog nor a group of global attributes that GROUPS in scripts/spec-citations/catalogs.ts maps to categories of the data`,
			subject: group,
		});
	}
	const complete = lists.complete ?? true;
	for (const exception of lists.exceptions) {
		if (!gaps.delete(exception.key) && complete) {
			problems.push({
				kind: 'catalog-entry-stale',
				citation: null,
				message: `CATALOG_EXCEPTIONS answers \`${exception.key}\`, which no catalog lists apart from the data any more. Remove the entry from scripts/spec-citations/catalogs.ts.`,
				subject: `exception ${exception.key}`,
			});
		}
	}
	for (const entry of lists.tracked) {
		const sources = gaps.get(entry.key);
		const open = lists.issueOpen(entry.issue);
		if (sources === undefined) {
			if (!complete) {
				continue;
			}
			problems.push({
				kind: 'catalog-entry-stale',
				citation: null,
				message: `#${entry.issue} tracks \`${entry.key}\`, which no catalog lists apart from the data any more. Remove the entry from CATALOG_TRACKED in scripts/spec-citations/catalogs.ts.`,
				subject: `tracked ${entry.key}`,
			});
			continue;
		}
		gaps.delete(entry.key);
		if (open === false) {
			problems.push({
				kind: 'catalog-entry-stale',
				citation: null,
				message: `#${entry.issue} is closed, and it tracks \`${entry.key}\`, which the data still does not have. ${describe(entry.key, sources, bcdOnly)}`,
				subject: `closed ${entry.key}`,
			});
		} else {
			problems.push({
				kind: 'catalog-tracked',
				citation: null,
				message: `#${entry.issue}: ${describe(entry.key, sources, bcdOnly)}`,
				subject: entry.key,
			});
		}
	}
	for (const [key, sources] of gaps) {
		problems.push({
			kind: 'catalog-missing',
			citation: null,
			message: describe(key, sources, bcdOnly),
			subject: key,
		});
	}
	return problems;
}

function describe(key: string, sources: readonly CatalogItem[], bcdOnly: ReadonlySet<string>): string {
	const said = sources.map(item =>
		item.source === 'bcd'
			? `BCD (${item.note})`
			: `webref: ${item.note}${item.href === undefined ? '' : ` <${item.href}>`}`,
	);
	const kind = sources[0]?.kind === 'attribute' ? 'attribute' : 'element';
	const has = bcdOnly.has(key)
		? 'which the data has only as BCD gives it (`nonStandard`), not as a specification defines it,'
		: 'which the data does not have,';
	return `The ${kind} \`${key}\`, ${has} is listed by ${[...new Set(said)].join('; ')}`;
}
