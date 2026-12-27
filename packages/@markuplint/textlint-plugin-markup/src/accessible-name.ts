import type { ContentCategories, TextRole } from './content-categories.js';
import type { MarkupElement, MarkupNode } from './markup.js';
import type { RenderedText } from './white-space.js';
import type { ARIAVersion } from '@markuplint/ml-spec';

import { getComputedRole, getFlatBranchesIn } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, isHiddenByMarkup, labelledbyMayReferToUnknownId } from '@markuplint/ml-spec';
import { splitOnAsciiWhitespace } from '@markuplint/shared';

import { hasWord } from './sentence.js';
import { getElementWithAttributes, getShownContent, isOfComponent } from './shown-content.js';
import { holdsExpression, readAttribute } from './structure.js';
import { hasCharacter } from './white-space.js';

/**
 * What an element says in words that are not its content: its accessible name, when it is not the content, and its
 * description. All of it is as the computation of markuplint tells it (`MLElement#getAccessibleName`), and nothing of
 * it is read when the markup does not tell it: a value that is written as code, an attribute that a spread may give, a
 * name that a pretender says (`aria.name`).
 */
export type Naming = {
	/**
	 * The name that stands in the sentence in the place of the element: an image, a link that is named by an attribute.
	 * It is `null` when no name stands there
	 */
	readonly inline: {
		/** The characters of the name. None for an image that shows nothing to a reader of the text (`alt=""`) */
		readonly texts: readonly RenderedText[];
		/**
		 * Whether the name is all that stands there: the element has no words of its own that a reader sees. Otherwise
		 * the content is read as well, and the two readings are apart
		 */
		readonly replacesContent: boolean;
	} | null;
	/**
	 * Texts that are read by themselves, beside the paragraph that the element stands in: the name of an element that
	 * takes no part in a sentence, its description, and the words that a control shows (`placeholder`)
	 */
	readonly asides: readonly (readonly RenderedText[])[];
};

const NOTHING: Naming = { inline: null, asides: [] };

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/** The attributes that a name or a description can be read from, besides the content. */
const NAMING_ATTRIBUTES = [
	'alt',
	'aria-description',
	'aria-label',
	'aria-labelledby',
	'aria-placeholder',
	'label',
	'placeholder',
	'title',
] as const;

/**
 * The roles of an element that shows nothing to the text around it, which `alt=""` makes an image as well.
 *
 * @see https://w3c.github.io/aria/#presentation
 */
const PRESENTATIONAL_ROLES: ReadonlySet<string> = new Set(['none', 'presentation']);

/**
 * The elements that are never rendered, so that their `title` is no tooltip: it names a style sheet or a feed.
 */
const NEVER_RENDERED: ReadonlySet<string> = new Set(['link', 'script', 'style', 'template']);

/**
 * The elements whose `label` attribute is what they show: an option of a list, and a group of options.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element
 */
const SHOWS_ITS_LABEL: ReadonlySet<string> = new Set(['optgroup', 'option']);

/** The `type`s of an `input` whose `value` is the words on the button. */
const BUTTON_TYPES: ReadonlySet<string> = new Set(['button', 'reset', 'submit']);

/** Where an element stands, as far as its name takes it into account. */
export type NamingPlace = {
	/** Whether it is in an element with `aria-hidden="true"`, which no name of a text is read in */
	readonly isAriaHidden: boolean;
	/** Whether something may hide it (`hidden`, `popover`), so that what it says does not stand in the sentence */
	readonly mayBeHidden: boolean;
	/** Whether it is in code, or in a text that keeps its white space, where no name is put in the place of a text */
	readonly isLiteral: boolean;
};

/**
 * Reads the name and the description of an element.
 *
 * A name stands in the sentence ({@link Naming.inline}) when the element is in phrasing content and takes its name
 * from its content or has no content of its own to a reader (`img`, `role="img"`, a named `svg`). A `button` and the
 * other controls keep the text around them apart, so their names are read by themselves. A picture that the author
 * says is decoration (`alt=""`, `role="presentation"`, `aria-hidden="true"`) and that shows no words has nothing to
 * stand there, so the text goes on through it.
 *
 * The name of an element whose role cannot have one is not exposed (`span` with `aria-label`), and is not read. A
 * `title` is shown to a reader of the page whatever the role is, so it is read as a description.
 *
 * @see https://w3c.github.io/accname/#computation-steps
 * @param element - An element of the document, or one that a pretender declares
 * @param role - What the element is to the text around it
 * @param categories - Tells what the elements in it are to their text
 * @param place - Where it stands
 * @returns What to read
 */
