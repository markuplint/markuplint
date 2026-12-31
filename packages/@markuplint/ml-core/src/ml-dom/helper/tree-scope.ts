import type { MLAttr } from '../node/attr.js';
import type { MLBlock } from '../node/block.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLShadowRoot } from '../node/shadow-root.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { isShadowRoot } from '@markuplint/ml-spec';
import { isPotentialCustomElementName } from '@markuplint/parser-utils';

/**
 * @module
 *
 * The tree of a node is what its `getRootNode()` returns: the document, the content of an
 * HTML `template` element, or a declarative shadow root. An id is unique in a tree, and an id
 * reference is resolved in a tree, as the specification says of "the element's tree".
 *
 * markuplint keeps the content of a `template` element as the children of the element (the
 * syntax tree has no other place for it), so the boundary is made here and not by the shape of
 * the tree: the queries of `MLParentNode`, `getRootNode()`, `treeParentElement`, the selector
 * engine and `contains()` stop at it. `parentNode` / `parentElement` do not: the content
 * model of a `template` element is validated against the elements that the syntax tree puts
 * in it, so they go on to the `template` element. The algorithms of `@markuplint/ml-spec` walk up
 * with `getTreeParentElement` / `getComposedParentElement`, which read `treeParentElement`, so the
 * boundary made here is the boundary they stop at.
 *
 * What a framework renders in another place (`x-teleport` of Alpine.js, `createPortal()` of React) is in the tree of the
 * document, so `getRootNode()` and the queries of the document find it, but what is around the place where it is written
 * is not around it. So it is kept apart in the same way ({@link getElsewhereHolder}): its `treeParentElement` is `null`, and
 * what goes down from an element does not go into it.
 *
 * @see https://dom.spec.whatwg.org/#concept-tree
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
 */

export const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Whether a declarative shadow root is attached to the parent element of a `template` element.
 *
 * - `attached`: it is. The `template` element is in no tree, and its content is the shadow root.
 * - `not-attached`: it is not. The `template` element is an ordinary one of the tree it is in.
 * - `unknown`: the markup alone does not tell. The parent element is not in the file (the template is at
 *   the top of a partial), is a component, is a pretended component that drops its children or puts
 *   them in a slot wrapper, or `shadowrootmode` is a dynamic value. markuplint does not
 *   decide what it cannot decide, as it does with a dynamic value elsewhere: the element is treated as
 *   in no tree, so its own id is not counted and the references of it are not reported.
 */
export type DeclarativeShadowRootAttachment = 'attached' | 'not-attached' | 'unknown';

/**
 * The names that the DOM accepts as a shadow host, besides a valid custom element name.
 *
 * @see https://dom.spec.whatwg.org/#valid-shadow-host-name
 */
const SHADOW_HOST_NAMES: ReadonlySet<string> = new Set([
	'article',
	'aside',
	'blockquote',
	'body',
	'div',
	'footer',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'header',
	'main',
	'nav',
	'p',
	'section',
	'span',
]);

/**
 * Whether `node` is skipped when the parent of a `template` element is looked for: what the
 * template engine or the framework renders away (a block of a template language, a fragment of
 * JSX, a `template` that Vue renders away for `v-if`) leaves its children to the next element
 * above. So does a component that stands for a fragment, unless it renders them in an element of its
 * own: that one is their parent.
 *
 * `MLElement#isRenderedAway` decides it of an element, for the walks up the ancestors of
 * `@markuplint/ml-spec` and the rules as well: there is one definition.
 *
 * @param node - A node of the syntax tree
 * @returns `true` if the node is not an element of the output
 */
export function isTransparent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return node.isTransparent;
	}
	if (node.isFragment) {
		return true;
	}
	return node.is(node.ELEMENT_NODE) && node.isRenderedAway && rendersChildrenInItself(node);
}

/**
 * Whether the framework or the template engine renders an element of the syntax tree away and renders its
 * children in its place: a fragment, and a `template` that the parser says is rendered away
 * (`MLASTElement#renderedAway`, which holds without the spec of the framework), or, for a parser that does
 * not say, one with a directive that the spec declares to render its content ({@link hasDirectiveTemplate}).
 *
 * @param el - An element
 * @returns `true` if the output has no element for it
 */
export function isRenderedAwayElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	if (el.isFragment) {
		return true;
	}
	return el.renderedAway ?? hasDirectiveTemplate(el);
}

