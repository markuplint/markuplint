import type { MarkupDocument, MarkupElement } from './markup.js';

import { contentModelCategoryToTagNames, getContentModel, getSpec } from '@markuplint/ml-spec';

/**
 * What an element is to the text around it:
 *
 * - `inline`: the text before it, the text in it and the text after it are read as one
 * - `block`: a paragraph ends before it, and another one starts after it
 * - `opaque`: the text before it and the text after it are parts of one paragraph, and what stands between them is not
 *   known, or is something that a text cannot tell
 */
export type TextRole = 'inline' | 'block' | 'opaque';

type Category = Parameters<typeof contentModelCategoryToTagNames>[0];

/** The selectors of a category, by the name of the element that each of them is for. */
type SelectorsByName = ReadonlyMap<string, readonly string[]>;

/**
 * The phrasing elements that are `opaque` though they take phrasing content, for a reason that neither their category
 * nor their content model tells:
 *
 * - What they say of their text would be lost if it was read as the text around it: that it is stressed (`em`,
 *   `strong`), that it is no longer right (`s`), that it is code and not a sentence (`code`).
 * - A part of their text is the reading of another part (`ruby`).
 * - They do not show their text: they show a gauge (`meter`, `progress`), or nothing (`datalist`).
 */
const OPAQUE_PHRASING: ReadonlySet<string> = new Set([
	'code',
	'datalist',
	'em',
	'meter',
	'progress',
	'ruby',
	's',
	'strong',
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
	readonly #interactive: SelectorsByName;

	/**
	 * @param document - The document that the elements are of
	 */
	constructor(document: MarkupDocument) {
		const { specs, def } = document.specs;
		this.#specs = specs;
		this.#phrasing = selectorsByName('#phrasing', def);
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
		const spec = getSpec<'obsolete' | 'contentModel'>(element, this.#specs);
		if (!spec || spec.obsolete) {
			// The specification puts neither in a category: a custom element, a name that is not HTML, `font`
			return 'opaque';
		}
		if (!isIn(element, this.#phrasing)) {
			return 'block';
		}
		if (OPAQUE_PHRASING.has(element.localName) || isIn(element, this.#interactive)) {
			return 'opaque';
		}
		// `br` and `img` take nothing, and what `a`, `del`, `ins`, `object` or `slot` takes is what the element around
		// it does. A condition of the content model tells what can be in the element at a place, not whether the text
		// goes on through it
		return takes(spec.contentModel.contents, 'phrasing') ? 'inline' : 'opaque';
	}

	/**
	 * Whether the text directly in an element forms paragraphs, which other content can stand between.
	 *
	 * The answer for a `div` depends on what it is in (`select`, `dl`), so that every ancestor of it is looked at, and
	 * the time for it grows with its depth.
	 *
	 * @see https://html.spec.whatwg.org/multipage/dom.html#paragraphs
	 * @param element - An element of the document
	 * @returns `true` for an element that takes phrasing content and content that is not
	 */
	takesFlowContent(element: MarkupElement): boolean {
		return takes(getContentModel(element, this.#specs), 'flow');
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
function takes(model: unknown, category: 'flow' | 'phrasing'): boolean {
	if (typeof model === 'string') {
		return model.startsWith(`:model(${category})`);
	}
	return typeof model === 'object' && model !== null && Object.values(model).some(part => takes(part, category));
}
