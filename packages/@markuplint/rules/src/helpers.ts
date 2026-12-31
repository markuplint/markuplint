import type { FixToken, IRuleFixer, PlainData, RuleInfo, Scope, TextEdit } from '@markuplint/ml-config';
import type { Attr, Block, ChildNode, Document, Element, RuleConfigValue } from '@markuplint/ml-core';
import type { ARIAVersion, Attribute } from '@markuplint/ml-spec';
import type { WritableDeep } from 'type-fest';

import {
	areRenderedTogether,
	endsInAnotherFlatBranch,
	getComputedRole,
	getDOMValue,
	getNodesInPlace,
	getRenderedChildNodes,
	hasUnknownContent,
	isConditionalBlock,
	mayBeAbsentWith,
	mayBeRenderedTogether,
	readValuesOfExpression,
} from '@markuplint/ml-core';
import {
	hasClosedText,
	hasUnrenderedChildren,
	isHiddenFromName,
	isInvisibleByStyle,
	isRoleUnknown as isRoleUnknownBySpecs,
	labelledbyMayReferToUnknownId,
	matchesSpecSelector,
	takesPlaceholder,
} from '@markuplint/ml-spec';
import { asciiLowerCase, regexParser, splitOnAsciiWhitespace, trimAsciiWhitespace } from '@markuplint/shared';

import {
	areRenderedByOneComponent,
	getUnmovedChildren,
	getUnmovedChildrenOfEveryBranch,
	tellsRenderedChildren,
} from './rendered-children.js';
import { HTML_NAMESPACE } from './text-content-elements.js';

export { areRenderedTogether, getDOMValue };
export { mayMatchContextRole } from '@markuplint/ml-spec';

/**
 * What a rule reports on, with the setting that it has there.
 */
type ConfiguredNode<T extends RuleConfigValue, O extends PlainData> = Scope<T, O> & {
	readonly selectedRule: RuleInfo<T, O> | null;
};

/**
 * Whether a selector of the configuration (`nodeRules`, `childNodeRules`) turns the rule off for the node. A rule that is
 * off in `rules` alone is not: it says nothing about the node, which another setting may turn on.
 *
 * @param node - The node
 * @returns `true` if the rule is turned off for the node by name
 */
export function isTurnedOff(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: { readonly selectedRule: { readonly disabled: boolean } | null },
): boolean {
	return !!node.selectedRule?.disabled;
}

/**
 * The scope of a violation that a rule finds in a node while it examines another one: a `tr` while it examines the
 * `table`. The user may have a setting for either (`nodeRules` with `tr`, with `table`), so both are asked:
 *
 * - Neither of the two is turned off by a selector, and the rule is on for one of them.
 * - The severity and the reason are those that a selector gives to what is reported, then those that one gives to what is
 *   examined, then those of `rules`.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param reported - The node that is reported
 * @param examined - The node that the rule examines
 * @returns The members of the report that say where it is and which setting it has, or `null` if it is not to be reported
 */
export function getReportScope<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	reported: ConfiguredNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	examined: ConfiguredNode<T, O>,
) {
	if (isTurnedOff(reported) || isTurnedOff(examined) || (reported.rule.disabled && examined.rule.disabled)) {
		return null;
	}
	return reported.selectedRule || !examined.selectedRule ? { scope: reported } : scopeAt(reported, examined);
}

/**
 * The scope of a violation in a node that has the setting of another one.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param reported - The node that is reported
 * @param configured - The node whose setting the violation has
 * @returns The members of the report
 */
export function scopeAt<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	reported: Omit<Scope<T, O>, 'rule'>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	configured: Scope<T, O>,
) {
	return { scope: configured, line: reported.startLine, col: reported.startCol, raw: reported.raw };
}

/**
 * The elements that come after another one of the list that is rendered with them, as far as the markup tells
 * ({@link areRenderedTogether}). Two that one component renders by itself are wrong in the file of the component, which
 * is judged on its own, so they are not compared with each other.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param elements - Elements of which a document may have one, in tree order
 * @param withinComponent - Whether two that one component renders are compared too
 * @returns The elements but the first one of each render
 */
export function getRepeatedElements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: readonly Element<T, O>[],
	withinComponent = false,
): Element<T, O>[] {
	return elements.filter((el, index) =>
		elements
			.slice(0, index)
			.some(
				previous =>
					areRenderedTogether(previous, el) && (withinComponent || !areRenderedByOneComponent(previous, el)),
			),
	);
}

/**
 * The element that a reference to the element resolves to. When the `template` that declares the element's shadow root
 * has a `shadowrootreferencetarget`, the reference is forwarded to the element of the shadow root that the value names,
 * and on to that element's own reference target if it has one (a proposal of the HTML Standard, whatwg/html#10995).
 * What the reference means is then the kind of that element, not the host's (the `label` of `<label for>` labels the
 * `input` in the shadow root).
 *
 * An empty `shadowrootreferencetarget` finds no element (the proposal's reference target is then null), so the element
 * is its own target there.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The referenced element
 * @returns `el` when its shadow root has no reference target; the element it is forwarded to; or `null` when the markup
 *   does not tell which element that is: it is forwarded and where to is not told (a dynamic value, an ID that no element
 *   of the shadow root has, a `template` that may attach the shadow root), or it is what renders an element that is not
 *   known (`MLElement#rendersUnknownElement`: a component, `<svelte:element this={tag}>`)
 * @see https://github.com/whatwg/html/pull/10995
 */
export function resolveForwardedReference<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): Element<T, O> | null {
	let current = el;
	// A chain ends at the first element without a reference target; a bound keeps a cycle of IDs from looping
	for (let depth = 0; depth < 32; depth++) {
		if (current.rendersUnknownElement) {
			return null;
		}
		const shadowRoot = current.declarativeShadowRoot;
		if (!shadowRoot) {
			// A `template` that asks for a reference target but whose shadow root is not known to attach (its
			// `shadowrootmode` is known only when it is rendered) may forward the reference
			const undecided = [...current.childNodes].some(
				child =>
					child.is(child.ELEMENT_NODE) &&
					child.hasAttribute('shadowrootreferencetarget') &&
					child.declarativeShadowRootAttachment === 'unknown',
			);
			return undecided ? null : current;
		}
		if (!shadowRoot.mayHaveReferenceTarget) {
			return current;
		}
		const id = shadowRoot.referenceTarget;
		const next = id === null ? null : shadowRoot.getElementById(id);
		if (!next) {
			return null;
		}
		current = next;
	}
	return null;
}

/**
 * Whether the start tag closes the element: `<Footer />`, and `<path />` in an `svg`.
 *
 * The HTML parser takes the `/` for the end of an element of SVG and MathML, and ignores it on an element of HTML,
 * so that `<div />` stays open. A language whose tags are those of XML (JSX, Vue, Svelte, Astro and MDX) ends any
 * element with it.
 *
 * What is in a tag of a template language is in what the pretender says that the tag renders (`MLElement#isForeignElement`): the
 * page has `<svg><path /></svg>` for `<my:icon><path /></my:icon>`. A component that runs in the browser would leave the `path`
 * open, but the source does not tell which of the two it is, so nothing is reported.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
 */
export function isSelfClosed<T extends RuleConfigValue, O extends PlainData>(
	el: Element<T, O>,
	document: Document<T, O>,
): boolean {
	return (document.endTag === 'xml' || el.isForeignElement) && el.tagCloseChar.startsWith('/');
}

/**
 * The text of a raw-text element (`script`, `style`) as it is rendered, or `null` when the markup does not tell it.
 * The parser drops the content of a raw-text element: it is the source between the tags, or the text that the
 * language renders when it writes it otherwise (`MLElement#renderedRawText`: JSX renders its children, and gives
 * `null` for code whose value is not known). It is not known either for a component whose pretender declares what it
 * renders besides the children it is given (`PretenderContextPretender#slotContent`): the file of the component has the
 * text. An element without a close tag has no content in the source.
 *
 * A component that a pretender makes a raw-text element is not one to the parser: its children are the nodes of
 * the language, not the source between the tags. Its text is theirs when every child is a text, or code that tells its
 * text (`MLBlock#textContent`: `{'{}'}` of Astro); an element, or code that does not tell it, leaves the text unknown.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - A raw-text element
 * @param sourceCode - The source of the document
 * @returns The text, or `null` when it is not known
 */
export function getRawTextContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	sourceCode: string,
): string | null {
	if (el.pretenderContext?.type === 'pretender' && el.pretenderContext.slotContent) {
		return null;
	}
	const renderedRawText = el.renderedRawText;
	if (renderedRawText !== undefined) {
		return renderedRawText;
	}
	if (el.pretenderContext?.type === 'pretender') {
		// As they are written: `childNodes` does not list an expression that is a fragment
		const isTold = [...el.getPureChildNodes()].every(
			node =>
				node.is(node.TEXT_NODE) || (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.textContent !== null),
		);
		return isTold ? el.textContent : null;
	}
	return el.closeTag ? sourceCode.slice(el.endOffset, el.closeTag.startOffset) : null;
}

