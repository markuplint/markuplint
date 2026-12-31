import type {
	MLASTChildNode,
	MLASTDocument,
	MLASTElement,
	MLASTNode,
	MLASTText,
	NamespaceURI,
} from '@markuplint/ml-ast';

import type { NamespaceSubject, TemplateLanguage, TemplateNode } from '@markuplint/parser-utils';
import {
	UNKNOWN_ELEMENT_NAME,
	decodeValueOf,
	getEncoding,
	getNamespaceBelow,
	hasNamedRoot,
	readTemplate,
} from '@markuplint/parser-utils';
import { keepsWhiteSpaceOfAstro, readText } from '@markuplint/shared';

import { parser } from './parser.js';
import { isBundled } from './to-nodes.js';

/**
 * Result of scanning a single component file for its root element information.
 */
export interface ComponentScanResult {
	readonly rootElement: string | null;
	readonly attrs: readonly ComponentScanAttr[];
	readonly hasSlots: boolean;
	readonly slotWrappers?: readonly ComponentScanSlotWrapper[];
	readonly rootContents?: readonly ComponentScanContent[];
	readonly roots?: readonly TemplateNode[];
	readonly scriptSource?: ComponentScanScriptSource;
	readonly spreads?: readonly string[];
	readonly namespace?: 'svg';
	readonly line?: number;
	readonly col?: number;
}

/**
 * An attribute extracted from an element of a component: a static one with its value, or
 * a `dynamic` one whose value is an expression.
 */
export interface ComponentScanAttr {
	readonly name: string;
	readonly value?: string;
	/** The attribute is present and its value is an expression, unknown at scan time. `value` is omitted. */
	readonly dynamic?: true;
	/** The source of the expression of a `dynamic` attribute that is written as one expression. */
	readonly expression?: string;
}

/**
 * A direct child of an element that wraps a slot. A native element is itself
 * (its own content is not tracked), the slot is its position, and anything
 * else (an expression, a block, a component) is unknown content.
 */
export type ComponentScanContent =
	| { readonly element: string; readonly attrs?: readonly ComponentScanAttr[] }
	| { readonly slot: true }
	| { readonly dynamic: true };

/**
 * An element that directly wraps a slot. A component has no `attrs` and no
 * `contents`: what it renders is unknown.
 */
export interface ComponentScanSlotWrapper {
	readonly element: string;
	readonly isRoot: boolean;
	readonly attrs: readonly ComponentScanAttr[];
	readonly contents: readonly ComponentScanContent[];
	/** The namespace of the element when the elements between it and the root element decide it. */
	readonly namespace?: NamespaceURI;
}

/**
 * A script/ESM source block extracted from a component file.
 */
export interface ComponentScanScriptSource {
	readonly content: string;
	readonly offset: number;
}

function extractComponentInfo(
	doc: MLASTDocument,
): Omit<ComponentScanResult, 'hasSlots' | 'slotWrappers' | 'rootContents' | 'scriptSource'> | null {
	const root = findRoot(doc);
	if (!root) {
		return null;
	}

	// The parser says the root is authored, yet its name is not the one of a component
	// (`component`, `slot` of Vue): it renders what it is given, so there is no element
	// to pretend to be. `pretenders` would otherwise emit that name as the target, and
	// nothing tells it from the name of an element. What a component's name is, is the
	// parser's rule (`Parser#isComponentName`).
	if (root.elementType === 'authored' && !parser.isComponentName(root.nodeName)) {
		return null;
	}

	const spreads = extractSpreads(root);
	return {
		rootElement: root.nodeName,
		attrs: extractAttrs(root),
		...(spreads.length > 0 ? { spreads } : {}),
		namespace: root.namespace === 'http://www.w3.org/2000/svg' ? 'svg' : undefined,
		line: root.line,
		col: root.col,
	};
}

const SPREAD = /^\{\s*\.\.\.([\s\S]*)\}$/;

/**
 * The expressions of `{...expr}`, which gives the element the attributes of an object
 * (`{...Astro.props}` is what the component receives).
 */
function extractSpreads(el: MLASTElement): string[] {
	return el.attributes.flatMap(attr => {
		const expression = attr.type === 'spread' ? SPREAD.exec(attr.raw.trim())?.[1]?.trim() : undefined;
		return expression ? [expression] : [];
	});
}

