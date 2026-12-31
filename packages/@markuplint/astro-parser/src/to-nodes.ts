import type { MLASTPreprocessorSpecificBlock } from '@markuplint/ml-ast';
import type { ParseTemplateResult } from 'astro-eslint-parser';

import { findGivenElements, rendersChildNodes, rendersOnlyElements } from '@markuplint/parser-utils';

/**
 * The root `astro-eslint-parser` produces for a template. It has the comments of JavaScript of the whole source, which
 * its type does not say.
 */
export type AstroRoot = ParseTemplateResult['result']['ast'] & {
	readonly comments?: readonly { readonly start: number; readonly end: number }[];
};

type TemplateNode = AstroRoot['body'][number];
type JsxElement = Extract<TemplateNode, { readonly type: 'JSXElement' }>;
type JsxFragment = Extract<TemplateNode, { readonly type: 'JSXFragment' }>;
type JsxChild = JsxElement['children'][number];

/**
 * A node of the Astro template reduced to what {@link import('./parser.js')} needs:
 * its kind, its source range (UTF-16 offsets, `end` exclusive) and the nodes it contains.
 *
 * Attributes are deliberately absent: the parser re-tokenizes the start tag from the
 * source text, so no attribute information is read from the Astro AST, but the name of
 * the slot, which an expression has as well, and what is to be known of an element before
 * the ones beside it are read.
 */
export type Node =
	| (Range & { readonly type: 'frontmatter' })
	| (Range & { readonly type: 'doctype'; readonly value: string })
	| (Range & {
			readonly type: 'text';
			/**
			 * Whether it is a text of the page that is written in an expression (`{<b /> x}`), not the code around its
			 * elements
			 */
			readonly isMarkup?: true;
	  })
	| (Range & { readonly type: 'comment' })
	| (Range &
			SlotTarget & {
				readonly type: 'element';
				/** The name of the tag, which `<>` does not have */
				readonly name?: string;
				/** Whether the element is no part of what the component renders ({@link isBundled}) */
				readonly isBundled?: true;
				/** Whether the element is an `<image>` that is no `image` of SVG ({@link isImageOfHTML}) */
				readonly isImageOfHTML?: true;
				readonly children: readonly Node[];
			})
	/**
	 * What stands for the elements that code may render around an element, which are not known: around what it is given
	 * (`{wrap(<b />)}`), and around what another part of the expression renders (`{a.map(({ b = <b /> }) => <li>{b}</li>)}`)
	 */
	| (Range & { readonly type: 'unknown'; readonly children: readonly Node[] })
	| (Range &
			SlotTarget & {
				readonly type: 'expression';
				readonly rendersChildNodes?: MLASTPreprocessorSpecificBlock['rendersChildNodes'];
				/** Whether the expression renders nothing but the elements that are written in it (`rendersOnlyElements()`) */
				readonly rendersOnlyElements?: true;
				readonly children: readonly Node[];
			});

interface SlotTarget {
	/** The slot that the node is passed to if it is written directly in a component (`MLASTElement#slotTarget`) */
	readonly slotTarget?: string | null;
}

interface Range {
	readonly start: number;
	readonly end: number;
}

/**
 * The nodes of the Astro AST as a flat list of top-level {@link Node}s: the frontmatter
 * (when there is one) followed by the body.
 *
 * ## Why a normalization step exists
 *
 * `astro-eslint-parser` v3 reports a JSX-style AST (`JSXElement`, `JSXText`, ...) where the
 * former compiler reported `element` / `component` / `text` nodes. Three of its shapes
 * differ in a way the parser must not see:
 *
 * - The range of an `AstroScript` child is that of the whole `<script>` element, not of its
 *   body, so the body range is taken from the surrounding start and end tags.
 * - A JSX node inside an expression (`{items.map(i => <li>{i}</li>)}`) is not a child of the
 *   expression container but a descendant of its ESTree expression. The outermost ones are
 *   collected, and the code between them is reported as `text` nodes, which is the layout the
 *   parser relies on to split an expression into its opening and closing parts.
 * - An absent frontmatter is reported as an empty one.
 * - Nodes that are written side by side in an expression (`{ok && <dt /><dd />}`), and a node with a comment beside it,
 *   come in a `JSXFragment` that the source does not have. It has a range, but its opening tag is empty, and it is
 *   replaced by its children.
 */
export function toNodes(root: AstroRoot): Node[] {
	const nodes: Node[] = [];

	const { frontmatter } = root;
	if (frontmatter && frontmatter.end > frontmatter.start) {
		nodes.push({ type: 'frontmatter', start: frontmatter.start, end: frontmatter.end });
	}

	for (const node of root.body) {
		nodes.push(...convert(node));
	}

	return nodes;
}

