/**
 * @module The status flags that no specification defines: `nonStandard`, `experimental` and the vendor
 * `deprecated`, read from the pinned `@mdn/browser-compat-data` (BCD).
 *
 * Which authority says what:
 *
 * - A flag that a specification defines (`obsolete`; `deprecated` of the HTML Standard's "obsolete but conforming"
 *   features, of SVG 2 and of MathML) is hand-written in `src/spec.*.jsonc` with the citation of the passage. It wins:
 *   an attribute or an element with such a flag takes nothing from BCD, so that `no-obsolete-*` and
 *   `no-deprecated-*` do not report the same thing twice.
 * - What a specification does not define is what browsers implement, which BCD records. `nonStandard` is a feature
 *   that is not on the standards track (`standard_track === false`); `experimental` and `deprecated` are BCD's. This
 *   applies to an attribute that the sources define as well, when it carries no flag of a specification: a
 *   definition in MathML 4 or in MathML 3 (`mtable[columnalign]`), which MathML Core and the browsers leave out, does
 *   not turn BCD's `nonStandard` off, and `nonStandard: true` written in a source stays. A flag written as `false` in a source is the maintainers'
 *   decision against BCD (`experimental: false` of `loading` of `audio`: the HTML Standard defines it).
 * - An element or an attribute that only a Community Group report defines is written in the sources with
 *   `nonStandard: true`, which stays whatever BCD's `standard_track` says: a report is not a specification
 *   (`geolocation`, `iframe[connectionallowlist]`). The flag of such an element covers its attributes.
 * - The markup of a proposal that an issue follows (`UPSTREAM_TRACKING` of `scripts/spec-citations/upstream.ts`) is
 *   written in the sources with the proposal's citation, and with `experimental: true` while BCD lacks it. Once BCD
 *   has the feature, the hand-written `true` is taken out and BCD gives the flag: a hand-written `true` wins over
 *   BCD, and would outlive BCD taking the flag back ({@link handWrittenExperimentalThatBCDHas}, which
 *   `test/structure.spec.mjs` holds the sources to).
 * - An obsolete element takes no flag from BCD for itself or its attributes: the specification calls the element
 *   obsolete, and the attributes it defines for it (HTML Standard 16.3) carry no flag of their own.
 * - A key that BCD has for an element and the sources lack is an attribute only where someone has decided so
 *   (`bcd-attribute-review.ts`, which says why that is a decision and not a rule); then it is added with
 *   `nonStandard: true`: the sources hold what the specifications define, so what only browsers implement is not
 *   standard. A key with no decision is left out and reported ({@link applyBCD} returns it as a candidate, and the
 *   spec watch reports it: `scripts/spec-citations/bcd-review.ts`). Before a feature is decided, it is read against
 *   the specifications, and one that a specification defines is written in the sources instead.
 *
 * BCD is looked up by the direct path only: `<namespace>.elements.<element>.<attribute>`, then
 * `<namespace>.global_attributes.<attribute>`. A fallback to the attribute of another element, or to an event
 * (`api.*_event`), was measured to give wrong matches.
 * An attribute of an HTML element matches its key ASCII case-insensitively, one of SVG or MathML exactly (`sameName`).
 *
 * The flags are written as `true` or not at all, except where an element takes back a flag that BCD gave a global
 * attribute of its category: `false` is written then, as the maintainers write it to decide against BCD.
 * @see https://github.com/mdn/browser-compat-data/blob/main/schemas/compat-data-schema.md#status-information
 */

/**
 * The `status` block of a BCD feature. BCD has no `obsolete`: a feature removed from browsers is `deprecated`.
 */
export type BCDStatus = {
	readonly deprecated?: boolean;
	readonly experimental?: boolean;
	readonly standard_track?: boolean;
};

/**
 * The `__compat` block of a BCD feature, of which `status` and the signals of `readSignals` are read.
 */
export type BCDCompat = {
	readonly status?: BCDStatus;
	readonly description?: string;
	readonly spec_url?: string | readonly string[];
	readonly mdn_url?: string;
};

/**
 * A node of the BCD tree: a feature has `__compat`, and its children are the features beneath it.
 */
export type BCDNode = {
	readonly __compat?: BCDCompat;
	readonly [key: string]: BCDNode | BCDCompat | undefined;
};

/**
 * What was decided of a key of BCD that has no definition in the sources: whether it is an attribute.
 * `packages/@markuplint/html-spec/generator/bcd-attribute-review.ts` holds the decisions.
 */
