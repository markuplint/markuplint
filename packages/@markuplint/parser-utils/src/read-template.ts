import type {
	MLASTBlockBehaviorType,
	MLASTChildNode,
	MLASTDocument,
	MLASTElement,
	MLASTPreprocessorSpecificBlock,
	MLASTText,
} from '@markuplint/ml-ast';

import { decodeEntities } from '@markuplint/shared';

/**
 * An attribute as the template writes it: with its value, or `dynamic` when the value is code.
 */
export type TemplateAttr = {
	readonly name: string;
	/** Omitted for a boolean attribute, and for a `dynamic` one */
	readonly value?: string;
	readonly dynamic?: true;
	/** The code of a `dynamic` one that is written as one expression */
	readonly expression?: string;
};

/**
 * An element that the template writes.
 */
export type TemplateElement = {
	/**
	 * The name as it is written, or the one that a string gives (`p` of `<component is="p">`). `null` when code gives it
	 * (`<component :is="tag">` of Vue, `<svelte:element this={tag}>` of Svelte)
	 */
	readonly element: string | null;
	/** Whether the name is the one of a component */
	readonly isComponent?: true;
	readonly attrs?: readonly TemplateAttr[];
	/** The expressions of the objects that are spread on it */
	readonly spreads?: readonly string[];
	/** What is written in it. Of a component, that is what is given to it. */
	readonly contents?: readonly TemplateNode[];
};

/**
 * What the template of a component renders at a place, as far as the syntax tells. What a name in the code refers to is
 * left to the reader, which reads the script of the component too.
 *
 * - `text`: with the character references decoded, and its white space as the language leaves it.
 * - `slot`: the place of what is given to the component: `'default'`, the name of the slot, or `null` for a name that
 *   code gives. `fallback` is rendered when nothing is given.
 * - `render`: the code that a tag calls to render what is given to the component (`{@render children()}` of Svelte).
 * - `branches`: one of the lists. An empty list is for a render that has none of the others.
 * - `repeated`: the list, any number of times.
 * - `scope`: the list, in which the names that the code declares hide those of the script (`item in items` of `v-for`).
 * - `code`: an expression. `nodes[i]` is what is written between `code[i]` and `code[i + 1]`, where an expression can be.
 * - `passedTo`: what is given to another slot of the component that this is written in than the default one. `null` is
 *   for a name that code gives.
 * - `dynamic`: anything else, which the template does not tell.
 */
export type TemplateNode =
	| TemplateElement
	| { readonly text: string }
	| { readonly slot: string | null; readonly fallback?: readonly TemplateNode[] }
	| { readonly render: string }
	| { readonly branches: readonly (readonly TemplateNode[])[] }
	| { readonly repeated: readonly TemplateNode[] }
	| { readonly scope: string; readonly contents: readonly TemplateNode[] }
	| { readonly code: readonly string[]; readonly nodes: readonly (readonly TemplateNode[])[] }
	| { readonly passedTo: string | null; readonly contents: readonly TemplateNode[] }
	| { readonly dynamic: true };

type Block = MLASTPreprocessorSpecificBlock;

/**
 * What a list of nodes is read with.
 *
 * @param nodes - Siblings
 * @param isPassed - Whether the slots that the nodes name (`MLASTElement#slotTarget`) say nothing, as what holds the
 *   nodes is passed to one already
 */
type ReadNodes = (nodes: readonly MLASTChildNode[], isPassed?: boolean) => readonly TemplateNode[];

/**
 * How a language writes what {@link readTemplate} reads, where the syntax tree has not one form for all languages.
 */
