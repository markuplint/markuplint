import type {
	SelectorAttr,
	SelectorElement,
	SelectorMatchedResult,
	SelectorNode,
	SelectorResult,
	SelectorUnmatchedResult,
	Specificity,
} from './types.js';
import type { ReadonlyDeep, Writable } from 'type-fest';

import { getPossibleHeadingLevels, resolveNamespace } from '@markuplint/ml-spec';
import { asciiLowerCase, splitOnAsciiWhitespace, vuePropKey } from '@markuplint/shared';
import debug from 'debug';
import parser from 'postcss-selector-parser';

import { compareSpecificity } from './compare-specificity.js';
import { log as coreLog } from './debug.js';
import { foldAttrName } from './fold-attr-name.js';
import { InvalidSelectorError } from './invalid-selector-error.js';
import { isElement, isNonDocumentTypeChildNode, isPureHTMLElement } from './is.js';
import { getElementSibling, getElementSiblings } from './siblings.js';
import { typeNameMatches } from './type-name.js';

const selLog = coreLog.extend('selector');
const resLog = coreLog.extend('result');

let flagsKey: unknown;
let flags = { core: false, sel: false, res: false };

/**
 * The `enabled` state of the three loggers `Ruleset.match()` uses, which runs for every node and selector.
 * Reading three `enabled` getters per call showed up in profiles, so the result is reused until `debug.enable()` or
 * `debug.disable()` runs: both replace `debug.names`, which makes its identity the cache key. Setting
 * `logger.enabled` by hand does not replace it and is therefore not picked up.
 */
function readFlags() {
	if (debug.names !== flagsKey) {
		flagsKey = debug.names;
		flags = { core: coreLog.enabled, sel: selLog.enabled, res: resLog.enabled };
	}
	return flags;
}

/**
 * Registry of extended pseudo-class handlers keyed by pseudo-class name.
 *
 * Each handler is a curried function: given the pseudo-class content string,
 * it returns a matcher that tests a {@link SelectorElement} and produces
 * a {@link SelectorResult}.
 *
 * An extended pseudo-class weighs the same as a standard pseudo-class, `[0, 1, 0]`, whatever specificity its
 * handler reports ({@link specificityOf}).
 *
 * A handler is called once for each pseudo-class of a selector, when the selector is created, and the
 * matcher it returns is used for every element the selector is matched against. A matcher therefore keeps
 * no state that belongs to one element.
 *
 * A name of a pseudo-class that the engine implements itself (`:not`, `:is`, `:heading` …) is matched by the engine,
 * and a handler registered under that name is not called.
 */
export type ExtendedPseudoClass = Readonly<
	Record<
		string,
		(content: string) => (
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			el: SelectorElement,
		) => SelectorResult
	>
>;

/**
 * What {@link Selector#matchWithUnknown} gives for a selector that the markup does not decide
 * (`SelectorUnmatchedResult#unknown`): the specificity that it would have if it matched.
 */
export type UnknownMatch = { readonly unknown: true; readonly specificity: Specificity };

/**
 * CSS selector matcher that parses a selector string and matches it against nodes.
 *
 * Use {@link createSelector} to create cached instances with extended pseudo-class support.
 *
 * A selector has three outcomes, not two: it holds, it does not, or the markup does not decide it (a condition on the
 * value of an attribute that is known only when it is rendered, or on an attribute that a spread attribute may
 * set; `SelectorUnmatchedResult#unknown`). {@link Selector#match} reads the last as not matched;
 * {@link Selector#matchWithUnknown} tells it apart, for a reader whose answer must not be a report that the markup
 * cannot back. The parts of a selector combine as three-valued logic does (the details are at
 * `SelectorUnmatchedResult#unknown`).
 */
export class Selector {
	#ruleset: Ruleset;

	/**
	 * @param selector - The CSS selector string to parse
	 * @param extended - Extended pseudo-class handlers to register
	 */
	constructor(selector: string, extended: ExtendedPseudoClass = {}) {
		this.#ruleset = Ruleset.parse(selector, extended);
	}

	/**
	 * Tests whether the given node matches this selector.
	 *
	 * @param el - The node to test
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns The specificity of the most specific selector of the list that matches, or `false` if none matched
	 */
	match(el: SelectorNode, scope?: SelectorNode | null): Specificity | false {
		const result = this.matchWithUnknown(el, scope);
		return result !== false && 'unknown' in result ? false : result;
	}

	/**
	 * Tests whether the given node matches this selector, and tells a selector that the markup does not decide
	 * (`SelectorUnmatchedResult#unknown`) from one that does not hold.
	 *
	 * > If the selector is a selector list, this number is calculated for each selector in the list. For a given
	 * > matching process against the list, the specificity in effect is that of the most specific selector in the list
	 * > that matches.
	 *
	 * @param el - The node to test
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns The specificity of the most specific selector of the list that matches, `{ unknown: true, specificity }`
	 * with the highest specificity of the ones that are not decided if none matched and one is not decided by the
	 * markup, or `false` if none matched
	 * @see https://drafts.csswg.org/selectors-4/#specificity-rules
	 */
	matchWithUnknown(el: SelectorNode, scope?: SelectorNode | null): Specificity | false | UnknownMatch {
		scope = scope ?? (isElement(el) ? el : null);
		const results = this.search(el, scope);
		const matched = results.filter(result => result.matched);
		if (matched.length > 0) {
			return highestSpecificity(matched.map(result => result.specificity));
		}
		const unknown = results.filter(result => isUnknown(result));
		if (unknown.length > 0) {
			return { unknown: true, specificity: highestSpecificity(unknown.map(result => result.specificity)) };
		}
		return false;
	}

	/**
	 * Evaluates all comma-separated selectors against the given node
	 * and returns each result (matched or unmatched).
	 *
	 * @param el - The node to test
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns An array of results, one per comma-separated selector alternative
	 */
	search(el: SelectorNode, scope?: SelectorNode | null) {
		scope = scope ?? (isElement(el) ? el : null);
		return this.#ruleset.match(el, scope);
	}
}

class Ruleset {
	static parse(selector: string, extended: ExtendedPseudoClass) {
		const selectors: parser.Selector[] = [];
		try {
			parser(root => {
				selectors.push(...root.nodes);
			}).processSync(selector);
		} catch (error: unknown) {
			// What the parser says about the selector is shown when it is a diagnostic. A `TypeError`,
			// a `ReferenceError` or a `RangeError` is a defect of the parser (`:is(` reads a missing node),
			// whose text says nothing about the selector.
			if (error instanceof Error) {
				if (error instanceof TypeError || error instanceof ReferenceError || error instanceof RangeError) {
					throw new InvalidSelectorError(selector);
				}
				throw new InvalidSelectorError(selector, `Invalid selector: "${selector}" (${error.message})`);
			}
			throw error;
		}
		return new Ruleset(selectors, extended, 0);
	}

	#selectorGroup: StructuredSelector[] = [];

	/**
	 * @param relative - Whether the selectors are relative ones, those of `:has()` ({@link toAbsolute})
	 */
	constructor(
		selectors: ReadonlyDeep<parser.Selector[]>,
		extended: ExtendedPseudoClass,
		depth: number,
		relative = false,
	) {
		this.#selectorGroup.push(
			...selectors.map(selector => new StructuredSelector(selector, depth, extended, relative)),
		);

