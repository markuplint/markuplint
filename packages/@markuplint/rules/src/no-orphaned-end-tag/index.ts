import type { StrayTag } from '../stray-tags.js';

import { createRule, endsInAnotherFlatBranch } from '@markuplint/ml-core';
import { getPosition } from '@markuplint/shared';

import { END_TAG_OPEN, getStrayTags, isTextOfUnclosedEndTag } from '../stray-tags.js';
import { getUnpairedTags } from '../unpaired-tags.js';
import meta from './meta.js';

/** The length of the longest name of a character reference (`&CounterClockwiseContourIntegral;`) */
const LONGEST_REFERENCE = 33;

/**
 * An end tag that the file ends in (`</div`) closes nothing either, but it is no orphan: it lacks its `>`. To remove it
 * is no fix, as the start tag that it was written for may be there.
 *
 * An orphan has no fix either when its start tag is in the source, as the one without the other is worse, when the
 * text around it would become markup without it ({@link becomesMarkup}), and when it holds a tag of a statement
 * (`</div<% } %>`), which would be removed with it.
 *
 * A `</` that the file ends in is a text for the parser, so it is not one of the stray tags. Nor is an end tag that closes an
 * element in one render and nothing in another ({@link getUnpairedTags}), which has no fix either: the renders with
 * the element need it.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-before-tag-name
 */
export default createRule<boolean, null>({
	meta,
	verify({ document, report, t }) {
		const tags = getStrayTags(document).filter(
			({ node, kind, isUncertain }) => !node.rule.disabled && kind === 'endtag' && !isUncertain,
		);

		for (const run of getAdjacentTags(tags.filter(tag => !tag.isUnclosed))) {
			const start = run[0]!.node.startOffset;
			const end = run.at(-1)!.node.endOffset;
			const isJoined = becomesMarkup(
				document.raw.slice(Math.max(0, start - LONGEST_REFERENCE), start),
				document.raw.slice(end, end + 1),
			);
			for (const { node, hasStartTag } of run) {
				report({
					scope: node,
					message: t('{0} detected', t('Orphaned end tag')),
					fix:
						hasStartTag || isJoined || endsInAnotherFlatBranch(node)
							? undefined
							: fixer => fixer.remove({ startOffset: node.startOffset, raw: node.raw }),
				});
			}
		}

		// The file ends in it
		const unclosed = tags.find(tag => tag.isUnclosed);
		if (unclosed) {
			report({
				scope: unclosed.node,
				message: t('{0} detected', t('an unclosed "{0*}" end tag', unclosed.name)),
			});
		}

		for (const { el, endTag } of getUnpairedTags(document).endTags) {
			if (!el.rule.disabled) {
				const { startLine, startCol, raw } = endTag;
				report({
					scope: { rule: el.rule, startLine, startCol, raw },
					message: t('{0} detected', t('Orphaned end tag')),
				});
			}
		}

		const text = document.nodeList.find(node => node.is(node.TEXT_NODE) && isTextOfUnclosedEndTag(node));
		if (text && !text.rule.disabled) {
			report({
				scope: text,
				message: t('{0} detected', t('an unclosed end tag')),
				...getEndTagOpenLocation(text.raw, text.startLine, text.startCol),
			});
		}
	},
});

/** The tags in groups of those that have nothing between them, as one pass of the fix removes them together */
function getAdjacentTags(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tags: readonly StrayTag<boolean, null>[],
) {
	const runs: StrayTag<boolean, null>[][] = [];
	for (const tag of tags) {
		const run = runs.at(-1);
		if (run?.at(-1)?.node.endOffset === tag.node.startOffset) {
			run.push(tag);
		} else {
			runs.push([tag]);
		}
	}
	return runs;
}

/**
 * Whether the characters before and after a tag become something else than text when nothing is between them: a tag
 * (`<</b>img src="a">`), a character reference (`&</b>lt;`), or a block of a template language (`{</b>{ a }}`, `#</b>[b a]`). The
 * author did not write that, and what a tag or a block does is worse than a tag that is ignored.
 *
 * @param before - The characters before the tag, as many as a character reference may have
 * @param after - The character after it
 */
function becomesMarkup(before: string, after: string): boolean {
	return (
		(/[<{]$/.test(before) && /^[^\s<]/.test(after)) ||
		(/[!#$@]$/.test(before) && /^[[{]/.test(after)) ||
		(before.endsWith('@') && /^\w/.test(after)) ||
		(/&#?[\da-z]*$/i.test(before) && /^[#\da-z;]/i.test(after))
	);
}

function getEndTagOpenLocation(text: string, startLine: number, startCol: number) {
	const { line, column } = getPosition(text, text.length - END_TAG_OPEN.length);
	return {
		line: startLine + line - 1,
		col: line === 1 ? startCol + column - 1 : column,
		raw: END_TAG_OPEN,
	};
}