/** The `<slot>` of Astro renders no element (`isFragment`). One in an element with `is:raw` is an element of HTML. */
function isSlotNode(n: MLASTChildNode): boolean {
	return n.type === 'starttag' && n.nodeName === 'slot' && n.isFragment;
}

function detectSlots(doc: MLASTDocument): boolean {
	return doc.nodeList.some(n => n.type !== 'doctype' && isSlotNode(n));
}

function findRoot(doc: MLASTDocument): MLASTElement | undefined {
	return doc.nodeList.find(
		(n): n is MLASTElement => n.type === 'starttag' && n.depth === 0 && !n.isFragment && !isBundledElement(n),
	);
}

function isBundledElement({ nodeName, attributes }: MLASTElement): boolean {
	return isBundled(
		nodeName,
		attributes.map(attr => (attr.type === 'attr' ? attr.nodeName : null)),
	);
}

function isElement(n: MLASTChildNode): n is MLASTElement {
	return n.type === 'starttag';
}

// The parser flags every `prefix:name` as a directive, including the XML namespaces of SVG
const XML_NAMESPACED = /^(?:xlink|xml|xmlns):/;

/**
 * An attribute whose value is an expression (`type={kind}`, the shorthand `{type}`, or a
 * template literal) is an attribute the element has, and it is `dynamic`. A template literal without braces
 * (`` id=`a-${b}` ``) has no `expression`. The directives
 * (`class:list`, `set:html`, `client:load`, and so on) are not attributes by name and are left out.
 */
function extractAttrs(el: MLASTElement): ComponentScanAttr[] {
	const attrs: ComponentScanAttr[] = [];
	for (const attr of el.attributes) {
		if (attr.type !== 'attr') {
			continue;
		}
		if (attr.name.raw === '') {
			if (attr.potentialName) {
				// The shorthand `{type}` is `type={type}`
				addAttr(attrs, { name: attr.potentialName, dynamic: true, expression: attr.potentialName });
			}
			continue;
		}
		if ((attr.isDirective || attr.nodeName.includes(':')) && !XML_NAMESPACED.test(attr.nodeName)) {
			continue;
		}
		const value = attr.value.raw;
		if (attr.isDynamicValue && attr.startQuote.raw === '' && value.startsWith('`')) {
			addAttr(attrs, { name: attr.nodeName, dynamic: true });
		} else if (attr.isDynamicValue) {
			// An expression that the parser kept apart from its quotes is `potentialValue`
			const expression = (attr.potentialValue ?? value).trim();
			addAttr(attrs, { name: attr.nodeName, dynamic: true, ...(expression === '' ? {} : { expression }) });
		} else if (value === '') {
			addAttr(attrs, { name: attr.nodeName });
		} else {
			addAttr(attrs, { name: attr.nodeName, value: decodeValueOf(value, el, parser) });
		}
	}
	return attrs;
}

/**
 * One name written in two forms (`class="btn" :class="x"`) is one attribute: dynamic
 * when any of the forms is, in the position of the first. It is not one expression any
 * more, so it has no `expression`.
 */
function addAttr(attrs: ComponentScanAttr[], attr: ComponentScanAttr) {
	const index = attrs.findIndex(existing => existing.name === attr.name);
	const existing = attrs[index];
	if (!existing) {
		attrs.push(attr);
	} else if (existing.dynamic || attr.dynamic) {
		attrs[index] = { name: attr.name, dynamic: true };
	}
}

function containsSlot(n: MLASTChildNode): boolean {
	return isSlotNode(n) || ('childNodes' in n && n.childNodes.some(child => containsSlot(child)));
}

/**
 * The nearest element above the node. Blocks, fragments and `<template>` are
 * looked through: they are not elements the component renders.
 */
function findWrapper(n: MLASTChildNode, nodes: ReadonlyMap<string, MLASTChildNode>): MLASTElement | null {
	let current = n.parentNodeUuid ? nodes.get(n.parentNodeUuid) : undefined;
	while (current) {
		if (isElement(current) && !current.isFragment && current.nodeName !== 'template') {
			return current;
		}
		current = current.parentNodeUuid ? nodes.get(current.parentNodeUuid) : undefined;
	}
	return null;
}

