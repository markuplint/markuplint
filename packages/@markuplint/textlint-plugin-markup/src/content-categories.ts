import type { MarkupDocument, MarkupElement } from './markup.js';

import { contentModelCategoryToTagNames, getContentModel, getSpec } from '@markuplint/ml-spec';

/**
 * What an element is to the text around it:
 *
 * - `inline`: the text before it, the text in it and the text after it are read as one
 * - `transparent`: it is as if it was not there: as `inline`, and a paragraph can end in it as well
 * - `marked`: as `transparent`, but the text in it is not read as one with the text around it
 * - `alternative`: the text around it has the text in it, or has nothing there
 * - `none`: it shows nothing, and the text before it and the text after it are read as one
 * - `block`: a paragraph ends before it, and another one starts after it
 * - `opaque`: the text before it and the text after it are parts of one paragraph, and what stands between them is not
 *   known, or is something that a text cannot tell
 */
export type TextRole = 'alternative' | 'block' | 'inline' | 'marked' | 'none' | 'opaque' | 'transparent';

type Category = Parameters<typeof contentModelCategoryToTagNames>[0];

/** The selectors of a category, by the name of the element that each of them is for. */
type SelectorsByName = ReadonlyMap<string, readonly string[]>;

/** The elements whose role neither their category nor their content model tells. */
const ROLES: ReadonlyMap<string, TextRole> = new Map<string, TextRole>([
	// The HTML Standard finds the paragraphs in a view of the document that has their contents in their place. What a
	// link or a deletion says of its text would be lost if it was read as the text around it
	// @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs
	['ins', 'transparent'],
	['map', 'transparent'],
	['a', 'marked'],
	['del', 'marked'],

	// It is shown only where no script runs
	['noscript', 'alternative'],

	// They say of their text that it is stressed, that it is no longer right, or that it is code and not a sentence
	['code', 'opaque'],
	['em', 'opaque'],
	['s', 'opaque'],
	['strong', 'opaque'],

	// It ends a line, which is neither a space nor the end of a paragraph
	['br', 'opaque'],

	// They do not show their text: they show a gauge, or nothing
	['datalist', 'opaque'],
	['meter', 'opaque'],
	['progress', 'opaque'],

	// The reading of a text, which is written beside it. The base is of the text. `rb` and `rtc` are obsolete, and
	// what a browser does with them has not changed
	// @see https://html.spec.whatwg.org/multipage/rendering.html#phrasing-content-3
	['rb', 'inline'],
	['rp', 'none'],
	['rt', 'none'],
	['rtc', 'none'],
]);

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Tells what the elements of a document are to its text, from the content categories and the content models of the
 * specification that the document is read with: the HTML Standard, with what the `specs` of the configuration change of
 * its elements. An element that only the `specs` have is a custom element all the same, as `schemaToSpec` of
 * `@markuplint/ml-spec` leaves its content model out.
 *
 * An element that it is not sure of is `opaque`. To read two texts as one that are not gives a diagnostic about words
 * that nobody wrote, while to keep two texts apart that are one only misses a diagnostic.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#kinds-of-content
 */
export class ContentCategories {
	readonly #specs: MarkupDocument['specs']['specs'];
	readonly #phrasing: SelectorsByName;
	readonly #embedded: SelectorsByName;
	readonly #interactive: SelectorsByName;

	/**
	 * @param document - The document that the elements are of
	 */
	constructor(document: MarkupDocument) {
		const { specs, def } = document.specs;
		this.#specs = specs;
		this.#phrasing = selectorsByName('#phrasing', def);
		this.#embedded = selectorsByName('#embedded', def);
		this.#interactive = selectorsByName('#interactive', def);
	}

	/**
	 * @param element - An element of the document. A component that a pretender resolves is the element it stands for
	 * @returns What the element is to the text around it
	 */
	roleOf(element: MarkupElement): TextRole {
		if (element.isUnresolvedComponent() || element.namespaceURI !== HTML_NAMESPACE) {
			return 'opaque';
		}
		const role = ROLES.get(element.localName);
		if (role) {
			return role;
		}
		const spec = getSpec<'obsolete' | 'contentModel'>(element, this.#specs);
		if (!spec || spec.obsolete) {
			// The specification puts neither in a category: a custom element, a name that is not HTML, `font`
			return 'opaque';
		}
		if (!isIn(element, this.#phrasing)) {
			return 'block';
		}
		if (isIn(element, this.#embedded) || isIn(element, this.#interactive)) {
			return 'opaque';
		}
		const { contents } = spec.contentModel;
		if (contents === false) {
			// It is there for a script, a browser or a search engine to read (`wbr`, `meta`, a hidden `input`)
			return 'none';
		}
		// What `slot` takes is what the element around it does, and what takes its place is not told. A condition of the
		// content model tells what can be in the element at a place, not whether the text goes on through it
		return takes(contents, 'phrasing') ? 'inline' : 'opaque';
	}

	/**
	 * Whether the text directly in an element forms paragraphs, which other content can stand between. The answer for a
	 * `div` depends on what it is in (`option`, `dl`).
	 *
	 * @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs
	 * @param element - An element of the document
	 * @returns `true` for an element that takes phrasing content and content that is not: flow content, or a heading
	 *   (`summary`, `legend`). A control whose words are a label (`option`) takes neither
	 */
	formsParagraphs(element: MarkupElement): boolean {
		const model = getContentModel(element, this.#specs);
		return takes(model, 'flow') || takes(model, 'heading');
	}
}

function selectorsByName(category: Category, def: MarkupDocument['specs']['def']): SelectorsByName {
	const selectors = new Map<string, string[]>();
	for (const selector of contentModelCategoryToTagNames(category, def)) {
		// Up to an attribute, a pseudo-class or a namespace. `#text` and `#custom` have no name
		const name = /^[^#[:|]+/.exec(selector)?.[0];
		if (name === undefined) {
			continue;
		}
		const sameName = selectors.get(name);
		if (sameName) {
			sameName.push(selector);
		} else {
			selectors.set(name, [selector]);
		}
	}
	return selectors;
}

/**
 * Most categories have an element by its name alone, and some by its attributes as well (`link[rel=stylesheet]`). A
 * selector is evaluated only for the second kind.
 */
function isIn(element: MarkupElement, category: SelectorsByName): boolean {
	const name = element.localName;
	return category.get(name)?.some(selector => selector === name || element.matches(selector)) ?? false;
}

/**
 * Whether a content model has a pattern of a category, with or without exceptions (`:model(flow):not(header)`).
 */
function takes(model: unknown, category: 'flow' | 'heading' | 'phrasing'): boolean {
	if (typeof model === 'string') {
		return model.startsWith(`:model(${category})`);
	}
	return typeof model === 'object' && model !== null && Object.values(model).some(part => takes(part, category));
}
