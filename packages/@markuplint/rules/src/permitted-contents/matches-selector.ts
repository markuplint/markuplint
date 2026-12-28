import type { ChildNode, Element, Mode, Result, Specs } from './types.js';
import type { Category } from '@markuplint/ml-spec';

import { contentModelCategoryToTagNames } from '@markuplint/ml-spec';
import {
	contentModelFirstChildBase,
	InvalidSelectorError,
	isContentModelFirstChild,
	isInterElementWhitespace,
} from '@markuplint/selector';

import { getTextOfEveryRender, isUnknownText } from '../helpers.js';
import { standsForBranch } from '../render-patterns.js';

import { depthLog } from './debug.js';
import { cleanObject, matches, toModelSelector } from './utils.js';

/**
 * Extended result type for selector matching that includes additional
 * intermediate states: a selector that did not match but allows empty content,
 * a missing node, or unmatched selectors with partial matches.
 */
export type SelectorResult = Result<'UNMATCHED_SELECTOR_BUT_MAY_EMPTY' | 'MISSING_NODE' | 'UNMATCHED_SELECTORS'>;

/**
 * A parsed condition derived from a content model query string,
 * containing the resolved CSS selector and flags indicating whether
 * the query includes custom elements or text nodes.
 */
type Condition = {
	selector: string;
	/**
	 * The selector tried, after `selector` fails, for an element that is the first
	 * child of its parent as the HTML Standard counts it (`isContentModelFirstChild`):
	 * the query with the category replaced by its entries such as `style:first-child`
	 * as `style` only. `null` when the category has no such entry. See
	 * `contentModelFirstChildBase`.
	 */
	selectorAsFirstChild: string | null;
	hasCustom: boolean;
	/** Whether the query allows any text node (including empty/whitespace-only). */
	hasText: boolean;
	/**
	 * Whether the query requires a non-empty text node (`#nonEmptyText`).
	 * Unlike `hasText`, this rejects text nodes that are empty or contain
	 * only inter-element whitespace. Used for elements like `<title>` and
	 * `<option>` (without `label`) where the spec mandates non-empty text content.
	 */
	hasNonEmptyText: boolean;
};

/**
 * Whether a content model query takes a text.
 *
 * @param query - The content model query string
 * @param specs - The resolved spec data for category-to-tag-name expansion
 * @returns `true` if a text does for the child that the query asks for
 */
export function acceptsText(query: string, specs: Specs): boolean {
	const { hasText, hasNonEmptyText } = optCondition(query, specs);
	return hasText || hasNonEmptyText;
}

/**
 * Tests whether a single child node matches a content model query selector.
 * Handles special node types (text nodes and code whose text is told, other preprocessor blocks, custom elements)
 * and delegates standard element matching to the CSS selector engine.
 *
 * The query string may reference content model categories (e.g., `#phrasing`)
 * which are expanded to concrete tag selectors via `optCondition`.
 *
 * @param query - The content model query string (e.g., `"div"`, `"#phrasing"`, `":model(flow)"`).
 * @param childNode - The child node to test, or undefined if no node is available.
 * @param specs - The resolved spec data for category-to-tag-name expansion.
 * @param depth - The current recursion depth, used for debug logging namespacing.
 * @param mode - The identity of the element to evaluate
 * @param ignoresUnresolvedComponents - See `EvaluationOptions`
 * @returns A selector result indicating match status with diagnostic hints.
 */
