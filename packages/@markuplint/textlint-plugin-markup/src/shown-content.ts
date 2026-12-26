import type { MarkupElement, MarkupNode } from './markup.js';

import { isUnknownWrapper } from '@markuplint/ml-core';

import { hasCharacter } from './white-space.js';

/** What stands in an element as it is shown. */
export type ShownContent = {
	/**
	 * The nodes: those that are written in the element, or what a component renders, with the nodes that are given to it in
	 * their place
	 */
	readonly nodes: readonly MarkupNode[];
	/**
	 * Whether the nodes tell what stands there. They do not:
	 *
	 * - When there is none but white space. An author who writes `<span id="total"></span>` or `<i class="icon"></i>` in a
	 *   text has something put there: by a script, by a style sheet, or by an attribute (`dangerouslySetInnerHTML` of
	 *   React). It is the same for a component whose pretender tells nothing of what it renders.
	 * - When an attribute replaces them (`x-html` and `x-text` of Alpine.js).
	 */
	readonly isTold: boolean;
	/** Whether an attribute puts something in the place of the nodes (`v-html`, `set:text`) */
	readonly isReplaced: boolean;
	/** Whether something that is not told stands beside the nodes, or between them */
	readonly hasMore: boolean;
	/** The nodes that are given to a component and are not in what it renders */
	readonly leftOut: readonly MarkupNode[];
};

/**
 * Reads what stands in an element, which for a component is what its pretender says.
 *
 * @param element - An element of the document, or one that a pretender declares
 * @returns The nodes, and whether they are all of it
 */
export function getShownContent(element: MarkupElement): ShownContent {
	const content = getContent(element);
	const { attributes } = getElementWithAttributes(element);
	const isReplaced = attributes.some(({ isInnerHTML, isTextContent }) => isInnerHTML || isTextContent);
	return { ...content, isReplaced, isTold: !isReplaced && !showNothing(content.nodes) };
}

function getContent(element: MarkupElement): Omit<ShownContent, 'isTold' | 'isReplaced'> {
	const written = [...element.getPureChildNodes()];
	const context = element.pretenderContext;
	if (!context) {
		return { nodes: written, hasMore: false, leftOut: [] };
	}
	if (context.type === 'origin') {
		const isUnknown = !context.knownChildren && showNothing(written);
		return { nodes: written, hasMore: isUnknown || hasMoreThan(written, context.knownChildren), leftOut: [] };
	}
	const { as, slotContent } = context;
	const given = [...as.getPureChildNodes()];
	if (!slotContent) {
		// Without a word on what the component renders in their place, they are all that can be read there
		return { nodes: written, hasMore: given.length < written.length || showNothing(written), leftOut: [] };
	}
	const { wrapper, fill, childNodes, knownChildren, unknownWrappers } = slotContent;
	const nodes = wrapper === as ? fill(given) : childNodes;
	const isGivenRendered = given.length > 0 || [...unknownWrappers.values()].some(unknown => isRendered(unknown));
	return { nodes, hasMore: hasMoreThan(nodes, knownChildren), leftOut: isGivenRendered ? [] : written };
}

/**
 * The place of what is given to a slot that the pretender does not tell is not known, and the element that stands for its
 * wrapper is after the other nodes.
 */
function hasMoreThan(nodes: readonly MarkupNode[], knownChildren: 'all' | 'some' | undefined): boolean {
	return knownChildren === 'some' || nodes.some(node => isUnknownWrapper(node));
}

/** Whether a component is known to render what the element that stands for an unknown one holds. */
function isRendered(unknownWrapper: MarkupElement): boolean {
	return unknownWrapper.pretenderContext?.type === 'origin' && !!unknownWrapper.pretenderContext.knownChildren;
}

/**
 * Whether a node is one that a component renders by itself. The source has it in the file of the component, not where the
 * component is used.
 *
 * @param node - A node of {@link ShownContent}
 * @returns `true` for an element or a text that a pretender declares
 */
export function isOfComponent(node: MarkupNode): boolean {
	return (node.is(node.ELEMENT_NODE) || node.is(node.TEXT_NODE)) && node.pretenderContext?.type === 'origin';
}

/**
 * Finds the element to read the attributes of an element from. The parser of HTML makes an element such as an `a` or a
 * `b` again in a block that ends the paragraph that it is in. In a browser the new one has the same attributes, and
 * markuplint has them on the first one alone, as the source has them once.
 *
 * @param element - An element of the document, or one that a pretender declares
 * @returns The element that has the start tag, which is the element itself unless the parser made it again
 */
export function getElementWithAttributes(element: MarkupElement): MarkupElement {
	return element.reconstructedFrom ?? element;
}

function showNothing(nodes: readonly MarkupNode[]): boolean {
	return nodes.every(node => isNothing(node));
}

/** Whether a node shows nothing but white space, by itself. */
function isNothing(node: MarkupNode): boolean {
	if (node.is(node.TEXT_NODE)) {
		return !hasCharacter(node.data);
	}
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return node.renderedText?.every(piece => piece !== null && !hasCharacter(piece.text)) ?? false;
	}
	return node.is(node.COMMENT_NODE);
}
