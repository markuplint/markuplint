import type { Config, OptimizedConfig, SeverityOptions } from './types.js';

import { SEVERITY_NAMES } from './severity-names.js';
import { isSeverity } from './utils.js';

/**
 * A `severity` of a configuration that is none of the values it can have.
 */
export type InvalidSeverity = {
	/** Tells the value, where it is written, and what is expected */
	readonly message: string;
	/** The property and its value, as JSON writes them */
	readonly raw: string;
};

type Kind = {
	readonly accepts: (value: unknown) => boolean;
	readonly expected: string;
};

const quoted = SEVERITY_NAMES.map(name => `"${name}"`);

/** That of a rule, and of a named rule group */
const RULE: Kind = { accepts: isSeverity, expected: quoted.join(', ').replace(/, (?=[^,]+$)/, ' or ') };

/** That of a code of `severity.parseError`, and of `severity.deprecation` */
const CODE: Kind = {
	accepts: value => isSeverity(value) || value === 'off' || typeof value === 'boolean',
	expected: `${quoted.join(', ')}, "off", true or false`,
};

const PARSE_ERROR: Kind = {
	accepts: value => CODE.accepts(value) || isObject(value),
	expected: `${quoted.join(', ')}, "off", true, false or an object with the codes as keys`,
};

const OPTIONS: Kind = { accepts: isObject, expected: 'an object' };

/** What a mapped property is when it is taken out: not `undefined`, which a merge can take for a value */
const OMIT = Symbol('omit');

/**
 * Takes the severities that are not one out of a configuration, so that what they are written over applies: the
 * severity of the configuration that it extends, and otherwise the default of the rule.
 *
 * It has to run before configurations are merged, for that and because the merge loses which one holds the value. The
 * types say what a severity is, but a configuration comes from a file, so any shape can be there; one that is not that
 * of a configuration is left as it is.
 *
 * `null` and `undefined` mean "not set". They are taken out without a message, as not every reader takes them so.
 *
 * @template T - The type of the configuration
 * @param config - The configuration, which is not changed
 * @param writtenGlob - Gives a key of `overrides` as the user wrote it, where it is resolved to a path already
 * @returns The configuration without them (the same object when there is nothing to take out), and what is not valid
 */
export function omitInvalidSeverity<T extends Config | OptimizedConfig>(
	config: T,
	writtenGlob: (glob: string) => string = glob => glob,
): { readonly config: T; readonly invalid: readonly InvalidSeverity[] } {
	const invalid: InvalidSeverity[] = [];
	return { config: omitFromConfig(config, '', invalid, writtenGlob) as T, invalid };
}

/**
 * {@link omitInvalidSeverity} for the property `severity` alone.
 *
 * @param options - The value of the property, which is not changed
 * @returns The options without the ones that are not valid, and what these are
 */
export function omitInvalidSeverityOptions(options?: SeverityOptions): {
	readonly options: SeverityOptions | undefined;
	readonly invalid: readonly InvalidSeverity[];
} {
	const invalid: InvalidSeverity[] = [];
	const valid = omitFromOptions(options, 'severity', invalid);
	return { options: valid === OMIT ? undefined : (valid as SeverityOptions), invalid };
}