export function matchesSelector(
	query: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	childNode: ChildNode | undefined,
	specs: Specs,
	depth: number,
	mode: Mode,
	ignoresUnresolvedComponents = false,
): SelectorResult {
	const nodeLog = depthLog('node', depth);
	const nodeEnabled = nodeLog.enabled;

	const { selector, selectorAsFirstChild, hasText, hasNonEmptyText, hasCustom } = optCondition(query, specs);

	if (childNode == null) {
		if (hasText) {
			if (nodeEnabled) {
				nodeLog('<#text>.matches(%s) => ""', query);
			}
			return {
				type: 'MATCHED_ZERO',
				matched: [],
				unmatched: [],
				zeroMatch: true,
				query,
				hint: {},
			};
		}
		// #nonEmptyText requires actual non-empty text — missing node is not acceptable
		return {
			type: 'MISSING_NODE',
			matched: [],
			unmatched: [],
			zeroMatch: false,
			query,
			hint: {},
		};
	}

	const text = getTextOfEveryRender(childNode);
	if (text !== null) {
		if (hasNonEmptyText) {
			if (isInterElementWhitespace(text)) {
				if (nodeEnabled) {
					nodeLog('<#nonEmptyText>.matches(%s) => WHITESPACE (rejected)', query);
				}
				return {
					type: 'MISSING_NODE',
					matched: [],
					unmatched: [],
					zeroMatch: false,
					query,
					hint: {},
				};
			}
			if (nodeEnabled) {
				nodeLog('<#nonEmptyText>.matches(%s) => "%s"', query, childNode.raw.trim());
			}
			return {
				type: 'MATCHED',
				matched: [childNode],
				unmatched: [],
				zeroMatch: false,
				query,
				hint: {},
			};
		}

		if (hasText) {
			if (nodeEnabled) {
				nodeLog('<#text>.matches(%s) => "%s"', query, childNode.raw.trim());
			}
			return {
				type: 'MATCHED',
				matched: [childNode],
				unmatched: [],
				zeroMatch: true,
				query,
				hint: {},
			};
		}

		if (isInterElementWhitespace(text)) {
			if (nodeEnabled) {
				nodeLog('<#text>.matches(%s) => WHITESPACE', query);
			}
			return {
				type: 'MATCHED',
				matched: [childNode],
				unmatched: [],
				zeroMatch: true,
				query,
				hint: {},
			};
		}

		// Disallows a text node
		return {
			type: 'UNEXPECTED_EXTRA_NODE',
			matched: [],
			unmatched: [childNode],
			zeroMatch: false,
			query,
			hint: {},
		};
	}

	// What it renders is a text, whichever it is
	if (isUnknownText(childNode)) {
		const isTaken = hasText || hasNonEmptyText;
		return {
			type: isTaken ? 'MATCHED' : 'UNEXPECTED_EXTRA_NODE',
			matched: isTaken ? [childNode] : [],
			unmatched: isTaken ? [] : [childNode],
			zeroMatch: isTaken,
			query,
			hint: {},
		};
	}

	// Vue renders the content of `<template v-if>` in the place of the element, as a block renders that of a branch
	if (childNode.is(childNode.MARKUPLINT_PREPROCESSOR_BLOCK) || standsForBranch(childNode)) {
		if (nodeEnabled) {
			nodeLog('%s.matches(%s) => PBlock', childNode.raw, query);
		}
		return {
			type: 'MATCHED',
			matched: [childNode],
			unmatched: [],
			zeroMatch: !!(hasText || hasNonEmptyText),
			query,
			hint: {},
		};
	}

	if (childNode.is(childNode.ELEMENT_NODE)) {
		const isCustom = hasCustom && isTreatedAsCustom(childNode, mode);
		// The category takes a custom element whatever its name is, but the rest of the query is asked of it as of any
		// element: a `button` takes none that holds a link. What a component renders is not known
		const customQuery = isCustom && isCustomElement(childNode, mode) ? toModelSelector(query) : null;
		if (isCustom && customQuery == null) {
			if (nodeEnabled) {
				nodeLog('%s.matches(%s) => CustomElement', childNode.raw, query);
			}
			return {
				type: 'MATCHED',
				matched: [childNode],
				unmatched: [],
				zeroMatch: !!hasText,
				query,
				hint: {},
			};
		}

		// `<image>` is a parse error that the parser has no code for, so it is reported here: no content model of the
		// specification takes it, though the parser makes it an `img`. One that the user wrote does
		const isTaken = (selector: string) =>
			childNode.renamedFrom === undefined || mode !== 'pretended'
				? matches(selector, childNode, specs, mode, ignoresUnresolvedComponents)
				: { matched: false };
		let result = isTaken(customQuery ?? selector);
		// The siblings are looked at only for an element that the rest does not take.
		// The first child is that of the element's own parent, also inside a transparent
		// element, whose content model is derived from its parent's: `style` in
		// `<div><p></p><noscript><style>` is the first child of the noscript.
		if (!result.matched && selectorAsFirstChild != null && isContentModelFirstChild(childNode)) {
			result = isTaken(selectorAsFirstChild);
		}
		if (nodeEnabled) {
			nodeLog('%s.matches(%s) => %s', childNode.raw, query, result.matched);
		}

		if (result.matched) {
			return {
				type: 'MATCHED',
				matched: [childNode],
				unmatched: [],
				zeroMatch: !!hasText,
				query,
				hint: {},
			};
		}

		if (hasText) {
			return {
				type: 'UNMATCHED_SELECTOR_BUT_MAY_EMPTY',
				matched: [],
				unmatched: [childNode],
				zeroMatch: true,
				query,
				hint: cleanObject({
					not: result.not,
				}),
			};
		}

		return {
			type: 'UNMATCHED_SELECTORS',
			matched: [],
			unmatched: [childNode],
			zeroMatch: false,
			query,
			hint: cleanObject({
				not: result.not,
			}),
		};
	}

	return {
		type: 'MATCHED',
		matched: [childNode],
		unmatched: [],
		zeroMatch: !!hasText,
		query,
		hint: {},
	};
}

