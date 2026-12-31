import { SVG_NAMESPACE, XHTML_NAMESPACE } from '../../const/index.js';

import {
	getContentVisibility,
	mayAttrBeLeftOut,
	hasVisibleDescendantByStyle,
	isAttrUnknown,
	isDisplayNoneByMarkup,
	isInvisibleByStyle,
	mayBeDisplayedByMarkup,
} from './inline-style.js';
import { isDatalistElement } from './tree-boundary.js';

/**
 * The elements of HTML whose text the page does not show, as the style sheet of the user agent has them. `area`, which it
 * has too, is not here: it is exposed with its image. A `template` is not either: its content is another tree. Nor is
 * `datalist`, which {@link hidesSubtreeByMarkup} asks, nor what is no content of an element with a name (`head`, `title`)
 * or has no text (`base`, `link`). A `noscript` is taken as a page with scripting has it, as the
 * accessibility tree is (`isExposed`).
 *
 * @see https://html.spec.whatwg.org/multipage/rendering.html#hidden-elements
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-noscript-element
 */
const NEVER_RENDERED_HTML_ELEMENTS: ReadonlySet<string> = new Set([
	'noembed',
	'noframes',
	'noscript',
	'rp',
	'script',
	'style',
]);

/**
 * The elements of SVG that are never rendered where they are written, in lower case. `title` and `desc` are not here: the
 * computation of a name reads them in their own way.
 *
 * @see https://w3c.github.io/svgwg/svg2-draft/render.html#TermNeverRenderedElement
 * @see https://drafts.csswg.org/filter-effects-1/#FilterElement
 */
const NEVER_RENDERED_SVG_ELEMENTS: ReadonlySet<string> = new Set([
	'clippath',
	'defs',
	'filter',
	'lineargradient',
	'marker',
	'mask',
	'metadata',
	'pattern',
	'radialgradient',
	'script',
	'style',
	'symbol',
]);

/**
 * Whether the markup of an element says that neither it nor anything in it is rendered, whatever is set in it: the
 * `hidden` attribute, a `display` of `none` or a `content-visibility` of `hidden` in the `style` attribute, a `display` of
 * `none` as the presentation attribute of SVG, or a `datalist`.
 *
 * `hidden` is a `display` of the user agent, over which one in the `style` attribute wins. `until-found` is a
 * `content-visibility`, over which one of those does. One that code gives (`hidden={a}`) is not known to be there,
 * unless the output has it for every value (`hidden="{{ a }}"`).
 *
 * @param el - An element
 * @returns `true` when the element is hidden with its content
 * @see https://w3c.github.io/aria/#tree_exclusion
 * @see https://html.spec.whatwg.org/multipage/rendering.html#hidden-elements
 */
export function hidesSubtreeByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const contentVisibility = getContentVisibility(el);
	return (
		isDisplayNoneByMarkup(el) ||
		contentVisibility === 'hidden' ||
		(el.hasAttribute('hidden') &&
			!mayAttrBeLeftOut(el, 'hidden') &&
			(el.getAttribute('hidden')?.toLowerCase() === 'until-found'
				? contentVisibility === null
				: !mayBeDisplayedByMarkup(el))) ||
		isDatalistElement(el)
	);
}

/**
 * Whether the markup of an element says that the page does not show it: {@link hidesSubtreeByMarkup}, an element that is
 * never rendered (`noscript`, the `defs` of SVG), or a `visibility` that hides it. It is asked of the element alone, so
 * what is in it is not walked, and the name of another element reads nothing of it (AccName step 2A). `aria-hidden` is
 * not asked: the page shows such an element. Nor is what is only closed (`is-closed-by-markup.ts`).
 *
 * @param el - An element
 * @returns `true` when the element is not shown
 * @see https://w3c.github.io/accname/#computation-steps
 */
export function isHiddenByMarkup(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return (
		hidesSubtreeByMarkup(el) ||
		isNeverRendered(el) ||
		// Not when an element in it is visible again: then the elements are asked one by one
		(isInvisibleByStyle(el) && !hasVisibleDescendantByStyle(el))
	);
}

function isNeverRendered(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	switch (el.namespaceURI) {
		case XHTML_NAMESPACE: {
			// Their `display` is one of the user agent, but a `noscript` is no element that is rendered with scripting
			return (
				NEVER_RENDERED_HTML_ELEMENTS.has(el.localName) &&
				(el.localName === 'noscript' || !mayBeDisplayedByMarkup(el))
			);
		}
		case SVG_NAMESPACE: {
			return NEVER_RENDERED_SVG_ELEMENTS.has(el.localName.toLowerCase()) && !isRenderedByUse(el);
		}
		default: {
			return false;
		}
	}
}

/**
 * Whether a `use` beside the element renders an instance of it, or of something in it: its text is that of the `use` then.
 * It is read where it is written, not where the `use` is. Only the `svg` elements that have the same parent are looked at,
 * as a name reads what is in one element; a `use` elsewhere renders nothing there.
 *
 * > For use elements, the elements and text in their associated shadow tree MUST be processed as if it was child content of the use element
 *
 * @see https://w3c.github.io/svg-aam/#include_elements
 */
function isRenderedByUse(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const targets = [el, ...el.querySelectorAll('*')];
	const ids = new Set(targets.map(target => target.id).filter(Boolean));
	const mayHaveAnyId = targets.some(target => isAttrUnknown(target, 'id'));
	if (ids.size === 0 && !mayHaveAnyId) {
		return false;
	}
	let scope = el;
	while (scope.parentElement && scope.namespaceURI === SVG_NAMESPACE) {
		scope = scope.parentElement;
	}
	return [...scope.querySelectorAll('use')].some(use => {
		const name = use.hasAttribute('href') ? 'href' : 'xlink:href';
		return (
			mayHaveAnyId || isAttrUnknown(use, name) || ids.has(use.getAttribute(name)?.trim().replace(/^#/, '') ?? '')
		);
	});
}
