import type { MLASTChildNode, MLASTDocument, MLASTElement, NamespaceURI } from '@markuplint/ml-ast';

import type { NamespaceSubject, TemplateLanguage, TemplateNode } from '@markuplint/parser-utils';
import { decodeValueOf, getEncoding, getNamespaceBelow, hasNamedRoot, readTemplate } from '@markuplint/parser-utils';

import { parser } from './parser.js';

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
	readonly hasSiblingRoots?: true;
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
	/**
	 * The `lang` attribute of the block as written (`tsx`, `ts`). The language a block is written in is
	 * the block's own declaration (https://vuejs.org/api/sfc-spec.html#pre-processors), which decides
	 * whether the script holds JSX. Absent when the block has none.
	 */
	readonly lang?: string;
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
		...(hasSiblingRoots(doc, root) ? { hasSiblingRoots: true as const } : {}),
		namespace: root.namespace === 'http://www.w3.org/2000/svg' ? 'svg' : undefined,
		line: root.line,
		col: root.col,
	};
}

/**
 * The expressions of `v-bind="expr"` (without an argument), which gives the element the
 * attributes of an object. `v-bind="$attrs"` is what the component receives and does not
 * declare as props.
 */
function extractSpreads(el: MLASTElement): string[] {
	return el.attributes.flatMap(attr =>
		attr.type === 'attr' && attr.nodeName === 'v-bind' && attr.value.raw.trim() !== ''
			? [attr.value.raw.trim()]
			: [],
	);
}

/**
 * Another root beside the root element: an element (`v-else-if` / `v-else` continue the
 * `v-if` before them and are not another root), text, or an interpolation such as `{{ x }}`.
 */
function hasSiblingRoots(doc: MLASTDocument, root: MLASTElement): boolean {
	return doc.nodeList.some(n => {
		if (n.uuid === root.uuid) {
			return false;
		}
		if (n.type === 'text' || n.type === 'psblock') {
			return n.depth === 0 && n.raw.trim() !== '';
		}
		return (
			n.type === 'starttag' &&
			n.depth === 0 &&
			!n.isFragment &&
			!n.attributes.some(attr => attr.type === 'attr' && /^v-else(?:-if)?$/.test(attr.nodeName))
		);
	});
}