export type BCDReviewEntry = {
	readonly verdict: 'attribute' | 'not-attribute';
	/** Why: what the key is, in a sentence */
	readonly reason: string;
	/** The passages that show it: a specification, a page of MDN, the feature of BCD */
	readonly sources: readonly string[];
};

/**
 * The decisions, by the path of the key in BCD (`html.elements.iframe.credentialless`,
 * `svg.global_attributes.clip`; {@link bcdReviewKey}).
 */
export type BCDReview = Readonly<Record<string, BCDReviewEntry>>;

/**
 * A key of BCD beneath an element, or among the global attributes of a namespace, that has the shape of an
 * attribute name and that the sources lack. It is an attribute only when {@link BCDReview} says so.
 */
export type BCDCandidate = {
	/** The path of the key ({@link bcdReviewKey}) */
	readonly key: string;
	/** The name of the attribute it would be (`xlink:href` for `xlink_href`) */
	readonly name: string;
	/** The element it is beneath, as the data names it (`svg:view`), or `null` for a global attribute of a namespace */
	readonly element: string | null;
	readonly namespace: BCDNamespace;
};

/**
 * The namespace of a BCD tree that an element or a global attribute belongs to.
 */
export type BCDNamespace = 'html' | 'svg' | 'mathml';

/**
 * The flags that BCD gives, each written as `true` or not at all.
 */
export type BCDFlags = {
	nonStandard?: true;
	experimental?: true;
	deprecated?: true;
};

/**
 * The fields of an attribute entry that this module reads and writes.
 */
export type FlagFields = {
	obsolete?: unknown;
	deprecatedWhen?: unknown;
	deprecated?: boolean;
	experimental?: boolean;
	nonStandard?: boolean;
};

/**
 * An attribute of an element or of a global attribute category, as the sources write it.
 */
export type AttributeEntry = FlagFields & {
	/**
	 * The keywords that are experimental as the whole value while the attribute is not (hand-written: the markup of a
	 * proposal; {@link resolveKeywords}). Not a flag of the attribute, so `hasSpecFlag` does not count it.
	 */
	experimentalValues?: readonly string[];
	/**
	 * The keywords that are experimental as a token of the value, a set of space-separated tokens, while the attribute
	 * is not; as `experimentalValues` otherwise.
	 */
	experimentalTokens?: readonly string[];
	[key: string]: unknown;
};

/**
 * The global attribute categories (`#HTMLGlobalAttrs`, ...) that elements select from, by category name and attribute
 * name.
 */
export type Categories = Record<string, Record<string, AttributeEntry>>;

/**
 * What this module needs of the spec of an element.
 */
export type ElementLike = FlagFields & {
	readonly name: string;
	globalAttrs?: Record<string, unknown>;
	attributes?: Record<string, AttributeEntry>;
};

const FLAGS = ['nonStandard', 'experimental', 'deprecated'] as const;

/**
 * The category that takes an attribute that BCD has among the global attributes of a namespace and the sources
 * lack.
 */
const ADDED_TO: Readonly<Record<BCDNamespace, string>> = {
	html: '#HTMLGlobalAttrs',
	svg: '#SVGCoreAttrs',
	mathml: '#MathMLGlobalAttrs',
};

let bcdPromise: Promise<BCDNode> | undefined;

/**
 * Reads the installed BCD (`forLegacyNode` reads the JSON with `fs`, which the import attribute of the main entry
 * would need on Node.js 22 and later).
 *
 * @returns The root of the BCD tree
 */
export function loadBCD(): Promise<BCDNode> {
	bcdPromise ??= import('@mdn/browser-compat-data/forLegacyNode').then(
		mod => (mod.default ?? mod) as unknown as BCDNode,
	);
	return bcdPromise;
}

/**
 * @param name - The name of an attribute (`xlink:href`)
 * @returns The key that BCD gives it (`xlink_href`)
 */
export function toBCDKey(name: string) {
	return name.replace(/^(xlink|xml):/, '$1_');
}

/**
 * @param namespace - The namespace of the BCD tree
 * @param element - The local name of the element as BCD keys it, or `null` for a global attribute
 * @param key - The key of BCD (`xlink_href`)
 * @returns The path of the key (`svg.elements.a.xlink_href`, `html.global_attributes.part`): what
 *   {@link BCDReview} is keyed by
 */
export function bcdReviewKey(namespace: BCDNamespace, element: string | null, key: string) {
	return element === null ? `${namespace}.global_attributes.${key}` : `${namespace}.elements.${element}.${key}`;
}