export type TemplateLanguage = {
	readonly getAttrs: (element: MLASTElement) => readonly TemplateAttr[];
	readonly getSpreads: (element: MLASTElement) => readonly string[];
	readonly isComponent: (element: MLASTElement) => boolean;
	/** Whether the name of an element is not that of what is rendered, which code tells */
	readonly isNamedByCode?: (element: MLASTElement) => boolean;
	/** Whether an attribute gives an element something else than its children to hold */
	readonly replacesContents: (element: MLASTElement) => boolean;
	/**
	 * Reads a node that the language has a meaning of its own for.
	 *
	 * @param node - A block or an element
	 * @param next - The sibling after it that is no comment
	 * @param read - Reads the nodes in it
	 * @returns What it renders, or `undefined` for one that is read as any other
	 */
	readonly readNode?: (
		node: MLASTElement | Block,
		next: MLASTChildNode | undefined,
		read: ReadNodes,
	) => readonly TemplateNode[] | undefined;
	/** Whether an element is repeated, when its block behavior does not tell */
	readonly isRepeated?: (element: MLASTElement) => boolean;
	/** The code of a node that declares names for what is in it, and for its attributes */
	readonly getScope?: (node: MLASTElement | Block) => string | undefined;
	/**
	 * The characters of a text, where the language reads one otherwise than HTML does. Its white space is then condensed as
	 * that of the other texts is. `undefined` for a text that is read as HTML reads it
	 */
	readonly readsText?: (node: MLASTText) => string | undefined;
	/** Whether the language removes a text of white space between two nodes. That at an end of a list is not asked. */
	readonly removesWhiteSpace?: (raw: string, previous: MLASTChildNode, next: MLASTChildNode) => boolean;
	/** Whether the language removes the white space at the ends of a list from a text that has something else too */
	readonly trimsTexts?: boolean;
};

/** A language, and where the nodes that are read stand. */
type Context = TemplateLanguage & {
	/** Whether the white space is a part of the text, as in a `pre`: the languages leave it as it is written there */
	readonly isPreformatted?: true;
};

/**
 * The elements in which HTML keeps the white space.
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#flow-content-3
 * @see https://html.spec.whatwg.org/multipage/rendering.html#form-controls
 */
const PREFORMATTED: ReadonlySet<string> = new Set(['listing', 'plaintext', 'pre', 'textarea', 'xmp']);

/**
 * The elements whose first line break is not in the document, when it is the first character after the start tag.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#element-restrictions
 */
const IGNORES_FIRST_LINE_BREAK: ReadonlySet<string> = new Set(['listing', 'pre', 'textarea']);

const ONLY_WHITE_SPACE = /^[\t\n\f\r ]*$/;
const WHITE_SPACES = /[\t\n\f\r ]+/g;

/** The branches of a block, and those with which one of them is rendered in any case */
const CHAINS: readonly (readonly MLASTBlockBehaviorType[])[] = [
	['if', 'if:elseif', 'if:else'],
	['switch:case', 'switch:default'],
	['each', 'each:empty'],
	['await', 'await:then', 'await:catch'],
];

/**
 * Reads the template of a component as a tree of what it renders, for a scanner that describes the component to those
 * who use it.
 *
 * White space alone is dropped at the ends of what an element, a branch or a slot holds, also where the language keeps
 * it: there it is next to the tag of what holds it, and a component that is written on several lines would else hold a
 * text. All of it is kept in an element that shows it (`pre`).
 *
 * @param doc - The syntax tree of the file
 * @param language - How the language writes it
 * @returns What the roots of the template are, in the order of the source
 */
export function readTemplate(doc: MLASTDocument, language: TemplateLanguage): readonly TemplateNode[] {
	const roots = doc.nodeList.filter(node => node.type !== 'doctype' && node.type !== 'endtag' && node.depth === 0);
	return readNodes(roots as readonly MLASTChildNode[], false, language);
}

/**
 * Whether one of the roots of a template, in whichever branch, is an element that has a name.
 *
 * @param roots - What the roots of the template are ({@link readTemplate})
 * @returns `false` if there is no element, or code gives the names of all
 */
export function hasNamedRoot(roots: readonly TemplateNode[]): boolean {
	return roots.some(root => {
		if ('element' in root) {
			return root.element !== null;
		}
		if ('branches' in root) {
			return root.branches.some(hasNamedRoot);
		}
		if ('repeated' in root) {
			return hasNamedRoot(root.repeated);
		}
		if ('scope' in root) {
			return hasNamedRoot(root.contents);
		}
		return 'code' in root && root.nodes.some(hasNamedRoot);
	});
}

