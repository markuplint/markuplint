import type { MLASTInvalid, MLASTNodeTreeItem } from '@markuplint/ml-ast';

/**
 * Finds the doctypes that are of the document, among those that Pug outputs. The others are ignored: the parser of HTML
 * takes one only before everything but comments and white space. The name of a node of Pug (`doctype html`) and the HTML of a
 * text (`<!doctype html>`) make no difference.
 *
 * Which of the branches of a condition is rendered is not known, nor is what a block of a template or an `include` renders. So
 * each branch may have one, and what is in a block does not count for what is after it.
 *
 * @param nodes - Nodes that have one parent
 * @param hasContent - Whether something is before them that the parser of HTML takes no doctype after
 * @returns The nodes that are no invalid ones
 * @see https://html.spec.whatwg.org/multipage/parsing.html#the-initial-insertion-mode
 */
export function findDoctypes(nodes: readonly MLASTNodeTreeItem[], hasContent = false): readonly MLASTInvalid[] {
	const doctypes: MLASTInvalid[] = [];
	for (const node of nodes.toSorted((a, b) => a.offset - b.offset)) {
		if (hasContent) {
			break;
		}
		switch (node.type) {
			case 'invalid': {
				if (node.kind === 'doctype') {
					doctypes.push(node);
				}
				hasContent = node.kind !== 'endtag';
				break;
			}
			case 'psblock': {
				doctypes.push(...findDoctypes(node.childNodes));
				break;
			}
			case 'text': {
				hasContent = node.raw.trim() !== '';
				break;
			}
			case 'comment': {
				break;
			}
			default: {
				hasContent = true;
			}
		}
	}
	return doctypes;
}