		if (this.#selectorGroup[0]?.headCombinator && depth <= 0) {
			if (this.#selectorGroup[0]?.selector) {
				throw new InvalidSelectorError(this.#selectorGroup[0]?.selector);
			}
			throw new Error('Combinated selector depth is not expected');
		}
	}

	match(el: SelectorNode, scope: SelectorNode | null): SelectorResult[] {
		const { core: coreEnabled, sel: selEnabled, res: resEnabled } = readFlags();
		if (coreEnabled) {
			coreLog(
				'<%s> (%s)',
				isElement(el) ? el.localName : el.nodeName,
				scope ? (isElement(scope) ? scope.localName : scope.nodeName) : null,
			);
		}
		return this.#selectorGroup.map(selector => {
			if (selEnabled) {
				selLog('"%s"', selector.selector);
			}
			const res = selector.match(el, scope, selEnabled);
			if (resEnabled) {
				resLog('%s "%s" => %o', isElement(el) ? el.localName : el.nodeName, selector.selector, res);
			}
			return res;
		});
	}
}

class StructuredSelector {
	#edge: SelectorTarget;
	readonly headCombinator: string | null;
	#selector: ReadonlyDeep<parser.Selector>;
	readonly #specificity: Specificity;

	constructor(
		selector: ReadonlyDeep<parser.Selector>,
		depth: number,
		extended: ExtendedPseudoClass,
		relative: boolean,
	) {
		this.#selector = selector;
		this.#specificity = specificityOf(selector.nodes);
		this.#edge = new SelectorTarget(extended, depth);
		this.headCombinator =
			this.#selector.nodes[0]?.type === 'combinator' ? (this.#selector.nodes[0].value ?? null) : null;
		const nodes = relative || (0 < depth && this.headCombinator) ? toAbsolute(selector) : selector.nodes;
		const source = selector.toString();
		for (const node of nodes) {
			switch (node.type) {
				case 'combinator': {
					assertSupportedCombinator(node.value, selector.toString());
					const combinedTarget = new SelectorTarget(extended, depth);
					combinedTarget.from(this.#edge, node);
					this.#edge = combinedTarget;
					break;
				}
				case 'root':
				case 'string': {
					throw new InvalidSelectorError(selector.toString(), `Unsupported selector: ${selector.toString()}`);
				}
				case 'nesting': {
					throw new InvalidSelectorError(
						selector.toString(),
						`Unsupported nested selector: ${selector.toString()}`,
					);
				}
				case 'comment': {
					throw new InvalidSelectorError(
						selector.toString(),
						`Unsupported comment in selector: ${selector.toString()}`,
					);
				}
				default: {
					this.#edge.add(node, source);
				}
			}
		}
	}

	get selector() {
		return this.#selector.nodes.join('');
	}

	match(el: SelectorNode, scope: SelectorNode | null, logEnabled: boolean): SelectorResult {
		return { specificity: this.#specificity, ...this.#edge.match(el, scope, 0, logEnabled) };
	}
}

class SelectorTarget {
	attr: ReadonlyDeep<parser.Attribute>[] = [];
	class: ReadonlyDeep<parser.ClassName>[] = [];
	#combinedFrom: {
		target: ReadonlyDeep<SelectorTarget>;
		combinator: ReadonlyDeep<parser.Combinator>;
	} | null = null;

	readonly depth: number;
	#extended: ExtendedPseudoClass;
	id: ReadonlyDeep<parser.Identifier>[] = [];
	#isAdded = false;
	/** Each pseudo-class and what it does to an element, made when it is added (`compilePseudo`) */
	readonly #pseudo: { readonly node: ReadonlyDeep<parser.Pseudo>; readonly match: PseudoMatcher }[] = [];
	tag: ((ReadonlyDeep<parser.Tag> | ReadonlyDeep<parser.Universal>) & { _namespace?: string }) | null = null;

	constructor(extended: ExtendedPseudoClass, depth: number) {
		this.#extended = extended;
		this.depth = depth;
	}

	add(
		selector:
			| ReadonlyDeep<parser.Tag>
			| ReadonlyDeep<parser.Identifier>
			| ReadonlyDeep<parser.ClassName>
			| ReadonlyDeep<parser.Attribute>
			| ReadonlyDeep<parser.Universal>
			| ReadonlyDeep<parser.Pseudo>,
		source: string,
	) {
		this.#isAdded = true;
		switch (selector.type) {
			case 'tag':
			case 'universal': {
				this.tag = selector;
				break;
			}
			case 'id': {
				this.id.push(selector);
				break;
			}
			case 'class': {
				this.class.push(selector);
				break;
			}
			case 'attribute': {
				this.attr.push(selector);
				break;
			}
			case 'pseudo': {
				this.#pseudo.push({
					node: selector,
					match: compilePseudo(selector, source, this.#extended, this.depth),
				});
				break;
			}
		}
	}

	from(target: ReadonlyDeep<SelectorTarget>, combinator: ReadonlyDeep<parser.Combinator>) {
		this.#combinedFrom = { target, combinator };
	}

	/**
	 * @param logEnabled - `selLog.enabled`, read once by `Ruleset.match` and threaded through the recursion
	 * so that each combinator step and ancestor does not pay the `enabled` getter again.
	 */
	match(el: SelectorNode, scope: SelectorNode | null, count: number, logEnabled: boolean): TargetResult {
		const result = this.#match(el, scope, count, logEnabled);
		if (logEnabled) {
			const nodeName = el.nodeName;
			const selector = this.#combinedFrom?.target.toString() ?? this.toString();
			const combinator = result.combinator ? ` ${result.combinator}` : '';
			selLog('The %s element by "%s" => %s (%d)', nodeName, `${selector}${combinator}`, result.matched, count);
			if (selector === ':scope') {
				selLog(`† Scope is the ${scope?.nodeName ?? null}`);
			}
		}
		delete result.combinator;
		return result;
	}

	toString() {
		return [
			this.tag?.toString() ?? '',
			this.id.map(id => `#${id.value}`).join(''),
			this.class.map(c => `.${c.value}`).join(''),
			this.attr.map(attr => `[${attr.toString()}]`).join(''),
			this.#pseudo.map(pseudo => pseudo.node.value).join(''),
		].join('');
	}

	/**
	 * The nodes that a combinator reaches from an element ({@link reachedBy}), of which this selector is matched with each.
	 * One with `:scope` matches none but the scope, so for the anchor of `:has()` it is enough to know that the anchor is
	 * among them: going through the siblings from every candidate (`li:has(~ li)`) takes the cube of their number.
	 */
	reached(
		combinator: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
		scope: SelectorNode | null,
	): Iterable<SelectorNode> {
		if (combinator === '~' && currentAnchor && currentAnchor.el === scope && this.#hasScope) {
			return isAfterAnchor(el, currentAnchor) ? [currentAnchor.el] : [];
		}
		return reachedBy(combinator, el, scope);
	}

