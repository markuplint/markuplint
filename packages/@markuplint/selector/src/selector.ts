import type {
	SelectorAttr,
	SelectorElement,
	SelectorMatchedResult,
	SelectorNode,
	SelectorResult,
	Specificity,
} from './types.js';
import { isAllowedInBody } from './allowed-in-body.js';
import type { Likelihood, Names, Naming, Reached, Results, Step } from './combinator.js';
import type { ReadonlyDeep } from 'type-fest';

import { getPossibleHeadingLevels } from '@markuplint/ml-spec';
import {
	asciiLowerCase,
	getKnownTokens,
	hasText,
	isFatalError,
	mayBeSameText,
	splitOnAsciiWhitespace,
	vuePropKey,
} from '@markuplint/shared';
import debug from 'debug';
import parser from 'postcss-selector-parser';

import {
	NAMING,
	findByCombinator,
	getCurrentResults,
	higher,
	isAnchorByDirective,
	isFirstChild,
	isUnknown,
	joinNotTold,
	matchCandidates,
	matchOnce,
	matchReached,
	pickNext,
	reachAncestors,
	reachDescendants,
	reachFollowing,
	withoutAnchor,
} from './combinator.js';
import { compareSpecificity } from './compare-specificity.js';
import { log as coreLog } from './debug.js';
import { ofRenderedElement } from './extended-selector/of-rendered-element.js';
import { foldAttrName } from './fold-attr-name.js';
import { InvalidSelectorError } from './invalid-selector-error.js';
import { isElement, isNonDocumentTypeChildNode, isPureHTMLElement } from './is.js';
import { getParentElement } from './tree.js';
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
 * By convention, every handler reports a specificity of `[0, 1, 0]` so that
 * extended pseudo-classes always weigh the same as a standard pseudo-class.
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
 * value of an attribute that is known only when it is rendered, on an attribute that a spread attribute may set, or
 * on a sibling that may not be there with the element; `SelectorUnmatchedResult#unknown`). {@link Selector#match} reads the last as not matched;
 * {@link Selector#matchWithUnknown} tells it apart, for a reader whose answer must not be a report that the markup
 * cannot back. The parts of a selector combine as three-valued logic does (the details are at
 * `SelectorUnmatchedResult#unknown`).
 *
 * The methods read a component that stands for another element (`SelectorElement#isPretending`) only in the way that the
 * host reads it at the moment. `matchSelector` reads it in both ways.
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
	 * @returns The specificity of the most specific selector of the list that matched, or `false` if none matched
	 * @see https://drafts.csswg.org/selectors/#specificity-rules
	 */
	match(el: SelectorNode, scope?: SelectorNode | null): Specificity | false {
		const result = this.matchWithUnknown(el, scope);
		return result !== false && 'unknown' in result ? false : result;
	}

	/**
	 * Tests whether the given node matches this selector, and tells a selector that the markup does not decide
	 * (`SelectorUnmatchedResult#unknown`) from one that does not hold.
	 *
	 * @param el - The node to test
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns The specificity of the most specific selector of the list that matched, `{ unknown: true, specificity }`
	 * with that of the ones that are not decided if none matched and one is not decided by the markup, or `false` if none
	 * matched
	 */
	matchWithUnknown(el: SelectorNode, scope?: SelectorNode | null): Specificity | false | UnknownMatch {
		return toMatch(this.search(el, scope));
	}

	/**
	 * Tests an element as {@link Selector#matchWithUnknown} does, but reads a component that stands for another element
	 * (`SelectorElement#isPretending`) in both ways, as `matchSelector` and the combinators do: `section` and `Card` both
	 * match a `Card` that stands for a `section`.
	 *
	 * @internal
	 * @param el - The node to test
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns What {@link Selector#matchWithUnknown} gives
	 */
	matchSubject(el: SelectorNode, scope?: SelectorNode | null): Specificity | false | UnknownMatch {
		// Only a component is read in two ways. Every element is matched against every selector of a configuration, so what
		// the second way takes is not set up for the others
		return isElement(el) && el.isPretending
			? toMatch(this.#matchReached({ node: el, written: false, isSubject: true }, scope ?? el))
			: this.matchWithUnknown(el, scope);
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
		return withoutAnchor(() => this.#ruleset.match(el, scope));
	}

	/**
	 * Tests whether the selector finds an element that is rendered away, which it does with a type, an ID, a class or an
	 * attribute selector: what a query of the elements of the output asks, as a combinator does. `*` does not.
	 *
	 * @internal
	 * @param el - An element that is rendered away
	 * @param scope - The scope node for `:scope` pseudo-class resolution
	 * @returns `true` if it does
	 */
	findsRenderedAway(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
		scope: SelectorNode,
	): boolean {
		return this.#matchReached({ node: el, written: true }, scope).some(result => result.matched);
	}

	/**
	 * The nearest ancestor that the selector matches, as `:closest()` looks for one: an element that is rendered away and
	 * a component are found by the name that they are written with, too.
	 *
	 * @internal
	 * @param el - The element to start from, which is not matched itself
	 * @returns The ancestor, or `null` if the selector matches none
	 */
	findAncestor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
	): SelectorElement | null {
		for (const reached of reachAncestors(el, null)) {
			if (isElement(reached.node) && this.#matchReached(reached, reached.node).some(result => result.matched)) {
				return reached.node;
			}
		}
		return null;
	}

	#matchReached(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		reached: Reached,
		scope: SelectorNode,
	): SelectorResult[] {
		return withoutAnchor(() => this.#ruleset.matchReached(reached, scope));
	}
}

/**
 * @param results - What each selector of a list gives
 * @returns What the list gives (see {@link Selector#matchWithUnknown})
 */
function toMatch(results: readonly SelectorResult[]): Specificity | false | UnknownMatch {
	const matched = results.filter(result => result.matched);
	if (matched.length > 0) {
		return getHighest(matched);
	}
	const unknown = results.filter(result => isUnknown(result));
	return unknown.length > 0 ? { unknown: true, specificity: getHighest(unknown) } : false;
}

class Ruleset {
	static parse(selector: string, extended: ExtendedPseudoClass) {
		// The parser gives no selector for what is after a comma at the end, but `trailingComma`, which its types lack
		let root: parser.Root & { readonly trailingComma?: boolean };
		try {
			root = parser().astSync(selector);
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
		if (root.trailingComma || root.nodes.some(item => isEmptySelector(item))) {
			throw new InvalidSelectorError(
				selector,
				`Invalid selector: "${selector}" (the selector list has an empty item)`,
			);
		}
		const ruleset = new Ruleset(root.nodes, extended);
		// What the parser cannot place it leaves out (`:not(a)(b)`, `[title*x]`, `*|*|p`), and gives a selector that is
		// not the one that is written
		if (root.toString() !== selector) {
			throw new InvalidSelectorError(
				selector,
				`Invalid selector: "${selector}" (it is read as "${root.toString()}")`,
			);
		}
		return ruleset;
	}

	readonly #selectorGroup: readonly StructuredSelector[];

	/**
	 * @param selectors - The selectors of the list
	 * @param extended - The registry of the extended pseudo-classes
	 * @param relative - Whether they are relative to an element (the argument of `:has()`)
	 */
	constructor(selectors: ReadonlyDeep<parser.Selector[]>, extended: ExtendedPseudoClass, relative = false) {
		this.#selectorGroup = selectors.map(selector => new StructuredSelector(selector, extended, relative));
	}

	/** The subjects of the selectors: the compound selector that each of them ends with */
	get subjects(): readonly ReadonlyDeep<SelectorTarget>[] {
		return this.#selectorGroup.map(selector => selector.subject);
	}

	/** Whether one of the selectors matches an element that the markup does not tell ({@link Step#matchNotTold}) */
	matchNotTold(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		component: SelectorElement | null,
		scope: SelectorNode | null,
	): Likelihood {
		return anyOf(this.subjects.map(subject => subject.matchNotTold(component, scope)));
	}

	/**
	 * The specificity of the most specific selector of the list, which `:not()`, `:is()` and `:has()` have whichever of
	 * them matches.
	 *
	 * @see https://drafts.csswg.org/selectors/#specificity-rules
	 */
	get specificity(): Specificity {
		return getHighest(this.#selectorGroup);
	}

	/** Whether one of the selectors may go to a sibling of the element that it is matched against */
	get mayGoToSibling(): boolean {
		return this.#selectorGroup.some(selector => selector.mayGoToSibling);
	}

	/**
	 * @param least - What a selector has to name at least to be matched (see {@link Step#match})
	 * @param isByDirective - See {@link ByDirective}
	 */
	match(
		el: SelectorNode,
		scope: SelectorNode | null,
		least: Naming = NAMING.nothing,
		isByDirective: ByDirective = null,
	): SelectorResult[] {
		return this.#match(el, scope, (selector, logEnabled) =>
			selector.match(el, scope, logEnabled, least, isByDirective),
		);
	}

	/**
	 * Matches an element that is reached from another one: see {@link matchReached}.
	 */
	matchReached(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		reached: Reached,
		scope: SelectorNode | null,
	): SelectorResult[] {
		return this.#match(reached.node, scope, (selector, logEnabled) =>
			selector.matchReached(reached, scope, logEnabled),
		);
	}

	/**
	 * Matches the relative selectors of `:has()` against what is around an element.
	 *
	 * @param el - The element that they are relative to
	 * @param isByDirective - Whether the compound selector that has the `:has()` names a directive of it
	 * @returns What each selector gives for each element that it may be about ({@link matchCandidates})
	 */
	matchRelative(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
		isByDirective: boolean,
	): readonly SelectorResult[] {
		const { sel: logEnabled } = readFlags();
		const inside = this.#selectorGroup.filter(selector => !selector.isAboutSiblings);
		const after = this.#selectorGroup.filter(selector => selector.isAboutSiblings);
		const siblings = after.length > 0 ? reachFollowing(el) : [];
		const candidates = [
			...(inside.length > 0 ? reachDescendants(el) : []).flatMap(reached =>
				inside
					.filter(selector => !reached.isInOwnTree || selector.isDeep || selector.headCombinator)
					.map(selector => ({ selector, reached })),
			),
			...after.flatMap(selector =>
				(selector.isDeep
					? siblings.flatMap(reached => [reached, ...reachDescendants(reached.node)])
					: selector.headCombinator?.trim() === '+'
						? pickNext(el, siblings)
						: siblings
				).map(reached => ({ selector, reached })),
			),
		];
		return matchCandidates(el, isByDirective, siblings, candidates, ({ selector, reached }) => {
			const result = selector.matchReached(reached, el, logEnabled);
			// What a relative selector matches is the element at its end, whatever is between it and the one it is relative to
			return result.matched && isElement(reached.node) ? { ...result, nodes: [reached.node] } : result;
		});
	}

	#match(
		el: SelectorNode,
		scope: SelectorNode | null,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		match: (selector: StructuredSelector, logEnabled: boolean) => SelectorResult,
	): SelectorResult[] {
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
			const res = match(selector, selEnabled);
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
	/** Whether there is a combinator after the first compound selector that is written */
	readonly isDeep: boolean;
	#selector: ReadonlyDeep<parser.Selector>;
	readonly specificity: Specificity;

	/**
	 * @param selector - A selector of a list
	 * @param extended - The registry of the extended pseudo-classes
	 * @param relative - Whether it is relative to an element (the argument of `:has()`)
	 * @throws {InvalidSelectorError} When the grammar does not allow the selector, or the engine does not support it.
	 * The parser accepts more than the grammar does (`p >`, `div*`), and what it accepts would match elements that the
	 * selector does not name
	 * @see https://drafts.csswg.org/selectors-4/#grammar
	 */
	constructor(selector: ReadonlyDeep<parser.Selector>, extended: ExtendedPseudoClass, relative: boolean) {
		this.#selector = selector;
		this.#edge = new SelectorTarget(extended);
		const source = selector.toString().trim();
		const nodes = dropComments(this.#selector.nodes);
		this.headCombinator = nodes[0]?.type === 'combinator' ? (nodes[0].value ?? null) : null;
		this.isDeep = nodes.slice(1).some(node => node.type === 'combinator');
		if (relative) {
			// The first compound selector is empty then, which stands for the element that the selector is relative to. A
			// single one is matched only against what is in that element
			if (!this.headCombinator && this.isDeep && !hasPseudo(this.#selector, ':scope')) {
				nodes.unshift(parser.combinator({ value: ' ' }));
			}
		} else if (this.headCombinator) {
			throw new InvalidSelectorError(
				source,
				`Invalid selector: "${source}" (only the selectors of :has() start with a combinator)`,
			);
		}
		for (const [i, node] of nodes.entries()) {
			switch (node.type) {
				case 'combinator': {
					const combinator = readCombinator(node.value, source);
					if (i > 0) {
						assertAfterCombinator(this.#edge, source);
					}
					const combinedTarget = new SelectorTarget(extended);
					combinedTarget.from(this.#edge, combinator);
					this.#edge = combinedTarget;
					break;
				}
				case 'root':
				case 'comment':
				case 'string': {
					throw new InvalidSelectorError(source, `Unsupported selector: ${source}`);
				}
				case 'nesting': {
					throw new InvalidSelectorError(source, `Unsupported nested selector: ${source}`);
				}
				case 'tag':
				case 'universal': {
					if (!this.#edge.isAnchor) {
						throw new InvalidSelectorError(source, misplacedTypeMessage(node, nodes[i - 1], source));
					}
					this.#edge.add(node, source);
					break;
				}
				default: {
					this.#edge.add(node, source);
				}
			}
		}
		assertAfterCombinator(this.#edge, source);
		this.specificity = this.#edge.specificity;
	}

	/** Whether it may go to a sibling of what it matches or, in the argument of `:has()`, of what it is relative to */
	get mayGoToSibling() {
		return this.isAboutSiblings || this.#edge.mayGoToSibling || hasPseudo(this.#selector, ':scope');
	}

	/** Whether the selector is relative to an element that comes before what it matches (`+ li`, `~ li`) */
	get isAboutSiblings() {
		const head = this.headCombinator?.trim();
		return head === '+' || head === '~';
	}

	get selector() {
		return this.#selector.nodes.join('');
	}

	get subject(): ReadonlyDeep<SelectorTarget> {
		return this.#edge;
	}

	match(
		el: SelectorNode,
		scope: SelectorNode | null,
		logEnabled: boolean,
		least: Naming,
		isByDirective: ByDirective,
	): SelectorResult {
		return this.#edge.match(el, scope, 0, logEnabled, least, isByDirective);
	}

	matchReached(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		reached: Reached,
		scope: SelectorNode | null,
		logEnabled: boolean,
	): SelectorResult {
		return (
			matchReached(reached, this.#edge.toStep(scope, 0, logEnabled)) ?? {
				specificity: this.specificity,
				matched: false,
			}
		);
	}
}

type SelectorChild = ReadonlyDeep<parser.Selector>['nodes'][number];

/**
 * The nodes of a selector without its comments, which may be between any two tokens. White space beside one is a node of
 * its own there (`p > /* … *\/ b`), though it is no combinator next to another one or at an end of the selector.
 *
 * @param nodes - The nodes of a selector
 * @returns The nodes without the comments and without such white space
 * @see https://drafts.csswg.org/css-syntax-3/#consume-comment
 */
function dropComments(nodes: ReadonlyDeep<parser.Selector>['nodes']): SelectorChild[] {
	const written = nodes.filter(node => node.type !== 'comment');
	if (written.length === nodes.length) {
		return written;
	}
	const isWhiteSpace = (node: SelectorChild) => node.type === 'combinator' && (node.value ?? '').trim() === '';
	return written.filter((node, i) => {
		const previous = written[i - 1];
		const next = written[i + 1];
		return !(
			isWhiteSpace(node) &&
			(!previous ||
				!next ||
				previous.type === 'combinator' ||
				(next.type === 'combinator' && !isWhiteSpace(next)))
		);
	});
}

/**
 * The argument of a pseudo-class that is no selector, as it is written. A comment separates what is beside it, as white
 * space does.
 *
 * @param node - An item of the argument
 */
function readArgument(node: ReadonlyDeep<parser.Selector>): string {
	return node.toString().replaceAll(/\/\*[\s\S]*?\*\//g, ' ');
}

/**
 * @param edge - The compound selector that a combinator is before
 * @param selector - The selector that it belongs to
 * @throws {InvalidSelectorError} When nothing is in the compound selector, so that it would stand for the scope
 */
function assertAfterCombinator(edge: Readonly<Pick<SelectorTarget, 'isAnchor'>>, selector: string) {
	if (edge.isAnchor) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (a combinator must be followed by a compound selector)`,
		);
	}
}

/**
 * @param node - A type selector or `*` that is not at the start of its compound selector
 * @param previous - What is before it
 * @param selector - The selector that it belongs to
 * @returns What is wrong. `.foo-*` is a selector of Selectors Level 5, which the parser reads as the class `foo-` and
 * `*`: any class that starts with `foo-` and has at least one more character, which is not a hyphen
 * @see https://drafts.csswg.org/selectors-5/#class-prefix
 */
function misplacedTypeMessage(
	node: ReadonlyDeep<parser.Tag | parser.Universal>,
	previous: ReadonlyDeep<parser.Node> | undefined,
	selector: string,
) {
	if (node.type === 'universal' && previous?.type === 'class' && previous.value.endsWith('-')) {
		return `Unsupported class prefix selector "${selector}" yet. ${REQUEST}`;
	}
	return `Invalid selector: "${selector}" ("${node.toString().trim()}" must come first in its compound selector)`;
}

/**
 * A compound selector, with what a combinator joins it to. An empty one stands for the scope: the element that the
 * selectors of `:has()` are relative to.
 */
class SelectorTarget {
	attr: ReadonlyDeep<parser.Attribute>[] = [];
	class: ReadonlyDeep<parser.ClassName>[] = [];
	#combinedFrom: {
		target: ReadonlyDeep<SelectorTarget>;
		combinator: Combinator;
	} | null = null;

	readonly #extended: ExtendedPseudoClass;
	id: ReadonlyDeep<parser.Identifier>[] = [];
	#isAdded = false;
	#names: Names = NAMES_NOTHING;
	/** The namespace that the type selector names, as {@link readNamespace} gives it */
	#namespaceURI: string | null | undefined;
	/** Each pseudo-class and what it does to an element, made when it is added (`compilePseudo`) */
	readonly #pseudo: ({ readonly node: ReadonlyDeep<parser.Pseudo> } & CompiledPseudo)[] = [];
	/** Whether it goes to a sibling of the element, or something in its pseudo-classes may */
	mayGoToSibling = false;
	/** The results that are kept from one match to the next, if it is about the tree only ({@link isAboutTreeOnly}) */
	readonly #results: Results<SelectorResult> = [];
	#specificity: Specificity = [0, 0, 0];
	/** Whether every element matches what it has besides pseudo-classes: `*`, or nothing */
	#takesAny = true;
	tag: NamespacedNode<parser.Tag | parser.Universal> | null = null;

	constructor(extended: ExtendedPseudoClass) {
		this.#extended = extended;
	}

	/** Whether it stands for the element that the selectors of `:has()` are relative to */
	get isAnchor() {
		return !this.#isAdded;
	}

	/**
	 * The specificity of the compound selector and of those before it. It is that of the selector, whatever element it
	 * is matched against.
	 */
	get specificity(): Specificity {
		return this.#specificity;
	}

	/** See {@link Step#isScope}. What is before it would have to match as well, so it is not when there is any */
	get isScope(): boolean {
		if (this.#combinedFrom) {
			return false;
		}
		return (
			this.isAnchor ||
			(!this.tag &&
				this.id.length === 0 &&
				this.class.length === 0 &&
				this.attr.length === 0 &&
				this.#pseudo.length === 1 &&
				this.#pseudo[0]!.names === NAMES_SCOPE)
		);
	}

	/** See {@link Step#names} */
	get names(): Names {
		return this.isAnchor ? NAMES_SCOPE : this.#names;
	}

	/** Its pseudo-classes. What the argument of `:has()` is relative to is a `:scope` that is not written */
	get #pseudoClasses(): readonly CompiledPseudo[] {
		return this.isAnchor ? [SCOPE] : this.#pseudo;
	}

	/** See {@link Step#matchNotTold} */
	matchNotTold(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		component: SelectorElement | null,
		scope: SelectorNode | null,
	): Likelihood {
		const compound = allOf([
			this.#takesAny ? 'always' : 'maybe',
			...this.#pseudoClasses.map(pseudo => pseudo.matchNotTold(component, scope)),
		]);
		const before = this.#combinedFrom && {
			combinator: this.#combinedFrom.combinator,
			step: this.#combinedFrom.target.toStep(scope, 0, false),
		};
		return joinNotTold(compound, before, component, scope);
	}

	/** Whether it names a directive of the element, apart from its lists */
	#namesDirectiveOf(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
	): boolean {
		return (
			this.attr.some(attr =>
				[...el.attributes].some(attrOfEl => attrOfEl.isDirective && isNamedBy(attr, attrOfEl, el)),
			) ||
			(this.#pseudoClasses.some(({ names }) => names === NAMES_SCOPE) && isAnchorByDirective())
		);
	}

	/** Whether a selector in one of its lists may name a directive of the element */
	#mayNameDirectiveInList(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		el: SelectorElement,
	): boolean {
		return (
			this.#pseudo.some(({ names }) => names.most === NAMING.directive) &&
			[...el.attributes].some(attr => attr.isDirective)
		);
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
			case 'universal': {
				this.tag = selector;
				this.#namespaceURI = readNamespace(selector, ELEMENT_NAMESPACES, source);
				this.#takesAny &&= this.#namespaceURI === undefined;
				break;
			}
			case 'tag': {
				assertName(selector, source);
				this.tag = selector;
				this.#namespaceURI = readNamespace(selector, ELEMENT_NAMESPACES, source);
				this.#takesAny = false;
				this.#add(NAMES_TYPE, [0, 0, 1]);
				break;
			}
			case 'id': {
				assertName(selector, source);
				this.id.push(selector);
				this.#takesAny = false;
				this.#add(NAMES_ELEMENT, [1, 0, 0]);
				break;
			}
			case 'class': {
				assertName(selector, source);
				this.class.push(selector);
				this.#takesAny = false;
				this.#add(NAMES_ELEMENT, [0, 1, 0]);
				break;
			}
			case 'attribute': {
				// Finds a prefix that is not supported now, not when an element has an attribute of the name
				readNamespace(selector, NAMESPACES, source);
				assertAttribute(selector, source);
				this.attr.push(selector);
				this.#takesAny = false;
				this.#add(NAMES_ATTRIBUTE, [0, 1, 0]);
				break;
			}
			case 'pseudo': {
				const pseudo = compilePseudo(selector, source, this.#extended);
				this.#pseudo.push({ node: selector, ...pseudo });
				this.mayGoToSibling ||= pseudo.mayGoToSibling;
				this.#add(pseudo.names, pseudo.specificity);
				break;
			}
		}
	}

	#add(names: Names, specificity: Specificity) {
		const { least, most } = this.#names;
		this.#names = { least: higher(least, names.least), most: higher(most, names.most) };
		this.#addSpecificity(specificity);
	}

	/** @param target - What is before it, to which nothing is added any more */
	from(target: ReadonlyDeep<SelectorTarget>, combinator: Combinator) {
		this.#combinedFrom = { target, combinator };
		this.mayGoToSibling ||= combinator === '+' || combinator === '~';
		this.#addSpecificity(target.specificity);
	}

	#addSpecificity(added: Specificity) {
		const [id, className, type] = this.#specificity;
		this.#specificity = [id + added[0], className + added[1], type + added[2]];
	}

	/**
	 * @param logEnabled - `selLog.enabled`, read once by `Ruleset.match` and threaded through the recursion
	 * so that each combinator step and ancestor does not pay the `enabled` getter again.
	 * @param isByDirective - See {@link ByDirective}
	 */
	match(
		el: SelectorNode,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
		least: Naming,
		isByDirective: ByDirective,
	): SelectorResult {
		const result = this.#match(el, scope, count, logEnabled, least, isByDirective);
		if (logEnabled) {
			const nodeName = el.nodeName;
			const selector = this.#combinedFrom?.target.toString() ?? this.toString();
			const combinator = result.combinator ? ` ${result.combinator}` : '';
			selLog('The %s element by "%s" => %s (%d)', nodeName, `${selector}${combinator}`, result.matched, count);
			if (selector === ':scope') {
				selLog(`† Scope is the ${scope?.nodeName ?? null}`);
			}
		}
		if (result.combinator) {
			delete result.combinator;
		}
		return result;
	}

	/**
	 * Whether nothing in it, or in what is before it, is about another thing than the tree: it has no pseudo-class, which may
	 * ask for the scope or for what is being computed (`:aria(has name)`), and does not stand for the scope
	 */
	get isAboutTreeOnly(): boolean {
		return this.#isAdded && this.#pseudo.length === 0 && (this.#combinedFrom?.target.isAboutTreeOnly ?? true);
	}

	/** The matching of an element, or of a scope that is no element, that a combinator leads to */
	toStep(scope: SelectorNode | null, count: number, logEnabled: boolean): Step<SelectorResult> {
		return {
			names: this.names,
			isScope: this.isScope,
			isAnchor: this.isAnchor,
			matchNotTold: component => this.matchNotTold(component, scope),
			match: (node, least, { isAsWritten, isSettled }) => {
				if (isElement(node)) {
					const match = () => this.match(node, scope, count, logEnabled, least, null);
					// It is matched at once when nothing is before it. The log tells of every match
					if (!this.#combinedFrom || logEnabled) {
						return match();
					}
					const results =
						isSettled && this.isAboutTreeOnly ? this.#results : getCurrentResults<SelectorResult>(this);
					return matchOnce(results, node, least, isAsWritten, match);
				}
				// Nothing is around or before such a scope
				return node === scope && this.isScope
					? { specificity: this.specificity, matched: true, nodes: [], has: [] }
					: { specificity: this.specificity, matched: false };
			},
		};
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
	 * Matches it as one that names a directive of the element and as one that does not, when both are open: with the selectors
	 * of its lists that name one, and without them ({@link ByDirective}).
	 */
	#match(
		el: SelectorNode,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
		least: Naming,
		isByDirective: ByDirective,
	): SelectorResult & { combinator?: string } {
		if (isByDirective ?? (!this.mayGoToSibling || least === NAMING.directive || !isElement(el))) {
			return this.#matchAs(el, scope, count, logEnabled, least, true);
		}
		const matchAs = (isByDirective: boolean, least: Naming) =>
			this.#matchAs(el, scope, count, logEnabled, least, isByDirective);
		if (isElement(el) && this.#namesDirectiveOf(el)) {
			return isByDirective === null ? matchAs(true, least) : { specificity: this.specificity, matched: false };
		}
		const named =
			isByDirective === null && isElement(el) && this.#mayNameDirectiveInList(el)
				? matchAs(true, NAMING.directive)
				: null;
		if (named?.matched) {
			return named;
		}
		const result = matchAs(false, least);
		return !result.matched && named && isUnknown(named) ? { ...result, unknown: true } : result;
	}

	#matchAs(
		el: SelectorNode,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
		least: Naming,
		isByDirective: boolean,
	): SelectorResult & { combinator?: string } {
		const unitCheck = this.#matchWithoutCombineChecking(el, scope, least, isByDirective);
		if (!unitCheck.matched && !isUnknown(unitCheck)) {
			return unitCheck;
		}
		if (!this.#combinedFrom) {
			return unitCheck;
		}
		if (!isNonDocumentTypeChildNode(el)) {
			return unitCheck;
		}
		const combined = this.#matchCombinator(
			el,
			scope,
			count,
			logEnabled,
			unitCheck,
			isByDirective,
			this.#combinedFrom,
		);
		if (unitCheck.matched || (!combined.matched && !isUnknown(combined))) {
			return combined;
		}
		// The element is not known to match the part before the combinator: what comes of the combinator cannot make
		// it more than unknown, and fails when the combinator does
		return {
			combinator: combined.combinator,
			specificity: combined.specificity,
			matched: false,
			unknown: true,
		};
	}

	#matchCombinator(
		el: SelectorElement,
		scope: SelectorNode | null,
		count: number,
		logEnabled: boolean,
		unitCheck: SelectorResult,
		isByDirective: boolean,
		{ target, combinator }: { target: ReadonlyDeep<SelectorTarget>; combinator: Combinator },
	): SelectorResult & { combinator?: string } {
		const base = { combinator: combinator === ' ' ? '␣' : combinator, specificity: this.specificity };
		const not = new Set<SelectorMatchedResult>();
		const step = target.toStep(scope, count + 1, logEnabled);
		const found = findByCombinator(combinator, el, scope, isByDirective, {
			...step,
			match: (node, least, reading) => {
				const res = step.match(node, least, reading);
				if (!res.matched) {
					for (const result of res.not ?? []) {
						not.add(result);
					}
				}
				return res;
			},
		});
		if (found.match?.matched) {
			// The element that a selector is relative to is no part of what it matches
			const { nodes } = target.isAnchor && unitCheck.matched ? unitCheck : found.match;
			return { ...base, matched: true, nodes, has: found.match.has };
		}
		return { ...base, matched: false, not: [...not], ...(found.unknown ? { unknown: true as const } : {}) };
	}

	/**
	 * Matching is executed in this order: ID > tag name > classes > attributes > pseudo-elements.
	 * If any of the selectors are unmatched, the rest of the selectors is skipped for better performance.
	 *
	 * @param el
	 * @param scope
	 * @param least - See {@link Step#match}
	 * @param isByDirective - See {@link PseudoMatcher}
	 */
	#matchWithoutCombineChecking(
		el: SelectorNode,
		scope: SelectorNode | null,
		least: Naming,
		isByDirective: boolean,
	): SelectorResult {
		const specificity = this.specificity;

		if (!isElement(el)) {
			return {
				specificity,
				matched: false,
			};
		}

		// Whether the compound selector itself names at least `least`. If not, a selector in one of its lists has to match
		// that does
		const isNamed = least <= this.names.least || (least === NAMING.directive && this.#namesDirectiveOf(el));
		const lists = isNamed ? [] : this.#pseudoClasses.filter(({ names }) => names.most >= least);
		if (!isNamed && lists.length === 0) {
			return {
				specificity,
				matched: false,
			};
		}

		const has: SelectorMatchedResult[] = [];
		const not: SelectorMatchedResult[] = [];

		if (this.#namespaceURI !== undefined && (el.namespaceURI || null) !== this.#namespaceURI) {
			return {
				specificity,
				matched: false,
			};
		}

		let matched = true;
		// Whether what is tested so far is not decided by the markup. A part that fails makes the compound selector
		// fail, whatever the others are, so `unknown` is dropped when `matched` becomes `false`.
		let unknown = false;
		let failsBesideNot = false;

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
			for (const { match: pseudoMatcher } of this.#pseudoClasses) {
				const pseudoRes = pseudoMatcher(el, scope, NAMING.nothing, isByDirective);

				if (pseudoRes.matched) {
					has.push(...pseudoRes.has);
				} else if (isUnknown(pseudoRes)) {
					unknown = true;
				} else {
					not.push(...(pseudoRes.not ?? []));
					failsBesideNot ||= !pseudoRes.not?.length;
					matched = false;
					unknown = false;
				}
			}
		}

		if (matched && !isNamed) {
			const byName = lists.map(({ match }) => match(el, scope, least, isByDirective));
			if (byName.every(res => !res.matched)) {
				unknown = byName.some(res => isUnknown(res));
				matched = unknown;
			}
		}

		if (matched && unknown) {
			return {
				specificity,
				matched: false,
				unknown: true,
			};
		}

		if (matched) {
			return {
				specificity,
				matched: true,
				nodes: [el],
				has,
			};
		}

		return {
			specificity,
			matched: false,
			not,
			...(failsBesideNot && not.length > 0 ? { failsBesideNot } : {}),
		};
	}
}

/** Whether the value of an attribute of an element is the one that is asked for */
type ValueMatcher = (attrOfEl: SelectorAttr) => boolean | 'unknown';

/**
 * `:ml-blank-attr()` asks it of the attribute that it names: whether the value holds nothing but ASCII white space.
 * Of a value of which only a part is known, a character in that part decides it.
 */
function isBlankValue(attrOfEl: SelectorAttr): boolean | 'unknown' {
	if (attrOfEl.dynamicValue) {
		return attrOfEl.knownTexts?.some(text => hasText(text)) ? false : 'unknown';
	}
	return !hasText(attrOfEl.value);
}

/**
 * Whether the element has the attribute that a selector names, with the value that it gives.
 *
 * - An attribute that the markup tells decides: its value is compared as it is written, and a condition on its
 *   presence holds for a value that is known only when it is rendered (`type={t}`), as the attribute is there.
 * - The value of such an attribute is not what the selector would compare (`SelectorAttr#dynamicValue`): a condition
 *   on the value is unknown, unless the part of the value that is known decides it (`SelectorAttr#knownTexts`).
 * - A condition that holds or fails for the attribute that the markup tells is unknown too when code may set or
 *   override the attribute (`SelectorElement#attributeMayBeSetByCode`).
 *
 * @param attr - The attribute selector
 * @param el - The element
 * @param matchValue - What is asked of the value of the attribute that is named; `null` when it is enough that it is
 *   there
 * @returns `true` if it holds, `false` if it fails, `'unknown'` if the markup does not decide
 */
function attrMatch(
	attr: ReadonlyDeep<parser.Attribute>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	matchValue: ValueMatcher | null = attr.value == null
		? null
		: attrOfEl =>
				attrOfEl.dynamicValue ? dynamicAttrValueMatch(attr, attrOfEl, el) : attrValueMatch(attr, attrOfEl, el),
): boolean | 'unknown' {
	let dynamic = false;
	for (const attrOfEl of el.attributes) {
		// An attribute that the framework does not output, or that another of its name overrides, is not an
		// attribute of the DOM
		if (attrOfEl.absent || attrOfEl.overridden || !isNamedBy(attr, attrOfEl, el)) {
			continue;
		}
		if (!matchValue) {
			// The attribute is there, whatever its value is
			return true;
		}
		const matches = matchValue(attrOfEl);
		if (matches === 'unknown') {
			dynamic = true;
		} else if (matches) {
			return el.attributeMayBeSetByCode?.(attr.attribute) ? 'unknown' : true;
		}
	}
	if (dynamic || el.attributeMayBeSetByCode?.(attr.attribute)) {
		return 'unknown';
	}
	return false;
}

/**
 * Whether an attribute selector names an attribute of the element, whatever its value is.
 *
 * HTML LS / Selectors L4: attribute names are ASCII case-insensitive when the element is in the HTML namespace. SVG,
 * MathML, and custom elements keep case-sensitive matching (e.g. SVG `viewBox`). A host that knows what the DOM does
 * with each name says so on the attribute (`SelectorAttr#nameCaseInsensitive`, and `domName` for the name an SVG
 * attribute has); otherwise the `isPureHTMLElement` guard mirrors the same convention used for tag-name matching in
 * `SelectorTarget` (see `foldAttrName`).
 *
 * > attribute selectors without a namespace component apply only to attributes that have no namespace
 *
 * So `[lang]` does not match the `xml:lang` of an SVG element, nor `[title]` its `xlink:title`. Two things go beyond it, for the user who does not think
 * of namespaces: `[href]` matches `xlink:href`, which SVG reads as `href`, and a name written with its prefix
 * (`[xlink\:href]`, `[xml\:lang]`, and `[xmlns]`) matches the attribute that is written so.
 *
 * @see https://drafts.csswg.org/selectors-4/#attrnmsp
 * @param attr - The attribute selector
 * @param attrOfEl - An attribute of the element
 * @param el - The element
 * @returns `true` if the names, and the namespaces that the selector gives, are the same
 */
function isNamedBy(
	attr: ReadonlyDeep<parser.Attribute>,
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	const elAttrName = attrOfEl.domName ?? (attrOfEl.namespaceURI ? attrOfEl.name : attrOfEl.localName);
	const selectorName = attrOfEl.nameIsCamelized ? vuePropKey(attr.attribute) : attr.attribute;
	const fold = (name: string) => foldAttrName(attrOfEl, el, name);
	const isNamespaced = !!attrOfEl.namespaceURI;
	const named =
		isNamespaced && (attr as NamespacedNode<parser.Attribute>).namespace != null
			? // The local name is what the namespace of a selector (`[xlink|href]`, `[*|href]`) qualifies
				fold(selectorName) === fold(attrOfEl.localName)
			: fold(selectorName) === fold(elAttrName) ||
				(attrOfEl.namespaceURI === NAMESPACES.get('xlink') &&
					attrOfEl.localName === 'href' &&
					fold(selectorName) === 'href');
	if (!named) {
		return false;
	}
	const namespaceURI = readNamespace(attr, NAMESPACES, attr.toString());
	return namespaceURI === undefined || (attrOfEl.namespaceURI || null) === namespaceURI;
}

/** The parser gives a namespace to `*` as well, which its types do not say */
type NamespacedNode<N extends parser.Tag | parser.Universal | parser.Attribute> = ReadonlyDeep<N> & {
	readonly namespace?: string | true;
};

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * The namespace prefixes that a selector may have. CSS declares a prefix with `@namespace`, which a configuration has
 * no place for, so the engine declares them. As it does, it takes them in any case (`SVG|a`), where one that a style
 * sheet declares is case-sensitive: no two of them differ by the case only.
 *
 * @see https://drafts.csswg.org/css-namespaces/#declaration
 */
const NAMESPACES: ReadonlyMap<string, string> = new Map([
	['html', HTML_NAMESPACE],
	['svg', 'http://www.w3.org/2000/svg'],
	['mml', 'http://www.w3.org/1998/Math/MathML'],
	['xlink', 'http://www.w3.org/1999/xlink'],
	['xml', 'http://www.w3.org/XML/1998/namespace'],
]);

/**
 * Those of {@link NAMESPACES} that a type selector may have. Without `html`, which the engine has never taken for an
 * element: `a:not(svg|a)` tells an `a` of HTML from that of SVG.
 */
const ELEMENT_NAMESPACES: ReadonlyMap<string, string> = new Map(
	[...NAMESPACES].filter(([prefix]) => prefix === 'svg' || prefix === 'mml'),
);

/**
 * The namespace that a type selector or an attribute selector names.
 *
 * > ns|E: elements with name E in namespace ns
 * > *|E: elements with name E in any namespace, including those without a namespace
 * > |E: elements with name E without a namespace
 *
 * An attribute selector without a prefix is about the attributes without a namespace there. Here it finds some that have
 * one as well (`isNamedBy`), so `undefined` stands for it too.
 *
 * @param node - The selector
 * @param namespaces - The prefixes that it may have
 * @param selector - The selector that it belongs to
 * @returns The namespace, `null` for none, or `undefined` when the selector does not limit it
 * @throws {InvalidSelectorError} When the prefix is not one of them
 * @see https://drafts.csswg.org/selectors-4/#type-nmsp
 * @see https://drafts.csswg.org/selectors-4/#attrnmsp
 */
function readNamespace(
	node: NamespacedNode<parser.Tag | parser.Universal | parser.Attribute>,
	namespaces: ReadonlyMap<string, string>,
	selector: string,
): string | null | undefined {
	const { namespace } = node;
	if (namespace == null || namespace === '*') {
		return undefined;
	}
	// The parser gives `true` when nothing is before the bar
	if (namespace === true) {
		return null;
	}
	const uri = namespaces.get(asciiLowerCase(namespace));
	if (uri === undefined) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (${
				isIdentifier(namespace)
					? `the ${namespace} namespace is not supported`
					: `"${namespace}" is not a namespace prefix`
			})`,
		);
	}
	return uri;
}

/**
 * Whether a name is an identifier of CSS, as it is written: `1p`, `p{}` and an empty one are none. A backslash at the
 * end of the selector is an escape there as well.
 *
 * @param written - The name, with its escapes
 * @see https://drafts.csswg.org/css-syntax-3/#typedef-ident-token
 */
function isIdentifier(written: string): boolean {
	// An escape stands for a letter wherever it is, whatever it gives
	const name = written.replaceAll(/\\(?:[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?|[^\n\f\r]|$)/gi, 'a');
	return /^(?:--|-?[a-z_\u0080-\uFFFF])[\w\u0080-\uFFFF-]*$/i.test(name);
}

/**
 * @param node - A type selector, a class selector or an ID selector
 * @param selector - The selector that it belongs to
 * @throws {InvalidSelectorError} When its name is not an identifier, or it is a class or an ID with a namespace prefix.
 * The parser takes whatever is there for the name (`p..a`, `a#`, `50%`)
 * @see https://drafts.csswg.org/selectors-4/#grammar
 */
function assertName(
	node: ReadonlyDeep<parser.Tag | parser.ClassName | parser.Identifier> & {
		readonly namespace?: string | true;
		readonly raws?: { readonly value?: string };
	},
	selector: string,
) {
	const what = node.type === 'tag' ? 'a tag' : node.type === 'class' ? 'a class' : 'an ID';
	const name = node.raws?.value ?? node.value;
	if (!isIdentifier(name)) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (${name === '' ? `${what} selector has no name` : `"${name}" is not ${what} name`})`,
		);
	}
	if (node.type !== 'tag' && node.namespace != null) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (${what} selector takes no namespace prefix)`,
		);
	}
}

/** The operators of an attribute selector. The parser takes others too (`==`) */
const ATTRIBUTE_OPERATORS: ReadonlySet<string> = new Set(['=', '~=', '|=', '^=', '$=', '*=']);

/**
 * Known bug: a name (`[@click]`) and a value without quotes (`[tabindex=0]`) that are not identifiers are not
 * valid either, but they are accepted, as `[tabindex=0]` finds what its author means and is in configurations. The next
 * major rejects them (#5566).
 *
 * @param node - An attribute selector
 * @param selector - The selector that it belongs to
 * @throws {InvalidSelectorError} When its operator is none, or what is after its value is neither `i` nor `s`: the
 * parser takes `[title=x y]` for `[title=x]`
 * @see https://drafts.csswg.org/selectors-4/#attribute-case
 */
function assertAttribute(node: ReadonlyDeep<parser.Attribute>, selector: string) {
	const operator: string | undefined = node.operator;
	if (operator !== undefined && !ATTRIBUTE_OPERATORS.has(operator)) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (${operator} is not an operator of an attribute selector)`,
		);
	}
	const flag = node.raws.insensitiveFlag;
	if (flag && !/^[is]$/i.test(flag)) {
		throw new InvalidSelectorError(
			selector,
			`Invalid selector: "${selector}" (after the value of an attribute selector, "${flag}" is neither i nor s)`,
		);
	}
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
 * As {@link attrValueMatch}, for a value that is known only when it is rendered: the part of it that is known decides, or
 * nothing does.
 *
 * @param attr - The attribute selector
 * @param attrOfEl - The attribute, whose value is not known
 * @param el - The element that has it
 * @returns `true` if the value is the one that the selector gives whatever it is rendered to, `false` if it is not,
 *   `'unknown'` if the markup does not decide
 */
function dynamicAttrValueMatch(
	attr: ReadonlyDeep<parser.Attribute>,
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean | 'unknown' {
	const texts = attrOfEl.knownTexts;
	if (!texts) {
		return 'unknown';
	}
	const fold = ignoresValueCase(attr, attrOfEl, el) ? asciiLowerCase : (text: string) => text;
	return knownTextsMatch(attr.operator, fold(attr.value ?? ''), texts.map(fold));
}

/**
 * Whether a value of which only some texts are known is the one that a selector gives.
 *
 * @param operator - The operator of the attribute selector
 * @param value - The value of the selector
 * @param texts - The texts before, between and after the parts that are not known
 * @returns `true` if it is whatever these parts are, `false` if it is not, `'unknown'` if they decide
 */
function knownTextsMatch(operator: string | undefined, value: string, texts: readonly string[]): boolean | 'unknown' {
	const first = texts[0] ?? '';
	const last = texts.at(-1) ?? '';
	const startsWith = (prefix: string) => first.startsWith(prefix) || (prefix.startsWith(first) && 'unknown');
	switch (operator) {
		case '=': {
			return mayBeSameText([value], texts) && 'unknown';
		}
		case '~=': {
			if (splitOnAsciiWhitespace(value)[0] !== value) {
				return false;
			}
			return getKnownTokens(texts).includes(value) || 'unknown';
		}
		case '|=': {
			return startsWith(`${value}-`);
		}
		case '^=': {
			return value !== '' && startsWith(value);
		}
		case '$=': {
			return value !== '' && (last.endsWith(value) || (value.endsWith(last) && 'unknown'));
		}
		case '*=': {
			return value !== '' && (texts.some(text => text.includes(value)) || 'unknown');
		}
		default: {
			return 'unknown';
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
 * (`id={i}`), or code that may set the attribute, makes it unknown, unless the part of the value that is known is not in
 * the id (`id="a-{i}"` is not `b`).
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
	for (const attrOfEl of el.attributes) {
		if (!attrOfEl.dynamicValue || attrOfEl.absent || attrOfEl.overridden || !isNamed(attrOfEl, el, 'id')) {
			continue;
		}
		if (!attrOfEl.knownTexts || knownTextsMatch('=', value, attrOfEl.knownTexts)) {
			return 'unknown';
		}
	}
	if (el.attributeMayBeSetByCode?.('id')) {
		return 'unknown';
	}
	return value === el.id;
}

/**
 * Whether the element has the class that a selector names, as {@link idState} does for an id. A class is a token of
 * the value, so one that is written in an attribute holds whatever another attribute of the list (`:class`) is, or the
 * part of the same value that is not known (`class="a {b}"`).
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
		const classes = attrOfEl.dynamicValue
			? getKnownTokens(attrOfEl.knownTexts ?? [])
			: splitOnAsciiWhitespace(attrOfEl.value);
		if (classes.includes(value)) {
			written = true;
		} else if (attrOfEl.dynamicValue) {
			dynamic = true;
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

function isNamed(
	attrOfEl: SelectorAttr,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	name: string,
): boolean {
	return foldAttrName(attrOfEl, el, attrOfEl.domName ?? attrOfEl.localName) === foldAttrName(attrOfEl, el, name);
}

const REQUEST =
	'If you want it, please request it as the issue (https://github.com/markuplint/markuplint/issues/new?template=unsupported.md).';

function unsupportedCombinatorMessage(combinator: string) {
	switch (combinator.trim()) {
		case '||': {
			return `Unsupported column combinator yet. ${REQUEST}`;
		}
		case '/for/': {
			return `Unsupported /for/ combinator yet. ${REQUEST}`;
		}
		default: {
			// `>>>` and `/deep/`, which CSS no longer has
			return `Unsupported ${combinator.trim()} combinator in selector`;
		}
	}
}

function unsupportedYetMessage(pseudo: ReadonlyDeep<parser.Pseudo>) {
	return `Unsupported pseudo ${pseudo.toString()} selector yet. ${REQUEST}`;
}

/**
 * The pseudo-classes and pseudo-elements that the engine does not match yet. The creation of a selector
 * ({@link compilePseudo}) rejects them, so no selector that holds one is ever matched. One belongs here when the source
 * tells what it matches, at least in the state that the page has when it is loaded: `:checked`, not `:hover`.
 *
 * @see https://drafts.csswg.org/selectors-4/
 * @see https://drafts.csswg.org/selectors-5/
 */
const UNSUPPORTED_YET_PSEUDOS: ReadonlySet<string> = new Set([
	// Selectors Level 4
	':enabled',
	':disabled',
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
	':unchecked',
	':open',
	':muted',
	':lang',
	':dir',
	':any-link',
	':link',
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
	// Selectors Level 5
	':blank',
	':nth-col',
	':nth-last-col',
	// CSS Shadow
	':host',
	':host-context',
	':has-slotted',
	'::slotted',
	'::part',
]);

/**
 * The pseudo-classes that can't be detected: they match by what the user does, how the page is shown, what a script did
 * or the URL of the page. A pseudo-element that is not in {@link UNSUPPORTED_YET_PSEUDOS} can't be either, as no source
 * has one.
 *
 * The selectors guide of the website lists them, and `selectors-guide.spec.ts` compares the two.
 */
const UNDETECTABLE_PSEUDO_CLASSES: ReadonlySet<string> = new Set([
	':defined',
	':visited',
	':target',
	':local-link',
	':hover',
	':active',
	':focus',
	':focus-visible',
	':focus-within',
	':interest-source',
	':interest-target',
	':autofill',
	':user-valid',
	':user-invalid',
	':popover-open',
	':modal',
	':fullscreen',
	':picture-in-picture',
	':playing',
	':paused',
	':seeking',
	':buffering',
	':stalled',
	':volume-locked',
	':current',
	':past',
	':future',
	':state',
]);

type Combinator = ' ' | '>' | '+' | '~';

/**
 * The combinators that the engine matches. Anything else the parser accepts (such as the column combinator
 * `||`) is the fault of the selector, and it is found when the selector is created, not when
 * it meets an element: a configuration holds the selector, and the check of the configuration
 * only creates it.
 *
 * @param combinator - The value of the combinator node
 * @param selector - The selector the combinator belongs to
 * @returns The combinator, without the white space around it
 * @throws {InvalidSelectorError} When the engine does not match the combinator
 */
function readCombinator(combinator: string, selector: string): Combinator {
	const sign = combinator.trim();
	switch (sign) {
		case '': {
			return ' ';
		}
		case '>':
		case '+':
		case '~': {
			return sign;
		}
		// The parser also accepts `||`, `>>>` and any name between slashes (`/for/`, `/deep/`)
		default: {
			throw new InvalidSelectorError(selector, unsupportedCombinatorMessage(combinator));
		}
	}
}

/**
 * Whether a compound selector names a directive of the element, on which it depends which siblings the element has
 * ({@link findByCombinator}). A selector in a list is one compound selector with the one that has the list:
 * `li:is([v-else]):is(ol + li)` is `ol + li[v-else]`. So it is settled before what is in them is matched:
 *
 * - `true`: one of them does, whichever that is
 * - `false`: none of them does. A selector that does is not the one that matches
 * - `null`: nothing is around that tells
 */
type ByDirective = boolean | null;

/**
 * What a pseudo-class does to an element, made once when the selector is created by {@link compilePseudo}.
 */
type PseudoMatcher = (
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
	/** See {@link Step#match}. It is for a pseudo-class with a list, of which the selectors may name something */
	least: Naming,
	/** Whether the compound selector that has the pseudo-class is matched as one that names a directive ({@link ByDirective}) */
	isByDirective: boolean,
) => SelectorResult;

type CompiledPseudo = {
	readonly match: PseudoMatcher;
	readonly specificity: Specificity;
	/** See {@link Step#names} */
	readonly names: Names;
	/** Whether a selector in it may go to a sibling of the element */
	readonly mayGoToSibling: boolean;
	/** See {@link Step#matchNotTold} */
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	matchNotTold(component: SelectorElement | null, scope: SelectorNode | null): Likelihood;
};

/** A pseudo-class that does not name the element. It has the specificity of a class, unless another one is given */
function pseudoClass(match: PseudoMatcher, specificity: Specificity = PSEUDO_CLASS): CompiledPseudo {
	return { match, specificity, names: NAMES_NOTHING, mayGoToSibling: false, matchNotTold: () => 'maybe' };
}

const PSEUDO_CLASS: Specificity = [0, 1, 0];

const NAMES_NOTHING: Names = { least: NAMING.nothing, most: NAMING.nothing };
/**
 * The compound selector that has a `:has()` may name a directive of the element that its argument is relative to:
 * `[v-if]:has(+ li)` is for the `li` after an element with the directive
 */
const NAMES_SCOPE: Names = { least: NAMING.scope, most: NAMING.directive };
const NAMES_TYPE: Names = { least: NAMING.type, most: NAMING.type };
const NAMES_ELEMENT: Names = { least: NAMING.element, most: NAMING.element };
const NAMES_ATTRIBUTE: Names = { least: NAMING.element, most: NAMING.directive };

/** `:scope`, and what the argument of `:has()` is relative to, which is not written */
const SCOPE: CompiledPseudo = {
	...pseudoClass((el, scope, least) => simpleResult(el, least <= NAMING.scope && isScope(el, scope))),
	names: NAMES_SCOPE,
	matchNotTold: isScopeNotTold,
};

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
 * @returns What the pseudo-class does to an element, and what it is to the selector
 * @throws {InvalidSelectorError} When the engine does not support the pseudo-class or its argument
 * @see https://www.w3.org/TR/selectors-4/#pseudo-classes
 */
function compilePseudo(
	pseudo: ReadonlyDeep<parser.Pseudo>,
	selector: string,
	extended: ExtendedPseudoClass,
): CompiledPseudo {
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
			const ruleset = new Ruleset(readSelectorList(pseudo, selector, false), extended);
			const { specificity } = ruleset;
			const match: PseudoMatcher = (el, scope) => {
				let unknown = false;
				for (const reached of reachAncestors(el, null)) {
					const resList = ruleset.matchReached(reached, scope);
					const matched = resList.filter((r): r is SelectorMatchedResult => r.matched);
					if (matched.length > 0) {
						return {
							specificity,
							matched: true,
							nodes: [el],
							has: matched,
						};
					}
					if (resList.some(r => isUnknown(r))) {
						unknown = true;
					}
				}
				return unknown ? { specificity, matched: false, unknown: true } : { specificity, matched: false };
			};
			return {
				...pseudoClass(match, specificity),
				matchNotTold: (component, scope) =>
					anyOf(
						ruleset.subjects.map(subject => {
							const before = { combinator: ' ', step: subject.toStep(scope, 0, false) } as const;
							return joinNotTold('always', before, component, scope);
						}),
					),
			};
		}

		/**
		 * Below, Selectors Level 4
		 */
		case ':not': {
			const ruleset = new Ruleset(readSelectorList(pseudo, selector, false), extended);
			const { specificity } = ruleset;
			const match: PseudoMatcher = (el, scope, _, isByDirective) => {
				// What is in it is another compound selector, which may name a directive when the one that has it does not
				const resList = ruleset.match(el, scope, NAMING.nothing, isByDirective ? true : null);
				const not = resList.filter((r): r is SelectorMatchedResult => r.matched);
				if (not.length === 0) {
					// What is not decided is not known to fail either: `:not()` of it is not decided
					if (resList.some(r => isUnknown(r))) {
						return { specificity, matched: false, unknown: true };
					}
					return {
						specificity,
						matched: true,
						nodes: [el],
						has: [],
					};
				}
				return {
					specificity,
					matched: false,
					not,
				};
			};
			return {
				...pseudoClass(match, specificity),
				mayGoToSibling: ruleset.mayGoToSibling,
				matchNotTold: (component, scope) => OPPOSITE[ruleset.matchNotTold(component, scope)],
			};
		}
		case ':is': {
			return compileMatchesAny(readSelectorList(pseudo, selector, true), extended);
		}
		case ':has': {
			const list = readSelectorList(pseudo, selector, false);
			// `:has()` is not valid in `:has()`, at any depth: https://drafts.csswg.org/selectors/#relational
			if (list.some(item => hasPseudo(item, ':has'))) {
				throw new InvalidSelectorError(selector, `Invalid selector: "${selector}" (:has() cannot be nested)`);
			}
			const ruleset = new Ruleset(list, extended, true);
			const { specificity } = ruleset;
			const match: PseudoMatcher = (el, _scope, _least, isByDirective) => {
				const resList = ruleset.matchRelative(el, isByDirective);
				const has = resList.filter((r): r is SelectorMatchedResult => r.matched);
				if (has.length > 0) {
					return {
						specificity,
						matched: true,
						nodes: [el],
						has,
					};
				}
				return resList.some(r => isUnknown(r))
					? { specificity, matched: false, unknown: true }
					: { specificity, matched: false };
			};
			return { ...pseudoClass(match, specificity), mayGoToSibling: ruleset.mayGoToSibling };
		}
		case ':where': {
			return {
				...compileMatchesAny(readSelectorList(pseudo, selector, true), extended),
				specificity: [0, 0, 0],
			};
		}
		case ':scope': {
			assertNoArgument(pseudo, selector);
			return SCOPE;
		}
		case ':root': {
			assertNoArgument(pseudo, selector);
			return pseudoClass(el => simpleResult(el, isRoot(el)));
		}
		/**
		 * Selectors Level 4 counts only sibling elements: a text node or a comment before the
		 * element does not stop it from being the first child. An element without a parent
		 * matches as well, as the Level 4 definition no longer requires one.
		 *
		 * Siblings are those of the sibling combinators ({@link isFirstChild}): what is in a condition
		 * before the element is one, unless a render never has both. A content model category counts
		 * text as well (`isContentModelFirstChild`).
		 *
		 * @see https://drafts.csswg.org/selectors/#the-first-child-pseudo
		 */
		case ':first-child': {
			assertNoArgument(pseudo, selector);
			return pseudoClass(el => simpleResult(el, isFirstChild(el)));
		}
		/**
		 * Below, Selectors Level 5
		 *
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
			return pseudoClass(
				ofRenderedElement(el => {
					const possible = getPossibleHeadingLevels(headingHost(el));
					if (possible === null) {
						return simpleResult(el, false);
					}
					if (levels === null || possible.every(level => levels.includes(level))) {
						return simpleResult(el, true);
					}
					// The markup tells that it may have a level that is listed, not that it does
					return simpleResult(el, possible.some(level => levels.includes(level)) && 'unknown');
				}),
			);
		}
		/**
		 * `:ml-blank-attr(name)` matches an element whose attribute is there and holds nothing but ASCII white space,
		 * which an attribute selector cannot say. It is markuplint's own: HTML-AAM takes an `img` whose `alt` is empty
		 * once trimmed for one with an empty `alt`.
		 *
		 * @see https://w3c.github.io/html-aam/#el-img-empty-alt
		 */
		case ':ml-blank-attr': {
			const attribute = readAttributeName(pseudo, selector);
			return pseudoClass(el => simpleResult(el, attrMatch(attribute, el, isBlankValue)));
		}
		/**
		 * `:allowed-in-body` matches a `link` that the HTML Standard allows in the body ({@link isAllowedInBody}). It is
		 * markuplint's own, and the content models read it.
		 */
		case ':allowed-in-body': {
			assertNoArgument(pseudo, selector);
			return pseudoClass(ofRenderedElement(el => simpleResult(el, isAllowedInBody(el))));
		}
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
				return pseudoClass(ofRenderedElement(hook(pseudo.nodes.map(node => readArgument(node)).join(','))));
			}
			const reason =
				pseudoName.startsWith('::') || UNDETECTABLE_PSEUDO_CLASSES.has(pseudoName)
					? ' The source code does not tell what it matches.'
					: '';
			throw new InvalidSelectorError(selector, `Unsupported pseudo ${pseudo.toString()} selector.${reason}`);
		}
	}
}

/**
 * `:is()` and `:where()`, which match what any selector of a list does. An empty list matches nothing.
 *
 * @param list - The selectors of the list
 * @param extended - The registry of the extended pseudo-classes
 * @returns What the pseudo-class does to an element, with the specificity of `:is()`
 */
function compileMatchesAny(list: ReadonlyDeep<parser.Selector[]>, extended: ExtendedPseudoClass): CompiledPseudo {
	const ruleset = new Ruleset(list, extended);
	const { specificity } = ruleset;
	const names = ruleset.subjects.map(subject => subject.names);
	return {
		specificity,
		names: {
			// An empty list has none, and the lowest of nothing is `Infinity`
			least: Math.min(NAMING.type, ...names.map(({ least }) => least)) as Naming,
			most: Math.max(NAMING.nothing, ...names.map(({ most }) => most)) as Naming,
		},
		mayGoToSibling: ruleset.mayGoToSibling,
		matchNotTold: (component, scope) => ruleset.matchNotTold(component, scope),
		match: (el, scope, least, isByDirective) => {
			const resList = ruleset.match(el, scope, least, isByDirective);
			const matched = resList.filter((r): r is SelectorMatchedResult => r.matched);
			if (matched.length === 0) {
				return resList.some(r => isUnknown(r))
					? { specificity, matched: false, unknown: true }
					: { specificity, matched: false };
			}
			return {
				specificity,
				matched: true,
				nodes: matched.flatMap(m => m.nodes),
				has: matched.flatMap(m => m.has),
			};
		},
	};
}

/**
 * The result of a pseudo-class that tests the element alone, with the specificity of a pseudo-class.
 *
 * @param el - The element the pseudo-class is matched against
 * @param matched - Whether the element matches, `'unknown'` if the markup does not decide it
 * @returns The result, which holds the element when it matches
 */
function simpleResult(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	matched: boolean | 'unknown',
): SelectorResult {
	if (matched === 'unknown') {
		return { specificity: PSEUDO_CLASS, matched: false, unknown: true };
	}
	return matched
		? { specificity: PSEUDO_CLASS, matched: true, nodes: [el], has: [] }
		: { specificity: PSEUDO_CLASS, matched: false };
}

/**
 * The attribute that the argument of `:ml-blank-attr()` names, as the attribute selector that names it, so that the
 * two name the same attributes (`isNamedBy`).
 *
 * @param pseudo - The pseudo-class node
 * @param selector - The selector the pseudo-class belongs to
 * @returns The attribute selector
 * @throws {InvalidSelectorError} When the argument is not one attribute name
 */
function readAttributeName(pseudo: ReadonlyDeep<parser.Pseudo>, selector: string): ReadonlyDeep<parser.Attribute> {
	const argument = pseudo.nodes.map(node => readArgument(node)).join(',');
	let nodes: readonly parser.Node[] = [];
	try {
		nodes = parser().astSync(`[${argument}]`).first.nodes;
	} catch (error: unknown) {
		if (isFatalError(error)) {
			throw error;
		}
	}
	const [attribute] = nodes;
	// The parser drops what follows the name (`a b`, `alt i`) without a word, so the white space is looked for
	const isOneWord = !/\s/.test(argument.trim());
	if (!isOneWord || nodes.length !== 1 || attribute?.type !== 'attribute' || attribute.operator) {
		throw new InvalidSelectorError(
			pseudo.toString(),
			`Invalid selector: "${selector}" (${pseudo.value} takes one attribute name)`,
		);
	}
	return attribute;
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
 * @throws {InvalidSelectorError} When a list that is not forgiving has an empty item, or the pseudo-class has no
 * parentheses, forgiving or not: `:not` would match every element
 * @see https://drafts.csswg.org/selectors/#forgiving-selector
 * @see https://drafts.csswg.org/selectors/#negation
 * @see https://drafts.csswg.org/selectors/#relational
 */
function readSelectorList(
	pseudo: ReadonlyDeep<parser.Pseudo>,
	selector: string,
	forgiving: boolean,
): ReadonlyDeep<parser.Selector[]> {
	if (pseudo.nodes.length === 0) {
		throw new InvalidSelectorError(
			pseudo.toString(),
			`Invalid selector: "${selector}" (${pseudo.value} needs a selector list in parentheses)`,
		);
	}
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
 * parenthesis, which it reads as an empty string, or comments.
 *
 * @param item - A selector of a list
 * @returns `true` if nothing but white space and comments is written
 */
function isEmptySelector(item: ReadonlyDeep<parser.Selector>): boolean {
	return item.nodes.every(
		node =>
			node.type === 'comment' ||
			((node.type === 'string' || node.type === 'combinator') && (node.value ?? '').trim() === ''),
	);
}

/**
 * The levels that `:heading()` lists, or `null` for `:heading`, which has no argument.
 *
 * The argument is a comma-separated list of CSS integers (`<integer>#`). Each item of the list is a node of the
 * parser, read on its own: what is written between two commas must be an integer, with an optional sign. A math
 * function (`calc(2)`) is not accepted: an argument of a pseudo-class is read as tokens, as that of `:nth-child()` is.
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
		const item = readArgument(node).trim();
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

function isScope(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
	scope: SelectorNode | null,
) {
	return el === scope;
}

/** Whether the scoping root is an element that the markup does not tell. The component itself may be the scoping root */
function isScopeNotTold(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	component: SelectorElement | null,
	scope: SelectorNode | null,
): Likelihood {
	return component && component === scope ? 'maybe' : 'never';
}

const OPPOSITE = { always: 'never', maybe: 'maybe', never: 'always' } as const satisfies Record<Likelihood, Likelihood>;

function anyOf(list: readonly Likelihood[]): Likelihood {
	return (['always', 'maybe'] as const).find(likelihood => list.includes(likelihood)) ?? 'never';
}

function allOf(list: readonly Likelihood[]): Likelihood {
	return (['never', 'maybe'] as const).find(likelihood => list.includes(likelihood)) ?? 'always';
}

/**
 * Whether an element is the root of its document. In an HTML document that is always `html`, which a file that is a part
 * of a page (the layout of an application) may have as well. An element at the top of such a file is not the root of
 * the page that it gets into.
 *
 * Another element of HTML is not taken for one, wherever it is: a host may leave out the `html` that the HTML parser
 * adds (`<!doctype html><title>x</title><p>x</p>`), and then has the elements of the page at the top of the document.
 *
 * > The :root pseudo-class represents an element that is the root of the document.
 *
 * @param el - The element
 * @returns `true` if it is
 * @see https://drafts.csswg.org/selectors/#the-root-pseudo
 */
function isRoot(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SelectorElement,
): boolean {
	return el.namespaceURI === HTML_NAMESPACE
		? el.localName === 'html'
		: el.parentNode?.nodeType === DOCUMENT_NODE && !el.parentNode.isFragment;
}

const DOCUMENT_NODE = 9;

/**
 * Whether a selector has a pseudo-class anywhere in it.
 *
 * @param selector - The selector
 * @param name - The name of the pseudo-class, in lower case
 */
function hasPseudo(selector: ReadonlyDeep<parser.Selector>, name: string): boolean {
	return selector.nodes.some(
		node =>
			node.type === 'pseudo' &&
			(asciiLowerCase(node.value) === name || node.nodes.some(nested => hasPseudo(nested, name))),
	);
}

/**
 * The highest specificity of those of a list, and zero for an empty one.
 */
function getHighest(list: readonly { readonly specificity: Specificity }[]): Specificity {
	let highest: Specificity = [0, 0, 0];
	for (const { specificity } of list) {
		if (compareSpecificity(highest, specificity) === -1) {
			highest = specificity;
		}
	}
	return highest;
}