/**
 * Whether a content model query does not take a node for what it is, or has in it, by what the query excludes
 * (`:not(a, :has(a))`), and not only because the node is of another kind than the query takes.
 *
 * @param query - The content model query string
 * @param node - The child node to test
 * @param specs - The resolved spec data for category-to-tag-name expansion
 * @param mode - The identity of the element to evaluate
 * @param ignoresUnresolvedComponents - See `EvaluationOptions`
 * @returns `true` if the query excludes the node or one in it
 */
export function isExcluded(
	query: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	specs: Specs,
	mode: Mode,
	ignoresUnresolvedComponents = false,
): boolean {
	return !!matches(optCondition(query, specs).selector, node, specs, mode, ignoresUnresolvedComponents).not;
}

/**
 * Whether an element is accepted by the `#custom` entry of a content model
 * category without being checked against that category's tag list.
 *
 * `elementType` comes from the parser and does not change when the element is
 * pretended, so a component that stands for `<section>` would still look
 * authored and slip through `<p>`, `<span>` and `<button>`. Except in the
 * mode `'origin'`, such an element is judged by what it stands for instead, exactly as if
 * the user had written that element, and that comes first: a parser that cannot
 * tell a component from an element (HTML sees `<MyTabs>` as `html`) still gives a
 * pretender. The pretender target is created with `elementType: 'html'`, so a
 * target that is itself a custom element (its name contains a hyphen) is
 * recognised by name. A target that is a component name (`Tabs.Root`, where
 * the chain of `pretenders.auto` stopped) is `'authored'`, and what that
 * component renders is not known, so it is accepted like one written directly.
 *
 * In `'origin'` mode the element is matched as it is written (see
 * {@link matches}), under its authored name, so it stays accepted as a custom
 * element.
 *
 * The criterion of the other modes is the one `MLElement.isCustomElement` gives a
 * `:model()` selector; change them together.
 *
 * What a component renders is not known only when no pretender resolved it, and
 * a web component renders as itself: `MLElement#isUnresolvedComponent` is the narrower
 * criterion, which `start` uses to leave the components out of the evaluation.
 */
function isTreatedAsCustom(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: Element,
	mode: Mode,
): boolean {
	const pretenderContext = element.pretenderContext;
	if (mode !== 'origin' && pretenderContext?.type === 'pretender') {
		const { as } = pretenderContext;
		return as.elementType === 'authored' || as.localName.includes('-');
	}
	return element.elementType !== 'html';
}