/**
 * Whether the element stands for an element that a pretender of the configuration gives, and the pretender does not
 * say that the component passes on the attributes written at the usage site (`PretenderContextPretender#inheritAttrs`).
 * Such an element has only what the pretender gives (`attrs`), and a configuration that leaves `inheritAttrs` out does
 * not say that the component passes nothing on: a rule would read an attribute that the component may pass on as
 * absent, so a rule that reads the attributes does not judge it. Whether the element is named by the pretender
 * (`element`) or by an attribute written at the usage site (`elementFromAttr`, an `as` attribute) does not change
 * what is known of its attributes.
 *
 * A component that its `as` attribute names with no pretender given for it is not one: its props are the attributes
 * of the element, and what of them is not known is told by `MLAttr#mayBeConsumed` and
 * `MLElement#attributeMayBeSetByCode`. The content of a pretended component is the children given at the usage site,
 * or what the pretender declares around them (`PretenderContextPretender#slotContent`, `getUnmovedChildren`).
 *
 * An element that the component renders the children in is one when the pretender only names it
 * (`slots: [{ element: 'label' }]`, `PretenderContextPretended#knownChildren`), for the same reason.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @returns `true` if the element is a pretended component that is not said to pass on the attributes of the usage
 */
export function isPretenderAttrsUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	const context = el.pretenderContext;
	return context?.type === 'pretender'
		? context.inheritAttrs !== true
		: context?.declared === true && !context.knownChildren;
}

/**
 * Whether the markup does not tell what the element has for an attribute that is written: its value is known only
 * when it is rendered (`MLAttr#isDynamicValue`), the component that a bare `as` attribute makes stand for the element
 * may take it for itself (`MLAttr#mayBeConsumed`), or a spread attribute after it may override it
 * (`MLElement#attributeMayBeSetByCode`). A rule that judges the value or the presence of the attribute does not judge
 * such an attribute, and does not report what would be wrong only if it were not there or had another value.
 *
 * An attribute that is not written is asked of its element: `attributeMayBeSetByCode` says whether code may set it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param attr - An attribute that is written on the element
 * @returns `true` if what the element has for the attribute is not known
 */
export function isAttrUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
): boolean {
	return attr.isDynamicValue || attr.mayBeConsumed || attr.ownerElement.attributeMayBeSetByCode(attr.name);
}

/**
 * Whether an element in the subtree of a node (not the node itself), one that a component renders by itself included,
 * may match the selector: one matches, or the markup does not decide it (`MLElement#mayMatch`). A rule that reports an
 * element for which nothing matches asks this, so that what the markup does not tell (an attribute that code may set, a
 * value known only when it is rendered) is not reported.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param root - The node whose descendants are tested
 * @param selector - A selector
 * @param filter - Which descendants are asked
 * @returns `true` if a descendant matches or may match
 */
export function someDescendantMayMatch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	root: { elementsInTreeOrder(): readonly Element<T, O>[] },
	selector: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	filter?: (el: Element<T, O>) => boolean,
): boolean {
	for (const el of root.elementsInTreeOrder()) {
		if ((!filter || filter(el)) && el.mayMatch(selector)) {
			return true;
		}
	}
	return false;
}

/**
 * `Element#closest` that reads a selector that the markup does not decide as matched, as `MLElement#mayMatch` does.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element to start from
 * @param selector - A selector
 * @returns `true` if the element or an ancestor of its tree matches or may match
 */
export function closestMayMatch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	selector: string,
): boolean {
	let current: Element<T, O> | null = el;
	while (current?.is(current.ELEMENT_NODE)) {
		if (current.mayMatch(selector)) {
			return true;
		}
		current = current.treeParentElement;
	}
	return false;
}

/** The elements in a table that are no place for a node that is not of the table: the HTML parser puts it before the table */
const PARTS_OF_TABLE = new Set(['colgroup', 'thead', 'tbody', 'tfoot', 'tr']);

/** A block that is written directly in a table, or in a part of it that has no content of its own */
interface CodeInTable {
	readonly code: ChildNode<any, any>;
	readonly table: Element<any, any>;
}

/** What {@link getMovableCodeBetween} reads of a document: its blocks in tables, and the place of each node in the tree */
const codesInTables = new WeakMap<
	Document<any, any>,
	{ readonly codes: readonly CodeInTable[]; readonly order: ReadonlyMap<string, number> }
>();

function getCodesInTables(document: Document<any, any>) {
	const cached = codesInTables.get(document);
	if (cached) {
		return cached;
	}
	const codes = document.nodeList.flatMap(node => {
		if (!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			return [];
		}
		let parent = node.parentElement;
		while (parent && isHTMLElementOf(parent, name => PARTS_OF_TABLE.has(name))) {
			parent = parent.parentElement;
		}
		return parent && isHTMLElementOf(parent, name => name === 'table') ? [{ code: node, table: parent }] : [];
	});
	const order = new Map(document.nodesInTreeOrder.map((node, i) => [node.uuid, i]));
	const result = { codes, order };
	codesInTables.set(document, result);
	return result;
}

function isHTMLElementOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ writtenTag: { localName, namespaceURI } }: Element<any, any>,
	is: (name: string) => boolean,
) {
	return namespaceURI === HTML_NAMESPACE && is(localName);
}

/**
 * The code directly in a table whose output may come between two nodes, one of which the HTML parser moves out of that
 * table. What it renders is put before the table as they are, unless it is of a table, though the block stays in the table
 * (`MLNode#movedBeforeUuid`). When neither is moved, the table is taken for one that has only its own content.
 *
 * @param before - A node
 * @param after - A node that is after it in the tree
 * @returns The blocks
 */
export function getMovableCodeBetween<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	before: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	after: Element<T, O>,
): readonly ChildNode<T, O>[] {
	const { nodeList, nodesInTreeOrder } = before.ownerMLDocument;
	if (nodeList === nodesInTreeOrder) {
		return [];
	}
	const { codes, order } = getCodesInTables(before.ownerMLDocument);
	return codes
		.filter(({ code, table }) => {
			const orderOfTable = order.get(table.uuid)!;
			const isBeforeTable = (node: Element<T, O>) => (order.get(node.uuid) ?? Infinity) < orderOfTable;
			const isMovedOut = (node: Element<T, O>) => isBeforeTable(node) && isMovedBefore(node, table);
			// What the block renders is after what is moved out of the table before it, and before the table
			const isBeforeOutput = (node: Element<T, O>) =>
				isBeforeTable(node) && !(isMovedOut(node) && node.startOffset > code.startOffset);
			return (isMovedOut(before) || isMovedOut(after)) && isBeforeOutput(before) && !isBeforeOutput(after);
		})
		.map(({ code }) => code);
}

/**
 * Whether the HTML parser moves the node, or an element that it is in, before the table that it is written in. The offsets do
 * not tell: JSX renders an element of a function before a table that it is written after, too.
 */
function isMovedBefore<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	table: Element<T, O>,
): boolean {
	for (let moved: Element<T, O> | null = node; moved; moved = moved.parentElement) {
		if (moved.movedBeforeUuid === table.uuid) {
			return true;
		}
	}
	return false;
}

/**
 * The elements that match the selector in the tree `el` is in (`MLNode#getRootNode`), those that components render by
 * themselves included.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the tree
 * @param selectors - A selector
 * @returns The elements in tree order, none when `el` is in no tree
 */
export function querySelectorAllInTree<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	selectors: string,
): readonly Element<T, O>[] {
	const root = el.getRootNode();
	if (root.is(root.DOCUMENT_NODE) || root.is(root.DOCUMENT_FRAGMENT_NODE)) {
		return root.elementsInTreeOrder().filter(candidate => candidate.matches(selectors));
	}
	return [];
}

/**
 * A `null`/`undefined` condition means the attribute applies unconditionally. The condition is one of the
 * specification, so it is asked of the element that is rendered (`MLElement#renderedMatchState`).
 */
export function attrMatches<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<T, O>,
	condition: Attribute['condition'],
) {
	return attrMatchState(node, condition) === 'matched';
}

/**
 * Whether an attribute is in force on the element, as {@link attrMatches} asks, and whether the markup does not
 * decide it: a condition on a value that is known only when it is rendered, or on an attribute that a spread attribute
 * may set (`MLElement#renderedMatchState`), or on what an element at the top of a file that is a part of a page is in
 * (`ol > li` for the `li` of `const Item = () => <li value={2} />`). Such a condition must not be used to report a
 * violation, nor to take the attribute for one that does not apply.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - The element
 * @param condition - The condition of the attribute spec
 * @returns `'matched'` when there is no condition or it holds, `'unmatched'` when it does not, `'unknown'` otherwise
 */