/**
 * Every node that has a range of its own. `AstroScript` is not one: it only occurs as a
 * child of an element, which supplies the range of its body (see {@link toNodes}).
 */
type ConvertibleNode = Exclude<TemplateNode | JsxChild, { readonly type: 'AstroScript' }>;

function convert(node: ConvertibleNode): readonly Node[] {
	const { start, end } = node;

	switch (node.type) {
		case 'AstroDoctype': {
			return [{ type: 'doctype', start, end, value: node.value }];
		}
		case 'AstroComment': {
			return [{ type: 'comment', start, end }];
		}
		case 'JSXText': {
			return [{ type: 'text', start, end }];
		}
		case 'JSXElement': {
			return [
				{
					type: 'element',
					start,
					end,
					name: getName(node.openingElement.name),
					...(isBundledElement(node.openingElement) ? { isBundled: true } : {}),
					...(isImageOfHTML(node.openingElement) ? { isImageOfHTML: true } : {}),
					...toSlotTarget(getSlotName(node)),
					children: node.children.flatMap(child => {
						if (child.type !== 'AstroScript') {
							return convert(child);
						}
						// An empty body (`<script />`) is still reported as a script: it has no text.
						const bodyStart = node.openingElement.end;
						const bodyEnd = node.closingElement?.start ?? end;
						return bodyEnd > bodyStart ? [{ type: 'text', start: bodyStart, end: bodyEnd } as const] : [];
					}),
				},
			];
		}
		case 'JSXFragment': {
			const children = node.children.flatMap(child => convert(child));
			return isImplicitFragment(node)
				? children.map(child => (child.type === 'text' ? { ...child, isMarkup: true } : child))
				: [{ type: 'element', start, end, children }];
		}
		case 'JSXExpressionContainer': {
			const rendered = rendersChildNodes(node.expression);
			const jsxNodes = collectJsx(node.expression).toSorted((a, b) => a.start - b.start);
			const converted: Node[] = [
				{
					type: 'expression',
					start,
					end,
					...(rendered ? { rendersChildNodes: rendered } : {}),
					...(rendersOnlyElements(node.expression) ? { rendersOnlyElements: true } : {}),
					...toSlotTarget(getSlotNameOfExpression(jsxNodes)),
					children: expressionChildren(node, jsxNodes),
				},
			];
			EXPRESSIONS.set(converted[0]!, node.expression);
			return converted;
		}
		default: {
			// Exhaustive: a node type that `astro-eslint-parser` adds fails the build here
			// instead of silently vanishing from the document.
			node satisfies never;
			return [];
		}
	}
}

/** The code in the braces of each expression node, as a node of ESTree, which the nodes do not have */
const EXPRESSIONS = new WeakMap<Node, unknown>();

/**
 * @param node - A node that {@link toNodes} gives
 * @returns The code in the braces of an expression node, as a node of ESTree
 */
export function expressionOf(node: Node): unknown {
	return EXPRESSIONS.get(node);
}

/**
 * The children of an expression container: the outermost JSX nodes of its expression, with
 * the (non-empty) code between them as `text`. The braces are not part of any child.
 *
 * Empty gaps produce no `text`: an expression that ends with an element
 * (`{a && <b />}`) has no `text` for its closing part, which is the brace alone.
 *
 * What is not known to be rendered where the expression is, as code is given it or as the expression only prepares it, is in a
 * node of its own (`unknown`), one for each JSX node: see `findGivenElements()`.
 *
 * The nodes of an expression that starts with an element are read by the compiler as those of a template: what is between
 * and after them is a text that it writes to the page (`{<b /> x}` writes `x`, and a comment of JavaScript there as it
 * is). That text is not code.
 */
function expressionChildren(
	container: Extract<JsxChild, { readonly type: 'JSXExpressionContainer' }>,
	jsxNodes: readonly (JsxElement | JsxFragment)[],
): Node[] {
	if (jsxNodes.length === 0) {
		return [];
	}

	const given = findGivenElements(container.expression);
	const children: Node[] = [];
	// Skip the opening `{`
	let cursor = container.start + 1;
	for (const jsx of jsxNodes) {
		const converted = convert(jsx);
		const nodes: readonly Node[] =
			given.has(jsx) && converted.some(({ type }) => type === 'element')
				? [{ type: 'unknown', start: converted[0]!.start, end: converted.at(-1)!.end, children: converted }]
				: converted;
		for (const node of nodes) {
			if (node.start > cursor) {
				children.push({ type: 'text', start: cursor, end: node.start });
			}
			children.push(node);
			cursor = node.end;
		}
	}
	// Stop before the closing `}`
	const innerEnd = container.end - 1;
	if (innerEnd > cursor) {
		children.push({ type: 'text', start: cursor, end: innerEnd });
	}
	return children;
}