/**
 * The names of the elements from the child of `root` down to `el`, for the namespace of `el`
 * (`getNamespaceBelow`). A component is `null`, as it does not enter a namespace by its name.
 */
function getNamesBelow(
	el: MLASTElement,
	root: MLASTElement,
	nodes: ReadonlyMap<string, MLASTChildNode>,
): NamespaceSubject[] {
	const names: NamespaceSubject[] = [];
	let current: MLASTChildNode | undefined = el;
	while (current && current.uuid !== root.uuid) {
		if (isElement(current) && !current.isFragment && current.nodeName !== 'template') {
			names.unshift(getNamespaceSubject(current));
		}
		current = current.parentNodeUuid ? nodes.get(current.parentNodeUuid) : undefined;
	}
	return names;
}

function getNamespaceSubject(el: MLASTElement): NamespaceSubject {
	return el.elementType === 'authored' ? null : { name: el.nodeName, encoding: getEncoding(el) };
}

function isWithin(n: MLASTChildNode, root: MLASTElement, nodes: ReadonlyMap<string, MLASTChildNode>): boolean {
	let current: MLASTChildNode | undefined = n;
	while (current) {
		if (current.uuid === root.uuid) {
			return true;
		}
		current = current.parentNodeUuid ? nodes.get(current.parentNodeUuid) : undefined;
	}
	return false;
}

function extractContents(el: MLASTElement): ComponentScanContent[] {
	const entries: (ComponentScanContent | { readonly text: true })[] = [];
	for (const child of el.childNodes) {
		if (child.type === 'endtag' || child.type === 'comment') {
			continue;
		}
		if (child.type === 'text') {
			if (child.raw.trim() !== '') {
				entries.push({ text: true });
			}
			continue;
		}
		if (containsSlot(child)) {
			entries.push({ slot: true });
			continue;
		}
		if (child.type === 'psblock') {
			// Closing tags of blocks (`{/if}`) render nothing
			if (!child.nodeName.startsWith('#ps:/')) {
				entries.push({ dynamic: true });
			}
			continue;
		}
		if (isElement(child) && child.elementType === 'html' && child.nodeName !== 'template') {
			const attrs = extractAttrs(child);
			entries.push({ element: child.nodeName, ...(attrs.length > 0 ? { attrs } : {}) });
			continue;
		}
		entries.push({ dynamic: true });
	}
	// Text beside elements can still satisfy a content model (`<ruby>漢<rt>kan</rt></ruby>`),
	// so it is unknown content there. Text alone cannot be what a required child needs.
	const hasElement = entries.some(entry => 'element' in entry);
	const contents: ComponentScanContent[] = [];
	for (const entry of entries) {
		if (!('text' in entry)) {
			contents.push(entry);
			continue;
		}
		const last = contents.at(-1);
		if (hasElement && !(last && 'dynamic' in last)) {
			contents.push({ dynamic: true });
		}
	}
	return contents;
}

/**
 * Finds the element that directly wraps each slot inside the root element and
 * what surrounds the slots: the direct children of the root.
 */
function scanSlotContent(doc: MLASTDocument): Pick<ComponentScanResult, 'slotWrappers' | 'rootContents'> {
	const root = findRoot(doc);
	if (!root) {
		return {};
	}

	const nodes = new Map<string, MLASTChildNode>(
		doc.nodeList.filter((n): n is MLASTChildNode => n.type !== 'doctype').map(n => [n.uuid, n]),
	);
	const wrappers = new Map<string, MLASTElement>();
	for (const n of nodes.values()) {
		if (!isSlotNode(n)) {
			continue;
		}
		const wrapper = findWrapper(n, nodes);
		if (wrapper && isWithin(wrapper, root, nodes)) {
			wrappers.set(wrapper.uuid, wrapper);
		}
	}

	return {
		slotWrappers: [...wrappers.values()].map(wrapper => {
			const isNative = wrapper.elementType === 'html';
			const namespace = isNative
				? getNamespaceBelow(
						getNamespaceSubject(root),
						getNamesBelow(wrapper, root, nodes),
						parser.integrationPoints,
					)
				: null;
			return {
				element: wrapper.nodeName,
				isRoot: wrapper.uuid === root.uuid,
				attrs: isNative ? extractAttrs(wrapper) : [],
				contents: isNative ? extractContents(wrapper) : [],
				...(namespace ? { namespace } : {}),
			};
		}),
		rootContents: extractContents(root),
	};
}

