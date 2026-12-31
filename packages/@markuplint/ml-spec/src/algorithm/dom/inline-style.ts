import type { MLAttrLike } from './has-unknown-id.js';

import { SVG_NAMESPACE } from '../../const/index.js';

import { isWrittenAttrUnknown, mayAttrBeSetByCode } from './has-unknown-id.js';
import { getComposedParentElement } from './tree-boundary.js';

/** Stands for a value that the markup does not tell. It is no keyword of CSS */
const UNKNOWN_VALUE = '?';

/**
 * Whether the markup of an element is known to give it `display: none`: the `style` attribute, or else, for an element of
 * SVG, the presentation attribute, which comes before every other style of the author.
 *
 * The style sheets of the page are not known. Nor is a shorthand property read (`all`).
 *
 * @param el - An element
 * @returns `true` when it is known to be `none`
 * @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
 */
export function isDisplayNoneByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return getDisplay(el) === 'none' && !mayDisplayBeSetByCode(el);
}

/**
 * Whether the markup of an element gives it another `display` than `none`, or one that is not known (`var(--a)`,
 * `{{ a }}`): a style of the user agent (`hidden`) does not win over it. A `style` that is code as a whole is not taken
 * to give one: most do not. A keyword that does not exist is not told from a new one.
 *
 * @param el - An element
 * @returns `true` when it may be another one
 */
export function mayBeDisplayedByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const display = getDisplay(el);
	return display !== null && display !== 'none';
}

/**
 * Whether the markup of an element is known to leave its `display` to the style sheets.
 *
 * @param el - An element
 * @returns `true` when neither the markup nor code sets it
 */
export function setsNoDisplay(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return getDisplay(el) === null && !mayDisplayBeSetByCode(el);
}

function getDisplay(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): string | null {
	return getMarkupValue(el, 'display');
}

/**
 * The value that the markup gives a property, in lower case, {@link UNKNOWN_VALUE}, or null when it gives none: `revert`
 * and `revert-layer` go back to the style of the user agent.
 */
function getMarkupValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	property: 'display' | 'visibility' | 'content-visibility',
): string | null {
	const directive = getDirectiveValue(el, property);
	const value =
		(directive === undefined ? getDeclaredValue(el, property) : directive) ??
		(property === 'content-visibility' ? null : getPresentationAttribute(el, property));
	return value === 'revert' || value === 'revert-layer' ? null : value;
}

/**
 * The value of the style directive of Svelte (`style:display="none"`), which wins over the `style` attribute: Svelte
 * takes the property out of that one, also when the directive gives no value (`style:display={null}`).
 *
 * @returns The value, {@link UNKNOWN_VALUE}, null when it gives none, or `undefined` when there is no directive
 * @see https://svelte.dev/docs/svelte/style
 */
function getDirectiveValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	property: string,
): string | null | undefined {
	const name = [`style:${property}|important`, `style:${property}`].find(directive => el.hasAttribute(directive));
	const attr = name === undefined ? null : (el.getAttributeNode(name) as MLAttrLike | null);
	if (!attr || !isStyleDirective(attr)) {
		return undefined;
	}
	const value = readDirectiveValue(attr);
	// CSS drops a value that is not valid
	return value !== null && isInvalid(property, value) ? null : value;
}

/**
 * It is read from what is written: the spec of Svelte says that the value of every style directive is code, so that no
 * rule checks it as that of a `style` attribute. Code that is nothing but a string of one word, `null` or `undefined` is
 * read too.
 */
function readDirectiveValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttrLike,
): string | null {
	const written = attr.valueNode?.raw ?? attr.value;
	const code = attr.startQuote?.raw === '{' ? written : /^\{([^{}]*)\}$/.exec(written)?.[1];
	if (code !== undefined) {
		if (/^\s*(?:null|undefined)\s*$/.test(code)) {
			return null;
		}
		const text = /^\s*(["'`])([\w-]*)\1\s*$/.exec(code)?.[2];
		return text === undefined ? UNKNOWN_VALUE : text.toLowerCase() || null;
	}
	if (written.includes('{') || attr.equal?.raw === '') {
		// Without a value it is that of the variable of the name
		return UNKNOWN_VALUE;
	}
	return attr.value.trim().toLowerCase() || null;
}

/**
 * The `style` attribute itself. With the spec of Svelte, `style:color="red"` has the name `style` too, and
 * {@link getDirectiveValue} is what reads it.
 */
function getStyleAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): MLAttrLike | null {
	const attr = el.getAttributeNode('style') as MLAttrLike | null;
	if (!attr || !isStyleDirective(attr)) {
		return attr;
	}
	return attrsOf(el).find(other => !other.isAbsent && other.isNamedBy?.('style') && !isStyleDirective(other)) ?? null;
}

/**
 * The element as `@markuplint/ml-core` hands it over. `attrNameRoute` is what tells Svelte, the one syntax with this
 * route, also when its spec is not loaded: `style:display` of HTML or Vue is an attribute that does nothing.
 */
type MLElementLike = { readonly ownerMLDocument?: { readonly attrNameRoute?: string } };

function isStyleDirective(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttrLike,
): boolean {
	const { ownerMLDocument } = (attr.ownerElement ?? {}) as MLElementLike;
	return ownerMLDocument?.attrNameRoute === 'dom-api-when-dynamic' && attr.isPrefixedBy?.('style:') === true;
}

/**
 * Whether code may give the element a `display`: with a style beside a `style` that is written (`style="…" :style="a"`),
 * with a `style` that is not made of declarations alone (`style={a}`, `style="{{ a }}"`), or by showing and hiding it. It
 * looks at every attribute, so it is asked last: `isExposed` asks every ancestor of every element.
 */
function mayDisplayBeSetByCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const isToggled = attrsOf(el).some(attr => attr.togglesDisplay);
	if (isToggled || getDirectiveValue(el, 'display') !== undefined) {
		return isToggled;
	}
	const style = getStyleAttr(el);
	return (
		hasStyleOfCodeBeside(el) ||
		(!!style?.isDynamicValue &&
			splitDeclarations(style.value).some(({ name, value }) => name === null || value === null))
	);
}

function hasStyleOfCodeBeside(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const written = getStyleAttr(el);
	return attrsOf(el).some(attr => attr !== written && isDynamicAttrOf(attr, 'style') && !isStyleDirective(attr));
}

/**
 * The `content-visibility` that the `style` attribute of an element declares. `hidden` hides what is in it.
 *
 * @param el - An element
 * @returns The value, {@link UNKNOWN_VALUE}, or null when it declares none
 */
export function getContentVisibility(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): string | null {
	return getMarkupValue(el, 'content-visibility');
}

/**
 * Whether the element is not visible. `visibility` is inherited, so the nearest markup that sets it (the `style`
 * attribute, or the presentation attribute of SVG), on the element or above it in the accessibility tree, says so: a
 * descendant can set `visible` back.
 *
 * @param el - An element
 * @returns `true` when what is written in the element itself is not visible
 */
export function isInvisibleByStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	let current: Element | null = el;
	while (current) {
		const visibility = getVisibility(current);
		if (visibility) {
			return visibility === 'hidden';
		}
		current = getComposedParentElement(current);
	}
	return false;
}

/**
 * Whether an element in the element sets `visibility: visible`, which shows it inside an invisible one.
 *
 * @param el - An element
 * @returns `true` when there is one
 */
export function hasVisibleDescendantByStyle(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return [...el.querySelectorAll('*')].some(child => getVisibility(child) === 'visible');
}

/**
 * The `visibility` that the markup of the element sets, or null when it sets none, or that of its parent. One that is not
 * known is `visible`: only what is known to be hidden is left out. `collapse` is `hidden` except for the parts of a table
 * and the items of a flex container, which are not rendered at all.
 *
 * @see https://w3c.github.io/accname/#computation-steps
 * > Nodes with CSS properties display:none, visibility:hidden, visibility:collapse or content-visibility:hidden: They are considered hidden, as they match the guidelines "not perceivable" and "explicitly hidden".
 */
function getVisibility(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): 'hidden' | 'visible' | null {
	switch (getMarkupValue(el, 'visibility')) {
		case null:
		case 'inherit':
		case 'unset': {
			return null;
		}
		case 'hidden':
		case 'collapse': {
			return 'hidden';
		}
		default: {
			return 'visible';
		}
	}
}

/**
 * The value that the `style` attribute declares for a property, in lower case: the last one, or the last important one.
 * {@link UNKNOWN_VALUE} when code comes after it (`display:none;{a}`) or gives the element a style as well
 * (`style="…" :style="a"`), which may undo it.
 *
 * Known bug: a semicolon in a string or in `url()` is read as the end of a declaration.
 */
function getDeclaredValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	property: string,
): string | null {
	const style = getStyleAttr(el)?.value;
	// Most elements have none, and every element of a document is asked
	if (!style?.toLowerCase().includes(property)) {
		return null;
	}
	let declared: string | null = null;
	let isImportant = false;
	for (const declaration of splitDeclarations(style)) {
		if (declaration.name === null) {
			// Code (`display:none;{a}`), which may declare the property again
			declared &&= UNKNOWN_VALUE;
			continue;
		}
		if (declaration.name !== property) {
			continue;
		}
		const [value = '', important] = (declaration.value ?? '').split('!').map(part => part.trim());
		const isValid =
			value !== '' && (important === undefined || important === 'important') && !isInvalid(property, value);
		if (isValid && (important === 'important' || !isImportant)) {
			declared = value;
			isImportant = important === 'important';
		}
	}
	return declared !== null && hasStyleOfCodeBeside(el) ? UNKNOWN_VALUE : declared;
}

/**
 * The declarations of a `style`, in lower case. The name is null for what cannot be one, which is code, and the value is
 * null for what has none.
 */
function splitDeclarations(style: string): readonly { readonly name: string | null; readonly value: string | null }[] {
	return style
		.replaceAll(/\/\*.*?\*\//gs, ' ')
		.toLowerCase()
		.split(';')
		.filter(declaration => declaration.trim() !== '')
		.map(declaration => {
			const colon = declaration.indexOf(':');
			const name = declaration.slice(0, colon === -1 ? undefined : colon).trim();
			return {
				name: /[^\w-]/.test(name) ? null : name,
				value: colon === -1 ? null : declaration.slice(colon + 1),
			};
		});
}

/**
 * The value of a presentation attribute, in lower case, {@link UNKNOWN_VALUE} when code gives it, or null when the
 * element has none, or one that is not valid (one with `!important` is not). A spread attribute changes nothing, as for
 * `style` and `hidden`: it may set each of them, and few do.
 *
 * @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
 */
function getPresentationAttribute(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: 'display' | 'visibility',
): string | null {
	if (el.namespaceURI !== SVG_NAMESPACE) {
		return null;
	}
	const written = el.getAttribute(name);
	if (hasDynamicAttr(el, name)) {
		return UNKNOWN_VALUE;
	}
	const value = written?.trim().toLowerCase();
	return !value || value.includes('!') || isInvalid(name, value) ? null : value;
}

/**
 * Whether the markup does not tell what an element has for an attribute, or that it has it at all: code gives its value,
 * beside a value that is written too (`open :open="a"`), or may set it.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` when it is not known
 */
export function isAttrUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	return isWrittenAttrUnknown(el, name) || mayAttrBeSetByCode(el, name) || hasDynamicAttr(el, name);
}

/**
 * Whether code gives the value of an attribute, which a value that is written may stand beside.
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` when one of its attributes of the name is given by code
 */
export function hasDynamicAttr(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	return attrsOf(el).some(attr => isDynamicAttrOf(attr, name));
}

/**
 * Whether code decides if an element has an attribute that is written on it: `hidden={a}`, which is left out for `false`, and
 * not `hidden="{{ a }}"` (`MLAttr#isAlwaysOutput`).
 *
 * @param el - The element
 * @param name - The name of the attribute
 * @returns `true` when one of its attributes of the name may be left out
 */
export function mayAttrBeLeftOut(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	name: string,
): boolean {
	return attrsOf(el).some(attr => isDynamicAttrOf(attr, name) && !attr.isAlwaysOutput);
}

function isDynamicAttrOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttrLike,
	name: string,
): boolean {
	return !!attr.isDynamicValue && !attr.isAbsent && (attr.isNamedBy?.(name) ?? attr.localName === name);
}

function attrsOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): readonly MLAttrLike[] {
	return [...el.attributes] as MLAttrLike[];
}

const VISIBILITY_KEYWORDS: ReadonlySet<string> = new Set([
	'collapse',
	'hidden',
	'inherit',
	'initial',
	'revert',
	'revert-layer',
	'unset',
	'visible',
]);

/**
 * Whether CSS drops a value as it is no keyword of the property. `visibility` has a closed set of them; `display` gets
 * new ones, so none of it is taken for invalid.
 *
 * @see https://drafts.csswg.org/css-display-4/#visibility
 */
function isInvalid(property: string, value: string): boolean {
	return property === 'visibility' && /^[a-z-]+$/.test(value) && !VISIBILITY_KEYWORDS.has(value);
}