	get #hasScope(): boolean {
		return this.#pseudo.some(({ node }) => asciiLowerCase(node.value) === ':scope');
	}

	#match(
		el: SelectorNode,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
	): TargetResult & { combinator?: string } {
		const unitCheck = this.#matchWithoutCombineChecking(el, scope);
		if (!unitCheck.matched && !isUnknown(unitCheck)) {
			return unitCheck;
		}
		if (!this.#combinedFrom) {
			return unitCheck;
		}
		if (!isNonDocumentTypeChildNode(el)) {
			return unitCheck;
		}
		const combined = this.#matchCombinator(el, scope, count, logEnabled, this.#combinedFrom);
		if (unitCheck.matched || (!combined.matched && !isUnknown(combined))) {
			return combined;
		}
		// The element is not known to match the part before the combinator: what comes of the combinator cannot make
		// it more than unknown, and fails when the combinator does
		return {
			combinator: combined.combinator,
			matched: false,
			unknown: true,
		};
	}

	#matchCombinator(
		el: SelectorElement,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
		{
			target,
			combinator,
		}: {
			target: ReadonlyDeep<SelectorTarget>;
			combinator: ReadonlyDeep<parser.Combinator>;
		},
	): TargetResult & { combinator?: string } {
		const nodes: SelectorElement[] = [];
		const has: SelectorMatchedResult[] = [];
		const not: SelectorMatchedResult[] = [];
		let matched = false;
		let unknown = false;
		for (const node of target.reached(combinator.value, el, scope)) {
			const res = matchCombinatorTarget(target, node, scope, count + 1, logEnabled);
			if (res.matched) {
				// Kept apart from `nodes`: a document that is the scope matches `:scope` and is no element
				matched = true;
				nodes.push(...res.nodes);
				has.push(...res.has);
				if (combinator.value !== '~') {
					break;
				}
				continue;
			}
			if (isUnknown(res)) {
				unknown = true;
			}
			if (res.not) {
				not.push(...res.not);
			}
		}
		const name = combinator.value === ' ' ? '␣' : combinator.value;
		return matched
			? { combinator: name, matched, nodes, has }
			: { combinator: name, matched, not, ...(unknown ? { unknown } : {}) };
	}

	/**
	 * Matching is executed in this order: ID > tag name > classes > attributes > pseudo-elements.
	 * If any of the selectors are unmatched, the rest of the selectors is skipped for better performance.
	 *
	 * @param el
	 * @param scope
	 */
	#matchWithoutCombineChecking(el: SelectorNode, scope: SelectorNode | null): TargetResult {
		if (!isElement(el)) {
			return { matched: false };
		}

		const has: SelectorMatchedResult[] = [];
		const not: SelectorMatchedResult[] = [];

		if (this.tag && this.tag._namespace) {
			const namespace: string = `${this.tag._namespace}`.toLowerCase();
			switch (namespace) {
				case '*':
				case 'true': {
					break;
				}
				case 'svg': {
					if (el.namespaceURI !== 'http://www.w3.org/2000/svg') {
						return { matched: false };
					}
					break;
				}
				case 'mml': {
					if (el.namespaceURI !== 'http://www.w3.org/1998/Math/MathML') {
						return { matched: false };
					}
					break;
				}
				default: {
					throw new InvalidSelectorError(
						this.tag.toString().trim(),
						`The ${namespace} namespace is not supported`,
					);
				}
			}
		}

		let matched = true;
		// Whether what is tested so far is not decided by the markup. A part that fails makes the compound selector
		// fail, whatever the others are, so `unknown` is dropped when `matched` becomes `false`.
		let unknown = false;

		if (!this.#isAdded && !isScope(el, scope)) {
			matched = false;
		}

		if (matched) {
			for (const id of this.id) {
				const state = idState(id.value, el);
				if (state === false) {
					matched = false;
					unknown = false;
					break;
				}
				if (state === 'unknown') {
					unknown = true;
				}
			}
		}

		if (matched && this.tag && this.tag.type === 'tag' && !typeNameMatches(this.tag.value, el)) {
			matched = false;
			unknown = false;
		}

		if (matched) {
			for (const className of this.class) {
				const state = classState(className.value, el);
				if (state === false) {
					matched = false;
					unknown = false;
					break;
				}
				if (state === 'unknown') {
					unknown = true;
				}
			}
		}

		if (matched) {
			for (const attr of this.attr) {
				const state = attrMatch(attr, el);
				if (state === false) {
					matched = false;
					unknown = false;
					break;
				}
				if (state === 'unknown') {
					unknown = true;
				}
			}
		}

		if (matched) {
			for (const { match: pseudoMatcher } of this.#pseudo) {
				const pseudoRes = pseudoMatcher(el, scope);

				if (pseudoRes.matched) {
					has.push(...pseudoRes.has);
				} else if (isUnknown(pseudoRes)) {
					unknown = true;
				} else {
					not.push(...(pseudoRes.not ?? []));
					matched = false;
					unknown = false;
				}
			}
		}

		if (matched && unknown) {
			return { matched: false, unknown: true };
		}

		if (matched) {
			return { matched: true, nodes: [el], has };
		}

		return { matched: false, not };
	}
}

/**
 * Whether the element has the attribute that a selector names, with the value that it gives.
 *
 * - An attribute that the markup tells decides: its value is compared as it is written, and a condition on its
 *   presence holds for a value that is known only when it is rendered (`type={t}`), as the attribute is there.
 * - The value of such an attribute is not what the selector would compare (`SelectorAttr#dynamicValue`): a condition
 *   on the value is unknown, and so is one that holds or fails for the attribute that the markup tells when code may
 *   set or override the attribute (`SelectorElement#attributeMayBeSetByCode`).
 *
 * @param attr - The attribute selector
 * @param el - The element
 * @returns `true` if it holds, `false` if it fails, `'unknown'` if the markup does not decide
 */
function attrMatch(
	attr: ReadonlyDeep<parser.Attribute>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	// HTML LS / Selectors L4: attribute names are ASCII case-insensitive when
	// the element is in the HTML namespace. SVG, MathML, and custom elements
	// keep case-sensitive matching (e.g. SVG `viewBox`). A host that knows what the DOM does
	// with each name says so on the attribute (`SelectorAttr#nameCaseInsensitive`, and
	// `domName` for the name an SVG attribute has); otherwise the `isPureHTMLElement`
	// guard mirrors the same convention used for tag-name matching in
	// SelectorTarget#matchWithoutCombineChecking (see `foldAttrName`).
	let dynamic = false;
	for (const attrOfEl of el.attributes) {
		// An attribute that the framework does not output, or that another of its name overrides, is not an
		// attribute of the DOM
		if (attrOfEl.absent || attrOfEl.overridden) {
			continue;
		}
		const elAttrName = attrOfEl.domName ?? attrOfEl.localName;
		const selectorName = attrOfEl.nameIsCamelized ? vuePropKey(attr.attribute) : attr.attribute;
		const fold = (name: string) => foldAttrName(attrOfEl, el, name);
		// A prefixed attribute (`xlink:href`) is also named by its local name, which is what
		// the namespace of a selector (`[xlink|href]`, `[*|href]`) qualifies
		const named =
			fold(selectorName) === fold(elAttrName) ||
			(attrOfEl.namespaceURI != null && fold(selectorName) === fold(attrOfEl.localName));
		if (!named) {
			continue;
		}
		if (attr.namespace != null && attr.namespace !== true && attr.namespace !== '*') {
			// An attribute without a namespace belongs to no named namespace; `resolveNamespace` would read `null` as HTML.
			if (attrOfEl.namespaceURI == null) {
				continue;
			}
			const ns = resolveNamespace(attrOfEl.localName, attrOfEl.namespaceURI);
			if (attr.namespace !== ns.namespace) {
				continue;
			}
		}
		if (attr.value == null) {
			// The attribute is there, whatever its value is
			return true;
		}
		if (attrOfEl.dynamicValue) {
			dynamic = true;
			continue;
		}
		if (attrValueMatch(attr, attrOfEl, el)) {
			return el.attributeMayBeSetByCode?.(attr.attribute) ? 'unknown' : true;
		}
	}
	if (dynamic || el.attributeMayBeSetByCode?.(attr.attribute)) {
		return 'unknown';
	}
	return false;
}

