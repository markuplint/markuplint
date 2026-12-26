import type { MLChildNode } from '../node/child-node.js';
import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { MLText } from '../node/text.js';
import type { MLASTTextPiece } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { condenseWhiteSpace, replaceWhiteSpaceAt } from '@markuplint/shared';

/**
 * @module
 *
 * What the compilers of Vue and Svelte remove of a text, which depends on what is beside the text in what holds it. The
 * list that a compiler looks at is not all of the children: it has no comment, for one. It is read once for each parent,
 * so that reading the texts of a long list takes a time in proportion to its length.
 */

/** A text that has nothing but the white space of HTML */
const ONLY_WHITE_SPACE = /^[\t\n\f\r ]*$/;

/**
 * The nodes of Svelte that are not in the list of what holds them: the compiler takes them out before it looks at the
 * white space, or has them nowhere in the markup.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/utils.js#clean_nodes
 */
const OUT_OF_THE_LIST_OF_SVELTE: ReadonlySet<string> = new Set([
	'#ps:ConstTag',
	'#ps:DebugTag',
	'#ps:DeclarationTag',
	'#ps:Script',
	'#ps:Style',
	'#ps:SvelteBody',
	'#ps:SvelteDocument',
	'#ps:SvelteHead',
	'#ps:SvelteOptions',
	'#ps:SvelteWindow',
	'#ps:TitleElement',
	'#ps:snippet',
	'#ps:/snippet',
]);

/** The elements of HTML where Svelte has no text for white space alone */
const SVELTE_WITHOUT_SPACE: ReadonlySet<string> = new Set([
	'colgroup',
	'datalist',
	'select',
	'table',
	'tbody',
	'tfoot',
	'thead',
	'tr',
]);

/** The blocks of Svelte whose content is read by itself: what is around one does not tell of the elements in it */
const FRAGMENTS_OF_SVELTE: ReadonlySet<string> = new Set(['#ps:SlotElement', '#ps:SvelteFragment', '#ps:snippet']);

type Compiler = 'vue' | 'svelte';

/** Where a text stands in the list */
type Place<T extends RuleConfigValue, O extends PlainData> = {
	/** The node before the text */
	readonly previous: MLChildNode<T, O> | null;
	readonly next: MLChildNode<T, O> | null;
	/** The nearest node before the text that is no text of white space alone */
	readonly contentBefore: MLChildNode<T, O> | null;
	readonly contentAfter: MLChildNode<T, O> | null;
	/** Whether the texts of white space alone around the text, itself included, have a line break */
	readonly hasNewline: boolean;
};

const places = new WeakMap<object, ReadonlyMap<object, unknown>>();
const preserving = new WeakMap<object, boolean>();

/**
 * Reads a text as Vue renders it (`whitespace: 'condense'`, without comments as in production): each run of white space
 * is one space. A text of white space alone is removed when it is the first or the last of what holds it, or when it is
 * between two elements and has a line break. Texts that a comment divides are one text there.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#condenseWhitespace
 * @param text - A text of a template of Vue, outside of an element that keeps its white space
 * @param pieces - The pieces of the text, as HTML reads it
 * @returns The pieces that are rendered
 */
export function readAsVueRenders<T extends RuleConfigValue, O extends PlainData>(
	text: MLText<T, O>,
	pieces: readonly MLASTTextPiece[],
): readonly MLASTTextPiece[] {
	const place = getPlace(text, 'vue');
	const condensed = condenseWhiteSpace(pieces);
	if (!place) {
		return condensed;
	}
	const { previous, contentBefore, contentAfter, hasNewline } = place;
	const isAfterWhiteSpace = !!previous && isText(previous) && /[\t\n\f\r ]$/.test(previous.data);
	if (ONLY_WHITE_SPACE.test(text.data)) {
		// The space of a run is the one of its first text, or the one that ends the text before it
		if (isAfterWhiteSpace) {
			return [];
		}
		// Beside a text that has something else, it is a part of that text
		const isPartOfText = [contentBefore, contentAfter].some(node => !!node && isText(node));
		const isRemoved =
			!isPartOfText &&
			(!contentBefore || !contentAfter || (isElement(contentBefore) && isElement(contentAfter) && hasNewline));
		return isRemoved ? [] : condensed;
	}
	return isAfterWhiteSpace ? replaceWhiteSpaceAt(condensed, 'start', '') : condensed;
}

/**
 * Reads a text as Svelte renders it: no white space where the text is the first or the last of what holds it, and one
 * space for the white space at an end that is beside anything but a text or an expression. The white space inside of the
 * text is as written.
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/utils.js#clean_nodes
 * @param text - A text of a component of Svelte, outside of an element that keeps its white space
 * @param pieces - The pieces of the text, as HTML reads it
 * @returns The pieces that are rendered
 */
