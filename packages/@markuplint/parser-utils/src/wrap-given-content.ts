import type { RangeOfTags } from './flat-statements.js';
import type { Token } from './types.js';
import type { MLASTChildNode, MLASTElement, MLASTNodeTreeItem, MLASTParentNode, MLASTToken } from '@markuplint/ml-ast';

import { hasText } from '@markuplint/shared';

import { getNamespace } from './get-namespace.js';
import { createUnknownElement } from './unknown-element.js';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * The elements that a document has one of. The HTML parser makes them of the whole source, wherever their tags are, so
 * they are never put in another element.
 */
const ELEMENTS_OF_DOCUMENT: ReadonlySet<string> = new Set(['html', 'head', 'body']);

/** The elements of HTML whose content is text. What code renders around a part of it is no element. */
const ELEMENTS_OF_TEXT: ReadonlySet<string> = new Set([
	'iframe',
	'noembed',
	'noframes',
	'plaintext',
	'script',
	'style',
	'textarea',
	'title',
	'xmp',
]);

/** What is between two tags, or in no tag, while the siblings are read */
type Group = {
	/** The offset of the tag that it ends at. `null` for what is in no tag */
	readonly endTagOffset: number | null;
	readonly nodes: MLASTNodeTreeItem[];
};

/**
 * Puts what is written between two tags of a template language in an element that is not known (`createUnknownElement`),
 * where it is given to code: `<p>` of `<ul><%= content_tag(:li) do %><p></p><% end %></ul>` is in the `ul`, and not known
 * to be a child of it.
 *
 * The tags are blocks beside the content, so it is told here, when the tree is made. When the two tags are not in the
 * same element, the markup between them is no tree of its own (`<% f do %><div><% end %></div>`), and is left as it is.
 *
 * The nodes are changed in place.
 *
 * @param nodeList - The nodes of the document, in the order of the source
 * @param ranges - The tags. Two of them do not cross
 * @param createToken - What makes a token with an ID of its own
 * @returns The nodes with the elements that are put in, each one just before its first child
 */
