import type { CLIOptions } from '../cli/bootstrap.js';
import type { MLResultInfo } from '../types.js';
import type { Violation } from '@markuplint/ml-config';

import {
	messageToString,
	font,
	name,
	invisibleSpace,
	space,
	pad,
	getWidth,
	showControlCharacters,
} from '@markuplint/cli-utils';

import { CONFIG_LEVEL_RULE_IDS } from '../dedupe-config-violations.js';

import { styleOfSeverity } from './severity-style.js';

const commandName = name.toLowerCase();

export function standardReporter(results: MLResultInfo, options: CLIOptions) {
	const out: string[] = [];

	if (results.violations.length > 0) {
		const lines = showControlCharacters(results.sourceCode).split(/\r?\n/);
		// The option alone does not tell it: no color is written to a pipe either, except in CI and on Windows
		const hasColor = options.color && font.isColorSupported;
		for (const violation of results.violations) {
			const { color: logger } = styleOfSeverity(violation.severity);
			const meg = messageToString(violation.message, violation.specConformance, violation.reason);

			out.push(
				`<${commandName}> ${logger(
					`${violation.severity}: ${meg} (${violation.name ?? violation.ruleId}) ${font.underline(
						`${results.filePath}:${violation.line}:${violation.col}`,
					)}`,
				)}`,
				...excerpt(lines, violation, hasColor),
			);
		}
	} else if (!options.problemOnly) {
		const message = results.status === 'skipped' ? 'skipped' : 'passed';
		const color = results.status === 'skipped' ? font.yellow : font.green;
		out.push(`<${commandName}> ${color(message)} ${font.underline(results.filePath)}`);
	}

	return out;
}

/**
 * Prints the lines of a violation, and the one before and after them.
 *
 * What is printed is always the source. `raw` tells only how much of it to mark, so a `raw` that is not the text at the
 * position cannot make the lines say something that the source does not.
 *
 * @param lines - The lines of the source
 * @param violation - The violation. Nothing is printed when its line is not known (`0`)
 * @param hasColor - Without color, what is marked has `^` under it
 * @returns The lines to print
 */
function excerpt(lines: readonly string[], violation: Violation, hasColor: boolean) {
	if (violation.line < 1) {
		return [];
	}

	const rawLines = violation.raw.split(/\r?\n/);
	const first = Math.max(violation.line - 1, 1);
	const last = Math.min(violation.line + rawLines.length, lines.length);
	const noWidth = last.toString(10).length;
	// The `1:1` of a violation of the configuration is a placeholder: it has no place in the document
	const hasPlace = violation.col > 0 && !CONFIG_LEVEL_RULE_IDS.has(violation.ruleId);
	const isBlank = violation.raw.trim() === '';
	const out: string[] = [];

	for (let no = first; no <= last; no++) {
		const line = lines[no - 1] ?? '';
		const lineNo = pad(no, noWidth, true);
		const index = no - violation.line;
		const rawLine = rawLines[index];

		if (rawLine === undefined || !hasPlace) {
			out.push(`  ${font.cyan(lineNo)}: ${space(line)}`);
			continue;
		}

		let start = index === 0 ? violation.col - 1 : 0;
		const range = line.slice(start, start + rawLine.length);
		let marked = range;
		let isShown = false;
		if (index === 0 && getWidth(range) === 0) {
			// The start of the violation is always marked, also when nothing there can be seen
			marked = visibleTextAt(line, start);
		} else if (isBlank) {
			isShown = true;
		} else if (index > 0) {
			// The indent is not what the violation is about
			marked = range.trimStart();
			start += range.length - marked.length;
		}

		const before = line.slice(0, start);
		const after = line.slice(start + marked.length);
		const code = isShown ? space(marked) : marked.replaceAll('\t', ' '.repeat(4));

		out.push(`  ${font.cyan(lineNo)}: ${space(before)}${marked && font.bgRed(code)}${space(after)}`);
		if (!hasColor && marked) {
			const marks = '^'.repeat(invisibleSpace(marked).length);
			out.push(`  ${invisibleSpace(`${lineNo}: ${before}`)}${marks}${invisibleSpace(after)}`);
		}
	}

	return out;
}

const graphemes = new Intl.Segmenter();

/**
 * @param line - The line
 * @param index - Where the text starts
 * @returns The text up to the first character that has a width: a BOM has none. At the end of the line it is a space
 */
function visibleTextAt(line: string, index: number) {
	let text = '';
	for (const { segment } of graphemes.segment(line.slice(index))) {
		text += segment;
		if (getWidth(segment) > 0) {
			return text;
		}
	}
	return `${text} `;
}
