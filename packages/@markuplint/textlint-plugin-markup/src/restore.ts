import type { IgnoredRange } from './ignored-ranges.js';
import type { LineIndex } from './line-index.js';
import type { SegmentBlock, SourceMap } from './source-map.js';
import type { TextlintMessage } from '@textlint/types';

import { IgnoredRanges } from './ignored-ranges.js';

/**
 * What textlint gives to `postProcess` along with the diagnostics, though the type does not say it: a filter rule
 * ignores the diagnostics in a range.
 */
type IgnoreMessage = IgnoredRange & {
	readonly type: 'ignore';
};

/**
 * Turns the diagnostics of the projected text into diagnostics of the source.
 *
 * - One that a filter rule ignores is left out. textlint does this by itself, but after `postProcess`, and the range that
 *   is ignored can be a wider one in the source: it would have other diagnostics in it. What a directive in a comment
 *   ignores (`textlint-disable`) is a range of the source ({@link SourceMap.betweenComments}). A diagnostic at the end of
 *   a text is in that range when the last character of the text is (`lastCharacter` of `Origin`).
 * - One about nothing that the source has is left out, and so is one about a comment. A reader of the page does not see
 *   the comments, and they are in the projected text for the filter rules alone.
 * - One about blocks of more than one fragment is left out. They are not known to be shown together, so nothing that
 *   they say as one text, such as the number of their characters or the order of their headings, is known.
 * - One about a partial block is left out, unless its rule is in `partialTextRules` and it is about no other block. The
 *   plugin cannot know which rule can judge a part of a paragraph, nor keep a rule from running on it. It chooses here,
 *   by the id that textlint reports the diagnostic with.
 * - One that the reading of the names gives at the same place as the reading of what is seen, by the same rule, is told
 *   once: the one of what is seen (`ProseBlock.isName`).
 * - None has a fix or a suggestion. Both replace a range of the projected text, which is not the text of the file.
 *
 * @param messages - What `postProcess` gets
 * @param map - The way back from the text that the messages are about
 * @param sourceLines - The lines of the source
 * @param partialTextRules - The ids of the rules whose diagnostics are kept in a partial block
 * @returns The messages about the source
 */
export function restoreMessages(
	messages: readonly TextlintMessage[],
	map: SourceMap,
	sourceLines: LineIndex,
	partialTextRules: ReadonlySet<string>,
): TextlintMessage[] {
	const diagnostics: TextlintMessage[] = [];
	const rangesOfText: IgnoredRange[] = [];
	const rangesOfSource: IgnoredRange[] = [];
	for (const message of messages) {
		if (!isIgnoreMessage(message)) {
			diagnostics.push(message);
			continue;
		}
		const { range, ignoringRuleId } = message;
		const rangeInSource = map.betweenComments(range);
		if (rangeInSource) {
			rangesOfSource.push({ range: rangeInSource, ignoringRuleId });
		} else {
			rangesOfText.push({ range, ignoringRuleId });
		}
	}
	const ignoredInText = new IgnoredRanges(rangesOfText);
	const ignoredInSource = new IgnoredRanges(rangesOfSource);

	const restored: { readonly diagnostic: TextlintMessage; readonly isName: boolean }[] = [];
	const seen = new Set<string>();
	for (const message of diagnostics) {
		if (ignoredInText.has(message.ruleId, message.range)) {
			continue;
		}
		const origin = map.originOf(message.range);
		if (!origin) {
			continue;
		}
		const { range, lastCharacter = range, blocks } = origin;
		if (!canJudge(message.ruleId, blocks, partialTextRules) || ignoredInSource.has(message.ruleId, lastCharacter)) {
			continue;
		}
		const start = positionOf(sourceLines, range[0]);
		const loc = { start, end: positionOf(sourceLines, range[1]) };
		const diagnostic = { ...message, index: range[0], line: start.line, column: start.column, range, loc };
		delete diagnostic.fix;
		delete diagnostic.suggestions;
		const isName = blocks.length > 0 && blocks.every(block => block.isName);
		if (!isName) {
			seen.add(placeOf(diagnostic.ruleId, range));
		}
		restored.push({ diagnostic, isName });
	}
	return restored
		.filter(({ diagnostic, isName }) => !isName || !seen.has(placeOf(diagnostic.ruleId, diagnostic.range)))
		.map(({ diagnostic }) => diagnostic);
}

function placeOf(ruleId: string, [start, end]: readonly [number, number]): string {
	return `${ruleId} ${start} ${end}`;
}

/** Whether what a rule says of the blocks is right for the document that they are of. */
function canJudge(ruleId: string, blocks: readonly SegmentBlock[], partialTextRules: ReadonlySet<string>): boolean {
	if (blocks.some(({ isPartial }) => isPartial)) {
		return blocks.length === 1 && partialTextRules.has(ruleId);
	}
	return blocks.every(({ fragment }) => fragment === blocks[0]?.fragment);
}

function isIgnoreMessage(message: TextlintMessage | IgnoreMessage): message is IgnoreMessage & TextlintMessage {
	return message.type === 'ignore';
}

/** The columns of a diagnostic start at 1, those of an AST at 0. */
function positionOf(lines: LineIndex, offset: number) {
	const { line, column } = lines.at(offset);
	return { line, column: column + 1 };
}