export function readAsSvelteRenders<T extends RuleConfigValue, O extends PlainData>(
	text: MLText<T, O>,
	pieces: readonly MLASTTextPiece[],
): readonly MLASTTextPiece[] {
	const place = getPlace(text, 'svelte');
	if (!place) {
		return pieces;
	}
	// The end of the file is cut off before it is read, with all that JavaScript takes for white space
	if (text.ownerMLDocument.nodeList.at(-1) === text && text.syntacticalParentNode === text.ownerMLDocument) {
		pieces = trimEnd(pieces);
	}
	const { previous, next, contentBefore, contentAfter } = place;
	// What the compiler made of the text before, which has no white space left when it came after some
	const isAfterWhiteSpace =
		!!previous && isText(previous) && /[\t\n\r ]$/.test(previous.renderedText.map(piece => piece.text).join(''));
	const isAfterExpression = !!previous && isExpression(previous);
	const isBeforeExpression = !!next && isExpression(next);

	if (ONLY_WHITE_SPACE.test(text.data)) {
		if (!contentBefore || !contentAfter || isAfterWhiteSpace) {
			return [];
		}
		if (isAfterExpression && isBeforeExpression) {
			return pieces;
		}
		// The element that holds the text in the source: a block in one is no element
		const parent = text.parentElement === text.syntacticalParentNode ? text.parentElement : null;
		return (parent?.elementType === 'html' && SVELTE_WITHOUT_SPACE.has(parent.rawName)) || isInSvgOfSvelte(text)
			? []
			: replaceWhiteSpaceAt(pieces, 'start', ' ');
	}

	let result = pieces;
	if (!contentBefore) {
		result = replaceWhiteSpaceAt(result, 'start', '');
	} else if (!isAfterExpression) {
		result = replaceWhiteSpaceAt(result, 'start', isAfterWhiteSpace ? '' : ' ');
	}
	if (!contentAfter) {
		result = replaceWhiteSpaceAt(result, 'end', '');
	} else if (!isBeforeExpression) {
		result = replaceWhiteSpaceAt(result, 'end', ' ');
	}
	return result;
}

/**
 * Whether the compiler of Svelte takes a text for one in SVG, where white space alone is no text: in an element of SVG
 * but `<foreignObject>`, and not in `<text>`. At the top of a component, and in what is given to one, it goes by the
 * namespace that the parser has told for the elements beside the text (`detectFragmentNamespace` of
 * `@markuplint/svelte-parser`).
 *
 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/3-transform/utils.js#clean_nodes
 */
function isInSvgOfSvelte<T extends RuleConfigValue, O extends PlainData>(text: MLText<T, O>): boolean {
	for (let element = text.parentElement; element; element = element.parentElement) {
		if (element.rawName === 'text') {
			return false;
		}
	}
	let around = text.syntacticalParentNode;
	while (around) {
		if (around.is(around.ELEMENT_NODE) && !isComponentOfSvelte(around as MLElement<T, O>)) {
			return isWrittenInSvg(around as MLElement<T, O>) && around.rawName !== 'foreignObject';
		}
		const isFragment =
			!around.is(around.MARKUPLINT_PREPROCESSOR_BLOCK) ||
			FRAGMENTS_OF_SVELTE.has(getParserNodeName(around) ?? '');
		const beside = getElementsOfSvelte(around.getPureChildNodes() as Iterable<MLChildNode<T, O>>, isFragment);
		if (beside.length > 0) {
			return beside.every(isWrittenInSvg);
		}
		// That of the document is the document itself
		around = around.is(around.DOCUMENT_NODE) ? null : around.syntacticalParentNode;
	}
	return false;
}

/**
 * The elements that tell the namespace of a list: those in the blocks in it as well, where the list is a fragment.
 */
function getElementsOfSvelte<T extends RuleConfigValue, O extends PlainData>(
	nodes: Iterable<MLChildNode<T, O>>,
	isFragment: boolean,
): readonly MLElement<T, O>[] {
	return [...nodes].flatMap(node => {
		if (isElement(node)) {
			return isComponentOfSvelte(node) || (!isFragment && node.rawName === 'svelte:element') ? [] : [node];
		}
		return isFragment &&
			node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
			isInTheList(node, 'svelte') &&
			!FRAGMENTS_OF_SVELTE.has(getParserNodeName(node) ?? '')
			? getElementsOfSvelte(node.getPureChildNodes() as Iterable<MLChildNode<T, O>>, isFragment)
			: [];
	});
}

function isComponentOfSvelte<T extends RuleConfigValue, O extends PlainData>(element: MLElement<T, O>): boolean {
	return element.readAsWritten(() => element.elementType === 'authored') && element.rawName !== 'svelte:element';
}

