import type { Severity } from '@markuplint/ml-config';

import { font, xterm } from '@markuplint/cli-utils';

type SeverityStyle = {
	/** Colors a text */
	readonly color: (text: string) => string;
	/** The mark of the `Simple` format, which does not have the name of the severity */
	readonly mark: string;
};

const WARNING: SeverityStyle = { color: xterm(208), mark: '⚠️' };

const STYLES: ReadonlyMap<string, SeverityStyle> = new Map<Severity, SeverityStyle>([
	['error', { color: font.red, mark: '✖' }],
	['warning', WARNING],
	['info', { color: font.blue, mark: 'ℹ️' }],
]);

/**
 * How a severity looks in a report. `info` has a look of its own because it never changes the exit code: a report
 * that shows it as a warning says that `--max-warnings` and `--no-allow-warnings` count it.
 *
 * @param severity - The severity of a violation, or the most severe one of a run. The type is `string` because the
 *   `severity` of a rule in a configuration is not checked before it gets here
 * @returns The look, which is that of a warning for a name that is no severity
 */
export function styleOfSeverity(severity: string): SeverityStyle {
	return STYLES.get(severity) ?? WARNING;
}