/**
 * Whether the element is a `template` that has a directive that renders its content (`x-if` of Alpine.js:
 * `MLAttr#rendersTemplateContent`). The framework puts the children in the document, so they are not the content of an
 * HTML `template` element. It is what {@link isRenderedAwayElement} asks for a parser that does not say
 * (`MLASTElement#renderedAway`).
 *
 * It is about the tag: a directive of a component that stands for a `template` is about the component, and what the
 * component stands for stays. A `template` that becomes a declarative shadow root, or may become one, is none either: the
 * HTML parser consumes it before the framework runs.
 *
 * @param el - An element
 * @returns `true` if it is such a `template`
 */
function hasDirectiveTemplate<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	if (el.localName !== 'template' || el.writtenTag.localName !== 'template') {
		return false;
	}
	return (
		[...el.attributes].some(attr => attr.rendersTemplateContent) &&
		(!['open', 'closed'].includes(getShadowRootModeState(el)) || decideAttachment(el) === 'not-attached')
	);
}

/**
 * Whether the element is an HTML `template` element, which holds its children in `content`, a tree
 * of its own.
 *
 * It is not when the element is a fragment, is rendered away ({@link isRenderedAwayElement}), or the
 * framework puts the children in the element itself (`templateContent: 'in-place'` of the spec, or of
 * the parser when the spec says nothing).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns `true` if the children of the element belong to a tree of their own
 */
export function isHTMLTemplateElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	if (el.isFragment || el.localName !== 'template' || el.namespaceURI !== HTML_NAMESPACE) {
		return false;
	}
	// What the spec says wins over what the parser declares
	const document = el.ownerMLDocument;
	if ((document.specs.templateContent ?? document.templateContent) === 'in-place') {
		return false;
	}
	return !isRenderedAwayElement(el);
}

/**
 * Whether the element is an HTML `template` element whose content a directive renders in another place (`x-teleport` of
 * Alpine.js: `MLAttr#rendersTemplateContentElsewhere`). It stays a `template` element that shows nothing
 * ({@link isHTMLTemplateElement}). As in {@link hasDirectiveTemplate}, it is about the tag, and not about a `template` that
 * the HTML parser consumes, or may consume.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns `true` if the children of the element are in the document, in a place that the markup does not tell
 */
export function rendersContentElsewhere<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	return (
		el.writtenTag.localName === 'template' &&
		[...el.attributes].some(attr => attr.rendersTemplateContentElsewhere) &&
		isHTMLTemplateElement(el) &&
		decideAttachment(el) === 'not-attached'
	);
}

/**
 * The nearest node above that renders what is written in it in another place of the tree: a `template` element
 * ({@link rendersContentElsewhere}) or a block (`MLBlock#rendersElsewhere`). The parent and the ancestors of the nodes at the
 * top of it are not known.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The node, or `null` when there is none in the tree of the node
 */
export function getElsewhereHolder<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): MLElement<T, O> | MLBlock<T, O> | null {
	// The document is its own `syntacticalParentNode`
	for (
		let parent = node.is(node.DOCUMENT_NODE) ? null : node.syntacticalParentNode;
		parent && !parent.is(parent.DOCUMENT_NODE);
		parent = parent.syntacticalParentNode
	) {
		if (parent.is(parent.MARKUPLINT_PREPROCESSOR_BLOCK) && parent.rendersElsewhere) {
			return parent;
		}
		if (parent.is(parent.ELEMENT_NODE) && parent.isHTMLTemplateElement) {
			return parent.rendersContentElsewhere ? parent : null;
		}
	}
	return null;
}

/**
 * The state of the `shadowrootmode` attribute of an HTML `template` element.
 *
 * @param template - A `template` element
 * @returns `open` or `closed`, `none` for a missing or invalid value (the missing value default and
 *   the invalid value default are both the None state), and `dynamic` for a value that is not known
 *   until the template is rendered
 * @see https://html.spec.whatwg.org/multipage/scripting.html#attr-template-shadowrootmode
 */
function getShadowRootModeState<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: MLElement<T, O>,
): 'open' | 'closed' | 'none' | 'dynamic' {
	const attr = template.getAttributeNode('shadowrootmode');
	if (!attr || attr.isAbsent) {
		return 'none';
	}
	if (attr.isDynamicValue) {
		return 'dynamic';
	}
	const value = attr.value.toLowerCase();
	return value === 'open' || value === 'closed' ? value : 'none';
}