/**
 * Whether the value of an attribute is the one that a selector gives.
 *
 * > If "val" is the empty string then the selector does not represent anything.
 *
 * @param attr - The attribute selector
 * @param attrOfEl - The attribute, whose value is known
 * @param el - The element that has it
 * @returns `true` if it is
 * @see https://drafts.csswg.org/selectors-4/#attribute-substrings
 */
function attrValueMatch(
	attr: ReadonlyDeep<parser.Attribute>,
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	let value = attr.value ?? '';
	let valueOfEl = attrOfEl.value;
	if (ignoresValueCase(attr, attrOfEl, el)) {
		// ASCII case-insensitively, as HTML compares an attribute value (the Kelvin sign is not `k`)
		value = asciiLowerCase(value);
		valueOfEl = asciiLowerCase(valueOfEl);
	}
	switch (attr.operator) {
		case '=': {
			return value === valueOfEl;
		}
		case '~=': {
			return splitOnAsciiWhitespace(valueOfEl).includes(value);
		}
		case '|=': {
			return valueOfEl === value || valueOfEl.startsWith(`${value}-`);
		}
		case '*=': {
			return value !== '' && valueOfEl.includes(value);
		}
		case '^=': {
			return value !== '' && valueOfEl.startsWith(value);
		}
		case '$=': {
			return value !== '' && valueOfEl.endsWith(value);
		}
		default: {
			return true;
		}
	}
}

/**
 * The attributes of HTML whose values a selector compares without regard to case.
 *
 * > Attribute selectors on an HTML element in an HTML document must treat the values of attributes with the following
 * > names as ASCII case-insensitive:
 *
 * @see https://html.spec.whatwg.org/multipage/semantics-other.html#case-sensitivity-of-selectors
 */
const CASE_INSENSITIVE_VALUE_ATTRS: ReadonlySet<string> = new Set([
	'accept',
	'accept-charset',
	'align',
	'alink',
	'axis',
	'bgcolor',
	'charset',
	'checked',
	'clear',
	'codetype',
	'color',
	'compact',
	'declare',
	'defer',
	'dir',
	'direction',
	'disabled',
	'enctype',
	'face',
	'frame',
	'hreflang',
	'http-equiv',
	'lang',
	'language',
	'link',
	'media',
	'method',
	'multiple',
	'nohref',
	'noresize',
	'noshade',
	'nowrap',
	'readonly',
	'rel',
	'rev',
	'rules',
	'scope',
	'scrolling',
	'selected',
	'shape',
	'target',
	'text',
	'type',
	'valign',
	'valuetype',
	'vlink',
]);

/**
 * Whether a selector compares the value of an attribute without regard to case: the `i` flag says so and the `s` flag
 * says not, and with neither HTML decides ({@link CASE_INSENSITIVE_VALUE_ATTRS}). A prop of a component and an
 * attribute of an SVG element are not attributes of an HTML element, which the case of the name tells as well
 * (`SelectorAttr#nameCaseInsensitive`).
 */
function ignoresValueCase(
	attr: ReadonlyDeep<parser.Attribute>,
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	// The parser gives `true` for `i`, `false` for `s`, and `undefined` for neither
	return (
		attr.insensitive ??
		(CASE_INSENSITIVE_VALUE_ATTRS.has(asciiLowerCase(attr.attribute)) &&
			(attrOfEl.nameCaseInsensitive ?? isPureHTMLElement(el)))
	);
}

/**
 * Whether the element has the id that a selector names. A value that is known only when it is rendered
 * (`id={i}`), or code that may set the attribute, makes it unknown.
 *
 * @param value - The id of the selector
 * @param el - The element
 * @returns `true` if it holds, `false` if it fails, `'unknown'` if the markup does not decide
 */
function idState(
	value: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	if (hasDynamicAttr(el, 'id')) {
		return 'unknown';
	}
	if (el.attributeMayBeSetByCode?.('id')) {
		return 'unknown';
	}
	return value === el.id;
}

/**
 * Whether the element has the class that a selector names, as {@link idState} does for an id. A class is a token of
 * the value, so one that is written in an attribute whose value is known holds whatever another attribute of
 * the list (`:class`) is.
 *
 * @param value - The class of the selector
 * @param el - The element
 * @returns `true` if it holds, `false` if it fails, `'unknown'` if the markup does not decide
 */
function classState(
	value: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	const contains = el.classList.contains(value);
	let dynamic = false;
	let written = false;
	for (const attrOfEl of el.attributes) {
		if (attrOfEl.absent || attrOfEl.overridden || !isNamed(attrOfEl, el, 'class')) {
			continue;
		}
		if (attrOfEl.dynamicValue) {
			dynamic = true;
		} else if (splitOnAsciiWhitespace(attrOfEl.value).includes(value)) {
			written = true;
		}
	}
	if (written) {
		return el.attributeMayBeSetByCode?.('class') ? 'unknown' : true;
	}
	if (dynamic || el.attributeMayBeSetByCode?.('class')) {
		return 'unknown';
	}
	return contains;
}

function hasDynamicAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	name: string,
): boolean {
	for (const attrOfEl of el.attributes) {
		if (attrOfEl.dynamicValue && !attrOfEl.absent && !attrOfEl.overridden && isNamed(attrOfEl, el, name)) {
			return true;
		}
	}
	return false;
}

function isNamed(
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	name: string,
): boolean {
	return foldAttrName(attrOfEl, el, attrOfEl.domName ?? attrOfEl.localName) === foldAttrName(attrOfEl, el, name);
}

/**
 * Whether a result is of a selector that the markup does not decide (`SelectorUnmatchedResult#unknown`).
 *
 * @param res - The result
 * @returns `true` if it is unmatched and unknown
 */
function isUnknown(res: TargetResult): boolean {
	return !res.matched && res.unknown === true;
}

const REQUEST = 'If you want it, please request it as the issue (https://github.com/markuplint/markuplint/issues/new).';

function unsupportedCombinatorMessage(combinator: string) {
	return combinator.trim() === '||'
		? `Unsupported column combinator yet. ${REQUEST}`
		: `Unsupported ${combinator} combinator in selector`;
}

function unsupportedYetMessage(pseudo: ReadonlyDeep<parser.Pseudo>) {
	return `Unsupported pseudo ${pseudo.toString()} selector yet. ${REQUEST}`;
}

