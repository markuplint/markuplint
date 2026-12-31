/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- AccnameElement wraps mutable DOM types */

/**
 * Minimal node interface for accessible name computation.
 * Structurally compatible with both DOM `Element` and `MLElement`,
 * enabling the AccName algorithm to run in both JSDOM (tests, accname-computation.ts)
 * and ml-core (MLElement-based lint rules) environments without adaptation.
 */
export interface AccnameNode {
	readonly nodeType: number;
	readonly textContent: string | null;
}

/**
 * Minimal element interface for accessible name computation.
 * MLElement satisfies this interface via structural typing (no adapter needed).
 */
export interface AccnameElement extends AccnameNode {
	readonly nodeType: number;
	readonly localName: string;
	readonly id: string;
	readonly namespaceURI: string | null;
	getAttribute(name: string): string | null;
	hasAttribute(name: string): boolean;
	readonly parentElement: AccnameElement | null;
	/**
	 * The root of the tree of the element. An element and its parent element are in the same tree,
	 * unless the parent element is only the syntactical parent, as `MLElement#parentElement` is for the
	 * top of the content of a `template` element: see `getTreeParentElement`. An implementation without
	 * it has no tree boundary.
	 */
	getRootNode?(): unknown;
	readonly children: Iterable<AccnameElement>;
	readonly childNodes: Iterable<AccnameNode>;
}

/**
 * Environment-dependent resolver for accessible name computation.
 *
 * Decouples the pure AccName algorithm (accname/) from DOM traversal
 * and role resolution. Two implementations exist:
 * - **accname-computation.ts**: DOM-based resolver using `document.getElementById`,
 *   `querySelectorAll`, and `getComputedRole` for JSDOM/browser environments.
 * - **ml-core**: MLElement-based resolver using the parsed MLDOM tree.
 */
export interface AccnameResolver {
	/**
	 * The element that an id refers to when it is written on `referrer`.
	 */
	getElementById(id: string, referrer: AccnameElement): AccnameElement | null;
	getLabelsForId(id: string): readonly AccnameElement[];
	/**
	 * The `label` elements that name the element, or may name it as far as the markup tells, in tree order. Used by
	 * ml-core, whose tree has what the DOM has not: a `for` or an `id` that is not known until it is rendered, a
	 * component that may render a control, and branches of which one is rendered.
	 * Absent, they are those that `getLabelsForId` gives, then the ancestors that the HTML Standard makes the labels of
	 * the element.
	 */
	getLabels?(el: AccnameElement): readonly AccnameElement[];
	/**
	 * Whether the role of the element allows a name from its content. Not asked in an `aria-labelledby` traversal, where
	 * the content is read whatever the role is.
	 *
	 * The role may depend on a name (`:aria(has name)`), whose computation asks for roles in turn. An implementation that
	 * computes the role asks for it through `askOfRole`, here, in `isEmbeddedControl` and in
	 * `isExposedAsPresentational`: the names of many elements would depend on each other otherwise.
	 */
	allowsNameFromContent(el: AccnameElement): boolean;
	isHidden(el: AccnameElement): boolean;
	/**
	 * Whether the text that is a child of the element is not shown, while an element in it may be: `visibility:
	 * hidden`, which a descendant can set back. Absent, every text is read.
	 */
	hidesText?(el: AccnameElement): boolean;
	/**
	 * Whether the text that is a child of the element is closed, while the element is shown: the text of a closed
	 * `details`. The element is not hidden for what refers to it, where one of `hidesText` is. Absent, no text is.
	 */
	hasClosedText?(el: AccnameElement): boolean;
	/**
	 * Checks if an element is an embedded control whose value should be used
	 * in name-from-content computation (textbox, combobox, listbox, spinbutton, slider, searchbox).
	 */
	isEmbeddedControl(el: AccnameElement): boolean;
	/**
	 * Checks if an element is exposed with an explicit `none` or `presentation`
	 * role, so that Step 2E does not use its host language text alternative.
	 * Asked only of an element that Step 2E may name.
	 * When absent, no element is treated so.
	 */
	isExposedAsPresentational?(el: AccnameElement): boolean;
	/**
	 * Called for every element the computation reaches, before Step 2A, so that
	 * a caller can tell which attributes of a descendant took part in a name.
	 * An element that the computation does not reach (the subtree of a hidden
	 * element, or of one named before content) is never reported.
	 */
	onVisit?(el: AccnameElement, visit: AccnameVisit): void;
	/**
	 * Returns a pre-computed name for an element, bypassing the standard algorithm.
	 * Used by ml-core for Pretender integration where framework components provide
	 * accessible names through configuration.
	 */
	getPrecomputedName?(el: AccnameElement): string | null;
	/**
	 * Returns the child nodes to traverse for `el`, in place of `el.childNodes`.
	 * Used by ml-core for a pretended component: it renders its own elements around
	 * the children given at the usage site (`contents` of the pretender), and those
	 * can carry the accessible name (`<button><img alt="Save"></button>`).
	 * Also the rendered children, when they are not the syntactical ones: the
	 * child nodes of an attached shadow root, and none for an ordinary
	 * `template` element, whose content is not rendered where it is written.
	 * An element whose shadow root is only maybe attached is given none as
	 * well, because that root is not there to read.
	 * Consulted by name-from-content, label text, the legend/caption/SVG `title`
	 * lookups, the `<select>` options, and wherever the computation reads an
	 * element's text (`getTextContent`): an option, an SVG `title`, the value of
	 * an embedded control. `hasSvgAccessibleNameSource` is the exception.
	 */
	getChildNodes?(el: AccnameElement): Iterable<AccnameNode>;
	/**
	 * Whether `absent` may not be rendered while `rendered` is, as when the children `getChildNodes`
	 * returns are the branches of a conditional block, of which one is rendered. A lookup that takes the
	 * first child of a name (`legend`, `caption`, the SVG `title`) then also takes a later child (`rendered`)
	 * that every earlier one (`absent`) may be absent with, as that child may be the first that is rendered.
	 * Absent, the first child is the only one.
	 */
	mayBeAbsentWith?(absent: AccnameElement, rendered: AccnameElement): boolean;
}