/**
 * The mode of the declarative shadow root that a `template` element asks for.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param template - An element
 * @returns `open` or `closed`, or `null` when it is not an HTML `template` element, the
 *   attribute is missing or invalid, or its value is dynamic
 */
export function getDeclarativeShadowRootMode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: MLElement<T, O>,
): 'open' | 'closed' | null {
	if (!isHTMLTemplateElement(template)) {
		return null;
	}
	const state = getShadowRootModeState(template);
	return state === 'open' || state === 'closed' ? state : null;
}

/**
 * The element that the HTML parser makes the shadow host of a `template` element: its parent in
 * the output, where what the engine renders away (see {@link isTransparent}) is skipped. It is the
 * parent in the output of any node, so it is the host a light child is a child of.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param template - A `template` element, or any node whose parent in the output is wanted
 * @returns The element, or `null` when the file has none above the node
 */
export function getShadowHost<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: MLNode<T, O>,
): MLElement<T, O> | null {
	let node = template.syntacticalParentNode;
	while (node) {
		if (node.is(node.DOCUMENT_NODE) || node.is(node.DOCUMENT_FRAGMENT_NODE)) {
			return null;
		}
		if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersElsewhere) {
			return null;
		}
		if (!isTransparent(node) && node.is(node.ELEMENT_NODE)) {
			return node;
		}
		node = node.syntacticalParentNode;
	}
	return null;
}

/**
 * Whether the host can have a shadow root, judged by what the markup says.
 *
 * @param host - The parent element of a `template` element
 * @returns `true` or `false`, and `null` for an element that is not what it is written as (a
 *   component whose output is not known)
 * @see https://dom.spec.whatwg.org/#concept-attach-a-shadow-root
 */
function canBeShadowHost<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): boolean | null {
	if (host.elementType === 'authored' && host.pretenderContext?.type !== 'pretender') {
		return null;
	}
	if (host.namespaceURI !== HTML_NAMESPACE) {
		return false;
	}
	const name = host.localName;
	return SHADOW_HOST_NAMES.has(name) || isPotentialCustomElementName(name);
}

/**
 * Whether an element keeps the children written in it as its own children (its light DOM), wherever its pretender says
 * that it renders them: a custom element. In a language that resolves its name to a component (Vue,
 * `MLDocument#componentNameVariants`), it is taken for one, as it is what a pretender is for.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns `true` if the children written in the element are its children in the DOM
 */
export function keepsLightChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	return el.elementType === 'web-component' && !el.ownerMLDocument.componentNameVariants;
}

/**
 * Whether the children written in `host` are its children in the output, so that a `template`
 * among them is parsed in it. A pretended component renders them in the element it pretends to
 * be only when it neither drops them (`slots: null`) nor puts them in a slot wrapper; a custom
 * element keeps them in its light DOM. This is the same placement as the rendered parent
 * `MLElement` gives a child for its namespace.
 *
 * @param host - The parent element of a `template` element
 * @returns `false` when the component places the children elsewhere or not at all
 */
function rendersChildrenInItself<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): boolean {
	const context = host.pretenderContext;
	if (context?.type !== 'pretender' || keepsLightChildren(host)) {
		return true;
	}
	if (context.as.childNodes.length === 0) {
		return false;
	}
	return !context.slotContent || context.slotContent.wrapper === context.as;
}

/**
 * The `template` elements that sit in the output under the host, in tree order,
 * seen through what the engine renders away.
 *
 * @param host - A shadow host candidate
 * @param end - The `template` to stop before. Nothing is asked of it: whether it is an HTML one may be what is being decided
 * @yields The `template` elements, which are HTML ones
 * @returns Whether it stopped at `end`
 */
function* getTemplatesOfHost<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	end?: MLElement<T, O>,
): Generator<MLElement<T, O>, boolean> {
	for (const child of host.getPureChildNodes()) {
		if (child === end) {
			return true;
		}
		if (isTransparent(child)) {
			if (yield* getTemplatesOfHost(child, end)) {
				return true;
			}
			continue;
		}
		if (child.is(child.ELEMENT_NODE) && isHTMLTemplateElement(child)) {
			yield child;
		}
	}
	return false;
}