/**
 * What the feature of a key says of itself, for the person (or the run of the `spec-check` skill) that decides whether
 * it is an attribute: the signals that a script can read of BCD. They are evidence and not the decision: no field of
 * BCD says what a feature is, and the decisions of `bcd-attribute-review.ts` are made by reading it.
 */
export type BCDSignals = {
	/** `description` of the feature, with its markup taken out; `undefined` when BCD gives none */
	readonly description?: string;
	/** `spec_url`, the definition that BCD links */
	readonly specUrls: readonly string[];
	/** `mdn_url` */
	readonly mdnUrl?: string;
	/** The status of BCD in words (`not on the standards track`, `deprecated`, `experimental`) */
	readonly status: readonly string[];
	/**
	 * `description` names something else than the attribute (`cross-origin top-navigation requires user-activation`,
	 * `svgView() fragment identifier`). A heuristic from the data as read: BCD gives the attributes it has no
	 * description, or their name (`xlink:href`, `autoplay attribute`). A description that carries a note also differs
	 * from the name, so it is evidence to read, never a verdict.
	 */
	readonly describesAnotherThing: boolean;
};

/**
 * @param bcd - The root of the BCD tree
 * @param key - The path of a key ({@link bcdReviewKey})
 * @param name - The name of the attribute it would be
 * @returns What BCD says of the feature, or `undefined` when BCD has no feature at the path
 */
export function readSignals(bcd: BCDNode, key: string, name: string): BCDSignals | undefined {
	let node: BCDNode | undefined = bcd;
	for (const part of key.split('.')) {
		node = child(node, part);
	}
	const compat = node?.__compat;
	if (!compat) {
		return undefined;
	}
	const description = compat.description?.replaceAll(/<[^>]*>/g, '').trim();
	const status = compat.status;
	const own = description?.replace(/\s+attributes?$/i, '').toLowerCase();
	return {
		...(description === undefined ? {} : { description }),
		specUrls: compat.spec_url === undefined ? [] : [compat.spec_url].flat(),
		...(compat.mdn_url === undefined ? {} : { mdnUrl: compat.mdn_url }),
		status: [
			status?.standard_track === false ? 'not on the standards track' : null,
			status?.deprecated ? 'deprecated' : null,
			status?.experimental ? 'experimental' : null,
		].filter(flag => flag !== null),
		describesAnotherThing: own !== undefined && own !== name.toLowerCase(),
	};
}

/**
 * @param key - A key beneath an element or among the global attributes of BCD
 * @returns The name of the attribute, or `null` when the key is not an attribute: `__compat`, a feature of the
 *   element (`text_fragments`, `data_attributes`, `type_checkbox`) or anything that is not a name
 */
export function fromBCDKey(key: string) {
	if (/^(?:xlink|xml)_[a-z]+$/.test(key)) {
		return key.replace(/^(xlink|xml)_/, '$1:');
	}
	return /^[a-z][a-z0-9-]*$/i.test(key) ? key : null;
}

/**
 * @param node - A feature of BCD
 * @returns The flags it carries, or `undefined` when it has no status (BCD does not have the feature)
 */
export function readStatus(node?: BCDNode): BCDFlags | undefined {
	const status = node?.__compat?.status;
	if (!status) {
		return undefined;
	}
	const flags: BCDFlags = {};
	if (status.standard_track === false) {
		flags.nonStandard = true;
	}
	if (status.experimental) {
		flags.experimental = true;
	}
	if (status.deprecated) {
		flags.deprecated = true;
	}
	return flags;
}

function child(node: BCDNode | undefined, key: string) {
	return node?.[key] as BCDNode | undefined;
}

/**
 * Whether two attribute names of a namespace are the same attribute. The HTML parser lowercases the attribute names
 * of an HTML element, and BCD spells a few of them in camelCase (`manifestId` of `install`), so in the html namespace
 * they match ASCII case-insensitively; an attribute of SVG or MathML keeps its case (`viewBox`), so there they match
 * exactly. `scripts/spec-citations/catalogs.ts` folds the names of webref by namespace the same way.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
 */
function sameName(ns: BCDNamespace, a: string, b: string) {
	return ns === 'html' ? asciiLowercase(a) === asciiLowercase(b) : a === b;
}

/** Lowercases the ASCII upper alphas only, as the HTML parser does (`String#toLowerCase` folds others too). */
function asciiLowercase(name: string) {
	return name.replaceAll(/[A-Z]/g, c => c.toLowerCase());
}

/**
 * @returns Of `names`, the one that is the same attribute as `name` ({@link sameName}), the exact spelling first
 */
