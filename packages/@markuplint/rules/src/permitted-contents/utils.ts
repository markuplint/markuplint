import type {
	ChildNode,
	ContentModelResult,
	Element,
	Hints,
	MatchedReason,
	MissingNodeReason,
	Mode,
	RepeatSign,
	Result,
	Specs,
} from './types.js';
import type {
	ContentModel,
	PermittedContentPattern,
	PermittedContentChoice,
	PermittedContentOneOrMore,
	PermittedContentOptional,
	PermittedContentRequire,
	PermittedContentTransparent,
	PermittedContentZeroOrMore,
	Model,
	MLMLSpec,
} from '@markuplint/ml-spec';
import type { SelectorMatchedResult, SelectorResult } from '@markuplint/selector';
import type { ReadonlyDeep } from 'type-fest';

import { createSelector, isInterElementWhitespace, withOutputOnly } from '@markuplint/selector';

import { getKnownTextOfCode, getTextOfEveryRender } from '../helpers.js';

import { bgGreen, green, bgRed, bgBlue, blue, bgMagenta, cyan } from './debug.js';
import { transparentMode } from './represent-transparent-nodes.js';

/**
 * The name that the source gives an element, whatever a pretender says of it: that of the tag, or the string that names the
 * element (`p` of `<component is="p">`). It is `image`, in lower case, for the `<image>` or `<IMAGE>` that
 * the HTML parser makes an `img`.
 *
 * @param el - The element
 * @returns The name
 */
export function getWrittenName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): string {
	return el.renamedFrom?.toLowerCase() ?? (el.isNamedByValue ? el.readAsWritten(() => el.localName) : el.rawName);
}

/**
 * Whether a child node is a comment, or code that renders nothing (`<%# comment %>`, `<% } else { %>`, the end of an
 * expression), which a content model does not see.
 * Without this, a comment is matched like an element and takes the place of
 * one the model requires (`<html><!-- c --><head>` leaves `head` unmatched).
 *
 * @param node - The child node to test.
 * @returns True if the node renders nothing.
 * @see https://html.spec.whatwg.org/multipage/dom.html#content-models
 * > Inter-element whitespace, comment nodes, and processing instruction nodes must be ignored when establishing whether an element's contents match the element's content model or not
 */
export function isNotRendered(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
): boolean {
	return (
		node.is(node.COMMENT_NODE) ||
		(node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && (node.rendersNothing || getKnownTextOfCode(node) === ''))
	);
}

/**
 * Whether a child is a `template` whose content is the shadow tree of its parent (`shadowrootmode`), as far as the markup tells:
 * the parser attaches it, and it is no child in the DOM.
 *
 * @param node - The child node to test.
 * @returns True if the node is no child.
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
 */
export function isShadowTree(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
): boolean {
	return node.is(node.ELEMENT_NODE) && node.isInNoTree;
}

/**
 * Determines whether a given value is a terminal model (a selector string or an array
 * of selector strings) rather than a nested array of content model patterns.
 * Distinguishes between `Model` (leaf-level selectors) and `PermittedContentPattern[]`
 * (structural pattern arrays that require further recursive evaluation).
 *
 * @param model - The value to check, either a terminal model or a nested pattern array.
 * @returns True if the value is a terminal model (string or string array), false if it is a pattern array.
 */
export function isModel(model: ReadonlyDeep<Model | PermittedContentPattern[]>): model is ReadonlyDeep<Model> {
	if (typeof model === 'string') {
		return true;
	}
	let modelMode = false;
	for (const m of model) {
		if (typeof m === 'string') {
			modelMode = true;
			continue;
		}
		if (modelMode) {
			throw new TypeError(`Invalid schema: ${JSON.stringify(model)}`);
		}
	}
	return modelMode;
}

