import type {
	IntegrationPoints,
	MLASTElement,
	MLASTNodeTreeItem,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	NamespaceURI,
} from '@markuplint/ml-ast';

import { asciiLowerCase, decodeAttrValue } from '@markuplint/shared';

import { isSVGOnlyElement } from './decision.js';

/**
 * Determines the namespace URI for a node based on its tag name and parent node context.
 * Handles namespace transitions between HTML, SVG, and MathML
 * (e.g., entering `<svg>` switches to SVG namespace, `<foreignObject>` switches back to HTML).
 *
 * A preprocessor block (`{#if}`, `{…}` of JSX) is no element of the output, so what is in one is a child of the element
 * around it.
 *
 * @param currentNodeName - The tag name of the current node, or null for anonymous nodes and
 *   for an authored element (a component), which does not enter a namespace by its name
 * @param parentNode - The parent node in the AST, or null for root-level nodes
 * @param integrationPoints - Which integration points the language follows (see {@link getChildNamespace})
 * @returns The resolved namespace URI for the node
 */
export function getNamespace(
	currentNodeName: string | null,
	parentNode: MLASTParentNode | null,
	integrationPoints: IntegrationPoints = 'html',
): NamespaceURI {
	let holder = parentNode;
	while (holder?.type === 'psblock') {
		holder = holder.parentNode ?? null;
	}
	return getChildNamespace(
		currentNodeName,
		getParentNamespace(holder),
		// A component (`<Title>`, `<ForeignObject>`) is no integration point, whatever its name
		holder && 'elementType' in holder && holder.elementType === 'authored' ? null : (holder?.nodeName ?? null),
		getEncoding(holder),
		integrationPoints,
	);
}

/**
 * Determines the namespace URI for an element from its tag name and its parent element,
 * by the same transitions as {@link getNamespace}. For a caller that knows the parent's
 * name and namespace but has no AST node for it.
 *
 * The child of an integration point is processed as in HTML: the tree construction dispatcher processes a token by
 * the rules of the current insertion mode in HTML content when
 *
 * > If the adjusted current node is a MathML text integration point and the token is a start tag whose tag name is neither "mglyph" nor "malignmark"
 *
 * > If the adjusted current node is a MathML annotation-xml element and the token is a start tag whose tag name is "svg"
 *
 * > If the adjusted current node is an HTML integration point and the token is a start tag
 *
 * and the integration points are these:
 *
 * > A node is a MathML text integration point if it is one of the following elements:
 *
 * > A node is an HTML integration point if it is one of the following elements:
 *
 * > A MathML annotation-xml element whose start tag token had an attribute with the name "encoding" whose value was an ASCII case-insensitive match for "text/html"
 *
 * > A MathML annotation-xml element whose start tag token had an attribute with the name "encoding" whose value was an ASCII case-insensitive match for "application/xhtml+xml"
 *
 * The names are compared ASCII case-insensitively: the HTML parser lowercases a tag name (and adjusts the case of an
 * SVG name afterwards), and a parser that keeps the name as written (`<svg><foreignobject>` of a Vue template) means
 * the same element.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher
 * @see https://html.spec.whatwg.org/multipage/parsing.html#mathml-text-integration-point
 * @see https://html.spec.whatwg.org/multipage/parsing.html#html-integration-point
 * @param currentNodeName - The tag name of the element, or null to take the namespace its parent gives any element
 * @param parentNamespace - The namespace URI of the parent element (HTML at the top level)
 * @param parentNodeName - The tag name of the parent element, or null at the top level
 * @param parentEncoding - The `encoding` attribute of the parent element, which decides whether an `annotation-xml`
 *   is an HTML integration point (absent: it is not)
 * @param integrationPoints - Which integration points the language follows: those of the HTML parser, or only
 *   `foreignObject`, as the DOM builder of React (see `IntegrationPoints`)
 * @returns The resolved namespace URI for the element
 */