/**
 * The pseudo-classes of Selectors Level 4 that the engine does not match yet. The creation of a
 * selector ({@link compilePseudo}) rejects them, so no selector that holds one is ever matched.
 */
const UNSUPPORTED_YET_PSEUDOS: ReadonlySet<string> = new Set([
	':enable',
	':disable',
	':read-write',
	':read-only',
	':placeholder-shown',
	':default',
	':checked',
	':indeterminate',
	':valid',
	':invalid',
	':in-range',
	':out-of-range',
	':required',
	':optional',
	':blank',
	':user-invalid',
	':empty',
	':nth-child',
	':nth-last-child',
	':last-child',
	':only-child',
	':nth-of-type',
	':nth-last-of-type',
	':first-of-type',
	':last-of-type',
	':only-of-type',
	':nth-last-col',
	':nth-col',
]);

/**
 * The combinators that the engine matches. Anything else the parser accepts (the column combinator
 * `||`) is the fault of the selector, and it is found when the selector is created, not when
 * it meets an element: a configuration holds the selector, and the check of the configuration
 * only creates it.
 *
 * @param combinator - The value of the combinator node
 * @param selector - The selector the combinator belongs to
 * @throws {InvalidSelectorError} When the engine does not match the combinator
 */
function assertSupportedCombinator(combinator: string, selector: string) {
	switch (combinator.trim()) {
		case '':
		case '>':
		case '+':
		case '~': {
			return;
		}
		// The parser accepts no other combinator than `||` besides the four above, so the `||` message is
		// the one a user reads; the shared message also covers what a future version of the parser accepts.
		default: {
			throw new InvalidSelectorError(selector, unsupportedCombinatorMessage(combinator));
		}
	}
}

/**
 * What a pseudo-class does to an element, made once when the selector is created by {@link compilePseudo}.
 */
type PseudoMatcher = (
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
) => TargetResult;

/**
 * What a part of a selector gives for a node. The specificity is not in it: it is that of the selector as it is written,
 * whatever the node is ({@link specificityOf}).
 */
type TargetResult = Omit<SelectorMatchedResult, 'specificity'> | Omit<SelectorUnmatchedResult, 'specificity'>;

/**
 * Reads a pseudo-class once, when the selector is created, and returns what it does to an element.
 *
 * A configuration selector is created once and matched against every element of every file, so what depends only
 * on the selector is done here: the selector that `:not()`, `:is()`, `:has()`, `:where()` and `:closest()` hold is
 * built once, an extended pseudo-class reads its argument once, and `:heading()` reads its list of levels once.
 * Doing it here also finds what the engine does not support when the selector is created, so that a selector in a
 * configuration is rejected as the fault of the configuration for every document, not only for one that has an
 * element it is matched against.
 *
 * Pseudo-class names are ASCII case-insensitive keywords, so `:NOT(div)` and `:not(div)` take the same branch.
 *
 * @param pseudo - The pseudo-class node
 * @param selector - The selector the pseudo-class belongs to
 * @param extended - The registry of the extended pseudo-classes
 * @param depth - The nesting depth of the selector
 * @returns What the pseudo-class does to an element
 * @throws {InvalidSelectorError} When the engine does not support the pseudo-class or its argument
 * @see https://www.w3.org/TR/selectors-4/#pseudo-classes
 */
function compilePseudo(
	pseudo: ReadonlyDeep<parser.Pseudo>,
	selector: string,
	extended: ExtendedPseudoClass,
	depth: number,
): PseudoMatcher {
	const pseudoName = asciiLowerCase(pseudo.value);
	if (UNSUPPORTED_YET_PSEUDOS.has(pseudoName)) {
		throw new InvalidSelectorError(selector, unsupportedYetMessage(pseudo));
	}
	switch (pseudoName) {
		//

		/**
		 * Below, markuplint Specific Selector
		 */
		// `:closest()` is a markuplint extension that is not in the W3C Selectors
		// specification. Deprecated in v5 and will be removed in v6 — use
		// `:is(selector *)` instead (e.g. `:closest(nav)` → `:is(nav *)`).
		case ':closest': {
			const ruleset = new Ruleset(readSelectorList(pseudo, selector, false), extended, depth + 1);
			return (el, scope) => {
				let parent = getParentElement(el);
				let unknown = false;
				while (parent) {
					const resList = ruleset.match(parent, scope);
					const matched = resList.filter((r): r is SelectorMatchedResult => r.matched);
					if (matched.length > 0) {
						return { matched: true, nodes: [el], has: matched };
					}
					if (resList.some(r => isUnknown(r))) {
						unknown = true;
					}
					parent = getParentElement(parent);
				}
				return unknown ? { matched: false, unknown: true } : { matched: false };
			};
		}

		/**
		 * Below, Selector Level 4
		 */
		case ':not': {
			const ruleset = new Ruleset(readSelectorList(pseudo, selector, false), extended, depth + 1);
			return (el, scope) => {
				const resList = ruleset.match(el, scope);
				const not = resList.filter((r): r is SelectorMatchedResult => r.matched);
				if (not.length === 0) {
					// What is not decided is not known to fail either: `:not()` of it is not decided
					if (resList.some(r => isUnknown(r))) {
						return { matched: false, unknown: true };
					}
					return { matched: true, nodes: [el], has: [] };
				}
				return { matched: false, not };
			};
		}
		case ':is':
		case ':where': {
			const list = readSelectorList(pseudo, selector, true);
			if (list.length === 0) {
				return () => ({ matched: false });
			}
			const ruleset = new Ruleset(list, extended, depth + 1);
			return (el, scope) => {
				const resList = ruleset.match(el, scope);
				const matched = resList.filter((r): r is SelectorMatchedResult => r.matched);
				if (matched.length > 0) {
					return {
						matched: true,
						nodes: matched.flatMap(m => m.nodes),
						has: matched.flatMap(m => m.has),
					};
				}
				return resList.some(r => isUnknown(r)) ? { matched: false, unknown: true } : { matched: false };
			};
		}
		/**
		 * > It represents an element if any of the relative selectors would match at least one element when anchored
		 * > against this element.
		 *
		 * @see https://drafts.csswg.org/selectors-4/#relational
		 */
		case ':has': {
			const relatives = readSelectorList(pseudo, selector, false).map(item => ({
				ruleset: new Ruleset([item], extended, depth + 1, true),
				candidatesOf: readCandidates(item),
			}));
			return el => {
				const has: SelectorMatchedResult[] = [];
				let unknown = false;
				const outerAnchor = currentAnchor;
				currentAnchor = { el, isBefore: new Map() };
				try {
					for (const { ruleset, candidatesOf } of relatives) {
						for (const candidate of candidatesOf(el)) {
							for (const res of ruleset.match(candidate, el)) {
								if (res.matched) {
									has.push({ ...res, nodes: [candidate] });
								} else if (isUnknown(res)) {
									unknown = true;
								}
							}
						}
					}
				} finally {
					currentAnchor = outerAnchor;
				}
				if (has.length > 0) {
					return { matched: true, nodes: [el], has };
				}
				return unknown ? { matched: false, unknown: true } : { matched: false };
			};
		}
		case ':scope': {
			assertNoArgument(pseudo, selector);
			return (el, scope) => simpleResult(el, isScope(el, scope));
		}
		case ':root': {
			assertNoArgument(pseudo, selector);
			return el => simpleResult(el, el.localName === 'html');
		}
		/**
		 * Selectors Level 4 counts only sibling elements: a text node or a comment before the
		 * element does not stop it from being the first child. An element without a parent
		 * matches as well, as the Level 4 definition no longer requires one.
		 *
		 * Siblings are those `getElementSiblings` gives, as for the sibling combinators,
		 * so whether an element inside a template block before it is one depends on how the
		 * parser places the content of the block. A content model category counts text as
		 * well (`isContentModelFirstChild`).
		 *
		 * @see https://drafts.csswg.org/selectors/#the-first-child-pseudo
		 */
		case ':first-child': {
			assertNoArgument(pseudo, selector);
			return el => simpleResult(el, getElementSibling(el, 'previousElementSibling') == null);
		}
		/**
		 * `:heading` matches the `h1`–`h6` elements, and `:heading(<integer>#)` those whose heading level is one of
		 * the integers. The heading level is the HTML computed heading level (`getPossibleHeadingLevels` of
		 * `@markuplint/ml-spec`, the one the heading rules read), not the level of the accessibility tree: an element
		 * whose role is `heading` is not an `h1`–`h6` element. A level that no heading has (`0`, `10`) makes a selector
		 * that matches nothing.
		 *
		 * A heading whose level depends on an offset that the markup does not tell (a value known only at run time,
		 * `headingoffset={n}`; a spread attribute or a component that no pretender resolved above it; the usage site of
		 * a file that is a part of a page, or the content of a `template` element) has the levels of
		 * `getPossibleHeadingLevels`, and `:heading(<integer>#)` matches it only when every one of them is listed. When
		 * only some of them are listed, the markup does not decide whether it matches: the result is unknown
		 * (`SelectorUnmatchedResult#unknown`), and so is that of `:not(:heading(3))`.
		 *
		 * @see https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading
		 * @see https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading-functional
		 */
		case ':heading': {
			const levels = readHeadingLevels(pseudo, selector);
			return el => {
				const possible = getPossibleHeadingLevels(headingHost(el));
				if (possible === null) {
					return simpleResult(el, false);
				}
				if (levels === null || possible.every(level => levels.includes(level))) {
					return simpleResult(el, true);
				}
				// The markup tells that it may have a level that is listed, not that it does
				return possible.some(level => levels.includes(level))
					? { matched: false, unknown: true }
					: simpleResult(el, false);
			};
		}
		/* eslint-disable unicorn/no-useless-switch-case */
		case ':dir':
		case ':lang':
		case ':any-link':
		case ':link':
		case ':visited':
		case ':local-link':
		case ':target':
		case ':target-within':
		case ':current':
		case ':past':
		case ':future':
		case ':active':
		case ':hover':
		case ':focus':
		case ':focus-within':
		case ':focus-visible':
		case '::before':
		case '::after':
		default: {
			for (const ext of Object.keys(extended)) {
				if (pseudoName !== `:${asciiLowerCase(ext)}`) {
					continue;
				}
				const hook = extended[ext];
				if (!hook) {
					continue;
				}
				// The parser splits the argument at each comma into a node of its own, and a node keeps the white
				// space around it: joined by the commas, the argument is what the author wrote, so a handler rejects
				// a list where its syntax has none (`:aria(has, name)`) and its message names what was written.
				return hook(pseudo.nodes.map(node => node.toString()).join(','));
			}
			throw new InvalidSelectorError(selector, `Unsupported pseudo ${pseudo.toString()} selector.`);
		}
		/* eslint-enable unicorn/no-useless-switch-case */
	}
}