export function readNaming(
	element: MarkupElement,
	role: TextRole,
	categories: ContentCategories,
	place: NamingPlace,
): Naming {
	// A component that no pretender tells has props, and not the attributes of HTML. An element that the parser made
	// again has its attributes on the first one, which says its name
	if (
		element.isUnresolvedComponent() ||
		getElementWithAttributes(element) !== element ||
		NEVER_RENDERED.has(element.localName)
	) {
		return NOTHING;
	}
	const isArea = element.namespaceURI === HTML_NAMESPACE && element.localName === 'area';
	if (role === 'none' && !isArea) {
		return NOTHING;
	}
	const isSvg = element.namespaceURI === SVG_NAMESPACE && element.localName === 'svg';
	const isImage = element.namespaceURI === HTML_NAMESPACE && element.localName === 'img';
	const inputType = element.localName === 'input' ? (readAttribute(element, 'type') ?? 'text').toLowerCase() : null;
	const isButtonInput = inputType !== null && BUTTON_TYPES.has(inputType);
	// A picture can say that it is decoration without an attribute that names it (`aria-hidden`, `role`)
	if (
		!isSvg &&
		!isImage &&
		!NAMING_ATTRIBUTES.some(name => element.hasAttribute(name)) &&
		!(isButtonInput && element.hasAttribute('value'))
	) {
		return NOTHING;
	}

	const version = ARIA_RECOMMENDED_VERSION;
	const computed = getComputedRole(element.ownerMLDocument.specs, element, version);
	// An element that is not shown has no name, and what is written for it is proofread as the text in it is
	const readOwnSource = isHiddenByMarkup(element) ? readHiddenSource : readSource;
	const source = computed.role?.accessibleNameProhibited ? null : readOwnSource(element, version);
	// What a pretender says of the name (`aria.name`) is no text of the source
	const context = element.pretenderContext;
	const isNamedByPretender = context?.type === 'pretender' && context.aria?.name != null;
	const name = isNamedByPretender ? null : readName(element, source, version);

	const isJoining =
		!place.isAriaHidden &&
		!place.mayBeHidden &&
		!place.isLiteral &&
		(isImage ||
			isSvg ||
			((role === 'inline' || role === 'transparent') &&
				!!(computed.role?.accessibleNameFromContent || computed.role?.childrenPresentational))) &&
		!mayBeNamedByAnother(element, source) &&
		!hasBlock(element, categories);

	let inline: Naming['inline'] = null;
	const asides: (readonly RenderedText[])[] = [];

	const isDecoration =
		(isImage || isSvg) &&
		!place.mayBeHidden &&
		!place.isLiteral &&
		!mayBeNamedByAnother(element, source) &&
		(place.isAriaHidden
			? !element.mayHaveUnknownAttribute('aria-hidden')
			: source === null &&
				PRESENTATIONAL_ROLES.has(computed.role?.name ?? '') &&
				!element.mayHaveUnknownAttribute('alt')) &&
		!hasVisibleWords(element);

	if (isDecoration) {
		inline = { texts: [], replacesContent: true };
	} else if (isJoining) {
		if (name) {
			inline = { texts: name, replacesContent: !hasVisibleWords(element) };
		}
	} else if (name && !place.isAriaHidden && source !== 'aria-labelledby') {
		// The text of a name that `aria-labelledby` gives is read where it is written
		asides.push(name);
	}

	// What an option shows is read whatever its name is
	if (element.namespaceURI === HTML_NAMESPACE && SHOWS_ITS_LABEL.has(element.localName)) {
		pushAttribute(asides, element, 'label');
	}
	// A title is shown as a tooltip to every reader, so it is read even where the name is another one
	if (!(source === 'title' && (inline || asides.length > 0))) {
		pushAttribute(asides, element, 'title');
	}
	if (!place.isAriaHidden) {
		pushAttribute(asides, element, 'aria-description');
	}
	// The words that a control shows are read whatever its name is
	if (source !== 'placeholder') {
		pushAttribute(asides, element, 'placeholder');
	}
	if (isButtonInput && source !== 'value') {
		pushAttribute(asides, element, 'value');
	}
	// The words of an `svg` that the name stands for are not read with it
	if (isSvg && inline?.replacesContent) {
		const desc = readSvgText(element, 'desc');
		if (desc) {
			asides.push(desc);
		}
	}

	return { inline, asides };
}

/** The source of the name of the element, or `null` when it has none. */
function readSource(element: MarkupElement, version: ARIAVersion) {
	return element.getAccessibleName(version) === '' ? null : element.getAccessibleNameSource(version);
}

