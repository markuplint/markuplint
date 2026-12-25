import type { AnyTxtNode } from '@textlint/ast-node-types';

/** A node of TxtAST without its places, to compare it with a short text in a test. See {@link treeOf} */
export type Tree = string | readonly (Tree | Facts)[];

type Facts = Readonly<Record<string, unknown>>;

/** What each type of a node says besides its content. */
const FACTS = ['depth', 'lang', 'ordered', 'start', 'title', 'url'] as const;

/**
 * Writes a node in a form that a test can have the whole of on a line or two.
 *
 * @param node - A node of TxtAST
 * @returns The text of a `Str`, and for another node its type, what it says (if there is something), and its content
 */
export function treeOf(node: AnyTxtNode): Tree {
	if (node.type === 'Str' && 'value' in node) {
		return node.value;
	}
	const facts = Object.fromEntries(FACTS.filter(name => name in node).map(name => [name, node[name as never]]));
	const content =
		'children' in node ? node.children.map(child => treeOf(child)) : 'value' in node ? [node.value] : [];
	return [node.type, ...(Object.keys(facts).length > 0 ? [facts] : []), ...content];
}