/**
 * The result of a pseudo-class that tests the element alone.
 *
 * @param el - The element the pseudo-class is matched against
 * @param matched - Whether the element matches
 * @returns The result, which holds the element when it matches
 */
function simpleResult(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	matched: boolean,
): TargetResult {
	return matched ? { matched: true, nodes: [el], has: [] } : { matched: false };
}

/**
 * Rejects an argument given to a pseudo-class that takes none (`:scope`, `:root`, `:first-child`): Selectors Level 4
 * defines no functional form of them, so `:first-child(2)` is an invalid selector, as a browser reads it. Empty
 * parentheses are an argument as well: the parser gives them one empty node.
 *
 * @param pseudo - The pseudo-class node
 * @param selector - The selector the pseudo-class belongs to
 * @throws {InvalidSelectorError} When the pseudo-class has parentheses
 * @see https://drafts.csswg.org/selectors/#the-scope-pseudo
 * @see https://drafts.csswg.org/selectors/#the-root-pseudo
 * @see https://drafts.csswg.org/selectors/#the-first-child-pseudo
 */
function assertNoArgument(pseudo: ReadonlyDeep<parser.Pseudo>, selector: string) {
	if (pseudo.nodes.length > 0) {
		throw new InvalidSelectorError(
			pseudo.toString(),
			`Invalid selector: "${selector}" (${pseudo.value} takes no argument)`,
		);
	}
}

/**
 * The selectors of the list in the argument of `:not()`, `:is()`, `:where()`, `:has()` and `:closest()`.
 *
 * The parser gives an empty selector for what is between two commas, before the first or after the last one, and
 * for empty parentheses. A list that is not forgiving (`:not()`'s `<complex-real-selector-list>`, `:has()`'s
 * `<relative-selector-list>`, and that of `:closest()`) has no empty item. A forgiving list (`:is()`, `:where()`)
 * drops it and may be empty: an empty `:is()` matches nothing. Selectors Level 4 drops an item that is not valid as
 * well; this engine still rejects one it cannot read (`:is(a, :hovr)`), so that a misspelt item of a configuration
 * is reported instead of being ignored.
 *
 * @param pseudo - The pseudo-class node
 * @param selector - The selector the pseudo-class belongs to
 * @param forgiving - Whether the list is a forgiving selector list
 * @returns The selectors of the list, without the empty items
 * @throws {InvalidSelectorError} When a list that is not forgiving has an empty item
 * @see https://drafts.csswg.org/selectors/#forgiving-selector
 * @see https://drafts.csswg.org/selectors/#negation
 * @see https://drafts.csswg.org/selectors/#relational
 */
function readSelectorList(
	pseudo: ReadonlyDeep<parser.Pseudo>,
	selector: string,
	forgiving: boolean,
): ReadonlyDeep<parser.Selector[]> {
	const list = pseudo.nodes.filter(item => !isEmptySelector(item));
	if (!forgiving && list.length !== pseudo.nodes.length) {
		throw new InvalidSelectorError(
			pseudo.toString(),
			`Invalid selector: "${selector}" (the selector list of ${pseudo.value}() has an empty item)`,
		);
	}
	return list;
}

/**
 * Whether a selector of a list is empty: the parser gives no node for it, or only the white space before a closing
 * parenthesis, which it reads as an empty string.
 *
 * @param item - A selector of a list
 * @returns `true` if nothing but white space is written
 */