export function getChildNamespace(
	currentNodeName: string | null,
	parentNamespace: NamespaceURI,
	parentNodeName: string | null,
	parentEncoding?: string | null,
	integrationPoints: IntegrationPoints = 'html',
): NamespaceURI {
	const name = currentNodeName?.toLowerCase();
	const parent = parentNodeName?.toLowerCase() ?? '';
	let namespace = parentNamespace;
	if (integrationPoints === 'foreign-object') {
		// The name as the code writes it: `foreignObject` of the SVG namespace
		if (parentNamespace === 'http://www.w3.org/2000/svg' && parentNodeName === 'foreignObject') {
			namespace = 'http://www.w3.org/1999/xhtml';
		}
	} else if (parentNamespace === 'http://www.w3.org/2000/svg' && SVG_HTML_INTEGRATION_POINTS.has(parent)) {
		namespace = 'http://www.w3.org/1999/xhtml';
	} else if (parentNamespace === 'http://www.w3.org/1998/Math/MathML') {
		if (MATHML_TEXT_INTEGRATION_POINTS.has(parent) && name !== 'mglyph' && name !== 'malignmark') {
			namespace = 'http://www.w3.org/1999/xhtml';
		} else if (parent === 'annotation-xml') {
			if (name === 'svg') {
				return 'http://www.w3.org/2000/svg';
			}
			if (isHtmlEncoding(parentEncoding)) {
				namespace = 'http://www.w3.org/1999/xhtml';
			}
		}
	}
	if (namespace === 'http://www.w3.org/1999/xhtml' && name === 'svg') {
		return 'http://www.w3.org/2000/svg';
	} else if (namespace === 'http://www.w3.org/1999/xhtml' && name === 'math') {
		return 'http://www.w3.org/1998/Math/MathML';
	}
	return namespace;
}

/**
 * The HTML integration points of SVG (`foreignObject`, `desc`, `title`), by their names in lowercase.
 */
const SVG_HTML_INTEGRATION_POINTS: ReadonlySet<string> = new Set(['foreignobject', 'desc', 'title']);

/**
 * The MathML text integration points.
 */
const MATHML_TEXT_INTEGRATION_POINTS: ReadonlySet<string> = new Set(['mi', 'mo', 'mn', 'ms', 'mtext']);

/**
 * @param encoding - The value of the `encoding` attribute of an `annotation-xml`
 * @returns Whether it makes the `annotation-xml` an HTML integration point
 */
function isHtmlEncoding(encoding: string | null | undefined) {
	const value = encoding == null ? null : asciiLowerCase(encoding);
	return value === 'text/html' || value === 'application/xhtml+xml';
}

/**
 * An element between an ancestor and an element below it, for {@link getNamespaceBelow}: its tag name (null for a
 * component), or its tag name with its `encoding` attribute, which an `annotation-xml` needs.
 */
export type NamespaceSubject = string | null | { readonly name: string | null; readonly encoding: string | null };

/**
 * Determines the namespace URI of an element below an ancestor whose own namespace is not
 * known, such as the root of a component, which takes the namespace of where it is used.
 *
 * The elements between the ancestor and the element are not in the tree of the document (ml-core makes the element a
 * child of the ancestor), so the namespace is said here when they decide it. A name is taken in the namespaces that
 * define it: `title` in MathML or `mi` in SVG is not an element of that namespace.
 *
 * It is known once the ancestor or the elements between them cross a transition: an `svg`
 * or `math` is taken to enter its namespace, as it does from HTML, and the child of an integration point that is HTML
 * wherever it is (`foreignObject`, `desc` and `title`, which are HTML elements or SVG HTML integration points, and `mi`,
 * `mo`, `mn`, `ms` and `mtext`, which are HTML elements or MathML text integration points, and an `annotation-xml`
 * whose `encoding` is HTML) is HTML.
 *
 * @param ancestor - The ancestor (its tag name, or null for a component or fragment)
 * @param names - The elements from the child of the ancestor down to the element
 * @param integrationPoints - Which integration points the language follows (see {@link getChildNamespace})
 * @returns The namespace URI of the element, or null when it depends on where the ancestor is
 */
export function getNamespaceBelow(
	ancestor: NamespaceSubject,
	names: readonly NamespaceSubject[],
	integrationPoints: IntegrationPoints = 'html',
): NamespaceURI | null {
	let namespace = getEnteredNamespace(nameOf(ancestor));
	let parent: NamespaceSubject = ancestor;
	for (const subject of names) {
		const name = nameOf(subject);
		const parentName = nameOf(parent);
		if (namespace) {
			namespace = getChildNamespace(name, namespace, parentName, encodingOf(parent), integrationPoints);
		} else {
			namespace =
				getEnteredNamespace(name) ??
				(isHtmlBelowAnywhere(name, parentName, encodingOf(parent), integrationPoints)
					? 'http://www.w3.org/1999/xhtml'
					: null);
		}
		parent = subject;
	}
	return namespace;
}

function nameOf(subject: NamespaceSubject): string | null {
	return subject !== null && typeof subject === 'object' ? subject.name : subject;
}

function encodingOf(subject: NamespaceSubject): string | null {
	return subject !== null && typeof subject === 'object' ? subject.encoding : null;
}