/**
 * Tests whether a child node matches a CSS selector string using the markuplint
 * selector engine. Returns whether the node matched and, if not, the deepest
 * unmatched descendant node for diagnostic purposes.
 *
 * When `mode === 'origin'`, the selector is matched with the element as it is
 * written, not with the one that a pretender gives in its place
 * (`MLElement#readAsWritten`). When it is `'tag-rule'`, a component is matched in both ways, as the selectors
 * of a configuration are: `Item` and `li` both match an `Item` that stands for an `li`, and `:not(li)` does not.
 *
 * A content model is about the output, so what the child holds is not met by an attribute alone of an element that the
 * output does not have (`withOutputOnly`): `<slot tabindex="0">` of a framework makes nothing interactive.
 *
 * @param selector - The CSS selector string to test against.
 * @param node - The child node to test.
 * @param specs - The spec data passed to the selector engine for attribute resolution.
 * @param mode - Which identity to match against (`'pretended'` is the default view).
 * @param ignoresUnresolvedComponents - See `EvaluationOptions`: a node that only such components make unmatched is taken as
 *   one that matches.
 * @returns An object with `matched: true` if the node matches, or `matched: false` with the first node in it that makes it not match, when one does (`not`).
 */
export function matches(
	selector: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	specs: Specs,
	mode: Mode,
	ignoresUnresolvedComponents = false,
) {
	if (
		mode === 'tag-rule' &&
		node.is(node.ELEMENT_NODE) &&
		node.isPretending &&
		// One that the markup does not decide is permitted, as below
		withOutputOnly(() => createSelector(selector, specs as MLMLSpec).matchSubject(node))
	) {
		return { matched: true };
	}
	const match = () => matchesAsItIs(selector, node, specs, ignoresUnresolvedComponents);
	return mode === 'origin' && node.is(node.ELEMENT_NODE) ? node.readAsWritten(match) : match();
}

function matchesAsItIs(
	selector: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	specs: Specs,
	ignoresUnresolvedComponents: boolean,
) {
	const selectorResult = withOutputOnly(() => createSelector(selector, specs as MLMLSpec).search(node));

	const matched = selectorResult.filter((r): r is SelectorMatchedResult => r.matched);

	if (matched.length > 0) {
		return {
			matched: true,
		};
	}

	// What the markup does not decide (a value known only when it is rendered, an attribute that a spread attribute
	// may set) is not known to be disallowed: the child is taken as one that the model permits
	if (selectorResult.some(r => !r.matched && r.unknown)) {
		return {
			matched: true,
		};
	}

	const isIgnored = (node: ChildNode) =>
		ignoresUnresolvedComponents && node.is(node.ELEMENT_NODE) && node.isUnresolvedComponent();

	// Nothing but such components makes it not match
	if (
		selectorResult.some(result => {
			const disallowed = result.matched || result.failsBesideNot ? [] : collectDisallowed([result]);
			return disallowed.length > 0 && disallowed.every(node => isIgnored(node));
		})
	) {
		return {
			matched: true,
		};
	}

	return {
		matched: false,
		not: collectDisallowed(selectorResult).find(node => !isIgnored(node)),
	};
}

/**
 * The nodes for which an element does not match a CSS selector: the element itself, when it is disallowed as it is, and
 * every descendant that is (`:not(:has(a[href]))`). {@link matches} tells the first of them that is written.
 *
 * @param selector - The CSS selector string to test against.
 * @param node - The element to test.
 * @param specs - The spec data passed to the selector engine.
 * @returns The nodes, which are none when the element is not of the kind that the selector takes, or `null` when it
 *   matches, or the markup does not decide it.
 */
export function getDisallowedNodes(
	selector: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element,
	specs: Specs,
): readonly ChildNode[] | null {
	const results = withOutputOnly(() => createSelector(selector, specs as MLMLSpec).search(node));
	if (results.some(result => result.matched || result.unknown)) {
		return null;
	}
	return collectDisallowed(results);
}

/**
 * The nodes for which selectors do not match, in the order they are written: those that a `:not()` takes, or, when it asks
 * `:has()`, those in them.
 */