export function attrMatchState<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<T, O>,
	condition: Attribute['condition'],
): 'matched' | 'unmatched' | 'unknown' {
	if (condition == null) {
		return 'matched';
	}
	// Multiple condition selectors are OR-ed: joined with ',' as a selector list, any match enables the attribute.
	return node.renderedMatchState(typeof condition === 'string' ? condition : condition.join(','), {
		isTopUnknown: true,
	});
}

/**
 * Memoizes `fn` by the identity of its argument. Use it for an object that is one object for every
 * caller, such as the array `getAttrSpecs` hands out for an element name. The options of the
 * elements a `nodeRule` selects are not: each element gets a copy, so use {@link memoizeByContent} for them.
 *
 * @param fn - The function to memoize
 * @returns The function that computes `fn` once per object
 */
export function memoizeByObject<K extends object, V>(fn: (key: K) => V): (key: K) => V {
	const cache = new WeakMap<K, V>();
	return key => {
		if (cache.has(key)) {
			return cache.get(key) as V;
		}
		const value = fn(key);
		cache.set(key, value);
		return value;
	};
}

/**
 * Memoizes `fn` by the content of its argument, which must be JSON data (a rule option is). The
 * options of the elements a `nodeRule` selects arrive as a copy for each element, so keying by
 * identity alone would rebuild the table for every element; identity stays as the first, cheap
 * lookup, and the content is serialised only for an object not seen before. The cache lives as long
 * as the memoized function, which a rule creates once per `verify` call, so it is bounded by the
 * options of one document. Two contents that differ only in key order are two entries, which is
 * harmless for a table read by name. JSON keeps `['a', 'b']` and `['a\0b']` apart, which a joined
 * string would not.
 *
 * @param fn - The function to memoize
 * @returns The function that computes `fn` once per content
 */
export function memoizeByContent<K extends object, V>(fn: (key: K) => V): (key: K) => V {
	const byContent = new Map<string, V>();
	return memoizeByObject((key: K) => {
		const content = JSON.stringify(key);
		if (byContent.has(content)) {
			return byContent.get(content) as V;
		}
		const value = fn(key);
		byContent.set(content, value);
		return value;
	});
}

/**
 * The prefix of a spec whose name is a family of names: a key ending with `-*` (`msg-*` of DOM Localization, the
 * `data-*` of MathML), as the HTML Standard writes `data-*`. The key itself is no attribute.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#embedding-custom-non-visible-data-with-the-data-*-attributes
 * @param spec - The spec of an attribute
 * @returns The prefix (`msg-`), or `null` when the name is a name
 */
export function namePatternOf(spec: Pick<Attribute, 'name'>): string | null {
	return spec.name.endsWith('-*') ? spec.name.slice(0, -1) : null;
}

/**
 * Whether the attribute is a member of the family of a prefix ({@link namePatternOf}): the name that a namespace of
 * names is told by ({@link namespaceKeyOf}) starts with the prefix, and the rest is one character or more, with no
 * ASCII upper alpha (as the name of a `data-*` attribute) and no `*`.
 *
 * @param attr - The attribute, with the element type of its owner
 * @param prefix - The prefix
 * @returns `true` if the attribute is a member
 */
export function matchesNamePattern(attr: Parameters<typeof namespaceKeyOf>[0], prefix: string): boolean {
	const key = namespaceKeyOf(attr);
	return key.startsWith(prefix) && /^[^A-Z*]+$/.test(key.slice(prefix.length));
}

const specIndexOf = memoizeByObject((attrSpecs: readonly Attribute[]) => {
	const exact = new Map<string, Attribute>();
	const named: Attribute[] = [];
	const patterns: { prefix: string; spec: Attribute }[] = [];
	for (const spec of attrSpecs) {
		const prefix = namePatternOf(spec);
		if (prefix !== null) {
			patterns.push({ prefix, spec });
			continue;
		}
		named.push(spec);
		if (!exact.has(spec.name)) {
			exact.set(spec.name, spec);
		}
	}
	// The longest prefix is the most specific family
	patterns.sort((a, b) => b.prefix.length - a.prefix.length);
	return { exact, named, patterns };
});

/**
 * Finds the spec of an attribute: the spec named as the attribute is written, otherwise the
 * first one that the attribute says it is (`MLAttr#isNamedBy`), and otherwise the family of names
 * (`msg-*`, {@link namePatternOf}) with the longest prefix that the attribute is a member of: a name
 * is more specific than a family. The case of a name is decided by the attribute, so the rules that
 * look an attribute up share one answer.
 *
 * `getAttrSpecs` hands out the same array for every element of a name, so the exact names are
 * indexed once per array and the scan runs only for a name that is not written as the spec spells it.
 *
 * @param attrSpecs - The specs of the attributes of the element
 * @param attr - The attribute
 * @returns The spec, or `undefined` if the attribute has none
 */
export function findAttrSpec<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attrSpecs: readonly Attribute[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
): Attribute | undefined {
	const { exact, named, patterns } = specIndexOf(attrSpecs);
	return (
		exact.get(attr.name) ??
		named.find(spec => attr.isNamedBy(spec.name)) ??
		patterns.find(({ prefix }) => matchesNamePattern(attr, prefix))?.spec
	);
}

/**
 * The name that a namespace of names (`data-*`, `aria-*`, the predefined groups of `attr-order`)
 * is told by: the name that the DOM gives the attribute (`nameKey`). For the prop of a component it
 * is the name as written in ASCII lower case instead, because
 * `nameKey` camelizes it in Vue (`data-x` is `dataX`) and a prefix cannot be told then.
 *
 * @param attr - The attribute, with the element type of its owner
 * @returns The name to test against a namespace
 */
export function namespaceKeyOf(
	attr: Pick<Attr<RuleConfigValue, PlainData>, 'name' | 'nameKey'> & {
		readonly ownerElement: { readonly elementType: string };
	},
): string {
	return attr.ownerElement.elementType === 'authored' ? asciiLowerCase(attr.name) : attr.nameKey;
}

/**
 * The `aria-*` attributes that the element has. An attribute that the framework does not output
 * (`aria-label={null}`, `MLAttr#isAbsent`) is not one of them: the DOM does not have it, so what a rule
 * says of an attribute of the element (it is unsupported, deprecated, redundant, or its value is
 * invalid) is not said of it. Nor is it said of a prop that the component may take for itself
 * (`MLAttr#mayBeConsumed`).
 *
 * @param el - The element
 * @returns The `aria-*` attributes that are output
 */
export function getAriaAttrs<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): Attr<T, O>[] {
	return el.attributes.filter(attr => !attr.isAbsent && !attr.mayBeConsumed && isAriaAttr(attr));
}

/**
 * Whether the attribute is an `aria-*` one, told by {@link namespaceKeyOf}.
 *
 * @param attr - The attribute
 * @returns `true` if the attribute is an `aria-*` one
 */
export function isAriaAttr<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
): boolean {
	return namespaceKeyOf(attr).startsWith('aria-');
}

/**
 * Whether the element has a token that the markup tells in an attribute whose value is not known: `foo` of
 * `role="foo {a}"` (`MLAttr#knownTexts`). `MLAttr#tokenList` has only such tokens then.
 *
 * @param attr - An attribute that is a list of tokens
 * @returns `false` if the element may not have the attribute as it is written, too (a prop, a spread after it)
 */
export function hasKnownToken<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
): boolean {
	return (
		!!attr.knownTexts &&
		!attr.mayBeConsumed &&
		!attr.ownerElement.attributeMayBeSetByCode(attr.name) &&
		!!attr.tokenList?.allTokens().length
	);
}

/**
 * Whether the role of the element is not known until it is rendered (`isRoleUnknown` of `@markuplint/ml-spec`): a rule
 * that judges what the role supports, deprecates or allows does not judge such an element.
 *
 * @param el - The element
 * @returns `true` if the role of the element is not known
 */
export function isRoleUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return isRoleUnknownBySpecs(el.ownerMLDocument.specs, el);
}

/**
 * The shape of an option that lists attributes (`allowAttrs`, `disallowAttrs`): bare names, which
 * carry no value of their own, `{ name, value }` pairs, or a record of name to value.
 */
type NameValueOption<V> = (string | { readonly name: string; readonly value: V })[] | Record<string, V>;