/**
 * Whether an element is HTML below a parent of this name in HTML, in SVG and in MathML alike.
 */
function isHtmlBelowAnywhere(
	name: string | null,
	parentName: string | null,
	parentEncoding: string | null,
	integrationPoints: IntegrationPoints,
): boolean {
	if (integrationPoints === 'foreign-object') {
		return parentName === 'foreignObject';
	}
	const parent = parentName?.toLowerCase() ?? '';
	if (SVG_HTML_INTEGRATION_POINTS.has(parent)) {
		return true;
	}
	// An `annotation-xml` whose encoding is HTML: an HTML element in HTML, an HTML integration point in MathML
	if (parent === 'annotation-xml' && isHtmlEncoding(parentEncoding)) {
		return true;
	}
	const lower = name?.toLowerCase();
	return MATHML_TEXT_INTEGRATION_POINTS.has(parent) && lower !== 'mglyph' && lower !== 'malignmark';
}

/**
 * The namespace an element enters by its name from HTML, or null if it enters none.
 */
function getEnteredNamespace(name: string | null): NamespaceURI | null {
	const entered = getChildNamespace(name, 'http://www.w3.org/1999/xhtml', null);
	return entered === 'http://www.w3.org/1999/xhtml' ? null : entered;
}

/**
 * The `encoding` attribute of an element of the AST, which decides whether an `annotation-xml` is an HTML integration
 * point. A parser that cannot see an `annotation-xml` passes the result to {@link getNamespaceBelow}.
 *
 * @param node - A parent node of the AST
 * @returns The value of its `encoding` attribute, with its character references decoded, or null when it has none
 */