function findName(ns: BCDNamespace, names: Iterable<string>, name: string) {
	const list = [...names];
	return list.includes(name) ? name : list.find(other => sameName(ns, other, name));
}

/**
 * @returns The child of `node` that is the attribute keyed `key` ({@link sameName})
 */
function attrChild(node: BCDNode | undefined, ns: BCDNamespace, key: string) {
	const found = findName(ns, Object.keys(node ?? {}), key);
	return found === undefined ? undefined : child(node, found);
}

/**
 * @param bcd - The root of the BCD tree
 * @param ns - The namespace of the element
 * @param element - The local name of the element
 * @param attr - The name of the attribute
 * @returns The flags of the attribute of the element, by the direct path and then among the global attributes of
 *   the namespace; `undefined` when BCD has neither
 */
export function lookupAttributeStatus(bcd: BCDNode, ns: BCDNamespace, element: string, attr: string) {
	const key = toBCDKey(attr);
	return (
		readStatus(attrChild(child(child(child(bcd, ns), 'elements'), element), ns, key)) ??
		readStatus(attrChild(child(child(bcd, ns), 'global_attributes'), ns, key))
	);
}

/**
 * @returns Whether the entry carries a flag that a specification defines (`obsolete`, `deprecated`), which closes it to
 *   BCD
 */
function hasSpecFlag(entry: FlagFields) {
	return !!entry.obsolete || entry.deprecated === true || entry.deprecatedWhen !== undefined;
}

/**
 * Whether a specification flags the attribute itself, so that its keywords take nothing from BCD. `deprecatedWhen`
 * marks some values of the attribute (`script[type]`: the JavaScript MIME types), not the attribute, and leaves the
 * other keywords to BCD.
 */
function closesKeywords(entry: FlagFields) {
	return !!entry.obsolete || entry.deprecated === true;
}

/**
 * Decides the flags of one entry.
 *
 * @param manual - The flags written in the sources
 * @param status - What BCD gives; `undefined` when BCD does not have the feature
 * @returns The flags that the entry carries. A flag that a specification defines (`obsolete`, `deprecated`)
 *   closes the entry to BCD. A flag written as `false` is the maintainers' decision against BCD's.
 */
export function resolveFlags(manual: FlagFields, status?: BCDFlags): BCDFlags {
	const specFlag = hasSpecFlag(manual);
	const flags: BCDFlags = {};
	for (const flag of FLAGS) {
		if (manual[flag] === true || (manual[flag] === undefined && !specFlag && status?.[flag])) {
			flags[flag] = true;
		}
	}
	return flags;
}

/**
 * Replaces the flags of an entry by the resolved ones.
 */
function setFlags<T extends FlagFields>(entry: T, flags: BCDFlags) {
	// `false` is a decision against BCD: it is kept, so that the entry still says it where a category says otherwise
	const decided = FLAGS.filter(flag => entry[flag] === false && flags[flag] === undefined);
	for (const flag of FLAGS) {
		delete entry[flag];
	}
	Object.assign(entry, flags);
	for (const flag of decided) {
		entry[flag] = false;
	}
}

/**
 * The namespace of the BCD global attributes that a category stands for. Only the categories of the attributes that
 * every element of a markup language may have are read (BCD's `global_attributes`): the categories of one group of
 * elements (`#HTMLLinkAndFetchingAttrs`, `#HTMLFormControlElementAttrs`, ...) are flagged per element by the direct
 * path, and `#ARIAAttrs` has no counterpart in BCD.
 */
function categoryNamespace(category: string): BCDNamespace | undefined {
	if (category === '#HTMLGlobalAttrs' || category === '#GlobalEventAttrs') {
		return 'html';
	}
	if (category.startsWith('#SVG') || category === '#XLinkAttrs') {
		return 'svg';
	}
	if (category === '#MathMLGlobalAttrs') {
		return 'mathml';
	}
	return undefined;
}

function getNamespace(name: string): { ns: BCDNamespace; localName: string } {
	if (name.startsWith('svg:')) {
		return { ns: 'svg', localName: name.slice(4) };
	}
	if (name.startsWith('mml:')) {
		return { ns: 'mathml', localName: name.slice(4) };
	}
	return { ns: 'html', localName: name };
}

/**
 * The attributes that the categories an element selects give it.
 */