/**
 * Creates a lookup of an attribute in a `NameValueOption`.
 *
 * A name of an option is compared as the DOM compares attribute names (`MLAttr#isNamedBy`): ASCII
 * case-insensitive in the HTML syntax and for an HTML element that code sets through the DOM API
 * (JSX, MDX, Vue), exact for an SVG or MathML element there, and the props of a component are not
 * folded. A name that a directive is written with names it as well (`MLAttr#isWrittenAs`). The README of
 * `no-unknown-attr` states both for users.
 *
 * Among the entries, one that is the name that a directive is written with wins over the one that it resolves to
 * (`:title` over `title` for the `:title` of Vue). Then one of the same spelling as the attribute wins over the
 * others, and the last of the same spelling, or of those that the attribute accepts, wins.
 * The table of an option is built once per content (`memoizeByContent`).
 *
 * @param stringValue - The value of a bare name
 * @returns The lookup, which gives the value for the attribute, or `undefined` if no entry names it
 */
export function createNameOptionLookup<V>(stringValue: V): <T extends RuleConfigValue, O extends PlainData>(
	option: NameValueOption<V> | undefined,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
) => V | undefined {
	const tableOf = memoizeByContent((option: NameValueOption<V>) => {
		const entries: [string, V][] = Array.isArray(option)
			? option.map(entry => (typeof entry === 'string' ? [entry, stringValue] : [entry.name, entry.value]))
			: Object.entries(option);
		// `new Map` keeps the later of two entries of one spelling. Across spellings, the exact
		// spelling is looked up first and the scan below keeps the last that the attribute accepts.
		return { entries, exact: new Map(entries) };
	});
	return (option, attr) => {
		if (!option) {
			return;
		}
		const { entries, exact } = tableOf(option);
		const written = attr.nameNode?.raw;
		if (written !== undefined && exact.has(written) && attr.isWrittenAs(written)) {
			return exact.get(written);
		}
		const writtenEntry = entries.findLast(([name]) => attr.isWrittenAs(name));
		if (writtenEntry) {
			return writtenEntry[1];
		}
		if (exact.has(attr.name)) {
			return exact.get(attr.name);
		}
		return entries.findLast(([name]) => attr.isNamedBy(name))?.[1];
	};
}

/**
 * Creates a test of whether an attribute has one of the prefixes of an option
 * (`ignoreAttrNamePrefix`), which `MLAttr#isPrefixedBy` decides.
 *
 * @returns The test, which takes the prefixes of the option and the attribute
 */
export function createPrefixMatcher(): <T extends RuleConfigValue, O extends PlainData>(
	prefixes: string | readonly string[] | undefined,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
) => boolean {
	return (prefixes, attr) => {
		if (prefixes == null) {
			return false;
		}
		return (typeof prefixes === 'string' ? [prefixes] : prefixes).some(prefix => attr.isPrefixedBy(prefix));
	};
}

/**
 * `pattern` is a regex literal of the form `/pattern/flags` (read by `regexParser` of
 * `@markuplint/shared`) if it has that shape, otherwise an exact string. The regular expression is
 * read for each call, so a `g` / `y` flag keeps no `lastIndex` from one call to the next.
 */
export function match(needle: string, pattern: string) {
	const re = regexParser(pattern);
	return re ? re.test(needle) : needle === pattern;
}

/**
 * PotentialCustomElementName
 *
 * @see https://spec.whatwg.org/multipage/custom-elements.html#prod-potentialcustomelementname
 *
 * > PotentialCustomElementName ::=
 * >   [a-z] (PCENChar)* '-' (PCENChar)*
 * > PCENChar ::=
 * >   "-" | "." | [0-9] | "_" | [a-z] | #xB7 | [#xC0-#xD6] | [#xD8-#xF6] | [#xF8-#x37D] |
 * >   [#x37F-#x1FFF] | [#x200C-#x200D] | [#x203F-#x2040] | [#x2070-#x218F] | [#x2C00-#x2FEF] | [#x3001-#xD7FF] | [#xF900-#xFDCF] | [#xFDF0-#xFFFD] | [#x10000-#xEFFFF]
 * > This uses the EBNF notation from the XML specification. [XML]
 *
 * ASCII-case-insensitively.
 * Originally, it is not possible to define a name including ASCII upper alphas in the custom element, but it is not treated as illegal by the HTML parser.
 */
export const rePCENChar = [
	'\\-',
	'\\.',
	'[0-9]',
	'_',
	'[a-z]',
	'\u00B7',
	'[\u00C0-\u00D6]',
	'[\u00D8-\u00F6]',
	'[\u00F8-\u037D]',
	'[\u037F-\u1FFF]',
	'[\u200C-\u200D]',
	'[\u203F-\u2040]',
	'[\u2070-\u218F]',
	'[\u2C00-\u2FEF]',
	'[\u3001-\uD7FF]',
	'[\uF900-\uFDCF]',
	'[\uFDF0-\uFFFD]',
	'[\uD800-\uDBFF][\uDC00-\uDFFF]',
].join('|');

/**
 * Normalizes an attribute value so that two spellings of the same value compare equal (`no-default-value` compares
 * the value with the attribute's default).
 *
 * The letter case is folded unless the type compares its values in their letter case: `caseSensitive` of the
 * attribute is about its name, while the keyword types default to ASCII case-insensitive (`checkEnum`,
 * `TokenCollection`) and a keyword type whose values are matched exactly says `caseInsensitive: false`
 * (`xml:space`). An array of types keeps the folding.
 *
 * @param value - The value, as written or as the default
 * @param spec - The attribute's definition
 * @returns The value to compare
 */
export function toNormalizedValue(value: string, spec: Attribute) {
	let normalized = value;

	if (!spec.caseSensitive && !matchesExactly(spec.type)) {
		normalized = asciiLowerCase(normalized);
	}

	// When spec.type is an array (AttributeType[] or ConditionalAttributeType[]),
	// type-specific normalization is skipped — only caseSensitive applies above.
	if (typeof spec.type === 'string') {
		if (spec.type[0] === '<') {
			normalized = trimAsciiWhitespace(asciiLowerCase(normalized)).replaceAll(/[\t\n\f\r ]+/g, ' ');
		}
	} else {
		if ('separator' in spec.type) {
			if (spec.type.caseInsensitive && !matchesExactly(spec.type)) {
				normalized = asciiLowerCase(normalized);
			}
			if (!spec.type.disallowToSurroundBySpaces) {
				normalized = trimAsciiWhitespace(normalized);
			}
			if (spec.type.separator === 'space') {
				normalized = normalized.replaceAll(/[\t\n\f\r ]+/g, ' ');
			}
			if (spec.type.separator === 'comma') {
				normalized = normalized.replaceAll(/[\t\n\f\r ]*,[\t\n\f\r ]*/g, ',');
			}
		}
	}

	return normalized;
}

/**
 * Whether the keywords of a type are matched in their letter case: an enum with `caseInsensitive: false`, or a list
 * whose tokens are such an enum (a list's own `caseInsensitive` decides only its duplicates and conflicts).
 *
 * @param type - The type of an attribute
 * @returns `true` when a value in another letter case is another value
 */
function matchesExactly(type: Attribute['type']): boolean {
	if (typeof type !== 'object' || Array.isArray(type)) {
		return false;
	}
	if ('enum' in type) {
		return type.caseInsensitive === false;
	}
	if ('token' in type && typeof type.token === 'object' && 'enum' in type.token) {
		return type.token.caseInsensitive === false;
	}
	return false;
}

/**
 * Whether the code of a block in braces gives nothing but white space: a comment, and `{' '}`, which JSX needs at the end
 * of a line.
 *
 * @param raw - The source of the block
 * @returns `true` if it renders no node but a text of white space
 */
export function isBlankCode(raw: string): boolean {
	const code = raw.replace(/^\{/, '').replace(/\}$/, '').trim();
	return /^(["'`])\s*\1$/.test(code) || code.replaceAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim() === '';
}

/**
 * Whether a child of an element may stand for children that are not known: a block of a preprocessor
 * that is not read (`MLBlock#isUnread`: an output such as `{value}` or an `include`), a `slot`, a `<template v-slot>`
 * for a slot other than the default one, or a component whose output is not known
 * (`MLElement#isUnresolvedComponent`). An expression that gives white space alone is none ({@link isBlankCode}). A
 * fragment (`<>`), the body of a loop (`{#each}`, `<template v-for>`) and a `{#key}` of Svelte stand for the children
 * that are written in them. The branches of a conditional block, those in a `case` of Pug included, are not looked into:
 * the caller reads them (`getPureNodesOfBranches`).
 *
 * It is for a rule that asks which children an element has (the required children, the elements that
 * satisfy a query). It looks at the child alone: a descendant of the child is not a child of the
 * element, so what it renders cannot become the child that the rule asks for, and the attributes of
 * a child do not decide whether the child exists. `MLElement#hasMutableChildren` looks at every
 * descendant, which is the question for a rule that asks what the descendants are or have.
 * `require-datetime` asks about the text, which any descendant may change, and looks at every
 * descendant for an unresolved component itself.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node of the element
 * @param components - Whether a component whose output is not known counts. It does not when the
 * rule evaluates the components by the name that they are written with
 * @returns True if the node may stand for children that are not known
 */
export function mayRenderUnknownChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
	components = true,
): boolean {
	return mayRenderUnknown(node, components, mayRenderUnknownChildren);
}

/** @param ask - What is asked of the nodes that are read in the place of the node */
function mayRenderUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
	components: boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ask: (node: ChildNode<T, O>, components: boolean) => boolean,
): boolean {
	const askChildren = () => getNodesInPlace(node).some(child => ask(child, components));
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return node.isUnread ? !isBlankCode(node.raw) : !isConditionalBlock(node) && askChildren();
	}
	if (!node.is(node.ELEMENT_NODE)) {
		return false;
	}
	if (
		node.localName === 'slot' ||
		isSlotTemplateOfOtherSlot(node) ||
		(components && !node.isFragment && node.isUnresolvedComponent())
	) {
		return true;
	}
	return (node.isFragment || (node.isRenderedAway && node.blockBehavior?.type === 'each')) && askChildren();
}