/** Where the words are that an element which is not shown says in place of a name, or `null` when it says none. */
function readHiddenSource(element: MarkupElement): ReturnType<typeof readSource> {
	if (readAttributeTexts(element, 'aria-label')) {
		return 'aria-label';
	}
	if (element.namespaceURI === SVG_NAMESPACE) {
		return element.localName === 'svg' && readSvgText(element, 'title') ? 'svg-title' : null;
	}
	const hasAlt = element.localName === 'img' || element.localName === 'area' || element.localName === 'input';
	return hasAlt && readAttributeTexts(element, 'alt') ? 'alt' : null;
}

/**
 * The characters of a name that is not the content, or `null` when it is the content, or is not known.
 */
function readName(
	element: MarkupElement,
	source: ReturnType<typeof readSource>,
	version: ARIAVersion,
): readonly RenderedText[] | null {
	switch (source) {
		case 'alt':
		case 'aria-label':
		case 'aria-placeholder':
		case 'placeholder':
		case 'title':
		case 'value': {
			return readAttributeTexts(element, source);
		}
		case 'aria-labelledby': {
			return readLabelledby(element, version);
		}
		case 'svg-title': {
			return readSvgText(element, 'title');
		}
		// The words of `label`, `legend`, `caption` and `figcaption`, and those of the content, are read where they are
		// written, and the default names of a button are in no source
		default: {
			return null;
		}
	}
}

/**
 * Whether something that the markup does not tell may give the element another name than the one that it says: a
 * spread attribute can give an `aria-label` or an `aria-labelledby`, which come before the others.
 */
function mayBeNamedByAnother(element: MarkupElement, source: ReturnType<typeof readSource>): boolean {
	if (source === 'aria-labelledby') {
		return false;
	}
	return (
		(source !== 'aria-label' && element.mayHaveUnknownAttribute('aria-label')) ||
		element.mayHaveUnknownAttribute('aria-labelledby')
	);
}

function pushAttribute(asides: (readonly RenderedText[])[], element: MarkupElement, name: string) {
	const texts = readAttributeTexts(element, name);
	if (texts) {
		asides.push(texts);
	}
}

/**
 * The characters of an attribute value, with the white space at both ends left out, as the name of the element is.
 *
 * @returns The characters, or `null` when the value is not known or says nothing
 */
function readAttributeTexts(element: MarkupElement, name: string): readonly RenderedText[] | null {
	const value = readAttribute(element, name);
	if (value == null) {
		return null;
	}
	const attribute = element.getAttributeNode(name);
	const valueNode = attribute?.valueNode;
	const pieces = attribute?.renderedValue;
	const texts: readonly RenderedText[] =
		valueNode && pieces ? pieces.map(piece => ({ node: valueNode, ...piece })) : [{ node: element, text: value }];
	const trimmed = trimTexts(texts);
	return trimmed.some(({ text }) => hasCharacter(text)) ? trimmed : null;
}

/** Leaves out the ASCII white space at both ends of texts that follow each other. */
function trimTexts(texts: readonly RenderedText[]): readonly RenderedText[] {
	const trimmed = [...texts];
	while (trimmed.length > 0) {
		const first = trimmed[0]!;
		const text = first.text.replace(/^[\t\n\f\r ]+/, '');
		if (text === first.text) {
			break;
		}
		if (text !== '') {
			trimmed[0] = isAsWritten(first)
				? { ...first, text, start: first.start + first.text.length - text.length }
				: { ...first, text };
			break;
		}
		trimmed.shift();
	}
	while (trimmed.length > 0) {
		const last = trimmed.at(-1)!;
		const text = last.text.replace(/(?<![\t\n\f\r ])[\t\n\f\r ]+$/, '');
		if (text === last.text) {
			break;
		}
		if (text !== '') {
			trimmed[trimmed.length - 1] = isAsWritten(last)
				? { ...last, text, end: last.end - (last.text.length - text.length) }
				: { ...last, text };
			break;
		}
		trimmed.pop();
	}
	return trimmed;
}

/** Whether the characters are those of the source, so that a part of them is a part of it. */
function isAsWritten(text: RenderedText): text is RenderedText & { readonly start: number; readonly end: number } {
	return text.start !== undefined && text.node.raw.slice(text.start, text.end) === text.text;
}

/**
 * The text of the elements that `aria-labelledby` refers to, placed at the value of the attribute. The words are those
 * of another place, where they are read as well, so that a diagnostic about them alone is told there.
 */
