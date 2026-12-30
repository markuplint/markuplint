import type {
	MLASTChildNode,
	MLASTDocument,
	MLASTElement,
	MLASTPreprocessorSpecificBlock,
	NamespaceURI,
} from '@markuplint/ml-ast';

import type { SvelteAwaitBlock } from './svelte-parser/index.js';

import type { NamespaceSubject, TemplateLanguage, TemplateNode } from '@markuplint/parser-utils';
import {
	decodeValueOf,
	getEncoding,
	getNamespaceBelow,
	hasNamedRoot,
	readTemplate,
	toSlot,
} from '@markuplint/parser-utils';
import { isFatalError } from '@markuplint/shared';

import { parser } from './parser.js';
import { svelteParse } from './svelte-parser/index.js';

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
	/** The content of the script of the module, when `content` is that of the instance */
	readonly module?: string;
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
 * (`{...rest}` is what the component receives and does not declare as props).
 */
function extractSpreads(el: MLASTElement): string[] {
	return el.attributes.flatMap(attr => {
		const expression = attr.type === 'spread' ? SPREAD.exec(attr.raw.trim())?.[1]?.trim() : undefined;
		return expression ? [expression] : [];
	});
}

/**
 * Slot usage can take several forms whose mapping to psblock node names is
 * not derivable from this code:
 * - Svelte 4: `<slot>` element (parsed as psblock `#ps:SlotElement`)
 * - Svelte 5: `{@render children()}` (parsed as psblock `#ps:RenderTag`)
 * - Standard `<slot>` elements
 */
function isSlotNode(n: MLASTChildNode): boolean {
	return (
		(n.type === 'starttag' && n.nodeName === 'slot' && n.writtenName === undefined) ||
		(n.type === 'psblock' && (n.nodeName === '#ps:SlotElement' || n.nodeName === '#ps:RenderTag'))
	);
}

function detectSlots(doc: MLASTDocument): boolean {
	return doc.nodeList.some(n => n.type !== 'doctype' && isSlotNode(n));
}

function findRoot(doc: MLASTDocument): MLASTElement | undefined {
	return doc.nodeList.find((n): n is MLASTElement => n.type === 'starttag' && n.depth === 0 && !n.isFragment);
}

function isElement(n: MLASTChildNode): n is MLASTElement {
	return n.type === 'starttag';
}

/**
 * An attribute whose value is an expression (`type={kind}`, the shorthand `{type}`, `bind:value`,
 * or `{}` inside a quoted value) is an attribute the element has, and it is `dynamic`. The other
 * directives (`on:`, `class:`, `use:`, and so on) are not attributes by name and are left out.
 */
const INTERPOLATION = /\{[^}]*\}/;
const DIRECTIVE = /^(bind|on|class|style|use|animate|transition|in|out|let):(.+)$/i;
// Bindings to a value of the element that is not an attribute (`bind:clientWidth`, `bind:this`)
const BINDING_WITHOUT_ATTRIBUTE = new Set([
	'group',
	'this',
	'clientwidth',
	'clientheight',
	'offsetwidth',
	'offsetheight',
	'contentrect',
	'contentboxsize',
	'borderboxsize',
	'devicepixelcontentboxsize',
	'innerhtml',
	'innertext',
	'textcontent',
	'naturalwidth',
	'naturalheight',
	'videowidth',
	'videoheight',
	'buffered',
	'seekable',
	'played',
	'seeking',
	'ended',
	'readystate',
	'duration',
	'currenttime',
	'paused',
]);