/**
 * Whether a child of an element may render an element that the markup does not tell: what
 * {@link mayRenderUnknownChildren} says, but not of code that is known to render no other element than those that it
 * holds (`MLBlock#rendersUnknownElement`: `{a && <b />}`), or a text or nothing (`MLBlock#renderedText`: a comment of a
 * template engine).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node of the element
 * @param components - Whether a component whose output is not known counts
 * @returns `true` if an element may be there
 */
export function mayRenderUnknownElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
	components = true,
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersUnknownElement !== undefined) {
		// It is `false` when the code adds nothing to what is written in it, which may be a `slot`
		return (
			node.rendersUnknownElement ||
			getNodesInPlace(node).some(child => mayRenderUnknownElement(child, components))
		);
	}
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.renderedText) {
		return node.renderedText.includes(null);
	}
	return mayRenderUnknown(node, components, mayRenderUnknownElement);
}

/**
 * Whether an element may hold, at any depth, an element that the markup does not tell: what a component, an expression
 * or a `slot` renders, or what a pretender does not tell of an element.
 *
 * What it holds is what is rendered in it ({@link getUnmovedChildrenOfEveryBranch}). The content of a `template` is a
 * tree of its own, which it does not hold.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns `true` if the markup does not tell that an element is not in it
 */
export function mayHoldUnknownElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return (
		!tellsRenderedChildren(el) ||
		getUnmovedChildrenOfEveryBranch(el).some(
			child =>
				mayRenderUnknownElement(child) ||
				(child.is(child.ELEMENT_NODE) && !child.isHTMLTemplateElement && mayHoldUnknownElement(child)),
		)
	);
}

/**
 * Whether the element is a `<template v-slot>` for a slot other than the default one, or for one whose name is
 * written as code. The component renders it where it places that slot, which is not known from the markup.
 *
 * @param el - An element
 * @returns True for such a `template`
 */
export function isSlotTemplateOfOtherSlot<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return el.isRenderedAway && el.slotTarget !== undefined && el.slotTarget !== 'default';
}

/**
 * Whether an attribute gives the content of the element, in the place of what the markup writes in it, which is then not
 * what the element has: a text (`v-text`, `x-text`, `set:text`: `MLAttr#isTextContent`), or markup that may have elements
 * (`v-html`, `x-html`, `set:html`, `dangerouslySetInnerHTML`: `MLAttr#isInnerHTML`).
 *
 * One that is on a fragment in the element (`<Fragment set:html={a} />` of Astro) gives a part of the content, so it counts:
 * the fragment is among no child nodes.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @param what - What the caller asks for: any content, or `'element'` for one that may have elements
 * @returns `true` if an attribute gives it
 */
export function contentIsGivenByAttr<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	what: 'any' | 'element' = 'any',
): boolean {
	return contentIsReplacedByAttr(el, what) || someFragmentIn(el, fragment => contentIsGivenByAttr(fragment, what));
}

/**
 * Whether an attribute of the element itself gives its content ({@link contentIsGivenByAttr}): what is written in the element
 * is not rendered.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @param what - What the caller asks for: any content, or `'element'` for one that may have elements
 * @returns `true` if an attribute of the element gives it
 */
export function contentIsReplacedByAttr<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	what: 'any' | 'element' = 'any',
): boolean {
	return el.attributes.some(
		attr =>
			!attr.isAbsent &&
			(attr.isInnerHTML === true || (what === 'any' && attr.isTextContent === true)) &&
			!givesNoContent(attr),
	);
}

/** Whether an attribute that gives the content of its element is known to give none (`v-text="''"`) */
function givesNoContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): boolean {
	return (
		(attr.isInnerHTML === true || attr.isTextContent === true) &&
		GIVES_NOTHING.has(attr.value.replaceAll(/[\s{}]|__html:/g, ''))
	);
}

/** The values that are known to be empty, without white space and what wraps them (`{ __html: '' }`) */
const GIVES_NOTHING: ReadonlySet<string> = new Set(['', '""', "''", '``', 'null', 'undefined']);

/** Whether one of the elements that are written in a node and that the output does not have, up to the elements it has */
function someFragmentIn<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<T, O> | Block<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	predicate: (fragment: Element<T, O>) => boolean,
): boolean {
	return getNodesInPlace(node).some(child =>
		child.is(child.ELEMENT_NODE)
			? (child.isFragment || child.isRenderedAway) && predicate(child)
			: child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && someFragmentIn(child, predicate),
	);
}

/**
 * Whether what gives the element its accessible name may be something that the markup does not tell: an attribute of it or
 * of what is in it, its content, or those of what labels it.
 *
 * The content counts only where it may be the name ({@link contentMayGiveName}): what a `select` has is not known in
 * `<select>{options}</select>`, but no option of it is its name.
 *
 * @param el - The element
 * @param ariaVersion - The ARIA version
 * @param asksForAnyName - Whether the caller asks only if the element has a name. What may be hidden is read as shown, and
 *   hiding it gives no name, so an element that has none has none either way
 * @returns `true` if the markup does not decide the name
 */
export function accnameMayBeMutable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	ariaVersion: ARIAVersion,
	asksForAnyName = false,
) {
	const givesNone = (attr: Attr<any, any>) => givesNoName(attr, el);
	const givesNoneToHolder = asksForAnyName ? givesNoNameToHolder : isHref;
	const isMutable = contentMayGiveName(el, ariaVersion)
		? nameSourceMayBeMutable(el, givesNone, givesNoneToHolder)
		: el.hasMutableAttributes(attr => attr.isInnerHTML === true || attr.isTextContent === true || givesNone(attr));
	if (isMutable) {
		return true;
	}

	return labelMayBeMutable(el, givesNoneToHolder);
}

/** The attributes that show an element or not, whose presence or value is all that they tell */
const NAMES_THAT_ONLY_HIDE: ReadonlySet<string> = new Set([
	'aria-hidden',
	'display',
	'hidden',
	'inert',
	'open',
	'popover',
	'visibility',
]);

/**
 * The attributes that may tell what the element is, or what name it gives to an ancestor, but give it no name of its own:
 *
 * - A `select` and an `input` need a name whichever role `multiple`, `size` and `list` give them
 * - `disabled` and `selected` of an `option` tell the value of its `select`, and `aria-valuenow` and `aria-valuetext` that
 *   of a control in a `label`
 * - `slot` places the element, which has no name in any place
 */
const NAMES_THAT_GIVE_NO_NAME: ReadonlySet<string> = new Set([
	'aria-valuenow',
	'aria-valuetext',
	'disabled',
	'list',
	'multiple',
	'selected',
	'size',
	'slot',
]);

/**
 * The directives of Vue, Alpine.js and Svelte that bind the value of a form control. The value of a button is not one that
 * is bound.
 */
const BINDS_VALUE = /^(?:[vx]-model(?:[.:]|$)|bind:(?:value|checked|group|files)$)/;

/**
 * Whether an attribute of an element gives it no name, when its value is code. The element is taken to need one: an `a`
 * without `href` is no link, but an author writes `href={url}` for a page that has the link, and there it has no name.
 * What is hidden by code, by the element or by an ancestor, is read the same way.
 *
 * Which attributes tell something of the element at all is in `helper/telling-attributes.ts` of `@markuplint/ml-core`.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element
 */
function givesNoName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
): boolean {
	if (isHref(attr) || onlyHides(attr)) {
		return true;
	}
	// Any other attribute of a custom element is for its own code
	if (el.elementType === 'web-component') {
		return false;
	}
	const name = asciiLowerCase(attr.name);
	switch (name) {
		case 'value':
		case 'defaultvalue': {
			return !isNamedByValue(el);
		}
		case 'placeholder':
		case 'aria-placeholder': {
			return !takesPlaceholder(el);
		}
		default: {
			return (
				NAMES_THAT_GIVE_NO_NAME.has(name) || (BINDS_VALUE.test(attr.nameNode?.raw ?? '') && !isNamedByValue(el))
			);
		}
	}
}