function readNodes(nodes: readonly MLASTChildNode[], isPassed: boolean, language: Context): readonly TemplateNode[] {
	const result: TemplateNode[] = [];
	const siblings = nodes.filter(node => node.type !== 'endtag');
	let chain: Chain | null = null;
	// What is between two branches of a chain is not rendered, and else it is after the chain
	let between: TemplateNode[] = [];

	const closeChain = () => {
		if (chain) {
			result.push(toNode(chain), ...between);
			chain = null;
			between = [];
		}
	};

	for (const [i, node] of siblings.entries()) {
		if (node.type === 'comment') {
			continue;
		}
		if (node.type === 'invalid') {
			closeChain();
			result.push({ dynamic: true });
			continue;
		}
		if (node.type === 'text') {
			const text = readText(node, siblings[i - 1], siblings[i + 1], language);
			if (!ONLY_WHITE_SPACE.test(node.raw)) {
				closeChain();
			}
			(chain ? between : result).push({ text });
			continue;
		}
		const behavior = node.blockBehavior?.type;
		const own = language.readNode?.(node, nextOf(siblings, i), (children, isPassedToo = false) =>
			readNodes(children, isPassedToo, language),
		);
		if (!own && behavior && behavior !== 'end') {
			const branch = passTo(node, isPassed, readBranch(node, language));
			const kind: readonly MLASTBlockBehaviorType[] = CHAINS.find(types => types.includes(behavior)) ?? [];
			// `if`, `each` and `await` are the first of a block, and a `case` is so only after something else
			const isFirst = kind[0] === behavior && behavior !== 'switch:case';
			const current = chain as Chain | null;
			if (current && current.kind === kind && !isFirst) {
				current.branches.set(behavior, [...(current.branches.get(behavior) ?? []), branch]);
				between = [];
			} else {
				closeChain();
				chain = { kind, branches: new Map([[behavior, [branch]]]) };
			}
			continue;
		}
		closeChain();
		result.push(...passTo(node, isPassed, own ?? readNode(node, language)));
	}
	closeChain();

	const trimsTexts = language.trimsTexts ?? false;
	return language.isPreformatted ? result.filter(node => !isEmptyText(node)) : trim(result, trimsTexts);
}

/** The next sibling that is no comment: that of code is a root of the document, wherever in the block it is. */
function nextOf(siblings: readonly MLASTChildNode[], index: number): MLASTChildNode | undefined {
	for (let i = index + 1; i < siblings.length; i++) {
		if (siblings[i]?.type !== 'comment') {
			return siblings[i];
		}
	}
	return undefined;
}

type Chain = {
	readonly kind: readonly MLASTBlockBehaviorType[];
	readonly branches: Map<MLASTBlockBehaviorType, readonly (readonly TemplateNode[])[]>;
};

function toNode({ kind, branches }: Chain): TemplateNode {
	const all = [...branches.values()].flat();
	const [first = []] = all;
	if (kind[0] === 'each') {
		const isAlone = !branches.has('each:empty');
		return isAlone ? { repeated: first } : { branches: [[{ repeated: first }], ...all.slice(1)] };
	}
	const isExhaustive = kind[0] === 'await' ? kind.every(type => branches.has(type)) : branches.has(kind.at(-1)!);
	return { branches: isExhaustive ? all : [...all, []] };
}

/**
 * What a branch of a chain renders: the element that the condition is written on, or what is in the block.
 */
function readBranch(node: MLASTElement | Block, language: Context): readonly TemplateNode[] {
	if (node.type === 'starttag') {
		const contents = readElement(node, language);
		return node.blockBehavior?.type !== 'each' && language.isRepeated?.(node) ? [{ repeated: contents }] : contents;
	}
	return inScope(node, readNodes(node.childNodes, false, language), language);
}

function readNode(node: MLASTElement | Block, language: Context): readonly TemplateNode[] {
	if (node.type === 'starttag') {
		return readElement(node, language);
	}
	if (node.renderedText?.length === 0 || node.blockBehavior) {
		return [];
	}
	return node.rendersChildNodes === 'always'
		? inScope(node, readNodes(node.childNodes, false, language), language)
		: [{ dynamic: true }];
}

