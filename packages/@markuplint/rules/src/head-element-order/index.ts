import type { Element } from '@markuplint/ml-core';

import { createRule, getFlatBranchesIn, mayBeRenderedTogether } from '@markuplint/ml-core';
import { selectorAttrNames } from '@markuplint/ml-spec';

import { getReportScope, isAttrUnknown, isTurnedOff } from '../helpers.js';

import meta from './meta.js';

type OrderEntry = {
	readonly selector: string;
	readonly order?: 'source-order' | 'alphabetical';
	readonly attr?: string;
};

export type Value = readonly (string | OrderEntry)[];

type NormalizedEntry = {
	readonly selector: string;
	readonly order: 'source-order' | 'alphabetical';
	readonly attr?: string;
};

/**
 * `base` is before every element that takes a URL (`link`, `script`):
 *
 * > A base element, if it has an href attribute, must come before any other elements in the tree that have attributes defined as taking URLs.
 *
 * @see https://html.spec.whatwg.org/multipage/semantics.html#the-base-element
 */
const DEFAULT_VALUE: Value = [
	'meta[charset]',
	'meta[http-equiv]',
	'meta[name="viewport"]',
	'title',
	{ selector: 'meta', order: 'alphabetical', attr: 'name' },
	'base',
	'link',
	'style',
	'script',
];

function normalizeEntries(value: Value): readonly NormalizedEntry[] {
	return value.map(entry => {
		if (typeof entry === 'string') {
			return { selector: entry, order: 'source-order' as const };
		}
		return { selector: entry.selector, order: entry.order ?? 'source-order', attr: entry.attr };
	});
}

type ElementInfo = {
	readonly startOffset: number;
	readonly groupIndex: number;
	readonly subKey: string | number;
	readonly sourceIndex: number;
	readonly elementText: string;
	readonly startTag: string;
	readonly localName: string;
};

export default createRule<Value>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultValue: DEFAULT_VALUE,
	verify({ document, report, t }) {
		const head = document.querySelector('head');
		if (!head) {
			return;
		}

		const children = [...head.children];
		if (children.length <= 1) {
			return;
		}

		const value: Value = head.rule.value ?? DEFAULT_VALUE;
		const entries = normalizeEntries(value);

		// A child whose place is not known is not compared with the others, and the order of the others is judged.
		// The fix rewrites the whole content, so it is not given when there is such a child: it would put that
		// child somewhere that the markup does not tell. Nor is it given when a child is in a branch whose tags are beside
		// it (`<% if (a) { %>`): it would take the child out of the branch.
		const known = children.filter(el => !isPlaceUnknown(el, entries));
		if (known.length <= 1) {
			return;
		}
		// Nor is it given when the place of a child is not to be checked: it would move that child as well
		// Nor is it given when a child is written out of the tags of `head`: the parser takes `<script>` after `</head>` into it,
		// and what is written between the tags would have it twice
		const endOfHead = head.closeTag?.startOffset ?? Infinity;
		const fixable =
			known.length === children.length &&
			children.every(
				child => child.startOffset >= head.startOffset + head.raw.length && child.startOffset < endOfHead,
			) &&
			!children.some(child => isTurnedOff(child) || getFlatBranchesIn(child, head).length > 0);

		// Use entries.length as the unmatched group index instead of Infinity
		// to avoid potential Infinity arithmetic issues (e.g. Infinity - Infinity = NaN).
		const unmatchedGroupIndex = entries.length;

		// Use offset-based text extraction instead of AST traversal because
		// raw text elements (script, style) have empty childNodes in the AST.
		const docString = document.toString();

		const blocks: ElementInfo[] = known.map((el, sourceIndex) => {
			let groupIndex = unmatchedGroupIndex;
			for (const [i, entry_] of entries.entries()) {
				if (el.matches(entry_.selector)) {
					groupIndex = i;
					break;
				}
			}
			const entry = entries[groupIndex];
			let subKey: string | number;
			if (entry && entry.order === 'alphabetical' && entry.attr) {
				subKey = el.getAttribute(entry.attr) ?? '';
			} else {
				subKey = sourceIndex;
			}
			const endOffset = getElementEndOffset(el);
			const elementText = docString.slice(el.startOffset, endOffset);
			return {
				startOffset: el.startOffset,
				groupIndex,
				subKey,
				sourceIndex,
				elementText,
				startTag: el.raw,
				localName: el.localName,
			};
		});

		const sorted = blocks.toSorted((a, b) => {
			if (a.groupIndex !== b.groupIndex) {
				return a.groupIndex - b.groupIndex;
			}
			if (typeof a.subKey === 'string' && typeof b.subKey === 'string') {
				// Use simple comparison operators instead of localeCompare to ensure
				// consistent ordering across different environments and locales.
				if (a.subKey < b.subKey) {
					return -1;
				}
				if (a.subKey > b.subKey) {
					return 1;
				}
			}
			return a.sourceIndex - b.sourceIndex;
		});

		// Two elements of the same name are told apart by what is written
		const nameOf = (el: ElementInfo, other: ElementInfo) =>
			el.localName === other.localName
				? t('the "{0*}" {1}', el.startTag.replaceAll(/\s+/g, ' '), 'tag')
				: t('the "{0*}" {1}', el.localName, 'element');

		// Only the first violation carries a fix because it replaces
		// the entire <head> content at once to reorder all elements.
		let firstViolation = true;
		for (let i = 0; i < blocks.length; i++) {
			if (blocks[i]!.sourceIndex !== sorted[i]!.sourceIndex) {
				const currentEl = known[i]!;
				const currentInfo = blocks[i]!;
				const place = sorted.indexOf(currentInfo);
				// It is to be after one that is after it, or before one that is before it
				const isBesideIt = (j: number) => mayBeRenderedTogether(known[j]!, currentEl);
				const [former, latter] =
					i < place
						? [
								blocks.findLast((block, j) => j > i && sorted.indexOf(block) < place && isBesideIt(j)),
								currentInfo,
							]
						: [
								currentInfo,
								blocks.find((block, j) => j < i && sorted.indexOf(block) > place && isBesideIt(j)),
							];
				if (!former || !latter) {
					continue;
				}
				const scope = getReportScope(currentEl, head);
				if (!scope) {
					continue;
				}
				const ms = scope.scope.rule.severity === 'error' ? 'must' : 'should';
				report({
					...scope,
					message: t(`{0} ${ms} be before {1}`, nameOf(former, latter), nameOf(latter, former)),
					fix:
						firstViolation && fixable
							? fixer => {
									const headOpenEnd = head.startOffset + head.raw.length;
									const lastChild = children.at(-1)!;
									const headCloseStart = head.closeTag
										? head.closeTag.startOffset
										: getElementEndOffset(lastChild);

									const originalContent = docString.slice(headOpenEnd, headCloseStart);
									const newContent = buildFixedContent(originalContent, headOpenEnd, blocks, sorted);

									return fixer.replaceRange([headOpenEnd, headCloseStart], newContent);
								}
							: undefined,
				});
				firstViolation = false;
			}
		}
	},
});

