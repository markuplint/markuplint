import type { RenderedAttribute, RenderedElement, RenderedNode } from './read-scan.js';
import type { ElementContent } from '../contents.js';
import type { Draft } from '../draft.js';
import type { PretenderAttr, PretenderContent } from '@markuplint/ml-config';

import { isVoidElement } from '@markuplint/ml-spec';

import { holdsSlot, intersect, isHolder, isIntrinsicName, joinTexts, mergeBranches, toOptional } from '../contents.js';
import { mergeDrafts } from '../draft.js';

const UNKNOWN: PretenderContent = { dynamic: true };

/**
 * Describes what the components of a file render, in the words of a pretender.
 *
 * @param source - The source of the file
 * @param nodes - What the components render ({@link RenderedNode})
 * @param isFragmentTag - Whether a tag renders nothing of its own (`<React.Fragment>`, and the `asFragment` providers)
 * @param placeOf - Where a component of the file is declared, by its index (`ScannedIdentity#declaredAt`)
 * @returns What says of a node, by its index, what a component is that renders it: a draft that is true of each of its
 *   branches, or `undefined` when there is none
 */
export function createDescriber(
	source: string,
	nodes: readonly RenderedNode[],
	isFragmentTag: (tag: string) => boolean,
	placeOf: (component: number) => string,
): (rendered: number) => Draft | undefined {
	/** A node can be in many others, and is read once. */
	const known = new Map<number, readonly PretenderContent[]>();

	const readContents = (index: number): readonly PretenderContent[] => {
		const contents = known.get(index) ?? readNode(nodes[index]);
		known.set(index, contents);
		return contents;
	};

	/**
	 * What a node renders, as `contents` of a pretender has it: a tree of what the component renders by itself, with the
	 * position of the children given to it (`{ slot: true }`).
	 *
	 * - A native element has its attributes and what it holds, but for a void element.
	 * - A component is unknown content, but for one that holds the given children: it stays as its name with what is handed
	 *   to it, as they are in it wherever it renders them.
	 * - What only some of the renders have is not known, but for an element that holds the given children
	 *   (`mergeBranches`).
	 * - Something that is not known is unknown content, with the elements that can be in it and hold the given children. It is
	 *   the position of these when it is made of nothing else.
	 */
	const readNode = (node: RenderedNode | undefined): readonly PretenderContent[] => {
		switch (node?.type) {
			case 'text': {
				return [{ text: node.text }];
			}
			case 'children': {
				return [{ slot: true }];
			}
			case 'unknown': {
				const entries = node.nodes.flatMap(index => readContents(index));
				const elements = entries.filter(entry => 'element' in entry && isHolder(entry));
				const slot = entries.filter(entry => 'slot' in entry).slice(0, 1);
				const isOnlySlot =
					slot.length > 0 && elements.length === 0 && !entries.some(entry => 'dynamic' in entry);
				return isOnlySlot ? slot : [UNKNOWN, ...elements.map(entry => toOptional(entry)), ...slot];
			}
			case 'one-of': {
				return mergeBranches(node.nodes.map(index => readContents(index)));
			}
			case 'list': {
				return joinTexts(node.nodes.flatMap(index => readContents(index)));
			}
			case 'repeated': {
				const contents = readContents(node.node);
				return holdsSlot(contents)
					? contents.map(entry => toOptional(entry))
					: contents.length > 0
						? [UNKNOWN]
						: [];
			}
			case 'element': {
				return readElement(node);
			}
			default: {
				return [];
			}
		}
	};

	/** A provider keeps the name that says so under another one (`const Provider = QueryClientProvider`), and gets it by one. */
	const isFragment = ({ tag, written }: RenderedElement) =>
		isFragmentTag(tag) || (written !== undefined && !isIntrinsicName(tag) && isFragmentTag(written));

	const readElement = (element: RenderedElement): readonly PretenderContent[] => {
		const contents = readContentsOf(element);
		if (isFragment(element)) {
			return contents ?? [];
		}
		if (element.tagProp !== undefined || !isIntrinsicName(element.tag)) {
			return contents && holdsSlot(contents)
				? [{ element: element.tag, contents: [UNKNOWN, ...contents] }]
				: [UNKNOWN];
		}
		return [
			{ element: element.tag, ...readAttributes(element.attributes, source), ...(contents ? { contents } : {}) },
		];
	};

	const readContentsOf = ({ tag, tagProp, content }: RenderedElement) =>
		tagProp === undefined && isVoidElement({ localName: tag }) ? undefined : readContents(content);

	/**
	 * The drafts of the branches. One that is not known, or that is the given children alone, has none: it does not say which
	 * element the component is.
	 */
	const readBranches = (index: number): readonly Draft[] => {
		const node = nodes[index];
		switch (node?.type) {
			case 'one-of': {
				return node.nodes.flatMap(branch => readBranches(branch));
			}
			case 'text':
			case 'list':
			case 'repeated': {
				return [{ element: '#fragment', attrs: [], hasSpread: false, contents: readContents(index) }];
			}
			case 'element': {
				return isFragment(node) ? readBranches(node.content) : [toDraft(node)];
			}
			default: {
				return [];
			}
		}
	};

	const toDraft = (element: RenderedElement): Draft => {
		const {
			attrs = [],
			inheritAttrs,
			omitInheritedAttrs,
			dynamicAttrs,
		} = readAttributes(element.attributes, source);
		return {
			element: element.tagProp?.default || element.tag,
			attrs,
			hasSpread: inheritAttrs === true,
			...(element.tagProp === undefined ? {} : { elementFromAttr: element.tagProp.name }),
			...(element.declared === undefined
				? {}
				: { declaredAt: element.declared === null ? null : placeOf(element.declared) }),
			...(omitInheritedAttrs ? { omitInheritedAttrs } : {}),
			...(dynamicAttrs ? { dynamicAttrs } : {}),
			contents: readContentsOf(element) ?? [],
		};
	};

	return rendered => mergeDrafts(readBranches(rendered), () => readContents(rendered));
}