function extractAttrs(el: MLASTElement): ComponentScanAttr[] {
	const attrs: ComponentScanAttr[] = [];
	for (const attr of el.attributes) {
		if (attr.type !== 'attr') {
			continue;
		}
		// It gives the element its name (`writtenName`), and is not rendered
		if (attr.namesElement) {
			continue;
		}
		if (attr.name.raw === '') {
			if (attr.potentialName) {
				// The shorthand `{type}` is `type={type}`
				addAttr(attrs, { name: attr.potentialName, dynamic: true, expression: attr.potentialName });
			}
			continue;
		}
		const directive = DIRECTIVE.exec(attr.nodeName);
		if (directive) {
			const [, prefix, name] = directive;
			if (prefix?.toLowerCase() === 'bind' && name && !BINDING_WITHOUT_ATTRIBUTE.has(name.toLowerCase())) {
				addAttr(attrs, { name: name.toLowerCase(), dynamic: true });
			}
			continue;
		}
		const value = attr.value.raw;
		if (attr.isDynamicValue) {
			// `disabled="{false}"` is the expression `false` in quotes, which the parser keeps as `potentialValue`
			const expression = (attr.potentialValue ?? value).trim();
			addAttr(attrs, { name: attr.nodeName, dynamic: true, ...(expression === '' ? {} : { expression }) });
		} else if (INTERPOLATION.test(value)) {
			addAttr(attrs, { name: attr.nodeName, dynamic: true });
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

/** Svelte sets a property for these, and the content of the element with it */
const REPLACED_CONTENTS = /^(?:bind:)?(?:innerhtml|innertext|textcontent)$/i;

/**
 * How Svelte writes what a component renders.
 */
function createLanguage(doc: MLASTDocument): TemplateLanguage {
	const snippets = getSnippets(doc);
	/** The names that a render tag does not find a snippet of the file by: those of the parameters, and of what is read */
	const hidden: ReadonlySet<string>[] = [];
	let expansions = 0;

	return {
		getAttrs: extractAttrs,
		getSpreads: extractSpreads,
		isComponent: el => el.elementType === 'authored' && el.nodeName !== 'svelte:element',
		isNamedByCode: el => /^svelte:(?:component|element|self)$/.test(el.nodeName),
		replacesContents: el =>
			el.attributes.some(attr => attr.type === 'attr' && REPLACED_CONTENTS.test(attr.nodeName)),
		readNode(node, _next, read) {
			switch (node.nodeName) {
				case '#ps:ExpressionTag': {
					return [{ code: [node.raw.slice(1, -1)], nodes: [] }];
				}
				case '#ps:SlotElement': {
					const name = SLOT_NAME.exec(node.raw)?.slice(1).find(Boolean);
					return [toSlot(name ?? 'default', read(node.childNodes))];
				}
				case '#ps:snippet': {
					// One that is not given to a component is rendered where a render tag calls it
					return node.slotTarget === undefined
						? []
						: withParameters(getSnippetHead(node.raw)?.parameters, read(node.childNodes));
				}
				case '#ps:/snippet':
				case '#ps:ConstTag':
				case '#ps:DebugTag':
				case '#ps:DeclarationTag':
				case '#ps:SvelteBody':
				case '#ps:SvelteDocument':
				case '#ps:SvelteHead':
				case '#ps:SvelteWindow':
				case '#ps:TitleElement': {
					return [];
				}
				case '#ps:HtmlTag': {
					return [{ dynamic: true }];
				}
				case '#ps:RenderTag': {
					const code = RENDER.exec(node.raw)?.[1]?.trim() ?? '';
					const name = CALLED_NAME.exec(code)?.[1] ?? '';
					if (hidden.some(names => names.has(name))) {
						return [{ dynamic: true }];
					}
					const snippet = snippets.get(name);
					if (!snippet) {
						return [{ render: code }];
					}
					if (++expansions > MAX_EXPANSIONS) {
						return [{ dynamic: true }];
					}
					hidden.push(new Set([name, ...snippet.parameters.split(NO_IDENTIFIER)]));
					const contents = read(snippet.node.childNodes);
					hidden.pop();
					return withParameters(snippet.parameters, contents);
				}
			}
			return;
		},
		getScope(node) {
			const own = node.type === 'psblock' ? getBlockNames(node) : undefined;
			const constants = node.childNodes.map(child => getConstantNames(child));
			return [own, ...constants].filter(Boolean).join(' ') || undefined;
		},
		trimsTexts: true,
	};
}

/**
 * How many render tags are read as the snippet that they call. A snippet that calls another one twice renders twice as
 * much, and so on for each snippet that calls the one before.
 */
const MAX_EXPANSIONS = 1000;

const SLOT_NAME = /^<slot\b[^>]*?\sname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+))/;
const RENDER = /^\{\s*@render\b([\s\S]*)\}$/;
const NO_IDENTIFIER = /[^$\p{ID_Continue}\u200C\u200D]+/u;
const CALLED_NAME = /^([$\p{ID_Continue}\u200C\u200D]+)\s*(?:\?\.\s*)?\(/u;
const SNIPPET = /^\{\s*#snippet\s+([$\p{ID_Continue}\u200C\u200D]+)\s*(?:<[^(]*>\s*)?\(([\s\S]*)\)\s*\}/u;
/** What a block names: each item (`{#each items as item, i}`), or what a promise gives (`{#await p then v}`, `{:catch e}`) */
const BLOCK_NAMES = /^\{\s*(?:#each\b[\s\S]*\sas|(?:#await\b[\s\S]*\s|:)(?:then|catch))\s([\s\S]*)\}$/;
const CONSTANT = /^\{\s*(?:@const|const|let)\s([\s\S]*)\}$/;

function getBlockNames(node: MLASTPreprocessorSpecificBlock): string | undefined {
	return node.blockBehavior ? BLOCK_NAMES.exec(node.raw)?.[1] : undefined;
}

function getConstants(node: MLASTChildNode): string | undefined {
	return node.nodeName === '#ps:ConstTag' || node.nodeName === '#ps:DeclarationTag'
		? CONSTANT.exec(node.raw)?.[1]
		: undefined;
}

function getConstantNames(node: MLASTChildNode): string | undefined {
	return takeUntil(getConstants(node) ?? '', /=(?!>)/y) || undefined;
}

/** The code before the first place that a (sticky) pattern matches and that is in no brackets, or all of it. */
function takeUntil(code: string, end: RegExp): string {
	let depth = 0;
	for (let i = 0; i < code.length; i++) {
		end.lastIndex = i;
		if (depth === 0 && end.test(code)) {
			return code.slice(0, i);
		}
		depth += '([{'.includes(code[i]!) ? 1 : ')]}'.includes(code[i]!) ? -1 : 0;
	}
	return code;
}

/**
 * A function around that part of the template which declares, by its parameters or in it, what the template does for it: the
 * pieces of its code around the markup. It has the shape of the type of the same name of
 * `@markuplint/pretenders`, which this package cannot import (the scanner is loaded by it dynamically); keep the two the same.
 */
export interface ComponentScanTemplateScope {
	readonly code: readonly string[];
}

/**
 * The names of the blocks, of the constants, of the parameters of the snippets, and of what a slot gives (`let:item`), which
 * Svelte 5 has as well for a component of Svelte 4 (https://svelte.dev/docs/svelte/legacy-slots#Passing-data-to-slotted-content).
 */
function extractScopes({ nodeList }: MLASTDocument): ComponentScanTemplateScope[] {
	return nodeList.flatMap(node => {
		if (node.type === 'psblock') {
			// The key of an `#each` comes after the names: `item, index (item.id)`
			const ofBlock = takeUntil(getBlockNames(node) ?? '', /\(/y);
			const constants = getConstants(node);
			return [
				...[ofBlock, getSnippetHead(node.raw)?.parameters].flatMap(names => (names ? [toScope(names)] : [])),
				...(constants ? [{ code: [`() => { let ${constants}; return `, ' }'] }] : []),
			];
		}
		return node.type === 'starttag'
			? node.attributes.flatMap(attr => {
					const [, name] = (attr.type === 'attr' && /^let:(.+)$/.exec(attr.nodeName)) || [];
					return name && attr.type === 'attr' ? [toScope(attr.value.raw || name)] : [];
				})
			: [];
	});
}

const toScope = (parameters: string): ComponentScanTemplateScope => ({
	code: [`(${parameters}) => `, ''],
});

function withParameters(parameters: string | undefined, contents: readonly TemplateNode[]): readonly TemplateNode[] {
	return parameters && contents.length > 0 ? [{ scope: parameters, contents }] : contents;
}

type Snippet = { readonly node: MLASTPreprocessorSpecificBlock; readonly parameters: string };

/**
 * The snippets of the file that are not given to a component, by their name. A name that several of them have is not
 * here, as where each of them is seen is not read.
 */
function getSnippets(doc: MLASTDocument): ReadonlyMap<string, Snippet> {
	const snippets = new Map<string, Snippet | null>();
	for (const node of doc.nodeList) {
		const head = node.type === 'psblock' && node.nodeName === '#ps:snippet' ? getSnippetHead(node.raw) : undefined;
		if (head && node.type === 'psblock' && node.slotTarget === undefined) {
			snippets.set(head.name, snippets.has(head.name) ? null : { node, parameters: head.parameters });
		}
	}
	return new Map([...snippets].flatMap(([name, snippet]) => (snippet ? [[name, snippet] as const] : [])));
}

function getSnippetHead(raw: string): { readonly name: string; readonly parameters: string } | undefined {
	const [, name, parameters] = SNIPPET.exec(raw) ?? [];
	return name === undefined || parameters === undefined ? undefined : { name, parameters };
}

/** A comment, or a script with its start tag (attributes can have a `>`: `generics="T extends List<string>"`) and content. */
const SCRIPT =
	/<!--[\s\S]*?(?:-->|$)|<script(?=[\s>])((?:[^>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*)(?:$|>([\s\S]*?)(?:$|<\/script\s*>))/gi;

/** `module` of Svelte 5, and `context="module"` of Svelte 4 (https://svelte.dev/docs/svelte/svelte-files#script-module). */
const IS_MODULE = /(?:^|\s)(?:module(?=\s|=|$)|context\s*=\s*["']?module(?=["'\s]|$))/i;

/**
 * Extracts the script of the instance, with that of the module beside it, or the latter alone when there is no other.
 */
function extractSvelteScript(source: string): ComponentScanScriptSource | null {
	let instance: ComponentScanScriptSource | null = null;
	let moduleBlock: ComponentScanScriptSource | null = null;
	for (const match of source.matchAll(SCRIPT)) {
		const [whole, attributes, content] = match;
		if (attributes === undefined || content === undefined || !/<\/script\s*>$/i.test(whole)) {
			continue;
		}
		const block = { content, offset: match.index + '<script>'.length + attributes.length };
		// The values of the other attributes are not looked at (`lang="ts"`, `generics="module"`)
		if (IS_MODULE.test(attributes.replaceAll(/\b(\w+)\s*=\s*(?:"[^"]*"|'[^']*')/g, keepContext))) {
			moduleBlock ??= block;
		} else {
			instance ??= block;
		}
	}
	return instance && moduleBlock ? { ...instance, module: moduleBlock.content } : (instance ?? moduleBlock);
}

/** Drops the values of the attributes but `context`, so that `generics="module"` is not taken for the attribute `module`. */
const keepContext = (attribute: string, name: string) => (name.toLowerCase() === 'context' ? attribute : name + '=');

/**
 * An expression of the template that is read as script, with the pattern that binds its result:
 * the `import('./C.svelte')` of `{#await import('./C.svelte') then { default: C }}`, as the source
 * text of each.
 *
 * It has the shape of the type of the same name of `@markuplint/pretenders`
 * (`ComponentScanner#extractTemplateImports`), which this package cannot import (the scanner is
 * loaded by it dynamically); keep the two the same.
 */
export interface ComponentScanTemplateImport {
	readonly expression: string;
	/** The pattern of the `then` of the block (`{ default: C }`, `m`); absent when the block has none */
	readonly value?: string;
}

/**
 * The source text of a node of the script AST that Svelte parses an expression or a pattern of the
 * template into. The types of its nodes (`estree`) do not declare the offsets, though the parser
 * (acorn) sets them on every node.
 */
function textOf(source: string, node: object): string {
	const { start, end } = node as { readonly start: number; readonly end: number };
	return source.slice(start, end);
}

/**
 * The `#await` blocks of the template, in source order, wherever they are (in another block, an
 * element, a component, a snippet). Svelte documents `{#await import('./C.svelte') then { default: C }}`
 * as the way to render a component lazily (https://svelte.dev/docs/svelte/await), and the script block
 * does not hold it: whatever the expression of a block is, it is returned as written, and the
 * reader decides whether it loads a module.
 */
function extractAwaitBlocks(source: string): ComponentScanTemplateImport[] {
	// A source with no `{#await` has none, and is not parsed a second time for that
	if (!/\{\s*#await\b/.test(source)) {
		return [];
	}

	let nodes: unknown;
	try {
		nodes = svelteParse(source);
	} catch (error: unknown) {
		if (isFatalError(error)) {
			throw error;
		}
		// The source is not Svelte (the compiler reports it as an `Error` of its own),
		// which `scanComponent` reports as no component
		return [];
	}

	const found: [start: number, block: ComponentScanTemplateImport][] = [];
	const visit = (node: unknown) => {
		if (Array.isArray(node)) {
			for (const child of node) {
				visit(child);
			}
			return;
		}
		if (typeof node !== 'object' || node === null) {
			return;
		}
		const block = node as Partial<SvelteAwaitBlock>;
		if (block.type === 'AwaitBlock' && block.expression) {
			const { value } = block;
			found.push([
				(block as { readonly start: number }).start,
				{
					expression: textOf(source, block.expression),
					...(value ? { value: textOf(source, value) } : {}),
				},
			]);
		}
		for (const child of Object.values(node)) {
			visit(child);
		}
	};
	visit(nodes);

	return found.toSorted(([a], [b]) => a - b).map(([, block]) => block);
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
 * Component scanner for Svelte component files.
 *
 * Parses a Svelte component using markuplint's Svelte parser, extracts the root
 * element at depth=0, detects static attributes, slot/render usage, and the
 * `<script>` block for import analysis.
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
		const scriptSource = extractSvelteScript(sourceCode) ?? undefined;

		return { ...info, hasSlots, ...scanSlotContent(doc), roots, scriptSource };
	},

	extractScriptSource(sourceCode: string): ComponentScanScriptSource | null {
		return extractSvelteScript(sourceCode);
	},

	extractTemplateImports(sourceCode: string): ComponentScanTemplateImport[] {
		return extractAwaitBlocks(sourceCode);
	},

	extractTemplateScopes(sourceCode: string): ComponentScanTemplateScope[] {
		const doc = parse(sourceCode);
		return doc ? extractScopes(doc) : [];
	},
};