export function getEncoding(node: MLASTParentNode | null): string | null {
	if (!node || !('attributes' in node)) {
		return null;
	}
	for (const attr of node.attributes) {
		if (attr.type === 'attr' && asciiLowerCase(attr.name.raw) === 'encoding') {
			// A string in an expression container (`encoding={"text/html"}` of JSX) is the string; other code is not known
			if (attr.startQuote.raw === '{') {
				return /^(["'`])([^"'\\`]*)\1$/.exec(attr.value.raw.trim())?.[2] ?? null;
			}
			return decodeAttrValue(attr.value.raw).value;
		}
	}
	return null;
}

function getParentNamespace(parentNode: MLASTParentNode | null): NamespaceURI {
	if (!parentNode) {
		return 'http://www.w3.org/1999/xhtml';
	}
	if ('namespace' in parentNode && parentNode.namespace) {
		const ns = parentNode.namespace.trim();
		return ns === 'http://www.w3.org/1999/xhtml'
			? 'http://www.w3.org/1999/xhtml'
			: ns === 'http://www.w3.org/2000/svg'
				? 'http://www.w3.org/2000/svg'
				: ns === 'http://www.w3.org/1998/Math/MathML'
					? 'http://www.w3.org/1998/Math/MathML'
					: 'http://www.w3.org/1999/xhtml';
	}
	return getParentNamespace(parentNode.parentNode ?? null);
}

/**
 * Options controlling how {@link applyRootNamespace} determines and applies the
 * namespace URI of a component document's root elements and their descendants.
 */
export interface RootNamespaceOptions {
	/**
	 * Explicit root namespace (for example, from Svelte's `<svelte:options namespace="..." />`).
	 * When set, root-element inference is skipped.
	 */
	readonly namespace?: NamespaceURI | null;
	/** Which integration points the language follows (see {@link getChildNamespace}). */
	readonly integrationPoints?: IntegrationPoints;
	/**
	 * Returns whether a root-level element is excluded from the rendered root tree
	 * (for example, Astro's bundled `<style>` and `<script>` blocks).
	 */
	readonly isIgnoredRootElement?: (node: MLASTElement) => boolean;
	/**
	 * Returns whether a preprocessor block (and everything inside it) is outside the
	 * rendered root tree (for example, Svelte's `<svelte:head>`).
	 */
	readonly isIgnoredBlock?: (node: MLASTPreprocessorSpecificBlock) => boolean;
	/**
	 * Returns whether an element is a transparent wrapper whose children act as root
	 * elements (defaults to `node.isFragment`; Vue also includes `renderedAway` `<template>`).
	 */
	readonly isTransparentElement?: (node: MLASTElement) => boolean;
}

const HTML_NAMESPACE: NamespaceURI = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE: NamespaceURI = 'http://www.w3.org/2000/svg';

/**
 * Resolves the root namespace of a component's flattened node list and updates element
 * namespaces in place when the root is not HTML.
 *
 * A component file has no enclosing element in its own source, so {@link getNamespace}
 * starts every root element in HTML. When an explicit namespace is not given and every
 * rendered root element is SVG-only ({@link isSVGOnlyElement}), the component is treated
 * as rendering in SVG so attributes on elements such as `<g>` and `<path>` are checked
 * as inside `<svg>`, and descendants follow {@link getChildNamespace} from that root.
 *
 * @param nodeList - The flattened AST node list of a component document (updated in place)
 * @param options - Language-specific rules for explicit namespaces, transparent wrappers, and ignored nodes
 * @returns The resolved root namespace URI
 */
export function applyRootNamespace(
	nodeList: readonly MLASTNodeTreeItem[],
	options: RootNamespaceOptions = {},
): NamespaceURI {
	const integrationPoints = options.integrationPoints ?? 'html';
	const isTransparentElement = options.isTransparentElement ?? ((node: MLASTElement) => node.isFragment);

	const byUuid = new Map<string, MLASTNodeTreeItem>();
	for (const node of nodeList) {
		byUuid.set(node.uuid, node);
	}

	const isUnderIgnoredNode = (node: MLASTNodeTreeItem): boolean => {
		let current: MLASTNodeTreeItem | undefined = node;
		while (current) {
			if (current.type === 'psblock' && options.isIgnoredBlock?.(current)) {
				return true;
			}
			current =
				'parentNodeUuid' in current && current.parentNodeUuid ? byUuid.get(current.parentNodeUuid) : undefined;
		}
		return false;
	};

	const findEnclosingElement = (node: MLASTNodeTreeItem): MLASTElement | null => {
		let uuid = 'parentNodeUuid' in node ? node.parentNodeUuid : null;
		while (uuid) {
			const parent = byUuid.get(uuid);
			if (!parent) {
				return null;
			}
			if (parent.type === 'starttag') {
				return parent;
			}
			uuid = 'parentNodeUuid' in parent ? parent.parentNodeUuid : null;
		}
		return null;
	};

	const isAtRootLevel = (el: MLASTElement): boolean => {
		let holder = findEnclosingElement(el);
		while (holder) {
			if (!isTransparentElement(holder)) {
				return false;
			}
			holder = findEnclosingElement(holder);
		}
		return true;
	};

	let targetNamespace: NamespaceURI;
	if (options.namespace) {
		targetNamespace = options.namespace;
	} else {
		let hasRootElement = false;
		let allSvgOnly = true;
		for (const node of nodeList) {
			if (node.type !== 'starttag' || isUnderIgnoredNode(node) || !isAtRootLevel(node)) {
				continue;
			}
			if (isTransparentElement(node) || options.isIgnoredRootElement?.(node)) {
				continue;
			}
			hasRootElement = true;
			if (node.elementType === 'authored' || !isSVGOnlyElement(node.nodeName)) {
				allSvgOnly = false;
				break;
			}
		}
		targetNamespace = hasRootElement && allSvgOnly ? SVG_NAMESPACE : HTML_NAMESPACE;
	}

	if (targetNamespace === HTML_NAMESPACE) {
		return HTML_NAMESPACE;
	}

	const isInsideIgnoredRootElement = (el: MLASTElement): boolean => {
		if (!options.isIgnoredRootElement) {
			return false;
		}
		let current: MLASTElement | null = el;
		while (current) {
			if (isAtRootLevel(current) && !isTransparentElement(current) && options.isIgnoredRootElement(current)) {
				return true;
			}
			current = findEnclosingElement(current);
		}
		return false;
	};

	const resolved = new Map<string, NamespaceURI>();
	const resolveElement = (el: MLASTElement): NamespaceURI => {
		const cached = resolved.get(el.uuid);
		if (cached) {
			return cached;
		}
		const holder = findEnclosingElement(el);
		const namespace = holder
			? getChildNamespace(
					el.elementType === 'authored' ? null : el.nodeName,
					resolveElement(holder),
					holder.elementType === 'authored' ? null : holder.nodeName,
					getEncoding(holder),
					integrationPoints,
				)
			: el.elementType === 'authored' || isTransparentElement(el)
				? targetNamespace
				: getChildNamespace(el.nodeName, targetNamespace, null, null, integrationPoints);
		resolved.set(el.uuid, namespace);
		return namespace;
	};

	for (const node of nodeList) {
		if (node.type !== 'starttag' || isUnderIgnoredNode(node) || isInsideIgnoredRootElement(node)) {
			continue;
		}
		Object.assign(node, { namespace: resolveElement(node) });
	}

	return targetNamespace;
}
