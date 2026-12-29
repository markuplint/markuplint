import type { MLASTElement, MLASTToken } from '@markuplint/ml-ast';

/**
 * The name of an element that stands for those that are not told: what code, or a component, renders around something that
 * it is given. It is the name of no element, so that no selector finds it by its name.
 */
export const UNKNOWN_ELEMENT_NAME = '#unknown';

/**
 * Makes the element that a parser puts around what is given to code, when the source does not tell what the code does with
 * it: `<p />` of `{wrap(<p />)}` may be rendered in an element that `wrap` makes, or not at all.
 *
 * It is a component that nothing is known of, and is read as `<Unknown><p /></Unknown>` is: what is in it is somewhere in
 * the element around it, and is not known to be a child of that one. Nothing of the source is its own (`isGhost`), and
 * neither a walk of the document nor a selector gives it to a rule (`isUnknownWrapper` of `@markuplint/ml-core`).
 *
 * @param token - An empty token at the place where the first node of it starts
 * @param position - What the element has from its place in the tree
 * @returns The element, which has no child yet
 */
export function createUnknownElement(
	token: MLASTToken,
	position: Pick<MLASTElement, 'depth' | 'namespace' | 'parentNodeUuid'>,
): MLASTElement {
	return {
		...token,
		...position,
		type: 'starttag',
		nodeName: UNKNOWN_ELEMENT_NAME,
		elementType: 'authored',
		attributes: [],
		childNodes: [],
		blockBehavior: null,
		pairNodeUuid: null,
		tagOpenChar: '',
		tagCloseChar: '',
		isGhost: true,
		isFragment: false,
	};
}