function selectedAttributes(el: ElementLike, categories: Categories) {
	const selected = new Map<string, { entry: AttributeEntry; category: string }>();
	for (const [category, selection] of Object.entries(el.globalAttrs ?? {})) {
		const attrs = categories[category] ?? {};
		const names = selection === true ? Object.keys(attrs) : Array.isArray(selection) ? (selection as string[]) : [];
		for (const name of names) {
			selected.set(name, { entry: attrs[name] ?? {}, category });
		}
	}
	return selected;
}

/**
 * Decides the experimental keywords of an attribute (`experimentalValues`, `experimentalTokens`), which the sources
 * write by hand for the markup of a proposal: a keyword that BCD lacks stays, one that BCD marks experimental stays,
 * and one that BCD has without that mark is taken out. Only BCD's `experimental` is read: the fields say nothing else
 * of a keyword. BCD keys the keyword beneath the feature of the attribute (`html.elements.link.rel.preload`,
 * `html.elements.script.type.importmap`); a keyword that BCD keys otherwise (`input.type_color`,
 * `a.target.unfencedTop` for `_unfencedTop`) is not found there and stays as written. A keyword taken out here is also
 * named by {@link handWrittenExperimentalThatBCDHas}, so the source is cleaned up.
 *
 * @param entry - The attribute, changed in place
 * @param node - BCD's feature of the attribute
 */
function resolveKeywords(entry: AttributeEntry, nodes: KeywordNodes, keepEmpty = false) {
	for (const field of KEYWORD_FIELDS) {
		const keywords = entry[field];
		if (!keywords) {
			continue;
		}
		const kept = keywords.filter(keyword => !shippedByBCD(nodes, keyword));
		if (kept.length > 0 || keepEmpty) {
			entry[field] = kept;
		} else {
			delete entry[field];
		}
	}
}

const KEYWORD_FIELDS = ['experimentalValues', 'experimentalTokens'] as const;

/**
 * The features of BCD where a keyword of an attribute is looked up, the most specific first: beneath the attribute of
 * the element, then beneath the global attribute of the namespace.
 */
type KeywordNodes = readonly (BCDNode | undefined)[];

/**
 * @returns The features of the attribute of the element where its keywords are looked up ({@link KeywordNodes})
 */
function keywordNodesOf(bcd: BCDNode, ns: BCDNamespace, element: BCDNode | undefined, name: string): KeywordNodes {
	const key = toBCDKey(name);
	return [attrChild(element, ns, key), attrChild(child(child(bcd, ns), 'global_attributes'), ns, key)];
}

/**
 * @returns Whether BCD has the keyword, at the first of the features that has it, without marking it experimental
 */
function shippedByBCD(nodes: KeywordNodes, keyword: string) {
	for (const node of nodes) {
		const status = readStatus(child(node, keyword));
		if (status) {
			return !status.experimental;
		}
	}
	return false;
}

/**
 * @returns The keywords of the entry that {@link resolveKeywords} takes out
 */
function keywordsBCDShips(entry: AttributeEntry, nodes: KeywordNodes) {
	if (closesKeywords(entry)) {
		return [];
	}
	return KEYWORD_FIELDS.flatMap(field => entry[field] ?? []).filter(keyword => shippedByBCD(nodes, keyword));
}

/**
 * @returns `given`: the flags that BCD gave to the entries of the categories, as `<category>|<name>|<flag>` (an element
 *   that BCD flags differently has to be able to take them back); `added`: the names that it added to a category, by
 *   category (an element that selects the category by a list of names has to take them).
 */
