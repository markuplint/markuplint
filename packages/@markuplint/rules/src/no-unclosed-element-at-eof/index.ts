import type { Element } from '@markuplint/ml-core';

import { areWrittenInOtherFlatBranches, createRule, getFlatBranchesIn } from '@markuplint/ml-core';
import { isVoidElement } from '@markuplint/ml-spec';

import { isSelfClosed } from '../helpers.js';
import { getUnpairedTags } from '../unpaired-tags.js';

import meta from './meta.js';
import { hasText } from '@markuplint/shared';

/**
 * HTML LS "in body" insertion mode, "An end-of-file token":
 *
 * > If there is a node in the stack of open elements that is not either a dd
 * > element, a dt element, an li element, an optgroup element, an option
 * > element, a p element, an rb element, an rp element, an rt element, an
 * > rtc element, a tbody element, a td element, a tfoot element, a th
 * > element, a thead element, a tr element, the body element, or the html
 * > element, then this is a parse error.
 *
 * Every name in that list has its own optional-tag-omission rule elsewhere in
 * the spec, so parse5 never records an explicit end tag for it even in
 * well-formed documents; excluding them keeps this rule from re-flagging
 * markup that `end-tag` (a style preference, not this spec-conformance rule)
 * already tolerates. Anything else still open when the source runs out —
 * e.g. `<picture>`, which has no such omission rule — is this parse error.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
const EOF_EXEMPT_NAMES = new Set([
	'dd',
	'dt',
	'li',
	'optgroup',
	'option',
	'p',
	'rb',
	'rp',
	'rt',
	'rtc',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
	'body',
	'html',
]);

type EndAnchored = {
	readonly raw: string;
	readonly startOffset: number;
	readonly closeTag?: { readonly raw: string; readonly startOffset: number } | null;
	readonly childNodes?: Iterable<EndAnchored>;
};

type SourceRange = { readonly startOffset: number; readonly endOffset: number };

export default createRule<boolean>({
	meta: meta,
	async verify({ document, report, t }) {
		/**
		 * A parser with `endTagType: 'never'` (e.g. `@markuplint/pug-parser`)
		 * structurally never records a close tag for any element, so
		 * `el.closeTag == null` carries no signal about whether the source is
		 * actually malformed — see `require-end-tag`'s identical guard for the
		 * same rationale.
		 */
		if (document.endTag === 'never') {
			return;
		}

		const { nodeList } = document;

		/** What is written, but is not after an element that is open there: the tags of a statement, and an end tag that is ignored */
		const passed = nodeList.flatMap<SourceRange>(node => {
			if (node.is(node.ELEMENT_NODE)) {
				// It closes the element in one render, and is ignored in the others
				return node.closeTag
					? [...node.otherCloseTags, node.closeTag].filter(tag => tag.isOrphanedInBranch)
					: [];
			}
			return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) && node.rendersNothing ? [node] : [];
		});

		// A tag or a doctype that the parser ignores is not among the child nodes of the element that is open there
		const ignoredEnds = new Map<EndAnchored, number>();
		for (const node of nodeList) {
			if (node.is(node.TEXT_NODE) && node.isBogus && node.parentElement) {
				ignoredEnds.set(node.parentElement, node.endOffset);
			}
		}

		const deepEndOffsets = new Map<EndAnchored, number>();

		/**
		 * The end offset of a node's own content, which is that of its descendants when the node itself has no end tag.
		 * Elements without an explicit end tag only carry a start-tag span in `raw`/`startOffset` (`@markuplint/html-parser`'s
		 * `nodeize`), so their children's own closing position is the only way to find where the element's content actually
		 * ends in the source.
		 */
		const deepEndOffset = (node: EndAnchored): number => {
			const known = deepEndOffsets.get(node);
			if (known !== undefined) {
				return known;
			}
			let end = Math.max(node.startOffset + node.raw.length, ignoredEnds.get(node) ?? 0);
			if (node.closeTag) {
				end = node.closeTag.startOffset + node.closeTag.raw.length;
			} else {
				// Not the last child alone: with a start tag in each branch, the element of an earlier one can go on after the statement
				for (const child of node.childNodes ?? []) {
					end = Math.max(end, deepEndOffset(child));
				}
			}
			deepEndOffsets.set(node, end);
			return end;
		};

		/**
		 * Whether nothing is written after the element, but for what is in the branches that are never rendered with it: the
		 * `else` of `<% if (a) { %><div><% } else { %>…<% } %>`.
		 */
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const isOpenAtEnd = (el: Element<boolean>) => {
			const otherBranches = getFlatBranchesIn(el, document).flatMap(branch =>
				branch.statement.filter(other => other !== branch),
			);
			const skipped = [...passed, ...otherBranches].toSorted((a, b) => a.startOffset - b.startOffset);
			let offset = deepEndOffset(el);
			let rest = '';
			for (const { startOffset, endOffset } of skipped) {
				rest += document.raw.slice(offset, Math.max(offset, startOffset));
				offset = Math.max(offset, endOffset);
			}
			return !hasText(rest + document.raw.slice(offset));
		};

		/**
		 * Whether the element that goes on after the statement, in the place of one that a branch cuts, is ended by the start
		 * tag of another element: `<% if (a) { %><h2 class="a"><% } else { %><h2><% } %>…<h3>`.
		 */
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		const isEndedInOtherBranch = (cut: Element<boolean>) =>
			nodeList.some(
				node =>
					node.is(node.ELEMENT_NODE) &&
					!node.isCutByBranch &&
					!node.closeTag &&
					node.writtenTag.localName === cut.writtenTag.localName &&
					areWrittenInOtherFlatBranches(node, cut) &&
					!isOpenAtEnd(node),
			);

		const { elements: unclosedInOneRender } = getUnpairedTags(document);

		await document.walkOn('Element', el => {
			if (unclosedInOneRender.includes(el)) {
				reportUnclosed(el);
				return;
			}
			if (el.isOmitted) return;
			if (isVoidElement(el.writtenTag)) return;
			if (el.closeTag != null || el.sharesEndTag) return;
			if (isSelfClosed(el, document)) return;
			if (EOF_EXEMPT_NAMES.has(el.writtenTag.localName)) return;

			// Only the case where nothing but whitespace follows is the EOF
			// case this rule targets — content implicitly closing the element
			// mid-document (e.g. a sibling autoclosing it) is out of scope.
			// An element that a branch cuts has no end tag anywhere: what is after the branch is not in it, and an end tag
			// there closes what is around it (`<% if (a) { %><div><% } else { %>…<% } %></section>`).
			if (el.isCutByBranch ? isEndedInOtherBranch(el) : !isOpenAtEnd(el)) return;

			reportUnclosed(el);
		});

		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		function reportUnclosed(el: Element<boolean>) {
			report({
				scope: el,
				message: t(
					'{0} is not closed at the end of the file',
					t('the "{0*}" {1}', el.writtenTag.localName, 'element'),
				),
			});
		}
	},
});