function collectDisallowed(results: ReadonlyDeep<SelectorResult[]>): readonly ChildNode[] {
	const collect = (result: ReadonlyDeep<SelectorMatchedResult>): readonly ChildNode[] =>
		(result.has.length === 0 ? result.nodes : result.has.flatMap(collect)) as readonly ChildNode[];
	return results
		.flatMap(result => (result.matched ? [] : (result.not ?? []).flatMap(collect)))
		.toSorted((a, b) => a.startOffset - b.startOffset);
}

/**
 * The CSS selector of a query of a content model, whose category may be written as `#phrasing`.
 *
 * @param query - The query
 * @returns The selector, or `null` for a query that takes no element by its name (`#text`, `#custom`)
 */
export function toModelSelector(query: string): string | null {
	return /^#(?:text|nonEmptyText|custom)$/.test(query) ? null : query.replace(/^#([a-z-]+)/, ':model($1)');
}

/**
 * Type guard that checks whether a content model pattern is a "require" pattern,
 * indicating one or more required occurrences of a specific element or model.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has a `require` property.
 */
export function isRequire(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentRequire> {
	return 'require' in content;
}

/**
 * Type guard that checks whether a content model pattern is an "optional" pattern,
 * indicating zero or one occurrences of a specific element or model.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has an `optional` property.
 */
export function isOptional(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentOptional> {
	return 'optional' in content;
}

/**
 * Type guard that checks whether a content model pattern is a "oneOrMore" pattern,
 * indicating one or more occurrences of a specific element or model.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has a `oneOrMore` property.
 */
export function isOneOrMore(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentOneOrMore> {
	return 'oneOrMore' in content;
}

/**
 * Type guard that checks whether a content model pattern is a "zeroOrMore" pattern,
 * indicating zero or more occurrences of a specific element or model.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has a `zeroOrMore` property.
 */
export function isZeroOrMore(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentZeroOrMore> {
	return 'zeroOrMore' in content;
}

/**
 * Type guard that checks whether a content model pattern is a "choice" pattern,
 * representing an alternation between multiple possible content model branches.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has a `choice` property.
 */
export function isChoice(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentChoice> {
	return 'choice' in content;
}

/**
 * Type guard that checks whether a content model pattern is a "transparent" pattern,
 * indicating the element inherits its parent's content model.
 *
 * @param content - The content model pattern to check.
 * @returns True if the pattern has a `transparent` property.
 */
export function isTransparent(
	content: ReadonlyDeep<PermittedContentPattern>,
): content is ReadonlyDeep<PermittedContentTransparent> {
	return 'transparent' in content;
}

/**
 * The queries of the entries of a content model, those in a choice and in a nested model included, without the
 * condition of a transparent entry, which is asked of the children of a transparent element
 * (`representTransparentNodes`).
 *
 * @param contents - The content model definition
 * @returns The queries, in the order they are written
 */
export function getQueries(contents: ReadonlyDeep<PermittedContentPattern[]>): readonly string[] {
	return contents.flatMap(entry => {
		if (isTransparent(entry)) {
			return [];
		}
		if (isChoice(entry)) {
			return entry.choice.flatMap(entries => getQueries(entries));
		}
		const { model } = normalizeModel(entry);
		return isModel(model) ? [model].flat() : getQueries(model);
	});
}

/**
 * Normalizes a quantified content model pattern (require, optional, oneOrMore, or zeroOrMore)
 * into a uniform representation with the inner model, minimum count, maximum count,
 * a regex-like repeat sign for debug display, and the appropriate missing-node error type.
 *
 * @param pattern - A quantified content model pattern to normalize.
 * @returns An object with `model`, `min`, `max`, `repeat` sign, and optional `missingType`.
 */
export function normalizeModel(
	pattern:
		| ReadonlyDeep<PermittedContentRequire>
		| ReadonlyDeep<PermittedContentOptional>
		| ReadonlyDeep<PermittedContentOneOrMore>
		| ReadonlyDeep<PermittedContentZeroOrMore>,
) {
	let model: ReadonlyDeep<Model | PermittedContentPattern[]>;
	let min: number;
	let max: number;
	let repeat: RepeatSign;
	let missingType: MissingNodeReason | undefined;

	if (isRequire(pattern)) {
		model = pattern.require;
		min = pattern.min ?? 1;
		max = Math.max(pattern.max ?? 1, min);
		missingType = 'MISSING_NODE_REQUIRED';
	} else if (isOptional(pattern)) {
		model = pattern.optional;
		min = 0;
		max = Math.max(pattern.max ?? 1, 1);
	} else if (isOneOrMore(pattern)) {
		model = pattern.oneOrMore;
		min = 1;
		max = Math.max(pattern.max ?? Number.POSITIVE_INFINITY, 1);
		missingType = 'MISSING_NODE_ONE_OR_MORE';
	} else if (isZeroOrMore(pattern)) {
		model = pattern.zeroOrMore;
		min = 0;
		max = Math.max(pattern.max ?? Number.POSITIVE_INFINITY, 1);
	} else {
		throw new Error('Unreachable code');
	}

	if (min === 0 && max === 1) {
		repeat = '?';
	} else if (min === 0 && !Number.isFinite(max)) {
		repeat = '*';
	} else if (min === 1 && max === 1) {
		repeat = '';
	} else if (min === 1 && !Number.isFinite(max)) {
		repeat = '+';
	} else {
		repeat = `{${min},${max}}`;
	}

	return {
		model,
		min,
		max,
		repeat,
		missingType,
	};
}

/**
 * Merges two Hints objects, combining their properties and selecting the
 * `missing` hint with the higher `barelyMatchedElements` count (i.e., the
 * one closest to a successful match) for the most useful error diagnostics.
 *
 * @param a - The first hints object.
 * @param b - The second hints object.
 * @returns A merged hints object with undefined properties removed.
 */
export function mergeHints(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: Readonly<Hints>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: Readonly<Hints>,
) {
	const missing = [a.missing, b.missing].toSorted(
		(a, b) => (b?.barelyMatchedElements ?? 0) - (a?.barelyMatchedElements ?? 0),
	)[0];
	return cleanObject({
		...a,
		...b,
		missing: missing && cleanObject(missing),
	});
}

/**
 * Creates a shallow copy of an object with all `undefined` values removed.
 * Used to produce clean hint objects for result reporting without
 * extraneous undefined properties.
 *
 * @template T - The object type.
 * @param object - The source object to clean.
 * @returns A new object containing only the defined properties of the input.
 */
export function cleanObject<T extends object>(object: T): Partial<T> {
	const newObject: Partial<T> = {};
	for (const [key, value] of Object.entries(object)) {
		if (value !== undefined) {
			newObject[key as keyof T] = value;
		}
	}
	return newObject;
}

/**
 * The nodes of an array from an index on. The array is shared, not copied: a content model is matched by giving what is
 * left to the next entry, once for each child, so that copies of it take the square of the number of the children.
 */
type NodeView = {
	readonly nodes: readonly ChildNode[];
	/** The index of each node in `nodes` */
	readonly indexes: ReadonlyMap<ChildNode, number>;
	readonly start: number;
};

/** The child nodes that an entry of a content model is matched against */
export type GivenNodes = readonly ChildNode[] | NodeView;

function toView(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	given: GivenNodes,
): NodeView {
	if ('indexes' in given) {
		return given;
	}
	const nodes = [...new Set(given)];
	return { nodes, indexes: new Map(nodes.map((node, index) => [node, index])), start: 0 };
}

/**
 * Tracks matched and unmatched child nodes during content model validation.
 * Provides operations for adding matched nodes, backtracking to a locked state,
 * capping matches at a maximum count, and generating colored debug output.
 *
 * What is done for each child (to add it, to ask for the first one that is left, to give the rest to the next entry, to
 * make a result) does not copy the nodes, so that the time does not grow with the square of their number: see
 * {@link NodeView}, {@link Collection.rest} and {@link Collection.toResult}.
 */
export class Collection {
	/** The index of the first node that is not matched */
	#first: number;
	#locked: readonly ChildNode[] = [];
	/** In the order in which they were matched. It only grows, and is replaced where nodes are taken from it: results read it later */
	#matched: ChildNode[] = [];
	#matchedSet: Set<ChildNode> = new Set();
	readonly #view: NodeView;

	/**
	 * Creates a new Collection from the given child nodes.
	 *
	 * @param given - The child nodes to track. A node that is in it more than once counts once.
	 */
	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		given: GivenNodes,
	) {
		this.#view = toView(given);
		this.#first = this.#view.start;
	}

	/**
	 * Returns the first node that has not yet been matched.
	 */
	get first(): ChildNode | undefined {
		return this.#view.nodes[this.#first];
	}

	/**
	 * Returns whether a node has not yet been matched.
	 */
	get hasUnmatched() {
		return this.#first < this.#view.nodes.length;
	}

	/**
	 * Returns the number of currently matched nodes.
	 */
	get matchedCount() {
		return this.#matched.length;
	}

	/**
	 * Returns the nodes that have not yet been matched, in their original order. They are copied only when a node before
	 * the last matched one is left over (the `div` before a matched `dt`), as they are no longer the end of the array then.
	 */
	get rest(): NodeView {
		const { nodes, indexes } = this.#view;
		return this.#areMatchedFirst()
			? { nodes, indexes, start: this.#first }
			: toView(nodes.slice(this.#first).filter(node => !this.#matchedSet.has(node)));
	}

	/**
	 * Adds nodes to the matched set. All nodes must belong to the original
	 * collection; external nodes will cause a ReferenceError.
	 *
	 * @param nodes - The child nodes to mark as matched.
	 * @returns True if the matched set grew (new nodes were added), false otherwise.
	 */
	addMatched(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ChildNode[],
	) {
		const count = this.#matched.length;

		for (const node of nodes) {
			if ((this.#view.indexes.get(node) ?? -1) < this.#view.start) {
				throw new ReferenceError(`External Node: ${node.nodeName}`);
			}
			if (!this.#matchedSet.has(node)) {
				this.#matchedSet.add(node);
				this.#matched.push(node);
			}
		}
		this.#moveFirst();

		return count < this.#matched.length;
	}

	/**
	 * Reverts the matched set to the last locked state, discarding
	 * any matches added since the last `lock()` call. Used for backtracking
	 * when a pattern match attempt fails after a zero-match.
	 */
	back() {
		this.#replaceMatched(this.#locked);
	}

	/**
	 * Saves the current matched set as a checkpoint that `back()` can
	 * revert to. Called after a successful backtrack recovery to preserve
	 * the known-good state.
	 */
	lock() {
		this.#locked = [...this.#matched];
	}

	/**
	 * Trims the matched set to at most `max` entries by removing
	 * the most recently added nodes beyond the limit. Used when the
	 * maximum occurrence count for a pattern is exceeded.
	 *
	 * @param max - The maximum number of matched nodes to retain.
	 */
	max(max: number) {
		this.#replaceMatched(this.#matched.slice(0, max));
	}

	/**
	 * Makes a result of the nodes that are matched and unmatched now. The two lists are made when they are read, as most
	 * results, one for each child, are only compared or dropped.
	 *
	 * @template T - The types of result beyond the standard ones
	 * @param result - The rest of the result
	 * @returns The result
	 */
	toResult<T extends string = MatchedReason>(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		result: Omit<Result<NoInfer<T>>, 'matched' | 'unmatched'>,
	): Result<T> {
		const { nodes } = this.#view;
		const first = this.#first;
		const all = this.#matched;
		const count = all.length;
		const areMatchedFirst = this.#areMatchedFirst();
		let matched: ChildNode[] | null = null;
		let unmatched: ChildNode[] | null = null;
		const getMatched = () => (matched ??= all.slice(0, count));
		return {
			...result,
			get matched() {
				return getMatched();
			},
			get unmatched() {
				if (!unmatched) {
					unmatched = nodes.slice(first);
					if (!areMatchedFirst) {
						const taken = new Set(getMatched());
						unmatched = unmatched.filter(node => !taken.has(node));
					}
				}
				return unmatched;
			},
		};
	}

	/**
	 * Returns a colored string representation of all nodes for debug logging.
	 * Matched nodes are shown in green, locked nodes in bold green, unmatched
	 * extra nodes in red (when highlighted), and transparent-mode nodes in
	 * blue/cyan/magenta variants.
	 *
	 * @param highlightExtraNodes - When true, unmatched nodes are highlighted in red/magenta.
	 * @returns A formatted string like `[ <div>, <span>, <p> ]` with ANSI colors.
	 */
	toString(highlightExtraNodes = false) {
		const out: string[] = [];
		for (const n of this.#view.nodes.slice(this.#view.start)) {
			const raw = n.is(n.TEXT_NODE) ? `:text(${n.raw.replaceAll('\n', '\\n')})` : n.raw;
			if (this.#locked.includes(n)) {
				if (transparentMode.has(n)) {
					out.push(bgBlue.bold(raw));
				} else {
					out.push(bgGreen.bold(raw));
				}
				continue;
			}
			if (this.#matchedSet.has(n)) {
				if (transparentMode.has(n)) {
					out.push(blue.bold(raw));
				} else {
					out.push(green.bold(raw));
				}
				continue;
			}
			if (highlightExtraNodes) {
				if (transparentMode.has(n)) {
					out.push(bgMagenta.bold(raw));
				} else {
					out.push(bgRed.bold(raw));
				}
				continue;
			}
			if (transparentMode.has(n)) {
				out.push(cyan(raw));
			} else {
				out.push(raw);
			}
		}
		return `[ ${out.join(', ')} ]`;
	}

	/** Whether no node before a matched one is left over */
	#areMatchedFirst() {
		return this.#first - this.#view.start === this.#matched.length;
	}

	#moveFirst() {
		const { nodes } = this.#view;
		for (let node = nodes[this.#first]; node && this.#matchedSet.has(node); node = nodes[this.#first]) {
			this.#first++;
		}
	}

	#replaceMatched(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		matched: readonly ChildNode[],
	) {
		this.#matched = [...matched];
		this.#matchedSet = new Set(matched);
		this.#first = this.#view.start;
		this.#moveFirst();
	}
}

/**
 * Error class representing an unsupported content model feature.
 * Thrown when the validation engine encounters a pattern type or
 * configuration that is not yet implemented.
 */
export class UnsupportedError extends Error {}

/**
 * Formats a content model (terminal model or pattern array) and its repeat sign
 * into a regex-like string for debug logging output. Terminal selectors are
 * rendered as `<selector>`, arrays of selectors as `(<s1>|<s2>)`, and
 * nested patterns are recursively formatted.
 *
 * @param model - The model or pattern array to format.
 * @param repeat - The quantifier sign to append (e.g., `+`, `*`, `?`, or `{m,n}`).
 * @returns A human-readable regex-like string representation of the model.
 */
export function modelLog(model: ReadonlyDeep<Model | PermittedContentPattern[]>, repeat: RepeatSign): string {
	if (!isModel(model)) {
		return orderLog(model, repeat);
	}
	if (typeof model === 'string') {
		return `<${model}>${repeat}`;
	}
	return `(<${model.join('>|<')}>)${repeat}`;
}

/**
 * Formats an ordered array of content model patterns into a regex-like
 * string for debug logging, with an optional repeat quantifier wrapping
 * the entire sequence.
 *
 * @param order - The ordered array of patterns to format.
 * @param repeat - The quantifier sign to wrap around the sequence.
 * @returns A formatted string representation of the ordered patterns.
 */
function orderLog(order: ReadonlyDeep<PermittedContentPattern[]>, repeat: RepeatSign) {
	return order.length === 1 && order[0]
		? markRepeat(patternLog(order[0]), repeat)
		: markRepeat(order.map(pattern => patternLog(pattern)).join(''), repeat);
}

/**
 * Formats a single content model pattern into a regex-like string for debug logging.
 * Handles transparent, choice, and quantified patterns by dispatching to the
 * appropriate formatting logic.
 *
 * @param pattern - The content model pattern to format.
 * @returns A human-readable string representation of the pattern.
 */
function patternLog(pattern: ReadonlyDeep<PermittedContentPattern>): string {
	if (isTransparent(pattern)) {
		// 適当
		return `:transparent(${modelLog(pattern.transparent, '')})`;
	}

	if (isChoice(pattern)) {
		return `(${pattern.choice.map(candidate => orderLog(candidate, '')).join('|')})`;
	}

	const { model, repeat } = normalizeModel(pattern);
	return modelLog(model, repeat);
}

/**
 * Wraps a pattern string with parentheses and a repeat quantifier if a
 * repeat sign is present. If no repeat sign is given, returns the pattern unchanged.
 *
 * @param pattern - The pattern string to wrap.
 * @param repeat - The quantifier sign to append, or an empty string for no repetition.
 * @returns The pattern string, optionally wrapped as `(pattern)quantifier`.
 */
function markRepeat(pattern: string, repeat: RepeatSign) {
	return repeat ? `(${pattern})${repeat}` : pattern;
}

/**
 * Whether a content model takes nothing but text (`title`, `textarea`, `style`).
 *
 * @param contents - The content model
 * @returns `true` if each of its entries is a text
 */
export function isTextOnly(contents: ReadonlyDeep<ContentModel['contents']>): boolean {
	return (
		Array.isArray(contents) &&
		contents.length > 0 &&
		contents.every(pattern => {
			if (isChoice(pattern) || isTransparent(pattern)) {
				return false;
			}
			const { model } = normalizeModel(pattern);
			return isModel(model) && [model].flat().every(query => query === '#text' || query === '#nonEmptyText');
		})
	);
}

/**
 * Whether a child is a text of white space alone, which a content model does not see, or code that renders one (`{' '}`).
 *
 * @param child - A child node
 * @returns `true` for such a text
 */
export function isBlankText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode,
): boolean {
	const text = getTextOfEveryRender(child);
	return text !== null && isInterElementWhitespace(text);
}

/**
 * The children of an element that has text only, with each run of texts and code taken for one of them: what the code
 * renders there is text, which the DOM makes one text of with the text beside it. The code stands for the run, as its
 * text is not known.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#text-content
 * > Text, in the context of content models, means either nothing, or Text nodes.
 *
 * @param children - The children of an element that has text only
 * @returns The children, with one node for each run
 */
export function joinTexts(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: readonly ChildNode[],
): ChildNode[] {
	const joined: ChildNode[] = [];
	for (const child of children) {
		const previous = joined.at(-1);
		if (!previous || previous.is(previous.ELEMENT_NODE) || child.is(child.ELEMENT_NODE)) {
			joined.push(child);
		} else if (previous.is(previous.TEXT_NODE) && !child.is(child.TEXT_NODE)) {
			joined[joined.length - 1] = child;
		}
	}
	return joined;
}

/** Whether a content model takes the children, as far as the result of `order` or `start` says */
export function isMatched({ type }: Pick<ContentModelResult, 'type'>): boolean {
	return type === 'MATCHED' || type === 'MATCHED_ZERO';
}

/** Whether a child is code whose output the markup does not tell (`{name}`, `<%= name %>`) */
export function isUnknownCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode,
): boolean {
	return child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.isUnread && getTextOfEveryRender(child) === null;
}