function applyToCategories(
	categories: Categories,
	bcd: BCDNode,
	review: BCDReview,
	candidates: Map<string, BCDCandidate>,
) {
	const given = new Set<string>();
	const added = new Map<string, string[]>();
	const globals = new Map<BCDNamespace, Map<string, BCDNode>>();
	const globalKeys = new Map<BCDNamespace, Map<string, string>>();
	for (const ns of ['html', 'svg', 'mathml'] as const) {
		const attrs = new Map<string, BCDNode>();
		const keys = new Map<string, string>();
		const node = child(child(bcd, ns), 'global_attributes');
		for (const key of Object.keys(node ?? {})) {
			const name = fromBCDKey(key);
			const attr = child(node, key);
			if (name !== null && attr?.__compat) {
				attrs.set(name, attr);
				keys.set(name, key);
			}
		}
		globals.set(ns, attrs);
		globalKeys.set(ns, keys);
	}

	const known: Record<BCDNamespace, Set<string>> = { html: new Set(), svg: new Set(), mathml: new Set() };
	for (const [category, attrs] of Object.entries(categories)) {
		const ns = categoryNamespace(category);
		if (!ns) {
			continue;
		}
		for (const [name, entry] of Object.entries(attrs)) {
			known[ns].add(name);
			const attrs = globals.get(ns);
			const key = findName(ns, attrs?.keys() ?? [], name);
			const attrNode = key === undefined ? undefined : attrs?.get(key);
			// An entry that a specification flags takes nothing from BCD (module comment), its keywords included
			if (!closesKeywords(entry)) {
				resolveKeywords(entry, [attrNode]);
			}
			const flags = resolveFlags(entry, readStatus(attrNode));
			for (const flag of FLAGS) {
				if (flags[flag] && entry[flag] !== true) {
					given.add(`${category}|${name}|${flag}`);
				}
			}
			setFlags(entry, flags);
		}
	}

	for (const ns of ['html', 'svg', 'mathml'] as const) {
		const target = categories[ADDED_TO[ns]];
		if (!target) {
			continue;
		}
		for (const [name, attr] of globals.get(ns) ?? []) {
			if (findName(ns, known[ns], name) === undefined) {
				const path = bcdReviewKey(ns, null, globalKeys.get(ns)?.get(name) ?? toBCDKey(name));
				candidates.set(path, { key: path, name, element: null, namespace: ns });
				// A key is an attribute only where the decisions say so (module comment)
				if (review[path]?.verdict === 'attribute') {
					target[name] = { ...readStatus(attr), nonStandard: true };
					added.set(ADDED_TO[ns], [...(added.get(ADDED_TO[ns]) ?? []), name]);
				}
			}
		}
	}
	return { given, added };
}

function applyToElement(
	el: ElementLike,
	categories: Categories,
	sourceCategories: Readonly<Categories>,
	given: ReadonlySet<string>,
	added: ReadonlyMap<string, readonly string[]>,
	bcd: BCDNode,
	review: BCDReview,
	candidates: Map<string, BCDCandidate>,
) {
	const { ns, localName } = getNamespace(el.name);
	for (const [category, selection] of Object.entries(el.globalAttrs ?? {})) {
		const names = added.get(category);
		if (names && Array.isArray(selection) && el.globalAttrs) {
			el.globalAttrs[category] = [...selection, ...names.filter(name => !selection.includes(name))];
		}
	}
	const node = child(child(child(bcd, ns), 'elements'), localName);
	const obsolete = !!el.obsolete;

	if (!obsolete) {
		setFlags(el, resolveFlags(el, readStatus(node)));
	}

	const attributes = (el.attributes ??= {});
	const selected = selectedAttributes(el, categories);

	for (const [name, entry] of Object.entries(attributes)) {
		if (!obsolete) {
			// Read before BCD's flags are set: a `deprecated` that BCD gives is no flag of a specification
			const ownFlagged = closesKeywords(entry);
			setFlags(entry, resolveFlags(entry, lookupAttributeStatus(bcd, ns, localName, name)));
			// An obsolete element takes nothing from BCD (module comment), its keywords included, and neither does an
			// entry that a specification flags.
			// An own attribute replaces a field of a category's entry of the same name only where it writes the field
			// (`getAttrSpecs` merges the two), so the category's keywords are decided for this element as well, and
			// an empty list stands for none. The keywords of a category's entry that a specification flags are kept
			// as written.
			const nodes = keywordNodesOf(bcd, ns, node, name);
			const fromCategory = findName(ns, selected.keys(), name);
			const categorySource =
				fromCategory === undefined
					? undefined
					: sourceCategories[selected.get(fromCategory)?.category ?? '']?.[fromCategory];
			const inherited: AttributeEntry = {};
			for (const field of KEYWORD_FIELDS) {
				const keywords = categorySource?.[field];
				if (entry[field] === undefined && keywords) {
					inherited[field] = [...keywords];
				}
			}
			if (!ownFlagged) {
				// An own field that BCD ships every keyword of is an empty list where a category's entry has the field
				// too, so that it still replaces the category's
				resolveKeywords(entry, nodes, true);
				for (const field of KEYWORD_FIELDS) {
					if (entry[field]?.length === 0 && !categorySource?.[field]) {
						delete entry[field];
					}
				}
				if (categorySource && !closesKeywords(categorySource)) {
					resolveKeywords(inherited, nodes, true);
				}
			}
			Object.assign(entry, inherited);
		}
	}

	if (obsolete) {
		return;
	}

	// The keywords of a category's attribute are decided for each element that selects it, as those of its own
	// attributes are: what BCD says beneath the element is more specific than the global attribute, and a category
	// that is no namespace's global attributes (`#HTMLLinkAndFetchingAttrs`) is read only here.
	const own = Object.keys(attributes);
	for (const [name, { entry, category }] of selected) {
		const source = sourceCategories[category]?.[name];
		if (!source || closesKeywords(source) || findName(ns, own, name) !== undefined) {
			continue;
		}
		const decided: AttributeEntry = { ...source };
		resolveKeywords(decided, keywordNodesOf(bcd, ns, node, name), true);
		for (const field of KEYWORD_FIELDS) {
			if (!source[field] || (decided[field] ?? []).join(' ') === (entry[field] ?? []).join(' ')) {
				continue;
			}
			// An empty list overrides the category's: no keyword of it is experimental on this element.
			attributes[name] = { ...attributes[name], [field]: decided[field] };
		}
	}

	if (!node) {
		return;
	}

	for (const key of Object.keys(node)) {
		const name = fromBCDKey(key);
		const attr = child(node, key);
		if (name === null || !attr?.__compat || findName(ns, own, name) !== undefined) {
			continue;
		}
		const status = readStatus(attr);
		const selectedName = findName(ns, selected.keys(), name);
		const fromCategory = selectedName === undefined ? undefined : selected.get(selectedName);
		if (selectedName !== undefined && fromCategory) {
			// What BCD says of the attribute for this element is more specific than what it says of the global
			// attribute: the flags that BCD gave the category are decided again, the ones of the specification stay.
			const { entry, category } = fromCategory;
			const own: AttributeEntry = { ...entry };
			for (const flag of FLAGS) {
				if (given.has(`${category}|${selectedName}|${flag}`)) {
					delete own[flag];
				}
			}
			const wanted = resolveFlags(own, status);
			const override: Partial<Record<(typeof FLAGS)[number], boolean>> = {};
			for (const flag of FLAGS) {
				if (wanted[flag] && !entry[flag]) {
					override[flag] = true;
				} else if (!wanted[flag] && entry[flag]) {
					override[flag] = false;
				}
			}
			if (Object.keys(override).length > 0) {
				// Merged with the override of the keywords above
				attributes[selectedName] = { ...attributes[selectedName], ...override };
			}
		} else {
			const path = bcdReviewKey(ns, localName, key);
			candidates.set(path, { key: path, name, element: el.name, namespace: ns });
			// A key is an attribute only where the decisions say so (module comment)
			if (review[path]?.verdict === 'attribute') {
				attributes[name] = { ...status, nonStandard: true };
			}
		}
	}
}