/**
 * What a component is whose first root is in a block, or is one that code gives the name of: `roots` tell it, and there
 * is no `rootElement` for a reader that does not know them.
 */
function toUnnamedInfo(doc: MLASTDocument, roots: readonly TemplateNode[]): ReturnType<typeof extractComponentInfo> {
	const first = doc.nodeList.find(n => n.type === 'starttag' && !n.isFragment);
	return first && hasNamedRoot(roots) ? { rootElement: null, attrs: [], line: first.line, col: first.col } : null;
}

/** Whether the compiler leaves the white space of a text as it is written, by an element around it */
function isKeptAsWritten({ parentNodeUuid }: MLASTText, nodes: ReadonlyMap<string, MLASTNode>): boolean {
	let isDirectParent = true;
	for (let uuid = parentNodeUuid; uuid;) {
		const node = nodes.get(uuid);
		if (node?.type === 'starttag') {
			const { elementType, nodeName: name } = node;
			const isRaw = node.attributes.some(attr => attr.type === 'attr' && attr.nodeName === 'is:raw');
			if (keepsWhiteSpaceOfAstro({ elementType, name, isRaw }, isDirectParent)) {
				return true;
			}
		}
		// A text in the braces of an expression is not directly in the element around them
		isDirectParent = false;
		uuid = node && 'parentNodeUuid' in node ? node.parentNodeUuid : null;
	}
	return false;
}

/**
 * How Astro writes what a component renders.
 */
function createLanguage(doc: MLASTDocument): TemplateLanguage {
	const nodes = new Map(doc.nodeList.map(node => [node.uuid, node]));

	return {
		getAttrs: extractAttrs,
		getSpreads: extractSpreads,
		isComponent: el => el.elementType === 'authored',
		readsText: node =>
			isKeptAsWritten(node, nodes)
				? undefined
				: readText(node.raw, 'astro')
						.map(({ text }) => text)
						.join(''),
		replacesContents: el =>
			el.attributes.some(attr => attr.type === 'attr' && (attr.isInnerHTML || attr.isTextContent)),
		readNode(node, next, read) {
			if (node.type === 'starttag') {
				return isBundledElement(node) ? [] : undefined;
			}
			if (node.nodeName !== EXPRESSION) {
				return;
			}
			if (!node.isFragment) {
				// The rest of the expression that is before it
				return [];
			}
			const { code, values } = splitExpression(node, next, doc, nodes);
			// An expression of which one element names a slot is passed to it as a whole
			const isPassed = typeof node.slotTarget === 'string';
			return [{ code, nodes: values.map(value => read(value, isPassed)) }];
		},
	};
}

const EXPRESSION = '#ps:MustacheTag';

/**
 * Splits an expression into the pieces of its code, and the markup between each two of them. What is written side by side is
 * one value of the expression.
 *
 * @param node - The start of the expression, which has the markup
 * @param next - The node after it, which is the end of the expression if there is markup in it
 * @param doc - The document that has them
 * @param nodes - Its nodes, by their identifiers
 * @returns The pieces of the code, one more than there are values
 */
function splitExpression(
	node: MLASTChildNode & { readonly childNodes: readonly MLASTChildNode[] },
	next: MLASTChildNode | undefined,
	doc: MLASTDocument,
	nodes: ReadonlyMap<string, MLASTNode>,
): { readonly code: readonly string[]; readonly values: readonly (readonly MLASTChildNode[])[] } {
	const closing = next?.type === 'psblock' && next.nodeName === EXPRESSION && !next.isFragment ? next : node;
	const code: string[] = [];
	const values: MLASTChildNode[][] = [];
	let offset = node.offset + 1;
	for (const child of node.childNodes) {
		if (child.type === 'endtag') {
			continue;
		}
		const between = doc.raw.slice(offset, child.offset);
		const value = values.at(-1);
		if (value && /^(?:\s|\/\*[\s\S]*?\*\/)*$/.test(between)) {
			value.push(child);
		} else {
			code.push(between);
			values.push([child]);
		}
		offset = getEnd(child, nodes);
	}
	code.push(doc.raw.slice(offset, getEnd(closing, nodes) - 1));
	return { code, values };
}