function readElement(node: MLASTElement, language: Context): readonly TemplateNode[] {
	// `<component is="slot">` is the element of HTML, not the place of what is given
	const isSlot = node.nodeName === 'slot' && node.writtenName === undefined;
	const isReplaced = language.replacesContents(node);
	const children = isReplaced ? [{ dynamic: true as const }] : readChildren(node, language);
	if (node.renderedAway || (node.isFragment && !isSlot)) {
		return inScope(node, children, language);
	}
	const attrs = language.getAttrs(node);
	if (isSlot) {
		const name = attrs.find(attr => attr.name === 'name');
		const slot = name?.dynamic ? null : name?.value || 'default';
		return inScope(node, [toSlot(slot, children)], language);
	}
	const spreads = language.getSpreads(node);
	const isComponent = language.isComponent(node);
	const { childrenSlotTarget } = node;
	const contents =
		childrenSlotTarget === undefined || childrenSlotTarget === 'default'
			? children
			: [{ passedTo: childrenSlotTarget, contents: children }];
	return inScope(
		node,
		[
			{
				element: language.isNamedByCode?.(node) ? null : node.nodeName,
				...(isComponent ? { isComponent } : {}),
				...(attrs.length > 0 ? { attrs } : {}),
				...(spreads.length > 0 ? { spreads } : {}),
				...(contents.length > 0 ? { contents } : {}),
			},
		],
		language,
	);
}

function readChildren({ nodeName, writtenName, childNodes }: MLASTElement, language: Context): readonly TemplateNode[] {
	// The compilers go by the tag: a `<component is="pre">` is no `pre` to them
	const tagName = writtenName ?? nodeName;
	const isPreformatted = PREFORMATTED.has(tagName);
	const contents = readNodes(childNodes, false, isPreformatted ? { ...language, isPreformatted } : language);
	const [first, ...rest] = contents;
	if (!first || !('text' in first) || childNodes[0]?.type !== 'text' || !IGNORES_FIRST_LINE_BREAK.has(tagName)) {
		return contents;
	}
	const text = first.text.replace(/^\r?\n/, '');
	return text === '' ? rest : [{ text }, ...rest];
}

/**
 * The place of what is given to a slot.
 *
 * @param slot - The name of the slot, `null` when code gives it
 * @param fallback - What is rendered when nothing is given to it
 * @returns The place, for the list of nodes that it is among
 */
export function toSlot(slot: string | null, fallback: readonly TemplateNode[]): TemplateNode {
	return { slot, ...(fallback.length > 0 ? { fallback } : {}) };
}

function inScope(
	node: MLASTElement | Block,
	contents: readonly TemplateNode[],
	{ getScope }: TemplateLanguage,
): readonly TemplateNode[] {
	const scope = contents.length > 0 ? getScope?.(node) : undefined;
	return scope ? [{ scope, contents }] : contents;
}

function passTo(
	{ slotTarget }: MLASTElement | Block,
	isPassed: boolean,
	contents: readonly TemplateNode[],
): readonly TemplateNode[] {
	return isPassed || slotTarget === undefined || slotTarget === 'default' || contents.length === 0
		? contents
		: [{ passedTo: slotTarget, contents }];
}

function readText(
	node: MLASTText,
	previous: MLASTChildNode | undefined,
	next: MLASTChildNode | undefined,
	{ isPreformatted, removesWhiteSpace, readsText }: Context,
): string {
	const { raw, data } = node;
	const text = data ?? decodeEntities(raw);
	if (isPreformatted) {
		return text;
	}
	if (previous && next && ONLY_WHITE_SPACE.test(raw) && removesWhiteSpace?.(raw, previous, next)) {
		return '';
	}
	return (readsText?.(node) ?? text).replaceAll(WHITE_SPACES, ' ');
}

function isEmptyText(node: TemplateNode): boolean {
	return 'text' in node && node.text === '';
}

/**
 * Drops the white space at the two ends of a list, and every text that has no character.
 */
function trim(nodes: readonly TemplateNode[], trimsTexts: boolean): readonly TemplateNode[] {
	const isBlank = (node: TemplateNode | undefined) => !!node && 'text' in node && ONLY_WHITE_SPACE.test(node.text);
	const trimmed = nodes.filter(node => !isEmptyText(node));
	while (isBlank(trimmed[0])) {
		trimmed.shift();
	}
	while (isBlank(trimmed.at(-1))) {
		trimmed.pop();
	}
	if (!trimsTexts) {
		return trimmed;
	}
	return trimmed.map((node, i) => {
		if (!('text' in node)) {
			return node;
		}
		const text = i === 0 ? node.text.replace(/^ /, '') : node.text;
		return { text: i === trimmed.length - 1 ? text.replace(/ $/, '') : text };
	});
}