export function wrapGivenContent(
	nodeList: readonly MLASTNodeTreeItem[],
	ranges: readonly RangeOfTags[],
	createToken: (token: Token) => MLASTToken,
): readonly MLASTNodeTreeItem[] {
	if (ranges.length === 0) {
		return nodeList;
	}

	const parents = new Map<string, MLASTParentNode>();
	const siblingsOf = new Map<string | null, MLASTNodeTreeItem[]>();
	/** A tag that is in an attribute, or in a tag, is no node */
	const tags = new Map<number, MLASTNodeTreeItem>();
	for (const node of nodeList) {
		if ('childNodes' in node) {
			parents.set(node.uuid, node);
		}
		if (node.type === 'psblock') {
			tags.set(node.offset, node);
		}
		const siblings = siblingsOf.get(node.parentNodeUuid);
		if (siblings) {
			siblings.push(node);
		} else {
			siblingsOf.set(node.parentNodeUuid, [node]);
		}
	}

	/** Where the tags that start at a tag end, the outer one first */
	const endsOf = new Map<number, number[]>();
	const changed = new Set<string | null>();
	for (const { startTagOffset, endTagOffset } of ranges) {
		const start = tags.get(startTagOffset);
		const end = tags.get(endTagOffset);
		if (!start || !end || start.parentNodeUuid !== end.parentNodeUuid) {
			continue;
		}
		const ends = endsOf.get(startTagOffset) ?? [];
		// Two that have the same tags give the same content
		if (!ends.includes(endTagOffset)) {
			endsOf.set(
				startTagOffset,
				[...ends, endTagOffset].toSorted((a, b) => b - a),
			);
		}
		changed.add(start.parentNodeUuid);
	}

	/** The elements to put before a node, the inner one first */
	const wrappersBefore = new Map<string, MLASTElement[]>();
	/** The node that each of these elements is put before */
	const nodeAfter = new Map<string, string>();

	for (const parentNodeUuid of changed) {
		const parent = parentNodeUuid === null ? null : (parents.get(parentNodeUuid) ?? null);
		if (parent?.type === 'starttag' && isHTML(parent, ELEMENTS_OF_TEXT)) {
			continue;
		}
		const siblings = siblingsOf.get(parentNodeUuid)!;
		const top: Group = { endTagOffset: null, nodes: [] };
		const groups = [top];
		for (const node of siblings) {
			if (node.type === 'psblock') {
				while (groups.at(-1)!.endTagOffset === node.offset) {
					const { nodes } = groups.pop()!;
					groups.at(-1)!.nodes.push(...(isWrappable(nodes) ? [wrap(nodes, parent)] : nodes));
				}
			}
			groups.at(-1)!.nodes.push(node);
			if (node.type === 'psblock') {
				for (const endTagOffset of endsOf.get(node.offset) ?? []) {
					groups.push({ endTagOffset, nodes: [] });
				}
			}
		}
		if (parent) {
			Object.assign(parent, { childNodes: top.nodes });
		}
	}

	const result = nodeList.flatMap(node => [...(wrappersBefore.get(node.uuid)?.toReversed() ?? []), node]);
	const depths = new Map<string, number>();
	for (const node of result) {
		// A parent is before what is in it
		const depthOfParent = node.parentNodeUuid === null ? undefined : depths.get(node.parentNodeUuid);
		if (depthOfParent !== undefined) {
			Object.assign(node, { depth: depthOfParent + 1 });
		}
		depths.set(node.uuid, node.depth);
	}
	return result;

	function wrap(nodes: readonly MLASTChildNode[], parent: MLASTParentNode | null): MLASTElement {
		const first = nodes[0]!;
		const { offset, line, col, depth } = first;
		const wrapper = createUnknownElement(createToken({ raw: '', offset, line, col }), {
			depth,
			namespace: getNamespace(null, parent),
			parentNodeUuid: parent?.uuid ?? null,
		});
		Object.assign(wrapper, { parentNode: parent, childNodes: nodes });
		for (const node of nodes) {
			Object.assign(node, { parentNode: wrapper, parentNodeUuid: wrapper.uuid });
		}

		// The first child is one of these elements itself when this content starts with another one that is given
		const next = nodeAfter.get(first.uuid) ?? first.uuid;
		nodeAfter.set(wrapper.uuid, next);
		const wrappers = wrappersBefore.get(next);
		if (wrappers) {
			wrappers.push(wrapper);
		} else {
			wrappersBefore.set(next, [wrapper]);
		}
		return wrapper;
	}
}

/**
 * Whether an element may be put around the nodes: there is markup or a text, and all that belongs together is in them. A
 * node that the HTML parser moved out of a table (`movedBeforeUuid`) needs no look: it is written in the table, and the two
 * tags are siblings of the table, so both are between the tags or neither is.
 *
 * @param nodes - What is written between the tags
 */
function isWrappable(nodes: readonly MLASTNodeTreeItem[]): nodes is readonly MLASTChildNode[] {
	const uuids = new Set(nodes.map(({ uuid }) => uuid));
	return (
		nodes.some(node => node.type === 'starttag' || (node.type === 'text' && hasText(node.raw))) &&
		nodes.every(
			node =>
				node.type !== 'doctype' &&
				(node.type !== 'starttag' || !isHTML(node, ELEMENTS_OF_DOCUMENT)) &&
				// The other tag of the element
				(!('pairNodeUuid' in node) || node.pairNodeUuid === null || uuids.has(node.pairNodeUuid)),
		)
	);
}

function isHTML({ nodeName, namespace, elementType }: MLASTElement, names: ReadonlySet<string>) {
	return namespace === HTML_NAMESPACE && elementType === 'html' && names.has(nodeName.toLowerCase());
}