/**
 * Whether an element that {@link isTreatedAsCustom} is one of the output, with the attributes and the children that are
 * written, and no component.
 */
function isCustomElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: Element,
	mode: Mode,
): boolean {
	return !element.rendersUnknownElement && (mode !== 'origin' || element.elementType === 'web-component');
}

/**
 * Pre-computed conditions for well-known queries that do not depend on specs.
 */
const conditionWithoutSpecs: Record<string, Condition> = {
	'#custom': {
		selector: '#custom',
		selectorAsFirstChild: null,
		hasCustom: true,
		hasText: false,
		hasNonEmptyText: false,
	},
	'#text': {
		selector: '#text',
		selectorAsFirstChild: null,
		hasCustom: false,
		hasText: true,
		hasNonEmptyText: false,
	},
	'#nonEmptyText': {
		selector: '#nonEmptyText',
		selectorAsFirstChild: null,
		hasCustom: false,
		hasText: false,
		hasNonEmptyText: true,
	},
};

/**
 * Cache of parsed conditions keyed by specs instance and query string.
 * Prevents redundant category expansion for the same query across multiple elements.
 *
 * Weakly keyed because each parsed document builds its own specs object: a
 * strong map would gain one entry per parse and never release it, growing
 * without bound in long-lived processes (language server, watch mode).
 */
const optConditionSpecsBaseCaches = new WeakMap<Specs, Map<string, Condition>>();

/**
 * Parses a content model query string into a Condition object by expanding
 * content model category references (e.g., `#phrasing`, `:model(flow)`) into
 * concrete CSS `:is(...)` selectors. Also detects whether the query implicitly
 * includes custom elements or text nodes.
 *
 * Results are cached per specs instance and query string.
 *
 * @param query - The raw content model query string to parse.
 * @param specs - The spec data used to resolve category names to tag lists.
 * @returns A readonly Condition with the resolved selector and flags.
 */
function optCondition(query: string, specs: Specs): Readonly<Condition> {
	const condWithoutSpecs = conditionWithoutSpecs[query === ':model(nonEmptyText)' ? '#nonEmptyText' : query];
	if (condWithoutSpecs) {
		return condWithoutSpecs;
	}

	const queryCaches = optConditionSpecsBaseCaches.get(specs) ?? new Map<string, Condition>();
	const cached = queryCaches.get(query);
	if (cached) {
		return cached;
	}

	let hasCustom = false;
	let hasText = false;
	let hasNonEmptyText = false;
	let asFirstChild: string | null = null;

	const categoryPattern = /^:model\(([^)]+)\)|^#([a-z-]+)/;
	const selector = query.replace(categoryPattern, (_, $model, _model) => {
		const tag = `#${$model ?? _model}`;
		if (tag === '#nonEmptyText') {
			hasNonEmptyText = true;
			return '';
		}
		const _selectors = contentModelCategoryToTagNames(tag as Category, specs.def);
		if (_selectors.length === 0) {
			throw new InvalidSelectorError(query, `Unknown category of the content model: "${tag}"`);
		}

		const selectors: string[] = [];
		const firstChildBases: string[] = [];
		for (const selector of _selectors) {
			if (selector === '#custom') {
				hasCustom = true;
				continue;
			}
			if (selector === '#text') {
				hasText = true;
				continue;
			}
			const firstChildBase = contentModelFirstChildBase(selector);
			if (firstChildBase != null) {
				firstChildBases.push(firstChildBase);
				continue;
			}
			selectors.push(selector);
		}

		if (firstChildBases.length > 0) {
			asFirstChild = `:is(${firstChildBases.join(',')})`;
		}
		return `:is(${selectors.join(',')})`;
	});

	const result: Condition = {
		selector,
		selectorAsFirstChild: asFirstChild == null ? null : query.replace(categoryPattern, () => asFirstChild ?? ''),
		hasCustom,
		hasText,
		hasNonEmptyText,
	};

	queryCaches.set(query, result);
	optConditionSpecsBaseCaches.set(specs, queryCaches);

	return result;
}
