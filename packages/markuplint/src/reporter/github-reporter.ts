import type { MLResultInfo } from '../types.js';
import type { Severity } from '@markuplint/ml-config';

import { messageToString } from '@markuplint/cli-utils';

export function githubReporter(results: MLResultInfo) {
	const out: string[] = [];

	for (const violation of results.violations) {
		const command = severityToCommand(violation.severity);
		const meg = messageToString(violation.message, violation.specConformance, violation.reason);
		const properties = [
			`file=${escapeProperty(results.filePath)}`,
			// `0` is not known, and GitHub counts from 1
			...(violation.line > 0 ? [`line=${violation.line}`] : []),
			...(violation.line > 0 && violation.col > 0 ? [`col=${violation.col}`] : []),
		];
		out.push(
			`::${command} ${properties.join(',')}::${escapeData(`${meg} (${violation.name ?? violation.ruleId})`)}`,
		);
	}

	return out;
}

function severityToCommand(severity: Severity) {
	switch (severity) {
		case 'info': {
			return 'notice';
		}
		case 'error':
		case 'warning': {
			return severity;
		}
	}
}

/**
 * Escapes the message of a workflow command. The documentation of GitHub does not describe the escapes, so this follows
 * `@actions/core`.
 *
 * @see https://github.com/actions/toolkit/blob/main/packages/core/src/command.ts
 *
 * @param message - The message
 * @returns The escaped message
 */
function escapeData(message: string) {
	return message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

/**
 * Escapes the value of a property of a workflow command, in which `:` and `,` are delimiters too.
 *
 * @param value - The value
 * @returns The escaped value
 */
function escapeProperty(value: string) {
	return escapeData(value).replaceAll(':', '%3A').replaceAll(',', '%2C');
}