/** @see https://w3c.github.io/html-aam/#input-type-button-input-type-submit-and-input-type-reset-elements-accessible-name-computation */
function isNamedByValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
): boolean {
	return matchesSpecSelector(el, 'input:is([type=button i], [type=submit i], [type=reset i])');
}

/** Whether an attribute whose value is code shows an element or not, and tells nothing else */
function onlyHides(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): boolean {
	return NAMES_THAT_ONLY_HIDE.has(asciiLowerCase(attr.name));
}

/** Whether an attribute of what an element is named by (its content, its `label`) does not make a name where there is none */
function givesNoNameToHolder(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): boolean {
	return isHref(attr) || onlyHides(attr);
}

/** What a link or a `use` of SVG refers to gives no name: that of an `a` is what is in it, whether it is a link or not */
function isHref(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): boolean {
	return ['href', 'xlink:href'].includes(asciiLowerCase(attr.name));
}

/**
 * The elements that have a name from what is in them by the rules of HTML-AAM, whatever their role is: from the whole
 * content, or from one child of it (the `legend` of a `fieldset`, the `caption` of a `table`). They are those that
 * `getElementSpecificName` of `@markuplint/ml-spec` reads the content of: not a `figure`, whose rule gives its `title`
 * only, nor an `option`, whose rule gives its `label` attribute and leaves the content to its role.
 *
 * @see https://www.w3.org/TR/html-aam/#accessible-name-and-description-computation
 */
const ELEMENTS_NAMED_BY_CONTENT: ReadonlySet<string> = new Set([
	'a',
	'button',
	'fieldset',
	'optgroup',
	'summary',
	'table',
]);

/**
 * Whether something in the element may be its accessible name: its role allows a name from the content, or the element
 * itself has one ({@link ELEMENTS_NAMED_BY_CONTENT}, and the `title` of an SVG element). It is `true` as well when the
 * element has no role that says so.
 *
 * @see https://w3c.github.io/aria/#namefromcontent
 * @param el - The element
 * @param ariaVersion - The ARIA version
 * @returns `false` when no content gives the element a name
 */
function contentMayGiveName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	ariaVersion: ARIAVersion,
): boolean {
	if (el.namespaceURI !== HTML_NAMESPACE || ELEMENTS_NAMED_BY_CONTENT.has(el.localName)) {
		return true;
	}
	const { role } = getComputedRole(el.ownerMLDocument.specs, el, ariaVersion);
	return !role || role.accessibleNameFromContent;
}

/** Whether what labels the element may be something that the markup does not tell */
function labelMayBeMutable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	isIrrelevant: (attr: Attr<any, any>) => boolean = isHref,
): boolean {
	// A `label` that may label the element (`MLElement#getLabels`) may give it a name too, and so may the
	// `figcaption` that names an image (`MLElement#getNamingFigcaption`)
	const figcaption = el.getNamingFigcaption();
	return [...el.getLabels().map(({ label }) => label), ...(figcaption ? [figcaption] : [])].some(source =>
		nameSourceMayBeMutable(source, isIrrelevant, isIrrelevant),
	);
}

/**
 * @param source - An element that gives a name
 * @param isIrrelevant - The attributes of the element itself that give no name
 * @param isIrrelevantInside - Those of the elements in it
 */
function nameSourceMayBeMutable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	source: Element<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	isIrrelevant: (attr: Attr<any, any>) => boolean = isHref,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	isIrrelevantInside: (attr: Attr<any, any>) => boolean = isHref,
): boolean {
	return (
		source.hasMutableAttributes(attr => givesNoContent(attr) || isIrrelevant(attr)) ||
		source.hasMutableChildren(
			isIrrelevantInside,
			isSlotOfUnknownAssignment,
			undefined,
			el => !hasUnrenderedChildren(el),
		) ||
		[source, ...source.querySelectorAll('*')].some(el => contentIsGivenByAttr(el) && !isUnrenderedIn(source, el))
	);
}

/** Whether `el`, or an element between it and `holder` (included), does not render its children (`hasUnrenderedChildren`) */
function isUnrenderedIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	holder: Element<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
): boolean {
	let current: Element<any, any> | null = el;
	while (current && !hasUnrenderedChildren(current)) {
		current = current === holder ? null : current.parentElement;
	}
	return current !== null;
}

/**
 * Whether an element that an `aria-labelledby` refers to gives a text, as far as the markup tells.
 *
 * > Return the accumulated text if it is not the empty string ("").
 *
 * It returns `false` for an element whose text is not known until it is rendered (a mutable attribute or
 * child, unknown content of a component, an element that a pretender declares without what it holds), and for one whose computation of the text failed: markuplint does not decide what it cannot
 * know, so the caller counts neither a name nor an empty one. `labelledbyGivesText` of
 * `wai-aria/checkings/presentational-children.ts` asks the same question of the text alone, with no such
 * guard.
 *
 * @see https://w3c.github.io/accname/#comp_labelledby
 * @param target - The element that a token of `aria-labelledby` refers to
 * @param referrer - The element that has the `aria-labelledby`
 * @param ariaVersion - The ARIA version
 * @returns `true` if the text that `target` gives is known and not empty
 */
export function labelledbyTargetGivesKnownText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	target: Element<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	referrer: Element<any, any>,
	ariaVersion: ARIAVersion,
): boolean {
	if (target.referencedTextMayBeUnknown(referrer) || nameSourceMayBeMutable(target) || labelMayBeMutable(target)) {
		return false;
	}
	return target.getReferencedTextAlternative(ariaVersion, referrer) !== '';
}

/**
 * Whether a `slot` renders what the markup does not tell: the nodes assigned to it, or its children, are
 * not known (`MLElement#getAssignedNodes` is `null`). A slot whose assignment is known renders them, which
 * the rule reads itself.
 *
 * @param slot - A `slot` element
 * @returns `true` if what the slot renders is not known
 */
function isSlotOfUnknownAssignment(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	slot: Element<any, any>,
): boolean {
	return slot.getAssignedNodes() === null;
}

/**
 * Whether the accessible name of `el` may be rendered by content the pretender
 * does not know: an unknown entry (`{ dynamic: true }`) in the `contents` of
 * `el`, of a pretended descendant among the children the name computation
 * traverses, of an element `aria-labelledby` refers to, of a `label` of it, or
 * of the `figcaption` that names it.
 *
 * A reference to an element whose `id` the markup does not tell (`aria-labelledby={id}`, or a token that
 * refers to no element in a tree that has `<p id={id}>`), or to an element whose text the markup does not tell
 * (an element that a pretender declares without what it holds, or one with unknown content), is
 * `labelledbyMayReferToUnknownId` of `@markuplint/ml-spec`, which `MLElement#mayHaveAccessibleName` reads too.
 * It is asked here as well, so that the answer does not depend on the caller having asked
 * `mayHaveAccessibleName` first. It does not read the code in the element (`<h2 id="a">{title}</h2>`), which is read
 * here (`nameSourceMayBeMutable`).
 *
 * Not folded into {@link accnameMayBeMutable}: a component with an unknown
 * entry and a static name (`aria-label`, static text) is still decidable and
 * must stay checked (and reported as redundant by `no-redundant-accessible-name`).
 * Call it only once the static name has been computed and found empty.
 *
 * It asks whether the name of `el` may come from what the markup does not tell. `labelledbyTargetGivesKnownText`
 * asks, of one referenced element, whether the text it gives is known and not empty.
 */
export function accnameMayComeFromUnknownContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
) {
	if (hasUnknownContent(el)) {
		return true;
	}

	if (labelledbyMayReferToUnknownId(el)) {
		return true;
	}

	const ids = splitOnAsciiWhitespace(el.getAttribute('aria-labelledby') ?? '');
	if (
		ids
			.map(id => el.getReferencedElement(id))
			.some(target => target && nameSourceMayBeMutable(target, givesNoNameToHolder, givesNoNameToHolder))
	) {
		return true;
	}

	const figcaption = el.getNamingFigcaption();
	return (
		el.getLabels().some(({ label }) => hasUnknownContent(label, el)) ||
		(!!figcaption && hasUnknownContent(figcaption, el))
	);
}

/**
 * The text of an element as `Element#textContent` has it when it is rendered: with what a component renders itself
 * and with the branches of the conditional blocks read as one ({@link getUnmovedChildrenOfEveryBranch}): which branch
 * is rendered is not known from the markup, so a rule that must not report on what it cannot know reads every one of
 * them.
 *
 * Unlike `Element#textContent`, it has no text that a name leaves out as it is hidden or closed, unless the element is
 * hidden itself: then what it names reads all of it, as the computation of a name does. What a `video` or the like holds,
 * which it does not render, is no text of it either (`hasUnrenderedChildren` of `@markuplint/ml-spec`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element whose text is asked for
 * @param named - The element that the text names, which is `el` for the name from content. When it is in `el`, its text is
 *   left out, as a `label` names a control in it by the rest of its text. So is the text that is never rendered with it
 * @returns The text of every branch, concatenated
 * @see https://w3c.github.io/accname/#computation-steps — step 2A
 */