function isEmptySelector(item: ReadonlyDeep<parser.Selector>): boolean {
	return item.nodes.every(node => node.type === 'string' && node.value.trim() === '');
}

/**
 * The levels that `:heading()` lists, or `null` for `:heading`, which has no argument.
 *
 * The argument is a comma-separated list of CSS integers (`<integer>#`). Each item of the list is a node of the
 * parser, read on its own: what is written between two commas must be an integer, with an optional sign. A math
 * function (`calc(2)`) and a comment are not accepted: an argument of a pseudo-class is read as tokens, as that of
 * `:nth-child()` is, and this engine rejects a comment anywhere in a selector.
 *
 * @param pseudo - The `:heading` pseudo-class node
 * @param selector - The selector the pseudo-class belongs to
 * @returns The listed levels, or `null`
 * @throws {InvalidSelectorError} When the argument is not a comma-separated list of integers
 */
function readHeadingLevels(pseudo: ReadonlyDeep<parser.Pseudo>, selector: string): readonly number[] | null {
	if (pseudo.nodes.length === 0) {
		return null;
	}
	return pseudo.nodes.map(node => {
		const item = node.toString().trim();
		if (!/^[+-]?\d+$/.test(item)) {
			throw new InvalidSelectorError(
				pseudo.toString(),
				`Invalid selector: "${selector}" (the argument of ${pseudo.value}() is a comma-separated list of integers)`,
			);
		}
		return Number(item);
	});
}

/**
 * What `getPossibleHeadingLevels` of `@markuplint/ml-spec` reads of an element, taken from its parameter so that a
 * change of what it reads is a type error of {@link headingHost}.
 */
type HeadingHost = Parameters<typeof getPossibleHeadingLevels>[0];

/**
 * What `getPossibleHeadingLevels` reads of an element.
 *
 * An element that has `getAttribute()` and `hasAttribute()` is read as it is: a DOM `Element` and `MLElement` of
 * `@markuplint/ml-core`, which are the hosts that have them. The heading rules pass `MLElement` to the same
 * function, so `:heading()` gives their answer, the boundary of the content of a `template` element and of a
 * shadow root comes from their `getRootNode()`, a value known only at run time from the `isDynamicValue` of
 * what `MLElement#getAttributeNode()` returns, an attribute that code may set (a spread attribute, a component that
 * no pretender resolved) from `MLElement#mayHaveUnknownAttribute()`, and a file that is a part of a page from the
 * `isFragment` of the root that `getRootNode()` returns (`MLDocument#isFragment`), as the content of a `template`
 * element from its `isTemplateContent`.
 *
 * Any other element (a {@link SelectorElement} that a host makes of plain data) is read through its `attributes`:
 * an attribute that the framework does not output (`absent`) or that another of its name overrides is not read,
 * nor is one in a namespace (an empty `namespaceURI` is none, as in the DOM), and the name is compared as an attribute
 * selector compares it (`foldAttrName`). Its local name is folded to lower case where a type selector folds it. Its
 * parent is the one of its tree ({@link getParentElement}), so the top of the content of a `template` element has
 * none. Such an element has no `getRootNode()`, so the walk does not go from a shadow root to its host, and
 * `SelectorAttr` has no field that says a value is known only at run time, and the element has neither
 * `mayHaveUnknownAttribute()` nor a root with `isFragment`, so every value of it is known and it is never a
 * fragment: no host in this repository makes plain data of a framework's template.
 */
function headingHost(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): HeadingHost {
	const dom = el as SelectorElement & Partial<Pick<HeadingHost, 'getAttribute' | 'hasAttribute'>>;
	if (typeof dom.getAttribute === 'function' && typeof dom.hasAttribute === 'function') {
		return dom as SelectorElement & HeadingHost;
	}
	// `attributes` may be an iterable that can be read only once
	const attributes = [...el.attributes];
	const find = (qualifiedName: string) =>
		attributes.find(
			attr =>
				!attr.absent &&
				!attr.overridden &&
				!attr.namespaceURI &&
				foldAttrName(attr, el, attr.domName ?? attr.localName) === foldAttrName(attr, el, qualifiedName),
		);
	return {
		// The same as a type selector: see `SelectorElement#tagNameCaseSensitive`.
		localName: isPureHTMLElement(el) && !el.tagNameCaseSensitive ? asciiLowerCase(el.localName) : el.localName,
		namespaceURI: el.namespaceURI,
		get parentElement() {
			const parent = getParentElement(el);
			return parent ? headingHost(parent) : null;
		},
		getAttribute: qualifiedName => find(qualifiedName)?.value ?? null,
		hasAttribute: qualifiedName => find(qualifiedName) !== undefined,
	};
}

/**
 * The parent element in the tree of the element (`SelectorElement#treeParentElement`), or
 * `parentElement` for a host that has no tree of its own to tell.
 *
 * @param el - An element
 * @returns The parent element
 */
function getParentElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): SelectorElement | null {
	return el.treeParentElement === undefined ? el.parentElement : el.treeParentElement;
}

/**
 * Parent for combinator matching: the tree parent, or the scoping root when it is the
 * {@link SelectorNode#parentNode} but not an element (a document or document fragment).
 */
function isTopLevelInScope(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode,
): boolean {
	if ('children' in scope) {
		for (const child of scope.children as Iterable<SelectorNode>) {
			if (child === el) {
				return true;
			}
		}
	}
	if ('childNodes' in scope) {
		for (const child of scope.childNodes as Iterable<SelectorNode>) {
			if (child === el) {
				return true;
			}
		}
	}
	return false;
}

function getCombinatorParent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
): SelectorNode | null {
	const parent = getParentElement(el);
	if (parent) {
		return parent;
	}
	if (scope && el.parentNode === scope) {
		return scope;
	}
	if (scope && el.parentNode === null && isTopLevelInScope(el, scope)) {
		return scope;
	}
	return null;
}

/**
 * The nodes that a combinator reaches from an element, the nearest first: those that the compound selector before the
 * combinator is matched with.
 *
 * @param combinator - The value of the combinator node
 * @param el - The element that the compound selector after the combinator matches
 * @param scope - The scope, which is reached as a parent when it is a document
 * @returns The nodes
 */
function* reachedBy(
	combinator: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
): Generator<SelectorNode> {
	switch (combinator) {
		case ' ': {
			let ancestor = getCombinatorParent(el, scope);
			while (ancestor) {
				yield ancestor;
				ancestor = isElement(ancestor) ? getCombinatorParent(ancestor, scope) : ancestor.parentNode;
			}
			return;
		}
		case '>': {
			let parent = getCombinatorParent(el, scope);
			while (parent && isElement(parent) && parent.isRenderedAway) {
				// `<>` has no name to be matched by, and is no element to match with `:not(ul)` either
				if (parent.localName !== '') {
					yield parent;
				}
				parent = getCombinatorParent(parent, scope);
			}
			if (parent) {
				yield parent;
			}
			return;
		}
		case '+': {
			const sibling = getElementSibling(el, 'previousElementSibling');
			if (sibling) {
				yield sibling;
			}
			return;
		}
		case '~': {
			yield* getElementSiblings(el, 'previousElementSibling');
			return;
		}
		// `assertSupportedCombinator` rejects any other combinator when the selector is created
		default: {
			throw new InvalidSelectorError(combinator, unsupportedCombinatorMessage(combinator));
		}
	}
}