/**
 * Gives the elements and the global attribute categories the status flags that BCD has, by the rules in the
 * module comment.
 *
 * @template T - The element spec
 * @param specs - The element specs, as the generator reads them from the sources
 * @param categories - The global attribute categories (`#globalAttrs`)
 * @param bcd - The root of the BCD tree
 * @param review - What was decided of the keys that the sources lack ({@link BCDReview}); a key it does not say is an
 *   attribute is not added (the generator gives `BCD_ATTRIBUTE_REVIEW`; it has no default, so that a caller cannot
 *   leave the decisions out)
 * @returns Copies of both, flagged, and the keys of BCD that the sources lack (`candidates`, by path, the ones
 *   decided included: what the decisions have to cover). What it is given is not changed.
 */
export function applyBCD<T extends ElementLike>(
	specs: readonly T[],
	categories: Categories,
	bcd: BCDNode,
	review: BCDReview,
) {
	const candidates = new Map<string, BCDCandidate>();
	const copiedCategories = structuredClone(categories);
	const { given, added } = applyToCategories(copiedCategories, bcd, review, candidates);
	const copiedSpecs = structuredClone(specs) as T[];
	for (const el of copiedSpecs) {
		applyToElement(el, copiedCategories, categories, given, added, bcd, review, candidates);
	}
	return { specs: copiedSpecs, globalAttrs: copiedCategories, candidates: [...candidates.values()] };
}