export function textContentOfEveryBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	named: Element<T, O> = el,
): string {
	const readsHidden = isHiddenFromName(el, named) || isInvisibleByStyle(el);

	return read(el);

	function read(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		current: Element<T, O>,
	): string {
		if (hasUnrenderedChildren(current)) {
			return '';
		}
		const readsText = readsHidden || !(isInvisibleByStyle(current) || hasClosedText(current, named));
		let text = '';
		// A shadow tree is rendered in the place of the children of its host, and what is assigned to a `slot` in the place of its own
		const isInShadowTree = !!current.declarativeShadowRoot || (current.getAssignedNodes()?.length ?? 0) > 0;
		const children = isInShadowTree
			? getRenderedChildNodes(current, { everyBranch: true })
			: getUnmovedChildrenOfEveryBranch(current);
		for (const child of children) {
			if (child === named || !mayBeRenderedTogether(child, named)) {
				continue;
			}
			// The computation of a name reads neither: a `template` is rendered elsewhere, and `desc` is a description
			if (
				child.is(child.ELEMENT_NODE) &&
				((child.isHTMLTemplateElement && !child.isRenderedAway) ||
					(child.localName === 'desc' && child.namespaceURI === 'http://www.w3.org/2000/svg'))
			) {
				continue;
			}
			if (child.is(child.ELEMENT_NODE)) {
				text += readsHidden || !isHiddenFromName(child, named) ? read(child) : '';
			} else if (readsText && !child.is(child.COMMENT_NODE)) {
				text += child.textContent ?? '';
			}
		}
		return text;
	}
}

/**
 * The text of an element as `Element#textContent` has it when it is rendered, or `null` when the markup does not tell
 * all of it: code that gives a text that is not known, a condition or a loop, something that renders what is not known
 * ({@link mayRenderUnknownChildren}), or something that a pretender does not tell (`tellsRenderedChildren`) is among what
 * it holds. A rule that judges the text itself reads it.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element whose text is asked for
 * @returns The text, with its character references decoded
 */
export function getKnownTextContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): string | null {
	if (!tellsRenderedChildren(el)) {
		return null;
	}
	let text = '';
	for (const child of getUnmovedChildren(el)) {
		const inner = mayBeAbsentWith(child, el) ? null : getKnownTextOfChild(child);
		if (inner === null) {
			return null;
		}
		text += inner;
	}
	return text;
}

function getKnownTextOfChild<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode<T, O>,
): string | null {
	if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return getKnownTextOfCode(child);
	}
	if (child.is(child.ELEMENT_NODE)) {
		return mayRenderUnknownChildren(child) ? null : getKnownTextContent(child);
	}
	return child.is(child.TEXT_NODE) ? child.data : '';
}

/**
 * Whether the element has a text in every render that has the element, whatever else it holds that the markup does not
 * tell ({@link getKnownTextContent} is `null` then): `Choose {name}`. ASCII white space alone is not one.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element whose text is asked for
 * @returns `true` if the text is known not to be empty
 */
export function hasTextInEveryRender<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return getUnmovedChildren(el).some(child => {
		if (mayBeAbsentWith(child, el)) {
			return false;
		}
		if (child.is(child.ELEMENT_NODE)) {
			return !child.rendersUnknownElement && child.localName !== 'slot' && hasTextInEveryRender(child);
		}
		return /[^\t\n\f\r ]/.test(getKnownTextOfChild(child) ?? '');
	});
}

/**
 * The text that code renders and nothing else (`MLBlock#renderedText`: `{'a'}` of JSX, a comment of a template engine), or
 * `null` when the markup does not tell what it renders.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param code - A block of template syntax
 * @returns The text, which is empty for code that renders nothing
 */
export function getKnownTextOfCode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	code: Block<T, O>,
): string | null {
	const pieces = code.renderedText;
	return pieces?.every(piece => piece !== null) ? pieces.map(({ text }) => text).join('') : null;
}

/**
 * The text that a text node is, or that code is known to render ({@link getKnownTextOfCode}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The text, or `null` for any other node, and for code whose text the markup does not tell
 */
export function getKnownText<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): string | null {
	if (node.is(node.TEXT_NODE)) {
		return node.data;
	}
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ? getKnownTextOfCode(node) : null;
}

/**
 * A text that a node is in every render, for a reader that asks only whether a text is there: the one of
 * {@link getKnownText}, or the first one of an expression that chooses from texts, none of which is blank
 * (`{a ? 'x' : 'y'}`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The text, or `null` when the node may be something else
 */
export function getTextOfEveryRender<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): string | null {
	const text = getKnownText(node);
	if (text !== null || !node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return text;
	}
	const values = readValuesOfExpression(node);
	return values?.every(value => value.text.trim() !== '') ? values[0]!.text : null;
}

/**
 * Whether a node is code whose output is not told but is known to be a text alone (`{name}` of Svelte, `<%= name %>`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns `true` for such code
 */
export function isUnknownText<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): boolean {
	return (
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		node.isUnread &&
		getTextOfEveryRender(node) === null &&
		!mayRenderUnknownElement(node)
	);
}

/** `null`/`undefined` items are silently dropped on add. */
export class Collection<T> {
	#items = new Set<T>();

	constructor(...items: readonly (T | null | undefined)[]) {
		this.add(...items);
	}

	[Symbol.iterator](): Iterator<T> {
		return this.#items.values();
	}

	add(...items: readonly (T | null | undefined)[]) {
		for (const item of items) {
			if (item == null) {
				continue;
			}
			this.#items.add(item);
		}
	}

	toArray() {
		return Object.freeze([...this.#items]);
	}
}

/** Strips read-only modifiers from the result type so the clone can be freely mutated. */
export function deepCopy<T>(value: T): WritableDeep<T> {
	return structuredClone(value as any) as WritableDeep<T>;
}

function tokenRange(tokens: readonly (FixToken | null | undefined)[]): readonly [number, number] | null {
	const valid = tokens.filter((t): t is FixToken => t != null && t.raw.length > 0);
	const first = valid[0];
	const last = valid.at(-1);
	if (!first || !last) {
		return null;
	}
	return [first.startOffset, last.startOffset + last.raw.length];
}

/**
 * Whether what is at a place of a tag cannot go on with an attribute that ends there: it is white space or the end of the
 * tag, or, in Pug, the comma or the parenthesis after the attribute (in HTML each of them is a part of another attribute).
 *
 * @param el - The element that has the attribute
 * @param offset - The offset where the attribute ends
 * @returns `true` if the attribute needs no space after it
 */
export function isEndOfAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	offset: number,
): boolean {
	const char = el.ownerMLDocument.raw.charAt(offset);
	return /^[\s>]?$/.test(char) || (/[),]/.test(char) && !isInAttr(el, offset));
}

function isInAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<any, any>,
	offset: number,
) {
	return el.getAttributeTokens().some(attr => attr.startOffset <= offset && offset < attr.endOffset);
}

/**
 * Removes an attribute, with the white space before it. Where nothing would be left between what is before it and what is
 * after it, a space is: `<p id="a"class="b">` without its `id` is `<p class="b">`, and the value of
 * `<img src=a alt="b"/>` without its `alt` does not get the solidus. In Pug, a comma after it is removed with it when
 * another attribute does not need the comma: `a(id="b", title="c")` without its `id` is `a(title="c")`.
 *
 * @param fixer - The fixer of the report
 * @param attr - The attribute
 * @returns The edit; none for an attribute that has no name in the source, or that holds a tag of a condition
 */
