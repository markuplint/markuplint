import type { DateTime, DateTimeData, DateTimeKey, Lang } from './types.js';
import type { ParsedResult } from 'chrono-node';

import { check } from '@markuplint/types';

import { readDatetimes } from './read-datetimes.js';

/** Default set of languages to try when parsing natural language datetime text. */
const defaultLangs: Lang[] = ['en', 'ja', 'fr', 'nl', 'ru', 'de', 'pt', 'zh'];

/**
 * Parses natural language datetime text into structured datetime data.
 *
 * Tries multiple locale parsers and returns the first of the results that `readDatetimes` gives,
 * with only the certain (non-implied) date/time components included.
 *
 * The rule does not use it: `getCandidateDatetimeString` goes on to the next result when the first has no value.
 *
 * @param content - The text content to parse as a datetime.
 * @param langs - Locale codes to attempt parsing with.
 * @param base - Optional reference date for relative date parsing (e.g., "tomorrow").
 * @returns Parsed datetime data with timezone, or `null` if parsing fails.
 */
export function parseADatetime(content: string, langs: readonly Lang[], base?: Readonly<Date>) {
	const reading = readDatetimes(content, langs, base)[0];
	return reading ? toDateTime(reading) : null;
}

/**
 * Takes the certain date/time components only: chrono fills in what the text does not have from the reference date.
 *
 * @param reading - The parse result.
 * @returns The datetime data with timezone.
 */
function toDateTime({ start: date }: ParsedResult) {
	const data: DateTimeData = {};

	if (date.isCertain('year')) {
		data.year = date.get('year')!;
	}
	if (date.isCertain('month')) {
		data.month = date.get('month')!;
	}
	if (date.isCertain('day')) {
		data.day = date.get('day')!;
	}
	if (date.isCertain('hour')) {
		data.hour = date.get('hour')!;
	}
	if (date.isCertain('hour')) {
		data.minute = date.get('minute') ?? 0;
	}
	if (date.isCertain('second')) {
		data.second = date.get('second')!;
	}
	if (date.isCertain('millisecond')) {
		data.ms = date.get('millisecond')!;
	}

	const datetime: DateTime = {
		datetime: data,
	};

	if (date.isCertain('timezoneOffset')) {
		datetime.zone = date.get('timezoneOffset')!;
	}

	return datetime;
}

/**
 * Generates an HTML `datetime` attribute value from natural language text.
 *
 * Parses the text content using chrono-node and formats the result as an
 * ISO 8601-like datetime string suitable for the `datetime` attribute: one that the attribute accepts
 * and that represents the whole text. Many texts have none, such as a month alone, a time on a date
 * without a year, and a year before 1. A time zone is left out where `datetime` has no place for it
 * (`10:00 PDT`).
 *
 * > The datetime attribute may be present. If present, its value must be a representation of the element's contents in a machine-readable format.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-time-element
 *
 * @param content - The text content to parse.
 * @param langs - Locale codes to use for parsing. Defaults to all supported languages.
 * @param base - Optional reference date for relative date parsing (e.g., "tomorrow").
 * @returns A formatted datetime string, or `null` if none is found.
 */
export function getCandidateDatetimeString(
	content: string,
	langs: readonly Lang[] = defaultLangs,
	base?: Readonly<Date>,
) {
	for (const reading of readDatetimes(content, langs, base)) {
		const candidate = toDatetimeString(toDateTime(reading));

		if (candidate && check(candidate, 'DateTime').matched) {
			return candidate;
		}
	}

	return null;
}

/**
 * Converts parsed datetime data into an ISO 8601-like string.
 *
 * Produces different formats depending on which components are present
 * (e.g., date-only, time-only, or combined date-time). The timezone is in the combined one only:
 * `datetime` has no value for a time alone with an offset.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value
 *
 * @param dateTime - The parsed date/time component data with timezone.
 * @returns A formatted datetime string, or `null` if the components do not match any known format.
 */
function toDatetimeString({ datetime: date, zone }: Readonly<DateTime>) {
	if (hasExactly(date, ['year', 'month'])) {
		return `${f(date.year, 4)}-${f(date.month, 2)}`;
	}

	if (hasExactly(date, ['year', 'month', 'day'])) {
		return `${f(date.year, 4)}-${f(date.month, 2)}-${f(date.day, 2)}`;
	}

	if (hasExactly(date, ['month', 'day'])) {
		return `${f(date.month, 2)}-${f(date.day, 2)}`;
	}

	if (hasExactly(date, ['hour', 'minute'])) {
		return `${f(date.hour, 2)}:${f(date.minute, 2)}`;
	}

	if (hasExactly(date, ['hour', 'minute', 'second'])) {
		return `${f(date.hour, 2)}:${f(date.minute, 2)}:${f(date.second, 2)}`;
	}

	if (hasExactly(date, ['hour', 'minute', 'second', 'ms'])) {
		return `${f(date.hour, 2)}:${f(date.minute, 2)}:${f(date.second, 2)}.${f(date.ms, 3)}`;
	}

	if (hasExactly(date, ['year', 'month', 'day', 'hour', 'minute'])) {
		return `${f(date.year, 4)}-${f(date.month, 2)}-${f(date.day, 2)}T${f(date.hour, 2)}:${f(date.minute, 2)}${toOffsetString(zone)}`;
	}

	if (hasExactly(date, ['year', 'month', 'day', 'hour', 'minute', 'second'])) {
		return `${f(date.year, 4)}-${f(date.month, 2)}-${f(date.day, 2)}T${f(date.hour, 2)}:${f(date.minute, 2)}:${f(
			date.second,
			2,
		)}${toOffsetString(zone)}`;
	}

	if (hasExactly(date, ['year', 'month', 'day', 'hour', 'minute', 'second', 'ms'])) {
		return `${f(date.year, 4)}-${f(date.month, 2)}-${f(date.day, 2)}T${f(date.hour, 2)}:${f(date.minute, 2)}:${f(
			date.second,
			2,
		)}.${f(date.ms, 3)}${toOffsetString(zone)}`;
	}

	return null;
}

/**
 * @param zone - The offset in minutes from UTC.
 * @returns The offset string, or an empty string if the text has no timezone.
 */
function toOffsetString(zone: number | undefined) {
	if (zone == null) {
		return '';
	}
	const plusMinus = zone < 0 ? '-' : '+';
	const hour = Math.floor(Math.abs(zone) / 60);
	const minute = Math.abs(zone) % 60;
	return `${plusMinus}${f(hour, 2)}${f(minute, 2)}`;
}

/**
 * Type guard that checks if the given datetime data contains the specified keys, all of them and no other.
 *
 * @template K - The array of datetime keys to check for.
 * @template U - Union of the key types.
 * @template R - The resulting narrowed type with required properties.
 * @param date - The datetime data to check.
 * @param keys - The keys that should be present.
 * @returns `true` if the date contains exactly the specified keys (and narrows the type).
 */
function hasExactly<K extends DateTimeKey[], U extends K[number], R extends Required<Pick<DateTimeData, U>>>(
	date: Readonly<DateTimeData>,
	keys: K,
): date is R {
	const list = Object.keys(date) as DateTimeKey[];
	return list.length === keys.length && list.every(key => keys.includes(key));
}

/**
 * Formats a number with zero-padding to the specified width.
 *
 * @param n - The number to format.
 * @param pad - The minimum number of digits in the output string.
 * @returns The zero-padded string representation.
 */
function f(n: number, pad: number) {
	return n.toString(10).padStart(pad, '0');
}
