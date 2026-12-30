import type { Step } from './combinator.js';
import type {
	SelectorAttr,
	SelectorElement,
	SelectorNode,
	Specificity,
	RegexSelector,
	RegexSelectorCombinator,
	RegexSelectorWithoutCombination,
} from './types.js';
import type { Writable } from 'type-fest';
import type { MLMLSpec } from '@markuplint/ml-spec';

import { regexParser } from '@markuplint/shared';

import {
	NAMING,
	findByCombinator,
	getCurrentResults,
	joinNotTold,
	matchOnce,
	matchReached,
	withoutAnchor,
} from './combinator.js';
import { isElement, isNonDocumentTypeChildNode, isPureHTMLElement } from './is.js';
import { regexSelectorMatches, regexSelectorMatchesKnownTexts } from './regex-selector-matches.js';
import { createSelector } from './create-selector.js';

/**
 * The result of matching a selector against a node.
 * Either a successful match with specificity and captured data, or an unsuccessful match.
 */
export type SelectorMatches = SelectorMatched | SelectorUnmatched;

type SelectorMatched = {
	readonly matched: true;
	readonly selector: string;
	readonly specificity: Specificity;
	readonly data?: Readonly<Record<string, string>>;
};

type SelectorUnmatched = {
	readonly matched: false;
	/**
	 * The markup does not decide whether the selector holds (`SelectorUnmatchedResult#unknown`). A reader that tests
	 * only `matched` reads it as not matched.
	 */
	readonly unknown?: true;
	/** The specificity that the selector would have if it matched, given when it is {@link SelectorUnmatched#unknown} */
	readonly specificity?: Specificity;
};

/**
 * Matches a CSS selector or regex selector against a node.
 *
 * Supports both standard CSS selectors (as strings) and markuplint's
 * {@link RegexSelector} for pattern-based matching with captured groups.
 *
 * A component that stands for another element (`SelectorElement#isPretending`) is matched as that element. It is matched as
 * it is written as well, if the compound selector has a type, an ID, a class or an attribute selector (one in `:not()` or
 * `:has()` does not count), or if a {@link RegexSelector} has a pattern of some names or of an attribute. When `Card` stands
 * for a `section`, `Card` and `section` match it, and `:not(section)` does not. One that renders no element of its own
 * (`SelectorElement#isRenderedAway`) is matched as it is written by any selector.
 *
 * @param el - The node to test
 * @param selector - A CSS selector string, a regex selector object, or `undefined`
 * @param scope - The scope element for `:scope` pseudo-class resolution
 * @param specs - The HTML/ARIA specification data for extended pseudo-classes
 * @returns A match result with specificity and captured data, `{ matched: false }`, or `{ matched: false, unknown: true }`
 * (with the specificity it would have) when the markup does not decide the selector
 */
export function matchSelector(
	el: SelectorNode,
	selector: string | RegexSelector | undefined,
	scope?: SelectorNode | null,
	specs?: MLMLSpec,
): SelectorMatches {
	if (selector == null || selector === '') {
		return {
			matched: false,
		};
	}

	if (typeof selector === 'string') {
		const sel = createSelector(selector, specs);
		const specificity = sel.matchSubject(el, scope);
		if (specificity !== false && 'unknown' in specificity) {
			return {
				matched: false,
				unknown: true,
				specificity: specificity.specificity,
			};
		}
		if (specificity !== false) {
			return {
				matched: true,
				selector,
				specificity,
			};
		}
		return {
			matched: false,
		};
	}

	return regexSelect(el, selector);
}

function regexSelect(el: SelectorNode, selector: RegexSelector): SelectorMatches {
	let edge = new SelectorTarget(selector);
	let edgeSelector = selector.combination;
	while (edgeSelector) {
		const child = new SelectorTarget(edgeSelector);
		child.from(edge, edgeSelector.combinator);
		edge = child;
		edgeSelector = edgeSelector.combination;
	}

	const matches = withoutAnchor(() => matchReached({ node: el, written: false, isSubject: true }, edge.toStep()));
	return matches ?? { matched: false };
}