export function removeAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fixer: IRuleFixer,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): TextEdit | TextEdit[] {
	const range = tokenRange([
		attr.spacesBeforeName,
		attr.nameNode,
		attr.spacesBeforeEqual,
		attr.equal,
		attr.spacesAfterEqual,
		attr.startQuote,
		attr.valueNode,
		attr.endQuote,
	]);
	if (!range || endsInAnotherFlatBranch(attr)) {
		return [];
	}
	const [start, end] = range;
	const el = attr.ownerElement;
	const source = el.ownerMLDocument.raw;
	const comma = /^\s*,\s*/.exec(source.slice(end))?.[0];
	const before = source.slice(0, start).trimEnd().length - 1;
	if (
		comma &&
		['(', ','].includes(source.charAt(before)) &&
		!isInAttr(el, before) &&
		!isInAttr(el, end + comma.indexOf(','))
	) {
		return fixer.removeRange([start, end + comma.length]);
	}
	const isApart =
		isEndOfAttr(el, end) ||
		(source.charAt(end) === '/'
			? !el
					.getAttributeTokens()
					.some(other => other.endOffset === start && other.valueNode?.raw && !other.endQuote?.raw)
			: /[\s"'`}>]/.test(source.charAt(start - 1)));
	return isApart ? fixer.removeRange(range) : fixer.replaceRange(range, ' ');
}

/**
 * Removes the value of an attribute, with the equals sign. A space is left in its place where the name would go on with
 * what is after it (`<input disabled="disabled"class="a">`).
 *
 * @param fixer - The fixer of the report
 * @param attr - The attribute
 * @returns The edit; none for an attribute that has no value, or whose value holds a tag of a condition
 */
export function removeAttrValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fixer: IRuleFixer,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<any, any>,
): TextEdit | TextEdit[] {
	const range = tokenRange([
		attr.spacesBeforeEqual,
		attr.equal,
		attr.spacesAfterEqual,
		attr.startQuote,
		attr.valueNode,
		attr.endQuote,
	]);
	if (!range || endsInAnotherFlatBranch(attr)) {
		return [];
	}
	const el = attr.ownerElement;
	return isEndOfAttr(el, range[1]) || el.ownerMLDocument.raw.charAt(range[1]) === '/'
		? fixer.removeRange(range)
		: fixer.replaceRange(range, ' ');
}

/**
 * Whether a rule that reads a status flag of the spec data (`no-obsolete-element`,
 * `no-deprecated-element`, `no-nonstandard-features`, `no-experimental-features`) looks at the
 * element. The data describes the elements of HTML, SVG and MathML, and `getSpec` /
 * `getAttrSpecs` resolve each of them by its namespace, so the namespace is not a condition here.
 *
 * A web component or an authored element (JSX, Vue, Svelte) is looked at only when `pretenders`
 * makes it stand for a known element, so that the spec lookup resolves it by `el.localName`. It is
 * not looked at otherwise: the data knows nothing of it.
 *
 * @param el - The element to check
 * @returns `true` when the flags of the element's spec apply to it
 */
export function isFlagCheckedElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return el.elementType === 'html' || el.pretenderContext?.type === 'pretender';
}

/** The parts of the keys of `ignoreFeatures`: `dialog` is an element, `img[loading]` an attribute of one. */
interface IgnoreFeaturesTable {
	/** The element parts of the keys that name an element, as written and ASCII-folded. */
	readonly elements: { readonly exact: ReadonlySet<string>; readonly folded: ReadonlySet<string> };
	/** The attribute parts of the keys that name an attribute, by the element part, as written and ASCII-folded. */
	readonly attrs: {
		readonly exact: ReadonlyMap<string, readonly string[]>;
		readonly folded: ReadonlyMap<string, readonly string[]>;
	};
}

/**
 * The grammar of a key of `ignoreFeatures`: the local name of an element (`dialog`), an attribute of an
 * element (`input[list]`, `svg[xml:lang]`), or a family of attribute names of an element (`p[msg-*]`,
 * {@link namePatternOf}). A `*` is only the end of a family, after a lowercase prefix that ends with `-`, as
 * the spec data writes one (the `AttributeName` of `@markuplint/ml-spec`): no member of a family has an ASCII
 * upper alpha, so a prefix with one would match nothing. The `schema.json` of the three rules holds the same
 * pattern, which a spec compares with this one.
 *
 * A key names a feature, not a node, so it is not a selector: `nodeRules` turns a rule off for the
 * nodes a selector picks, which cannot say "ignore the report of this one attribute on these
 * elements". A key that looks like a selector (`input[type=text]`, `.foo`, `a b`) names no feature
 * and would match nothing, so it is rejected instead of being silently ignored.
 *
 * @see https://github.com/markuplint/markuplint/issues/4706
 */
export const IGNORE_FEATURE_PATTERN =
	'^[A-Za-z][A-Za-z0-9-]*(?:\\[(?:[a-z][a-z0-9-]*-\\*|(?![^\\]]*-\\*\\])[^\\s"\'>/=[\\]]+)\\])?$';

// The pattern is the one of `schema.json`, which is a JSON Schema pattern: it has no flags, so the case is in the classes
// oxlint-disable-next-line regexp/use-ignore-case
const ignoreFeaturePattern = new RegExp(IGNORE_FEATURE_PATTERN);

function parseIgnoreFeatures(features: readonly string[]): IgnoreFeaturesTable {
	const elements = { exact: new Set<string>(), folded: new Set<string>() };
	const attrs = { exact: new Map<string, string[]>(), folded: new Map<string, string[]>() };
	const push = (map: Map<string, string[]>, element: string, attrName: string) => {
		const names = map.get(element);
		if (names) {
			names.push(attrName);
		} else {
			map.set(element, [attrName]);
		}
	};
	for (const feature of features) {
		if (!ignoreFeaturePattern.test(feature)) {
			throw new Error(
				`"${feature}" of "ignoreFeatures" is not a feature: write the name of an element ("dialog"), an attribute of an element ("input[list]") or a family of attribute names of an element ("p[msg-*]"). It is not a selector`,
			);
		}
		const open = feature.indexOf('[');
		if (open === -1 || !feature.endsWith(']')) {
			elements.exact.add(feature);
			elements.folded.add(asciiLowerCase(feature));
			continue;
		}
		const element = feature.slice(0, open);
		const attrName = feature.slice(open + 1, -1);
		push(attrs.exact, element, attrName);
		push(attrs.folded, asciiLowerCase(element), attrName);
	}
	return { elements, attrs };
}

/**
 * Creates the lookup of `ignoreFeatures`, whose keys are an element (`dialog`), an attribute of an
 * element (`img[loading]`) or a family of attribute names of an element (`p[msg-*]`). The element part
 * of a key is compared as the document compares tag names (`tagNameCaseSensitive`), so `DIALOG` is not
 * `<dialog>` in Svelte. The attribute part is compared by the attribute that is checked
 * (`MLAttr#isNamedBy`), and a family by its members ({@link matchesNamePattern}). An element key does not
 * ignore the attributes of the element.
 *
 * The option of an element replaces the option of the rule for that element. The options of the
 * elements a `nodeRule` selects arrive as a copy for each element, so the table of an option is built
 * once per content (`memoizeByContent`).
 *
 * @param tagNameCaseSensitive - `MLDocument#tagNameCaseSensitive`
 * @param ruleOption - `ignoreFeatures` of the rule
 * @returns The lookup for an element and for an attribute of an element
 * @throws {Error} For a key outside {@link IGNORE_FEATURE_PATTERN}: from this function for a key of the
 * rule, and from the lookup for a key of the option of an element, which is read when the element is
 * met. A plain `Error`, so that `MLEngine` reports it as the error of the file, as it does for any
 * non-fatal failure of a rule.
 */
export function createIgnoreFeaturesLookup(
	tagNameCaseSensitive: boolean,
	ruleOption: readonly string[] | undefined,
): {
	/** Whether the element is ignored. */
	isElementIgnored(elementOption: readonly string[] | undefined, elementName: string): boolean;
	/** Whether the attribute of the element is ignored. */
	isAttrIgnored<T extends RuleConfigValue, O extends PlainData>(
		elementOption: readonly string[] | undefined,
		elementName: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		attr: Attr<T, O>,
	): boolean;
} {
	const tableOf = memoizeByContent(parseIgnoreFeatures);
	const ruleTable = tableOf(ruleOption ?? []);
	const pick = (elementOption: readonly string[] | undefined) => (elementOption ? tableOf(elementOption) : ruleTable);
	return {
		isElementIgnored(elementOption, elementName) {
			const { exact, folded } = pick(elementOption).elements;
			return tagNameCaseSensitive ? exact.has(elementName) : folded.has(asciiLowerCase(elementName));
		},
		isAttrIgnored(elementOption, elementName, attr) {
			const { exact, folded } = pick(elementOption).attrs;
			const names = tagNameCaseSensitive ? exact.get(elementName) : folded.get(asciiLowerCase(elementName));
			// A key of a family of names (`p[msg-*]`) ignores every member of it
			return (
				names?.some(name => {
					const prefix = namePatternOf({ name });
					return prefix === null ? attr.isNamedBy(name) : matchesNamePattern(attr, prefix);
				}) ?? false
			);
		},
	};
}

/**
 * Adds a value to the list that a map has for a key.
 *
 * @template V - The type of the values
 * @param map - The map, which is changed
 * @param key - The key
 * @param value - The value
 */
export function append<V>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	map: Map<string, V[]>,
	key: string,
	value: V,
) {
	const values = map.get(key);
	if (values) {
		values.push(value);
	} else {
		map.set(key, [value]);
	}
}