function readLabelledby(element: MarkupElement, version: ARIAVersion): readonly RenderedText[] | null {
	if (labelledbyMayReferToUnknownId(element) || mayBeUnknownWhereReferred(element)) {
		return null;
	}
	const text = element.getAccessibleName(version);
	const valueNode = element.getAttributeNode('aria-labelledby')?.valueNode;
	return valueNode
		? [{ node: valueNode, text, start: 0, end: valueNode.raw.length, isBorrowed: true }]
		: [{ node: element, text }];
}

function mayBeUnknownWhereReferred(element: MarkupElement): boolean {
	const ids = splitOnAsciiWhitespace(element.getAttribute('aria-labelledby') ?? '');
	return ids.some(id => {
		const referred = element.ownerMLDocument.getElementById(id);
		return !!referred && (referred.referencedTextMayBeUnknown(element) || holdsExpressionInName(referred));
	});
}

/** Whether an attribute that the name of the element can be computed from has a value that code writes a part of. */
function holdsExpressionInName(element: MarkupElement): boolean {
	return (
		[...NAMING_ATTRIBUTES, 'value'].some(name => holdsExpression(element, name)) ||
		holdsExpressionInNameOfSome(getShownContent(element).nodes)
	);
}

/** As {@link holdsExpressionInName}, of the elements among the nodes, those in blocks (`{#each}`) included. */
function holdsExpressionInNameOfSome(nodes: readonly MarkupNode[]): boolean {
	return nodes.some(node => {
		if (node.is(node.ELEMENT_NODE)) {
			return holdsExpressionInName(node);
		}
		return (
			node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && holdsExpressionInNameOfSome([...node.getPureChildNodes()])
		);
	});
}

/** The text of the first `title` or `desc` child of an `svg`, or `null` when it has none that is told. */
function readSvgText(element: MarkupElement, localName: 'desc' | 'title'): readonly RenderedText[] | null {
	const child = getShownContent(element).nodes.find(
		(node): node is MarkupElement =>
			node.is(node.ELEMENT_NODE) && node.namespaceURI === SVG_NAMESPACE && node.localName === localName,
	);
	if (!child) {
		return null;
	}
	const { nodes } = getShownContent(child);
	// What is in the branches of the statements of a template language (`<% if (a) { %>`) is no one text
	if (nodes.some(node => getFlatBranchesIn(node, child).length > 0)) {
		return null;
	}
	const texts: RenderedText[] = [];
	for (const node of nodes) {
		if (node.is(node.COMMENT_NODE)) {
			continue;
		}
		// What the code in braces renders is read when all of it is told, as in the content of an element
		if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			const pieces = node.renderedText;
			const holdsNodes = [...node.getPureChildNodes()].some(child => !child.is(child.COMMENT_NODE));
			if (holdsNodes || !pieces?.every(piece => piece !== null)) {
				return null;
			}
			texts.push(...pieces.map(piece => ({ node, ...piece })));
			continue;
		}
		if (!node.is(node.TEXT_NODE)) {
			return null;
		}
		if (isOfComponent(node)) {
			texts.push({ node, text: node.data });
		} else {
			texts.push(...node.renderedText.map(piece => ({ node, ...piece })));
		}
	}
	const trimmed = trimTexts(texts);
	return trimmed.some(({ text }) => hasCharacter(text)) ? trimmed : null;
}

/** Whether the element has a block in it, so that no text of it stands in a sentence. */
function hasBlock(element: MarkupElement, categories: ContentCategories): boolean {
	return getShownContent(element).nodes.some(
		node => node.is(node.ELEMENT_NODE) && (categories.roleOf(node) === 'block' || hasBlock(node, categories)),
	);
}

/**
 * Whether a reader of the page sees words in the element, or may see them as far as the markup tells. The `title` and
 * `desc` of an `svg` are not shown as its content.
 */
function hasVisibleWords(element: MarkupElement): boolean {
	const content = getShownContent(element);
	const { attributes } = getElementWithAttributes(element);
	if (attributes.some(({ isInnerHTML, isTextContent }) => isInnerHTML || isTextContent)) {
		return true;
	}
	return content.nodes.some(node => showsWords(node));
}

function showsWords(node: MarkupNode): boolean {
	if (node.is(node.TEXT_NODE)) {
		return hasWord(node.data);
	}
	if (node.is(node.ELEMENT_NODE)) {
		if (node.namespaceURI === SVG_NAMESPACE && (node.localName === 'title' || node.localName === 'desc')) {
			return false;
		}
		return node.isUnresolvedComponent() || hasVisibleWords(node);
	}
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return (
			node.renderedText?.some(piece => piece === null || hasWord(piece.text)) !== false ||
			[...node.getPureChildNodes()].some(child => showsWords(child))
		);
	}
	return false;
}