/**
 * What the computation has gone through on its way to the current node and does not read again: the ids that an
 * `aria-labelledby` referred to, and the `label` elements whose text it is collecting. A control may be in the `label`
 * of another control whose `label` holds the first one, and a `label` may refer to a control in itself.
 */
export type AccnameVisited = ReadonlySet<string | AccnameElement>;

/**
 * The recursive entry of the computation (`computeAccessibleNameInternal`),
 * handed to the steps that compute the text alternative of another node.
 */
export type AccnameComputeFn = (
	el: AccnameElement,
	resolver: AccnameResolver,
	inLabelledbyTraversal: boolean,
	visited: AccnameVisited,
) => AccnameResult;

/**
 * How the computation reached an element (see `AccnameResolver.onVisit`).
 */
export interface AccnameVisit {
	/**
	 * Whether Step 2A found the element hidden, which ends the computation of
	 * it. Step 2A does not apply inside an `aria-labelledby` traversal whose
	 * directly referenced node is hidden, so no element is found hidden there.
	 */
	readonly hidden: boolean;
	/**
	 * Whether the element is an embedded control reached by name-from-content
	 * recursion (Step 2C), whose value is used and whose `aria-label` is ignored.
	 */
	readonly embeddedControl: boolean;
	/**
	 * Whether the element is part of an ongoing `aria-labelledby` traversal, in
	 * which Step 2B is not applied.
	 */
	readonly inLabelledbyTraversal: boolean;
}

/**
 * Identifies the source of an element's accessible name per HTML-AAM §4.1.
 * Used for diagnostic purposes (e.g., reporting which source provided the name).
 */
export type AccnameSource =
	| 'aria-labelledby'
	| 'aria-label'
	| 'label'
	| 'label-attribute'
	| 'alt'
	| 'content'
	| 'title'
	| 'placeholder'
	| 'aria-placeholder'
	| 'value'
	| 'legend'
	| 'caption'
	| 'figcaption'
	| 'svg-title'
	| 'default';

/**
 * Result of accessible name computation, including the name string and its source.
 */
export interface AccnameResult {
	readonly name: string;
	readonly source: AccnameSource | null;
}

export interface AccnameOptions {
	readonly inLabelledbyTraversal?: boolean;
	readonly visited?: AccnameVisited;
}
