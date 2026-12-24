import type {
	SelectorElement,
	SelectorNode,
	Specificity,
	RegexSelector,
	RegexSelectorCombinator,
	RegexSelectorWithoutCombination,
} from './types.js';
import type { Writable } from 'type-fest';
import type { MLMLSpec } from '@markuplint/ml-spec';

import { isElement, isNonDocumentTypeChildNode, isPureHTMLElement } from './is.js';
import { regexSelectorMatches } from './regex-selector-matches.js';
import { getElementSibling, getElementSiblings } from './siblings.js';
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
		const specificity = sel.matchWithUnknown(el, scope);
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

	return edge.match(el);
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
		// Along the elements that a combinator reaches, the first that matches decides; one that is not known to
		// match makes the result unknown when none does
		const search = (candidates: Iterable<SelectorElement>, sep: string, close = false): SelectorMatches => {
			let unknown = false;
			for (const candidate of candidates) {
				const matches = target.match(candidate);
				if (matches.matched) {
					return mergeMatches(matches, unitCheck, sep, close);
				}
				if (matches.unknown) {
					unknown = true;
				}
			}
			return unknown ? { matched: false, unknown: true } : { matched: false };
		};
		switch (combinator) {
			// Descendant combinator
			case ' ': {
				return search(getAncestors(el), ' ');
			}
			// Child combinator
			case '>': {
				return search(el.parentElement ? [el.parentElement] : [], ' > ');
			}
			// Next-sibling combinator
			case '+': {
				const previous = getElementSibling(el, 'previousElementSibling');
				return search(previous ? [previous] : [], ' + ');
			}
			// Subsequent-sibling combinator
			case '~': {
				return search(getElementSiblings(el, 'previousElementSibling'), ' ~ ');
			}
			// Prev-sibling combinator
			case ':has(+)': {
				const next = getElementSibling(el, 'nextElementSibling');
				return search(next ? [next] : [], ':has(+ ', true);
			}
			// Subsequent-sibling (in front) combinator
			case ':has(~)': {
				return search(getElementSiblings(el, 'nextElementSibling'), ':has(~ ', true);
			}
			default: {
				throw new Error(`Unsupported ${combinator as string} combinator in selector`);
			}
		}
	}

	#matchWithoutCombineChecking(el: SelectorNode) {
		return uncombinedRegexSelect(el, this.#selector);
	}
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
				const ignoreCase = attr.nameCaseInsensitive ?? isPure;
				// A prop that the framework camelizes has two spellings, the DOM's and the one written
				const matchedAttrName =
					regexSelectorMatches(selector.attrName, attr.domName ?? attr.name, ignoreCase) ??
					(attr.nameIsCamelized ? regexSelectorMatches(selector.attrName, attr.name, ignoreCase) : null);
				if (selector.attrName && !matchedAttrName) {
					return null;
				}

				if (selector.attrValue && attr.dynamicValue) {
					dynamicValueNamed = true;
					return null;
				}

				const matchedAttrValue = regexSelectorMatches(selector.attrValue, attr.value, isPure);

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

function* getAncestors(el: SelectorElement): Generator<SelectorElement> {
	let node = el.parentElement;
	while (node) {
		yield node;
		node = node.parentElement;
	}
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
