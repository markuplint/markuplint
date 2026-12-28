import type { CLIOptions } from './bootstrap.js';
import type { Severity } from '@markuplint/ml-config';

/**
 * What meow gives for a flag of the type `string`. Its types leave out `false`, which it gives for the
 * negated form of the flag (`--no-format`).
 */
type StringFlagValue = string | false | undefined;

/** The names that `--format` accepts, as they are shown to users. */
const FORMATS = ['JSON', 'Simple', 'GitHub', 'Standard'] as const;

type Format = Lowercase<(typeof FORMATS)[number]>;

type SeverityFlag = Severity | 'off';

/** The values that the `--severity-*` flags accept: an object, so that the type tells of a severity that is missing. */
const SEVERITIES = Object.keys({
	error: true,
	warning: true,
	info: true,
	off: true,
} satisfies Record<SeverityFlag, true>) as readonly SeverityFlag[];

/**
 * Reads the value of a `--severity-*` flag. All of them accept the same single value.
 *
 * @param value - The value of the flag
 * @returns The severity, or `undefined` when the flag is not given or does not accept the value
 */
export function parseSeverityFlag(value: StringFlagValue): SeverityFlag | undefined {
	const normalized = normalize(value);
	return SEVERITIES.find(severity => severity === normalized);
}

/**
 * Reads the value of `--format`.
 *
 * @param value - The value of the flag
 * @returns The format in lower case, or `undefined` when the flag is not given or does not accept the value
 */
export function parseFormatFlag(value: StringFlagValue): Format | undefined {
	const normalized = normalize(value);
	return FORMATS.map(format => format.toLowerCase() as Format).find(format => format === normalized);
}

/**
 * Tells which of the given flags have a value that they do not accept. The run goes on as if the flag were not
 * given (`--show-config`: as if it had no value).
 *
 * It is a message and not an error because these values were ignored without a word before: an error would stop
 * commands that pass with a misspelled value, which is a breaking change.
 *
 * The message for a number does not have the value, as meow has turned it into `NaN`. What meow turns into a
 * number is not told: `--max-warnings=` and `--no-max-warnings` are `0`, and `--max-warnings` without a value is
 * the default.
 *
 * @param options - The parsed CLI flags
 * @returns A message for each such flag
 */
export function getInvalidFlagMessages(options: CLIOptions): readonly string[] {
	const { format, severityParseError, severityDeprecation, showConfig, maxCount, maxWarnings } = options;
	return [
		isNotAccepted(format, parseFormatFlag) && tell('--format', format, list(FORMATS)),
		isNotAccepted(severityParseError, parseSeverityFlag) &&
			tell('--severity-parse-error', severityParseError, list(SEVERITIES)),
		isNotAccepted(severityDeprecation, parseSeverityFlag) &&
			tell('--severity-deprecation', severityDeprecation, list(SEVERITIES)),
		showConfig !== undefined &&
			showConfig !== '' &&
			showConfig !== 'details' &&
			tell('--show-config', showConfig, '"details" or no value'),
		Number.isNaN(maxCount) && tellNumber('--max-count'),
		Number.isNaN(maxWarnings) && tellNumber('--max-warnings'),
	].filter(message => message !== false);
}

function normalize(value: StringFlagValue): string | undefined {
	return typeof value === 'string' ? value.toLowerCase().trim() : undefined;
}

function isNotAccepted(value: StringFlagValue, parse: (value: StringFlagValue) => string | undefined): boolean {
	return value !== undefined && parse(value) === undefined;
}

function tell(name: string, value: StringFlagValue, accepted: string): string {
	return `${name} does not accept "${value}", so the value is ignored. It accepts ${accepted}.`;
}

function tellNumber(name: string): string {
	return `${name} accepts only a number, so the value is ignored.`;
}

function list(values: readonly string[]): string {
	const quoted = values.map(value => `"${value}"`);
	return `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`;
}