function isSlotNode(n: MLASTChildNode): boolean {
	return n.type === 'starttag' && n.nodeName === 'slot' && n.writtenName === undefined;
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
 * A binding (`:type`, `v-bind:type`) is an attribute the element has, and its value is an
 * expression: it is `dynamic` under its own name. Event handlers, `v-bind` objects, the other
 * directives, and bindings without a name known here (modifiers, `[name]`) are not
 * attributes by name and are left out.
 */
const BINDING = /^(?:v-bind:|:)([^.[]+)$/;
const NOT_ATTRIBUTE = /^(?:v-|[@:.#])/;
const SPECIAL_PROPS = new Set(['key', 'ref', 'is']);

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
		const binding = BINDING.exec(attr.nodeName)?.[1]?.toLowerCase();
		if (binding) {
			if (!SPECIAL_PROPS.has(binding)) {
				const expression = attr.value.raw.trim();
				addAttr(attrs, { name: binding, dynamic: true, ...(expression === '' ? {} : { expression }) });
			}
			continue;
		}
		if (NOT_ATTRIBUTE.test(attr.nodeName)) {
			continue;
		}
		const value = attr.value.raw;
		if (value === '') {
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
		if (
			isElement(child) &&
			child.attributes.some(attr => attr.type === 'attr' && /^v-(?:if|else-if|else|for)$/.test(attr.nodeName))
		) {
			// Whether it exists, and how many times, is decided at render time
			entries.push({ dynamic: true });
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

const REPLACED_CONTENTS = /^(?:v-html|v-text|(?:v-bind:|[:.])?(?:inner-?html|inner-?text|text-?content)(?:\.\w+)*)$/i;
const LOOP = 'v-for';
const SLOT_PROPS = /^(?:v-slot(?:$|:)|#)/;

/**
 * How Vue writes what a component renders.
 */
const language: TemplateLanguage = {
	getAttrs: extractAttrs,
	getSpreads: extractSpreads,
	// A tag that is not one of HTML, SVG or MathML is resolved to a component (`<card />`, `<router-link>`). The `slot`
	// that is one of HTML has its name from a string
	isComponent: el =>
		el.elementType !== 'html' ||
		(!parser.isNativeTag(el.nodeName) && el.nodeName !== 'slot') ||
		!!getAttrValue(el, name => name === 'is')?.startsWith('vue:'),
	isNamedByCode: el => el.nodeName === 'component',
	replacesContents: el => getAttrValue(el, name => REPLACED_CONTENTS.test(name)) !== undefined,
	readNode: node =>
		node.nodeName === '#ps:vue-expression-container' ? [{ code: [node.raw.slice(2, -2)], nodes: [] }] : undefined,
	isRepeated: el => getAttrValue(el, name => name === LOOP) !== undefined,
	getScope(node) {
		if (node.type !== 'starttag') {
			return;
		}
		const [alias] = getAttrValue(node, name => name === LOOP)?.split(/\s(?:in|of)\s/) ?? [];
		return [alias, getAttrValue(node, name => SLOT_PROPS.test(name))].filter(Boolean).join(' ') || undefined;
	},
	removesWhiteSpace(raw, previous, next) {
		const isBesideComment = previous.type === 'comment' || next.type === 'comment';
		const isBetweenTags = [previous, next].every(n => n.type === 'comment' || n.type === 'starttag');
		return isBetweenTags && (isBesideComment || /[\n\r]/.test(raw));
	},
};

function getAttrValue(el: MLASTElement, matches: (name: string) => boolean): string | undefined {
	const attr = el.attributes.find(attr => attr.type === 'attr' && matches(attr.nodeName));
	return attr?.type === 'attr' ? attr.value.raw : undefined;
}

function extractVueScriptSetup(source: string): ComponentScanScriptSource | null {
	// The start tags are looked for one after another, up to one without an end, which goes on to the end of the file
	const match = [...source.matchAll(/<script\s[^>]*(?:>|$)/gi)].find(([tag]) => /\bsetup\b/i.test(tag));
	if (!match?.[0].endsWith('>')) {
		return null;
	}

	const startTag = match[0];
	const contentStart = match.index + startTag.length;

	const endTagRe = /<\/script\s*>/i;
	const remaining = source.slice(contentStart);
	const endMatch = endTagRe.exec(remaining);
	// An empty block is none to the compiler (`parse` of `@vue/compiler-sfc`), so the file has no setup
	if (!endMatch || remaining.slice(0, endMatch.index).trim() === '') {
		return null;
	}

	const lang = langOf(startTag);

	return {
		content: remaining.slice(0, endMatch.index),
		offset: contentStart,
		...(lang ? { lang } : {}),
	};
}

/**
 * The value of the `lang` attribute of a start tag. The attributes are read one by one, so that
 * ` lang='tsx'` inside the quoted value of another attribute is not one.
 *
 * `@markuplint/pretenders` reads the `lang` of the other `<script>` block with the same function
 * (`extractVueScript`), which it cannot import from here (a parser package is loaded by it
 * dynamically, never imported), so a change to one is a change to the other.
 */
function langOf(startTag: string): string | undefined {
	for (const [, name, double, single, bare] of startTag.matchAll(
		/\s([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
	)) {
		if (name?.toLowerCase() === 'lang') {
			return double ?? single ?? bare;
		}
	}
	return undefined;
}

/**
 * Component scanner for Vue SFC files.
 *
 * Parses a Vue component using markuplint's Vue parser, extracts the root
 * element at depth=0, detects static attributes, slot usage, and the
 * `<script setup>` block for import analysis.
 */
export const componentScanner = {
	scanComponent(sourceCode: string): ComponentScanResult | null {
		let doc: MLASTDocument;
		try {
			doc = parser.parse(sourceCode);
		} catch (error: unknown) {
			if (error instanceof SyntaxError || (error instanceof Error && error.constructor.name === 'ParserError')) {
				return null;
			}
			throw error;
		}

		const roots = readTemplate(doc, language);
		const info = extractComponentInfo(doc) ?? toUnnamedInfo(doc, roots);
		if (!info) {
			return null;
		}

		const hasSlots = detectSlots(doc);
		const scriptSource = extractVueScriptSetup(sourceCode) ?? undefined;

		return { ...info, hasSlots, ...scanSlotContent(doc), roots, scriptSource };
	},

	extractScriptSource(sourceCode: string): ComponentScanScriptSource | null {
		return extractVueScriptSetup(sourceCode);
	},
};