class SelectorTarget {
	#combinedFrom: {
		target: Readonly<SelectorTarget>;
		combinator: RegexSelectorCombinator;
	} | null = null;

	#selector: RegexSelectorWithoutCombination;

	constructor(selector: RegexSelectorWithoutCombination) {
		this.#selector = selector;
	}

	from(target: Readonly<SelectorTarget>, combinator: RegexSelectorCombinator) {
		this.#combinedFrom = { target, combinator };
	}

	match(el: SelectorNode): SelectorMatches {
		const unitCheck = this.#matchWithoutCombineChecking(el);
		if (!unitCheck.matched && !unitCheck.unknown) {
			return unitCheck;
		}
		if (!this.#combinedFrom) {
			return unitCheck;
		}
		if (!isNonDocumentTypeChildNode(el)) {
			return unitCheck;
		}
		// An element that is not known to match the part before the combinator is not known to match at best: only
		// whether the combinator holds is asked, so the unit stands for an empty match
		const unit: SelectorMatched = unitCheck.matched
			? unitCheck
			: { matched: true, selector: '', specificity: [0, 0, 0] };
		const combined = this.#matchCombinator(el, unit, this.#combinedFrom);
		if (unitCheck.matched || (!combined.matched && !combined.unknown)) {
			return combined;
		}
		return { matched: false, unknown: true };
	}

	#matchCombinator(
		el: SelectorElement,
		unitCheck: SelectorMatched,
		{ target, combinator }: { target: Readonly<SelectorTarget>; combinator: RegexSelectorCombinator },
	): SelectorMatches {
		const separator = SEPARATORS[combinator];
		if (!separator) {
			throw new Error(`Unsupported ${combinator as string} combinator in selector`);
		}
		const { match, unknown } = findByCombinator(combinator, el, null, this.#namesDirectiveOf(el), target.toStep());
		if (match?.matched) {
			return mergeMatches(match, unitCheck, ...separator);
		}
		return unknown ? { matched: false, unknown: true } : { matched: false };
	}

	/** The matching of an element that a combinator leads to */
	toStep(): Step<SelectorMatches> {
		const { nodeName, attrName, attrValue } = this.#selector;
		const ofAttribute = attrName || attrValue ? NAMING.element : NAMING.nothing;
		const names = nodeName && !matchesAnyName(nodeName) ? NAMING.type : ofAttribute;
		return {
			names: { least: names, most: attrName ? NAMING.directive : names },
			isScope: false,
			isAnchor: false,
			matchNotTold: component => {
				const before = this.#combinedFrom && {
					combinator: this.#combinedFrom.combinator,
					step: this.#combinedFrom.target.toStep(),
				};
				const takesAny = !attrName && !attrValue && (!nodeName || matchesEveryName(nodeName));
				return joinNotTold(takesAny ? 'always' : 'maybe', before, component, null);
			},
			match: (node, least, { isAsWritten }) => {
				if (!isElement(node)) {
					return this.match(node);
				}
				if (least === NAMING.directive && !this.#namesDirectiveOf(node)) {
					return { matched: false };
				}
				const match = () => this.match(node);
				return this.#combinedFrom
					? matchOnce(getCurrentResults(this), node, least, isAsWritten, match)
					: match();
			},
		};
	}

	/** Whether the pattern of an attribute name is the one of a directive of the element */
	#namesDirectiveOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
	): boolean {
		const { attrName } = this.#selector;
		return !!attrName && [...el.attributes].some(attr => attr.isDirective && !!matchAttrName(attrName, attr, el));
	}

	#matchWithoutCombineChecking(el: SelectorNode) {
		return uncombinedRegexSelect(el, this.#selector);
	}
}

/** What a matched selector is told with between its two parts, and whether it closes a parenthesis after them */
const SEPARATORS: Readonly<Record<RegexSelectorCombinator, readonly [separator: string, close: boolean]>> = {
	' ': [' ', false],
	'>': [' > ', false],
	'+': [' + ', false],
	'~': [' ~ ', false],
	':has(+)': [':has(+ ', true],
	':has(~)': [':has(~ ', true],
};

/** Names that no element has. No letter is in two of them, or twice in one */
const NAMES_OF_NO_ELEMENT = ['qi', 'zu', 'jax', 'vow', 'fek', 'glyb', 'nth', 'dmcrps'];

/**
 * Whether a pattern of an element name matches nearly every name, as `/.+/` and `/^(?!ul$)/` do, and so names no element.
 * It is tried on {@link NAMES_OF_NO_ELEMENT}, and may miss one of them (`/^[^z]/`). A pattern that misses more counts as one
 * of some names (`/^x/`, `/u|z/`): a component that it is for would be lost otherwise.
 */
function matchesAnyName(nodeName: string): boolean {
	let matches = patternsOfAnyName.get(nodeName);
	if (matches === undefined) {
		matches = NAMES_OF_NO_ELEMENT.filter(name => !regexSelectorMatches(nodeName, name, false)).length <= 1;
		patternsOfAnyName.set(nodeName, matches);
	}
	return matches;
}

/** What {@link matchesAnyName} has told of each pattern: a selector is matched for every element of a document */
const patternsOfAnyName = new Map<string, boolean>();

/**
 * Whether a pattern of an element name matches every name for certain, as `/.+/` and `/^(?<name>.*)$/` do: it has nothing but
 * `.` and the two ends. {@link matchesAnyName} takes patterns of nearly every name as well (`/^(?!ul$)/`).
 */
