import type { LineIndex } from './line-index.js';
import type { SourceMap, TextRange } from './source-map.js';
import type { TextlintMessage } from '@textlint/types';

/**
 * What textlint gives to `postProcess` along with the diagnostics, though the type does not say it: a filter rule
 * ignores the diagnostics in a range.
 */
type IgnoreMessage = {
	readonly type: 'ignore';
	readonly range: TextRange;
	/** The rule whose diagnostics are ignored, or `*` for every rule */
	readonly ignoringRuleId: string;
};

/**
 * Turns the diagnostics of the projected text into diagnostics of the source.
 *
 * - One that a filter rule ignores is left out. textlint does this by itself, but after `postProcess`, and the range that
 *   is ignored can be a wider one in the source: it would have other diagnostics in it.
 * - One about nothing that the source has is left out.
 * - One about a partial block is left out, unless its rule is in `partialTextRules` and it is about no other block. The
 *   plugin cannot know which rule can judge a part of a paragraph, nor keep a rule from running on it. It chooses here,
 *   by the id that textlint reports the diagnostic with.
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
	const ignoreMessages = messages.filter(message => isIgnoreMessage(message));
	const restored: TextlintMessage[] = [];
	for (const message of messages) {
		if (isIgnoreMessage(message) || ignoreMessages.some(ignoreMessage => ignores(ignoreMessage, message))) {
			continue;
		}
		const origin = map.originOf(message.range);
		if (!origin) {
			continue;
		}
		const { range, blocks } = origin;
		if (
			blocks.some(({ isPartial }) => isPartial) &&
			!(blocks.length === 1 && partialTextRules.has(message.ruleId))
		) {
			continue;
		}
		const start = positionOf(sourceLines, range[0]);
		const loc = { start, end: positionOf(sourceLines, range[1]) };
		const diagnostic = { ...message, index: range[0], line: start.line, column: start.column, range, loc };
		delete diagnostic.fix;
		delete diagnostic.suggestions;
		restored.push(diagnostic);
	}
	return restored;
}

function isIgnoreMessage(message: TextlintMessage | IgnoreMessage): message is IgnoreMessage & TextlintMessage {
	return message.type === 'ignore';
}

/** Compares as textlint does (`filter-ignored-process.ts` of `@textlint/kernel`). */
function ignores({ range, ignoringRuleId }: IgnoreMessage, message: TextlintMessage): boolean {
	return (
		range[0] <= message.range[0] &&
		message.range[1] <= range[1] &&
		(ignoringRuleId === '*' || ignoringRuleId === message.ruleId)
	);
}

/** The columns of a diagnostic start at 1, those of an AST at 0. */
function positionOf(lines: LineIndex, offset: number) {
	const { line, column } = lines.at(offset);
	return { line, column: column + 1 };
}