/**
 * The attributes of an element. It has those of the usage site when the component spreads its props on it, and some that are
 * not told when the component spreads another object.
 */
function readAttributes(
	attributes: readonly RenderedAttribute[],
	source: string,
): Pick<ElementContent, 'attrs' | 'inheritAttrs' | 'omitInheritedAttrs' | 'dynamicAttrs'> {
	const attrs = attributes.flatMap(attribute => toAttr(attribute, source) ?? []);
	const spreads = attributes.filter(attribute => attribute.type === 'spread').map(({ omitted }) => omitted);
	const passed = spreads.filter(omitted => omitted !== undefined);
	const omitted = intersect(passed);
	return {
		...(attrs.length > 0 ? { attrs } : {}),
		...(passed.length > 0 ? { inheritAttrs: true } : {}),
		...(omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}),
		...(passed.length < spreads.length ? { dynamicAttrs: true } : {}),
	};
}

/**
 * An attribute in the form of a pretender. What it has is told as the code when that is not just a string or a prop:
 * `@markuplint/ml-core` reads a literal in it (`{true}`, `{0}`) as the document that it is used in does.
 */
function toAttr(attribute: RenderedAttribute, source: string): PretenderAttr | undefined {
	switch (attribute.type) {
		case 'spread': {
			return undefined;
		}
		case 'boolean': {
			return { name: attribute.name };
		}
		case 'string': {
			return attribute.value === '' ? { name: attribute.name } : { name: attribute.name, value: attribute.value };
		}
		case 'code': {
			return { name: attribute.name, value: { expression: source.slice(...attribute.range) } };
		}
		case 'expression': {
			return { name: attribute.name, value: { expression: attribute.value } };
		}
		case 'prop': {
			return { name: attribute.name, value: { fromAttr: attribute.value, omitIfMissing: true } };
		}
		case 'unknown': {
			return { name: attribute.name, value: { dynamic: true } };
		}
	}
}