function isWrittenInSvg<T extends RuleConfigValue, O extends PlainData>(element: MLElement<T, O>): boolean {
	return element.readAsWritten(() => element.namespaceURI === 'http://www.w3.org/2000/svg');
}

/** The pieces without the white space of JavaScript that is written at their end. What a reference gives stays. */
function trimEnd(pieces: readonly MLASTTextPiece[]): readonly MLASTTextPiece[] {
	const result = [...pieces];
	for (let last = result.at(-1); last && last.end - last.start === last.text.length; last = result.at(-1)) {
		const text = last.text.trimEnd();
		if (text === last.text) {
			break;
		}
		if (text === '') {
			result.pop();
			continue;
		}
		result[result.length - 1] = { text, start: last.start, end: last.start + text.length };
	}
	return result;
}

/**
 * Whether a component of Svelte tells its compiler to leave all of the white space as it is written
 *
 * @see https://svelte.dev/docs/svelte/svelte-options
 * @param document - A component of Svelte
 * @returns Whether it has `<svelte:options preserveWhitespace />`
 */
export function preservesWhiteSpaceOfSvelte<T extends RuleConfigValue, O extends PlainData>(
	document: MLDocument<T, O>,
): boolean {
	let preserves = preserving.get(document);
	if (preserves === undefined) {
		preserves = [...document.getPureChildNodes()].some(
			node =>
				getParserNodeName(node) === '#ps:SvelteOptions' &&
				/\spreserveWhitespace(?![\w-])(?!\s*=\s*\{\s*false\s*\})/.test(node.raw),
		);
		preserving.set(document, preserves);
	}
	return preserves;
}

function getPlace<T extends RuleConfigValue, O extends PlainData>(
	text: MLText<T, O>,
	compiler: Compiler,
): Place<T, O> | undefined {
	const parent = text.syntacticalParentNode;
	if (!parent) {
		return undefined;
	}
	let ofParent = places.get(parent) as ReadonlyMap<object, Place<T, O>> | undefined;
	if (!ofParent) {
		ofParent = readPlaces([...parent.getPureChildNodes()] as MLChildNode<T, O>[], compiler);
		places.set(parent, ofParent);
	}
	return ofParent.get(text);
}

function readPlaces<T extends RuleConfigValue, O extends PlainData>(
	children: readonly MLChildNode<T, O>[],
	compiler: Compiler,
): ReadonlyMap<object, Place<T, O>> {
	const list = children.filter(node => isInTheList(node, compiler));
	const result = new Map<object, Place<T, O>>();
	let contentBefore: MLChildNode<T, O> | null = null;
	for (let start = 0; start < list.length;) {
		// A run of texts of white space alone, or else one node of content
		let end = start;
		while (end < list.length && isWhiteSpace(list[end]!)) {
			end++;
		}
		const isRun = end > start;
		if (!isRun) {
			end = start + 1;
		}
		const contentAfter = isRun ? (list[end] ?? null) : getContentFrom(list, end);
		const hasNewline = isRun && list.slice(start, end).some(node => /[\n\r]/.test((node as MLText<T, O>).data));
		for (let i = start; i < end; i++) {
			const node = list[i]!;
			if (isText(node)) {
				result.set(node, {
					previous: list[i - 1] ?? null,
					next: list[i + 1] ?? null,
					contentBefore,
					contentAfter,
					hasNewline,
				});
			}
		}
		if (!isRun) {
			contentBefore = list[start]!;
		}
		start = end;
	}
	return result;
}

/** The first node from an index that is no text of white space alone */
function getContentFrom<T extends RuleConfigValue, O extends PlainData>(
	list: readonly MLChildNode<T, O>[],
	index: number,
): MLChildNode<T, O> | null {
	let i = index;
	while (i < list.length && isWhiteSpace(list[i]!)) {
		i++;
	}
	return list[i] ?? null;
}

function isInTheList<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O>, compiler: Compiler) {
	if (node.is(node.COMMENT_NODE)) {
		return false;
	}
	return compiler === 'vue' || !OUT_OF_THE_LIST_OF_SVELTE.has(getParserNodeName(node) ?? '');
}

function isText<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O>): node is MLText<T, O> {
	return node.is(node.TEXT_NODE);
}

function isWhiteSpace<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O>) {
	return isText(node) && ONLY_WHITE_SPACE.test(node.data);
}

function isElement<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O>) {
	return node.is(node.ELEMENT_NODE);
}

/** An expression of Svelte (`{…}`), beside which the compiler leaves the white space of a text */
function isExpression<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O>) {
	return getParserNodeName(node) === '#ps:ExpressionTag';
}

function getParserNodeName<T extends RuleConfigValue, O extends PlainData>(node: MLChildNode<T, O> | MLNode<T, O>) {
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ? node.parserNodeName : null;
}