/**
 * The entries of the sources that write `experimental: true` for a feature that BCD has, by every path where
 * {@link applyBCD} reads BCD for them: the element (`<namespace>.elements.<element>`), its attribute
 * ({@link lookupAttributeStatus}), and the attribute of a category, among the global attributes of the category's
 * namespace and beneath each element that selects it (where a hand-written `true` wins over BCD's flag for that
 * element too).
 *
 * The flag is written by hand only for a feature that BCD lacks in that namespace: the markup of a proposal that an
 * issue follows (`spec-check` skill, step 2, "Tracked"), what no specification defines, or the SVG and MathML copy of
 * a global attribute that BCD flags for HTML only (`elementtiming`). A hand-written `true` wins over BCD
 * ({@link resolveFlags}), so once BCD has the feature the flag is BCD's to give, and a hand-written one would outlive
 * BCD taking it back when browsers ship the feature.
 *
 * Left out, as {@link applyBCD} gives them no flag of BCD: an obsolete element with its attributes and what it
 * selects, an entry that carries a flag of a specification, and the entry of a category that an attribute of the
 * element itself shadows. `nonStandard: true` is not looked at: written for a feature that only a Community Group
 * report defines, it stays whatever BCD says.
 *
 * @param specs - The element specs as the sources write them
 * @param categories - The global attribute categories as the sources write them
 * @param bcd - The root of the BCD tree
 * A keyword of `experimentalValues` / `experimentalTokens` that BCD has without marking it experimental, which
 * {@link resolveKeywords} leaves out of the data, is named too (`<element>[<attribute>=<keyword>]`), so that it is taken
 * out of the source. It is looked up beneath the element's attribute (or the global attribute), and beneath the global
 * attribute for an entry of a category.
 *
 * @returns `<element>`, `<element>[<attribute>]`, `<category>[<attribute>]` or either with `=<keyword>`, sorted
 */
export function handWrittenExperimentalThatBCDHas(
	specs: readonly ElementLike[],
	categories: Readonly<Categories>,
	bcd: BCDNode,
) {
	/** A hand-written `true` that BCD would decide, which a flag of a specification does not keep from it. */
	const handWritten = (entry: FlagFields) => entry.experimental === true && !hasSpecFlag(entry);
	const found = new Set<string>();
	for (const [category, attrs] of Object.entries(categories)) {
		const ns = categoryNamespace(category);
		if (!ns) {
			continue;
		}
		const globals = child(child(bcd, ns), 'global_attributes');
		for (const [name, entry] of Object.entries(attrs)) {
			const node = attrChild(globals, ns, toBCDKey(name));
			if (handWritten(entry) && readStatus(node)) {
				found.add(`${category}[${name}]`);
			}
		}
	}
	// A keyword of a category is decided for each element that selects it (`applyToElement`), so it is named only when
	// BCD ships it for every one of them: where one still lacks it, the source is right to keep it.
	const categoryKeywords = new Map<string, boolean>();
	for (const el of specs) {
		const { ns, localName } = getNamespace(el.name);
		if (el.obsolete) {
			continue;
		}
		const node = child(child(child(bcd, ns), 'elements'), localName);
		if (handWritten(el) && readStatus(node)) {
			found.add(el.name);
		}
		const own = Object.keys(el.attributes ?? {});
		for (const [name, entry] of Object.entries(el.attributes ?? {})) {
			if (handWritten(entry) && lookupAttributeStatus(bcd, ns, localName, name)) {
				found.add(`${el.name}[${name}]`);
			}
			for (const keyword of keywordsBCDShips(entry, keywordNodesOf(bcd, ns, node, name))) {
				found.add(`${el.name}[${name}=${keyword}]`);
			}
		}
		for (const [name, { entry, category }] of selectedAttributes(el, categories)) {
			// An attribute of the element itself shadows the entry of the category for this element, the keywords
			// only where it writes them (`getAttrSpecs` merges the two).
			const ownName = findName(ns, own, name);
			const ownEntry = ownName === undefined ? undefined : el.attributes?.[ownName];
			if (ownName === undefined && handWritten(entry) && readStatus(attrChild(node, ns, toBCDKey(name)))) {
				found.add(`${category}[${name}]`);
			}
			const inherited: AttributeEntry = {};
			for (const field of KEYWORD_FIELDS) {
				if (ownEntry?.[field] === undefined && entry[field]) {
					inherited[field] = entry[field];
				}
			}
			if (closesKeywords(entry)) {
				continue;
			}
			// An own entry that a specification flags keeps the category's keywords as written (`applyToElement`)
			const keptAsWritten = !!ownEntry && closesKeywords(ownEntry);
			const nodes = keywordNodesOf(bcd, ns, node, name);
			for (const keyword of KEYWORD_FIELDS.flatMap(field => inherited[field] ?? [])) {
				const key = `${category}[${name}=${keyword}]`;
				categoryKeywords.set(
					key,
					(categoryKeywords.get(key) ?? true) && !keptAsWritten && shippedByBCD(nodes, keyword),
				);
			}
		}
	}
	for (const [key, shippedForEvery] of categoryKeywords) {
		if (shippedForEvery) {
			found.add(key);
		}
	}
	return [...found].toSorted();
}