function getEnd(node: MLASTChildNode, nodes: ReadonlyMap<string, MLASTNode>): number {
	if (node.nodeName === UNKNOWN_ELEMENT_NAME && 'childNodes' in node) {
		// It has no source of its own, so it ends where the last one in it does
		const last = node.childNodes.at(-1);
		if (last) {
			return getEnd(last, nodes);
		}
	}
	const endTag = node.type === 'starttag' && node.pairNodeUuid ? nodes.get(node.pairNodeUuid) : undefined;
	return (endTag ?? node).offset + (endTag ?? node).raw.length;
}

function extractAstroFrontmatter(source: string): ComponentScanScriptSource | null {
	const re = /^(?:\s*\n)?---\r?\n/;
	const startMatch = re.exec(source);
	if (!startMatch) {
		return null;
	}

	const contentStart = startMatch[0].length;
	const afterStart = source.slice(contentStart);
	const endRe = /\r?\n---\r?\n/;
	const endMatch = endRe.exec(afterStart);
	if (!endMatch) {
		return null;
	}

	return {
		content: afterStart.slice(0, endMatch.index),
		offset: contentStart,
	};
}

/**
 * An expression with markup in it, whose functions declare names for the markup, as the pieces of its code around the markup.
 * It has the shape of the type of the same name of `@markuplint/pretenders`, which this package cannot import (the scanner is
 * loaded by it dynamically); keep the two the same.
 */
export interface ComponentScanTemplateScope {
	readonly code: readonly string[];
}

function extractScopes(doc: MLASTDocument): ComponentScanTemplateScope[] {
	const nodes = new Map(doc.nodeList.map(node => [node.uuid, node]));
	const scopes: ComponentScanTemplateScope[] = [];
	// The next end of an expression among the siblings of a node, by their parent
	const ends = new Map<string | null, MLASTChildNode>();
	for (const node of doc.nodeList.toReversed()) {
		if (node.type !== 'psblock' || node.nodeName !== EXPRESSION) {
			continue;
		}
		if (!node.isFragment) {
			ends.set(node.parentNodeUuid, node);
		} else if (node.childNodes.length > 0) {
			scopes.push({ code: splitExpression(node, ends.get(node.parentNodeUuid), doc, nodes).code });
		}
	}
	return scopes;
}

/** Parses a source, or gives `null` for one that is not valid. */
function parse(sourceCode: string): MLASTDocument | null {
	try {
		return parser.parse(sourceCode);
	} catch (error: unknown) {
		if (error instanceof SyntaxError || (error instanceof Error && error.constructor.name === 'ParserError')) {
			return null;
		}
		throw error;
	}
}

/**
 * Component scanner for Astro component files.
 *
 * Parses an Astro component using markuplint's Astro parser, extracts the root
 * element at depth=0, detects static attributes, slot usage, and the
 * frontmatter block for import analysis.
 */
export const componentScanner = {
	scanComponent(sourceCode: string): ComponentScanResult | null {
		const doc = parse(sourceCode);
		if (!doc) {
			return null;
		}

		const roots = readTemplate(doc, createLanguage(doc));
		const info = extractComponentInfo(doc) ?? toUnnamedInfo(doc, roots);
		if (!info) {
			return null;
		}

		const hasSlots = detectSlots(doc);
		const scriptSource = extractAstroFrontmatter(sourceCode) ?? undefined;

		return { ...info, hasSlots, ...scanSlotContent(doc), roots, scriptSource };
	},

	extractScriptSource(sourceCode: string): ComponentScanScriptSource | null {
		return extractAstroFrontmatter(sourceCode);
	},

	extractTemplateScopes(sourceCode: string): ComponentScanTemplateScope[] {
		const doc = parse(sourceCode);
		return doc ? extractScopes(doc) : [];
	},
};