/**
 * Whether the markup does not tell where a child of `head` goes: an entry before the one it matches may match it,
 * as the selector reads an attribute that code may set (`MLElement#matchState`); the entry it matches reads an
 * attribute that a component whose `as` attribute names the element may take for itself (`MLAttr#mayBeConsumed`);
 * the attribute that orders the entry alphabetically is not known (`isAttrUnknown`) or is not written but code
 * may set it (`MLElement#attributeMayBeSetByCode`); or no entry names it, and which element it renders is not told
 * (`MLElement#rendersUnknownElement`).
 *
 * @param el - A child of `head`
 * @param entries - The entries of the configuration
 * @returns `true` if the place of the child is not known
 */
function isPlaceUnknown(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<Value>,
	entries: readonly NormalizedEntry[],
): boolean {
	for (const entry of entries) {
		const state = el.matchState(entry.selector);
		if (state === 'unknown') {
			return true;
		}
		if (state === 'unmatched') {
			continue;
		}
		if (selectorAttrNames(entry.selector).some(name => el.getAttributeNode(name)?.mayBeConsumed)) {
			return true;
		}
		if (entry.order === 'alphabetical' && entry.attr) {
			const attr = el.getAttributeNode(entry.attr);
			return attr ? isAttrUnknown(attr) : el.attributeMayBeSetByCode(entry.attr);
		}
		return false;
	}
	return el.rendersUnknownElement;
}

function getElementEndOffset(el: {
	readonly startOffset: number;
	readonly raw: string;
	readonly closeTag: { readonly startOffset: number; readonly raw: string } | null;
}): number {
	if (el.closeTag) {
		return el.closeTag.startOffset + el.closeTag.raw.length;
	}
	return el.startOffset + el.raw.length;
}

function buildFixedContent(
	originalContent: string,
	headOpenEnd: number,
	blocks: readonly ElementInfo[],
	sorted: readonly ElementInfo[],
): string {
	const prefixes: string[] = [];
	for (let i = 0; i < blocks.length; i++) {
		const block = blocks[i]!;
		const elStart = block.startOffset - headOpenEnd;
		let prefixStart: number;
		if (i === 0) {
			prefixStart = 0;
		} else {
			const prevBlock = blocks[i - 1]!;
			const prevEnd = prevBlock.startOffset - headOpenEnd + prevBlock.elementText.length;
			prefixStart = prevEnd;
		}
		prefixes.push(originalContent.slice(prefixStart, elStart));
	}

	const lastBlock = blocks.at(-1)!;
	const trailStart = lastBlock.startOffset - headOpenEnd + lastBlock.elementText.length;
	const trailing = originalContent.slice(trailStart);

	let result = '';
	for (const [i, element] of sorted.entries()) {
		result += prefixes[i];
		result += element.elementText;
	}
	result += trailing;

	return result;
}