function matchesEveryName(nodeName: string): boolean {
	const pattern = regexParser(nodeName)?.source ?? `^${nodeName.trim()}$`;
	const withoutGroups = pattern.replaceAll(/\((?:\?(?::|<[^>=!]+>))?|\)/g, '');
	return /^(?:\^?\.?|\.?\$|\^?\.[+*]\??\$?)$/.test(withoutGroups);
}

function matchAttrName(
	attrName: string | undefined,
	attr: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
) {
	const ignoreCase = attr.nameCaseInsensitive ?? isPureHTMLElement(el);
	// A prop that the framework camelizes has two spellings, the DOM's and the one written
	return (
		regexSelectorMatches(attrName, attr.domName ?? attr.name, ignoreCase) ??
		(attr.nameIsCamelized ? regexSelectorMatches(attrName, attr.name, ignoreCase) : null)
	);
}

function uncombinedRegexSelect(el: SelectorNode, selector: RegexSelectorWithoutCombination): SelectorMatches {
	if (!isElement(el)) {
		return {
			matched: false,
		};
	}

	let matched = true;
	let data: Record<string, string> = {};
	let tagSelector = '';
	const specificity: Writable<Specificity> = [0, 0, 0];
	const specifiedAttr = new Map<string, string>();

	if (selector.nodeName) {
		const matchedNodeName = regexSelectorMatches(
			selector.nodeName,
			el.localName,
			// The same as a type selector: see `SelectorElement#tagNameCaseSensitive`.
			isPureHTMLElement(el) && !el.tagNameCaseSensitive,
		);
		if (matchedNodeName) {
			// `$0` is the whole-match capture — redundant with the element name
			// itself, so it is dropped from the exposed data.
			delete matchedNodeName.$0;
		} else {
			matched = false;
		}
		data = {
			...data,
			...matchedNodeName,
		};

		tagSelector = el.localName;

		specificity[2] = 1;
	}

	type MatchedAttr = Record<string, string>;
	const isPure = isPureHTMLElement(el);

	// The part of the selector that is not a condition on an attribute holds
	const holdsBesidesAttr = matched;
	// An attribute whose name the selector names has a value that is known only when it is rendered, which the
	// regular expression of the value would read as the code (`SelectorAttr#dynamicValue`)
	let dynamicValueNamed = false;

	if (selector.attrName || selector.attrValue) {
		const matchedAttrList: MatchedAttr[] = [...el.attributes]
			.map<MatchedAttr | null>(attr => {
				// An attribute that the framework does not output, or that another of its name overrides, is not an
				// attribute of the DOM
				if (attr.absent || attr.overridden) {
					return null;
				}
				const matchedAttrName = matchAttrName(selector.attrName, attr, el);
				if (selector.attrName && !matchedAttrName) {
					return null;
				}

				const matchedAttrValue =
					selector.attrValue && attr.dynamicValue
						? regexSelectorMatchesKnownTexts(selector.attrValue, attr.knownTexts ?? [], isPure)
						: regexSelectorMatches(selector.attrValue, attr.value, isPure);

				if (selector.attrValue && attr.dynamicValue && !matchedAttrValue) {
					dynamicValueNamed = true;
					return null;
				}

				if (selector.attrValue && !matchedAttrValue) {
					return null;
				}

				// Likewise, `$0` repeats the attribute name/value verbatim,
				// so only the sub-captures are exposed.
				if (matchedAttrName) {
					delete matchedAttrName.$0;
				}

				if (matchedAttrValue) {
					delete matchedAttrValue.$0;
				}

				data = {
					...data,
					...matchedAttrName,
					...matchedAttrValue,
				};

				specifiedAttr.set(attr.name, matchedAttrValue ? attr.value : '');

				return matchedAttrValue ?? matchedAttrName ?? null;
			})
			.filter((a): a is MatchedAttr => !!a);

		if (matchedAttrList.length === 0) {
			matched = false;
		}
	}

	const attrSelector = [...specifiedAttr.entries()]
		.map(([name, value]) => {
			return `[${name}${value ? `="${value}"` : ''}]`;
		})
		.join('');

	specificity[1] += specifiedAttr.size;

	if (matched) {
		return {
			matched: true,
			selector: `${tagSelector}${attrSelector}`,
			specificity,
			data,
		};
	}

	if (holdsBesidesAttr && dynamicValueNamed) {
		return { matched: false, unknown: true };
	}

	return { matched: false };
}

function mergeMatches(a: SelectorMatched, b: SelectorMatched, sep: string, close = false): SelectorMatched {
	return {
		matched: true,
		selector: `${a.selector}${sep}${b.selector}${close ? ')' : ''}`,
		specificity: [
			a.specificity[0] + b.specificity[0],
			a.specificity[1] + b.specificity[1],
			a.specificity[2] + b.specificity[2],
		],
		data: {
			...a.data,
			...b.data,
		},
	};
}