function omitFromConfig(
	config: unknown,
	prefix: string,
	invalid: InvalidSeverity[],
	writtenGlob: (glob: string) => string,
): unknown {
	return mapObject(config, (value, key) => {
		const path = `${prefix}${key}`;
		switch (key) {
			case 'severity': {
				return omitFromOptions(value, path, invalid);
			}
			case 'rules': {
				return omitFromRules(value, path, invalid);
			}
			case 'nodeRules':
			case 'childNodeRules': {
				const names = new Map<string, number>();
				return mapArray(value, (nodeRule, i) =>
					mapObject(nodeRule, (v, k) => {
						if (k !== 'rules') {
							return v;
						}
						const name = nameOf(nodeRule, i);
						const count = (names.get(name) ?? 0) + 1;
						names.set(name, count);
						// Each one is to be found, so the second one of a selector says so
						return omitFromRules(v, `${path}[${name}${count > 1 ? ` #${count}` : ''}].rules`, invalid);
					}),
				);
			}
			case 'overrides': {
				return mapObject(value, (override, glob) =>
					omitFromConfig(override, `${path}[${JSON.stringify(writtenGlob(glob))}].`, invalid, writtenGlob),
				);
			}
			default: {
				return value;
			}
		}
	});
}

/**
 * The name or the selector of an entry: the user can search for it, and the merge that a configuration goes through
 * when it is loaded joins the entries of one name, so that an index is not always that of the file.
 */
function nameOf(nodeRule: unknown, index: number): string {
	const { name, selector, regexSelector } = nodeRule as Readonly<Record<string, unknown>>;
	const written = [name, selector].find(value => typeof value === 'string') ?? regexSelector;
	return written == null ? `${index}` : JSON.stringify(written);
}

function omitFromRules(rules: unknown, path: string, invalid: InvalidSeverity[]): unknown {
	return mapObject(rules, (rule, ruleName) => {
		const rulePath = `${path}[${JSON.stringify(ruleName)}]`;
		return mapObject(rule, (value, key) => {
			switch (key) {
				case 'severity': {
					return omitUnless(RULE, value, `${rulePath}.${key}`, key, invalid);
				}
				// Those of a named rule group
				case 'rules': {
					return omitFromRules(value, `${rulePath}.${key}`, invalid);
				}
				default: {
					return value;
				}
			}
		});
	});
}

function omitFromOptions(options: unknown, path: string, invalid: InvalidSeverity[]): unknown {
	return mapObject(omitUnless(OPTIONS, options, path, 'severity', invalid), (value, key) => {
		switch (key) {
			case 'parseError': {
				// A record takes the place of another one as a whole, and a code that is not in it is off. One whose
				// severity is not valid stays in it without a value, for `mergeSeverity` to give it that of the other one
				return mapObject(omitUnless(PARSE_ERROR, value, `${path}.${key}`, key, invalid), (severity, code) => {
					const valid = omitUnless(CODE, severity, `${path}.${key}[${JSON.stringify(code)}]`, code, invalid);
					return valid === OMIT ? undefined : valid;
				});
			}
			case 'deprecation': {
				return omitUnless(CODE, value, `${path}.${key}`, key, invalid);
			}
			default: {
				return value;
			}
		}
	});
}

function omitUnless(kind: Kind, value: unknown, path: string, key: string, invalid: InvalidSeverity[]): unknown {
	if (value == null) {
		return OMIT;
	}
	if (kind.accepts(value)) {
		return value;
	}
	const text = toText(value);
	invalid.push({
		message: `Invalid severity: ${text} at ${path} (expected ${kind.expected})`,
		raw: `${JSON.stringify(key)}: ${text}`,
	});
	return OMIT;
}

function toText(value: unknown): string {
	if (typeof value === 'string') {
		return JSON.stringify(value);
	}
	if (Array.isArray(value)) {
		return 'an array';
	}
	return isObject(value) ? 'an object' : typeof value === 'function' ? 'a function' : String(value);
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The same object when no property changes, and the value itself when it is no object */
function mapObject(value: unknown, map: (value: unknown, key: string) => unknown): unknown {
	if (!isObject(value)) {
		return value;
	}
	const entries = Object.entries(value);
	const mapped = entries.map(([key, v]) => [key, map(v, key)] as const);
	return mapped.every(([, v], i) => v === entries[i]![1])
		? value
		: Object.fromEntries(mapped.filter(([, v]) => v !== OMIT));
}

/** The same array when no item changes, and the value itself when it is no array */
function mapArray(value: unknown, map: (value: unknown, index: number) => unknown): unknown {
	if (!Array.isArray(value)) {
		return value;
	}
	const items: readonly unknown[] = value;
	const mapped = items.map((item, i) => map(item, i));
	return mapped.every((item, i) => item === items[i]) ? value : mapped;
}
