import type { MLASTElement, MLASTParentNode } from '@markuplint/ml-ast';

/**
 * Gives an element the name that the HTML parser gives it: `image` is an `img`. It is the one name that the parser
 * changes in more than case.
 *
 * An element that has children keeps its name. An `img` has none: the browser puts them after it, and the tree of a
 * language whose elements all have content (`image text` of Pug) has them in the element.
 *
 * Neither is an element renamed that is an `image` of SVG as far as the source tells: a file or a mixin of a template
 * language can be rendered in an `svg`, and so can what is given to a component, so where no element of HTML is around
 * it, its `href` without a `src` tells what it is.
 *
 * @param element - An element of a language whose markup the HTML parser of a browser reads as it is written; it is
 *   changed in place
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 * > A start tag whose tag name is "image"
 * > Parse error. Change the token's tag name to "img" and reprocess it.
 */
export function renameAsHTMLParser(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: MLASTElement,
) {
	if (
		element.elementType === 'html' &&
		element.namespace === 'http://www.w3.org/1999/xhtml' &&
		element.childNodes.length === 0 &&
		/^image$/i.test(element.nodeName) &&
		(isInElementOfHTML(element.parentNode) || !hasAttributesOfSVG(element))
	) {
		Object.assign(element, { nodeName: 'img', renamedFrom: element.nodeName });
	}
}

/**
 * Whether an element of HTML is around the node where it is rendered. A block that has no known behavior can be rendered
 * elsewhere, and what a component has around its content is not known: `+icon` of Pug, or `<my:icon>` of a template language,
 * as no element of HTML has a colon in its name.
 */
function isInElementOfHTML(parentNode: MLASTParentNode | null | undefined): boolean {
	let parent = parentNode;
	while (parent?.type === 'psblock' && parent.blockBehavior) {
		parent = parent.parentNode;
	}
	return parent?.type === 'starttag' && parent.elementType !== 'authored' && !parent.nodeName.includes(':');
}

function hasAttributesOfSVG({ attributes }: MLASTElement) {
	const names = new Set(attributes.map(attr => (attr.type === 'attr' ? attr.nodeName.toLowerCase() : '')));
	return (names.has('href') || names.has('xlink:href')) && !names.has('src');
}