/**
 * Finds the outermost `JSXElement` / `JSXFragment` nodes in an ESTree subtree. A node found
 * is not descended into: its own descendants are converted when the node itself is.
 */
function collectJsx(value: unknown): (JsxElement | JsxFragment)[] {
	if (typeof value !== 'object' || value === null) {
		return [];
	}
	if (Array.isArray(value)) {
		return value.flatMap(item => collectJsx(item));
	}
	if ('type' in value && (value.type === 'JSXElement' || value.type === 'JSXFragment')) {
		return [value as JsxElement | JsxFragment];
	}
	return Object.entries(value).flatMap(([key, child]) => (key === 'parent' ? [] : collectJsx(child)));
}

type JsxName = JsxElement['openingElement']['name'];

function getName(name: JsxName): string {
	switch (name.type) {
		case 'JSXMemberExpression': {
			return `${getName(name.object)}.${name.property.name}`;
		}
		case 'JSXNamespacedName': {
			return `${name.namespace.name}:${name.name.name}`;
		}
		default: {
			return name.name;
		}
	}
}

/**
 * Whether Astro bundles an element with those of other components, so that it is no part of what the component renders
 * where it is used: a style sheet, and a script that has no other attribute than `src`.
 *
 * @see https://docs.astro.build/en/reference/directives-reference/#isinline
 * @see https://docs.astro.build/en/guides/client-side-scripts/#script-processing
 * @param name - The name of the tag
 * @param attrNames - The names of its attributes, with `null` for what is spread
 * @returns `true` for one that is bundled
 */
export function isBundled(name: string, attrNames: readonly (string | null)[]): boolean {
	return name === 'style'
		? !attrNames.includes('is:inline')
		: name === 'script' && attrNames.every(attrName => attrName === 'src');
}

function isBundledElement(tag: JsxElement['openingElement']): boolean {
	return isBundled(getName(tag.name), getAttrNames(tag));
}

/**
 * Whether an `<image>` is meant for the `img` that the HTML parser makes of it: it has a `src`, and an `image` of SVG has
 * a `href`.
 */
function isImageOfHTML(tag: JsxElement['openingElement']): boolean {
	const attrNames = getAttrNames(tag);
	return (
		getName(tag.name) === 'image' &&
		attrNames.includes('src') &&
		!attrNames.includes('href') &&
		!attrNames.includes('xlink:href')
	);
}

/** The names of the attributes, with `null` for what is spread */
function getAttrNames({ attributes }: JsxElement['openingElement']): readonly (string | null)[] {
	return attributes.map(attr => (attr.type === 'JSXSpreadAttribute' ? null : getName(attr.name)));
}

/** Whether a node is the `JSXFragment` that stands for nodes written side by side, which the source does not have */
function isImplicitFragment(node: JsxChild): node is JsxFragment {
	return node.type === 'JSXFragment' && node.openingFragment.start === node.openingFragment.end;
}

/**
 * The slot that an element names by its `slot` attribute, as the compiler of Astro reads it: the first one, whose value
 * is taken as it is, an empty one included. One without a value stays an attribute of the element.
 *
 * @param element - An element or a component
 * @returns The name, `null` when it is written as code, or `undefined` when the element names none
 */
function getSlotName(element: JsxElement): string | null | undefined {
	for (const attr of element.openingElement.attributes) {
		if (attr.type === 'JSXSpreadAttribute' || attr.name.type !== 'JSXIdentifier' || attr.name.name !== 'slot') {
			continue;
		}
		const value = attr.value?.type === 'JSXExpressionContainer' ? attr.value.expression : attr.value;
		if (value) {
			return value.type === 'Literal' && 'value' in value && typeof value.value === 'string' ? value.value : null;
		}
	}
	return undefined;
}

/**
 * The slot that an expression is passed to. When one element of it names a slot, the compiler of Astro passes the whole
 * expression to it, the other elements included, and when several do, it passes each element to its own.
 *
 * Elements that are written side by side name none.
 *
 * @param jsxNodes - The outermost elements of the expression
 * @returns The name, `null` when it is not one for all of the elements, or `undefined` when none of them names one
 */
function getSlotNameOfExpression(jsxNodes: readonly (JsxElement | JsxFragment)[]): string | null | undefined {
	const names = jsxNodes.map(node => (node.type === 'JSXElement' ? getSlotName(node) : undefined));
	const given = names.filter(name => name !== undefined);
	return given.length > 1 && names.some(name => name !== given[0]) ? null : given[0];
}

function toSlotTarget(slotTarget: string | null | undefined): SlotTarget {
	return slotTarget === undefined ? {} : { slotTarget };
}