/**
 * Whether a declarative shadow root is attached to the parent of a `template` element, by what
 * the HTML parser does with the start tag of `template` and what the DOM does to attach a shadow
 * root: the mode is `open` or `closed` (ASCII case-insensitive), the parent is an HTML element with
 * a valid shadow host name (a valid custom element name, or one of the names the DOM lists), and no
 * earlier `template` of the same parent has attached one.
 *
 * The file is taken as parsed as a document that was served, so declarative shadow roots are
 * allowed. The parser would not attach one to the top level of a fragment parsed through `innerHTML`,
 * but whether a file is that is not something its markup says.
 *
 * Can't be detected: a custom element definition may disable the shadow root (`disable shadow`),
 * which only the script that defines the element tells. It is taken as not disabled.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param template - An element
 * @returns The state. An element that is not an HTML `template` element is `not-attached`
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
 * @see https://dom.spec.whatwg.org/#concept-attach-a-shadow-root
 */
export function getDeclarativeShadowRootAttachment<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: MLElement<T, O>,
): DeclarativeShadowRootAttachment {
	return isHTMLTemplateElement(template) ? decideAttachment(template) : 'not-attached';
}

/** {@link getDeclarativeShadowRootAttachment} of an element that is a `template` when the HTML parser reads it */
function decideAttachment<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: MLElement<T, O>,
): DeclarativeShadowRootAttachment {
	const mode = getShadowRootModeState(template);
	if (mode === 'none') {
		return 'not-attached';
	}
	const host = getShadowHost(template);
	if (!host || !rendersChildrenInItself(host)) {
		return 'unknown';
	}
	const hostCheck = canBeShadowHost(host);
	if (hostCheck === false) {
		return 'not-attached';
	}
	if (hostCheck === null || mode === 'dynamic') {
		return 'unknown';
	}

	// The first `template` that asks for a shadow root and can have one takes the host.
	let undecided = false;
	for (const earlier of getTemplatesOfHost(host, template)) {
		const earlierMode = getShadowRootModeState(earlier);
		if (earlierMode === 'none') {
			continue;
		}
		if (earlierMode === 'dynamic') {
			undecided = true;
			continue;
		}
		return 'not-attached';
	}
	return undecided ? 'unknown' : 'attached';
}

/**
 * The `template` element of a host whose declarative shadow root is attached, if there is one.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param host - An element
 * @returns The `template` element whose content is the shadow root of the host, or `null`
 */
export function getShadowRootTemplate<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): MLElement<T, O> | null {
	return (
		[...getTemplatesOfHost(host)].find(template => getDeclarativeShadowRootAttachment(template) === 'attached') ??
		null
	);
}

/**
 * The hosts whose references are forwarded to the element: when the element is the one that the reference target of its
 * shadow root names, a reference to the host (`<label for>` of the host) is a reference to the element, and so on up
 * when the host is itself the target of the shadow root it is in. The nearest host is first.
 *
 * An empty `shadowrootreferencetarget` finds no element and a dynamic one is not known, so neither forwards.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element that may be the reference target
 * @returns The hosts, nearest first; empty when none forwards to the element
 * @see https://github.com/whatwg/html/pull/10995
 */
export function getReferenceForwardingHosts<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): readonly MLElement<T, O>[] {
	const hosts: MLElement<T, O>[] = [];
	let current = el;
	for (;;) {
		const root = current.getRootNode();
		if (!isShadowRoot<MLElement<T, O>>(root)) {
			return hosts;
		}
		const shadowRoot = root as unknown as MLShadowRoot<T, O>;
		const target = shadowRoot.referenceTarget;
		// The element that the shadow root finds by the ID, not another element that has the same ID
		if (!target || shadowRoot.getElementById(target) !== current) {
			return hosts;
		}
		// The host is in a tree above the one of the shadow root, so the walk ends at a document
		hosts.push(root.host);
		current = root.host;
	}
}

/**
 * The string that the DOM has for an attribute: its value (`MLAttr#value`, with the character references of the
 * markup decoded, so that `a&#x62;` is `ab`), or null when it is not known.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param attr - An attribute, or `null` for one that is missing
 * @param value - A part of the value of the attribute (one token of a list); the whole value by default
 * @returns The string, or `null` when the attribute is missing, a directive, or its value is not known
 *   until it is rendered (a dynamic value)
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */
export function getDOMValue<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<T, O> | null | undefined,
	value?: string,
): string | null {
	if (!attr || attr.isDynamicValue || attr.isDirective) {
		return null;
	}
	// `MLAttr#value` is the value the DOM has (its character references decoded)
	return value ?? attr.value;
}