function matchCombinatorTarget(
	target: ReadonlyDeep<SelectorTarget>,
	node: SelectorNode,
	scope: SelectorNode | null,
	count: number,
	logEnabled: boolean,
): TargetResult {
	if (isElement(node)) {
		return target.match(node, scope, count, logEnabled);
	}
	// A document that is the scope
	return node === scope && target.toString() === ':scope'
		? { matched: true, nodes: [], has: [] }
		: { matched: false };
}

function isScope(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
) {
	return el === scope;
}

/**
 * The anchor element of a `:has()`, with what is known of the elements asked so far: whether it is before each of them
 * among its siblings.
 */
type Anchor = {
	readonly el: SelectorElement;
	readonly isBefore: Map<SelectorElement, boolean>;
};

/**
 * The anchor of the innermost `:has()` that is being matched. It is module-level as a match is synchronous, and the
 * selectors in the argument, which are made once for every element, have no other way to it.
 */
let currentAnchor: Anchor | null = null;

/**
 * Whether `~` reaches the anchor from the element, by the same siblings as {@link reachedBy}.
 */
function isAfterAnchor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	anchor: Anchor,
): boolean {
	return isWrittenAfterAnchor(el, anchor) && (el.mayBeRenderedWith?.(anchor.el) ?? true);
}

function isWrittenAfterAnchor(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	anchor: Anchor,
): boolean {
	const passed: SelectorElement[] = [];
	let answer: boolean | undefined;
	let current: SelectorElement | null = el;
	while (current) {
		answer = anchor.isBefore.get(current);
		if (answer !== undefined) {
			break;
		}
		passed.push(current);
		current = current.previousElementSibling;
		if (current === anchor.el) {
			answer = true;
			break;
		}
	}
	for (const sibling of passed) {
		anchor.isBefore.set(sibling, answer ?? false);
	}
	return answer ?? false;
}

/**
 * The elements that a relative selector of `:has()` may match, by the combinator that it starts with. Whether one is
 * anchored to the element is what the selector itself says ({@link toAbsolute}); this only leaves out what cannot be.
 *
 * @param selector - The relative selector
 * @returns A function that gives the elements for the element that has the `:has()`
 */
function readCandidates(
	selector: ReadonlyDeep<parser.Selector>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
): (el: SelectorElement) => SelectorElement[] {
	const [head, ...rest] = selector.nodes;
	if (head?.type !== 'combinator' || (head.value !== '+' && head.value !== '~')) {
		return el => getDescendants(el);
	}
	const goesDown = rest.some(node => node.type === 'combinator' && (node.value === ' ' || node.value === '>'));
	return el => getFollowingSiblings(el).flatMap(sibling => getDescendants(sibling, true, goesDown));
}

function getDescendants(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	includeSelf = false,
	goesDown = true,
): SelectorElement[] {
	const self = includeSelf ? [el] : [];
	if (!goesDown || el.isHTMLTemplateElement) {
		return self;
	}
	return [...getChildElements(el).flatMap(child => getDescendants(child, true)), ...self];
}

/**
 * The siblings after the element. Those of an element at the top of a fragment of a document, which has no parent, are
 * followed one by one.
 */
function getFollowingSiblings(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): SelectorElement[] {
	// Siblings share the parent of the syntax tree, and so the tree. What is in no tree (a `<template>` that a
	// declarative shadow root is attached to) still has the siblings of its place in the markup.
	if (el.parentElement) {
		const siblings = getChildElements(el.parentElement);
		return siblings.slice(siblings.indexOf(el) + 1);
	}
	const siblings: SelectorElement[] = [];
	let sibling = el.nextElementSibling;
	while (sibling) {
		siblings.push(sibling);
		sibling = sibling.nextElementSibling;
	}
	return siblings;
}

function getChildElements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): SelectorElement[] {
	return [...(el.childElementsOfEveryBranch ?? el.children)];
}

/**
 * The nodes of a relative selector with the anchor element that is implied at its start.
 *
 * > Relative selectors begin with a combinator, with a selector representing the anchor element implied at the start of
 * > the selector. (If no combinator is present, the descendant combinator is implied.)
 *
 * A selector that has a `:scope` is taken as it is: this engine reads `:scope` in `:has()` as the anchor element, so it
 * says where the anchor is.
 *
 * @param selector - The relative selector
 * @returns The nodes, with `:scope` for the anchor
 * @see https://drafts.csswg.org/selectors-4/#relative
 */
function toAbsolute(selector: ReadonlyDeep<parser.Selector>): ReadonlyDeep<parser.Selector['nodes']> {
	const anchor = parser.pseudo({ value: ':scope' });
	if (selector.nodes[0]?.type === 'combinator') {
		return [anchor, ...selector.nodes];
	}
	return hasScope(selector) ? selector.nodes : [anchor, parser.combinator({ value: ' ' }), ...selector.nodes];
}

function hasScope(selector: ReadonlyDeep<parser.Selector>): boolean {
	return selector.nodes.some(
		node =>
			node.type === 'pseudo' &&
			(asciiLowerCase(node.value) === ':scope' ||
				// The one in another `:has()` is the anchor of that one
				(asciiLowerCase(node.value) !== ':has' && node.nodes.some(argument => hasScope(argument)))),
	);
}

/**
 * The specificity of a complex selector, which is what is written, whatever it is matched with.
 *
 * > The specificity of an :is(), :not(), or :has() pseudo-class is replaced by the specificity of the most specific
 * > complex selector in its selector list argument.
 *
 * `:closest()` of markuplint is as they are, and `:where()` counts nothing. The anchor that is implied in a relative
 * selector is not written, so it counts nothing.
 *
 * @param nodes - The nodes of the selector
 * @returns The specificity
 * @see https://drafts.csswg.org/selectors-4/#specificity-rules
 */
function specificityOf(nodes: ReadonlyDeep<parser.Selector['nodes']>): Specificity {
	const specificity: Writable<Specificity> = [0, 0, 0];
	for (const node of nodes) {
		const [id, className, type] = specificityOfNode(node);
		specificity[0] += id;
		specificity[1] += className;
		specificity[2] += type;
	}
	return specificity;
}

function specificityOfNode(node: ReadonlyDeep<parser.Selector['nodes']>[number]): Specificity {
	switch (node.type) {
		case 'id': {
			return [1, 0, 0];
		}
		case 'class':
		case 'attribute': {
			return [0, 1, 0];
		}
		case 'tag': {
			return [0, 0, 1];
		}
		case 'pseudo': {
			switch (asciiLowerCase(node.value)) {
				case ':where': {
					return [0, 0, 0];
				}
				case ':closest':
				case ':has':
				case ':is':
				case ':not': {
					return highestSpecificity(node.nodes.map(selector => specificityOf(selector.nodes)));
				}
				default: {
					return [0, 1, 0];
				}
			}
		}
		default: {
			return [0, 0, 0];
		}
	}
}

function highestSpecificity(list: readonly Specificity[]): Specificity {
	return list.toSorted((a, b) => compareSpecificity(b, a))[0] ?? [0, 0, 0];
}
