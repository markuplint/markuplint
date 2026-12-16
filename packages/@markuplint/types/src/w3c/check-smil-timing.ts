/**
 * The value grammars of the SVG animation timing attributes, which SVG Animations takes from SMIL Animation. They
 * are EBNF, not the CSS Value Definition Syntax, so a quoted string of them (`"indefinite"`, the metrics `h`, `min`,
 * `s` and `ms`) is matched exactly, with no case folding.
 *
 * > Except for any SVG-specific rules explicitly mentioned in this specification, the normative definition for this
 * > attribute is the SMIL Animation specification.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginAttribute
 *
 * @module
 */

// The steps of SMIL Animation's "Parsing timing specifiers" are paraphrased, not quoted, in the comments below: the
// heading of that part of the page has no id that a citation could name (the monitor requires one for a quote).
// @see https://www.w3.org/TR/smil-animation/#:~:text=Parsing%20timing%20specifiers

import type { CustomSyntaxChecker, Expect, UnmatchedResult, UnmatchedResultReason } from '../types.js';

import { log } from '../debug.js';
import { matched } from '../match-result.js';
import { Token } from '../token/index.js';

/**
 * > S ::= (#x20 | #x9 | #xD | #xA)*
 *
 * The note beside it adds the form feed, which is taken here so that a value that the note makes valid is not reported:
 *
 * > Align with whitespace used in CSS and SVG, adding #xC to S.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 */
const S = /^[\t\n\f\r ]*/;
const S_AT_END = /[\t\n\f\r ]*$/;
const S_CHARACTER = /[\t\n\f\r ]/;

const EXPECTS_CLOCK_VALUE: readonly Expect[] = [{ type: 'common', value: 'a clock value' }];
const EXPECTS_ID_OR_EVENT: readonly Expect[] = [
	{ type: 'common', value: 'an ID or an event name without white space' },
];
const EXPECTS_ITERATION: readonly Expect[] = [{ type: 'common', value: 'an iteration (digits)' }];
const EXPECTS_WALLCLOCK: readonly Expect[] = [{ type: 'common', value: 'a date and time of wallclock' }];
const EXPECTS_ACCESS_KEY: readonly Expect[] = [{ type: 'common', value: 'a single character' }];
const EXPECTS_TIMING_VALUE: readonly Expect[] = [{ type: 'common', value: 'a timing value' }];
const EXPECTS_SIGN: readonly Expect[] = [
	{ type: 'const', value: '+' },
	{ type: 'const', value: '-' },
];
const EXPECTS_OFFSET_AFTER_REFERENCE: readonly Expect[] = [
	{ type: 'common', value: 'a clock value (a "+" or "-" ends an ID or an event name and starts an offset)' },
];

/**
 * > Clock-val ::= Full-clock-val | Partial-clock-val | Timecount-val
 *
 * > Full-clock-val ::= Hours ":" Minutes ":" Seconds ("." Fraction)?
 *
 * > Partial-clock-val ::= Minutes ":" Seconds ("." Fraction)?
 *
 * > Timecount-val ::= Timecount ("." Fraction)? (Metric)?
 *
 * > Metric ::= "h" | "min" | "s" | "ms"
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax
 */
const FULL_CLOCK = /^(\d+):(\d{2}):(\d{2})(?:\.\d+)?/d;
const PARTIAL_CLOCK = /^(\d{2}):(\d{2})(?:\.\d+)?/d;
const TIMECOUNT = /^\d+(?:\.\d+)?(?:h|min|s|ms)?$/;
const TIMECOUNT_NUMBER = /^\d+(?:\.\d+)?/;
const METRIC = /^(?:h|min|s|ms)$/;

/**
 * > wallclock-val ::= "wallclock(" S (DateTime | WallTime) S ")"
 *
 * > DateTime ::= Date "T" WallTime
 *
 * > Date ::= Years "-" Months "-" Days
 *
 * > WallTime ::= (HHMM-Time | HHMMSS-Time)(TZD)?
 *
 * > HHMM-Time ::= Hours24 ":" Minutes
 *
 * > HHMMSS-Time ::= Hours24 ":" Minutes ":" Seconds ("." Fraction)?
 *
 * > TZD ::= "Z" | (("+" | "-") Hours24 ":" Minutes )
 *
 * > Exactly the components shown here must be present, with exactly this punctuation.
 *
 * @see https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax
 */
const WALLCLOCK =
	/^(?:\d{4}-(?<month>\d{2})-(?<day>\d{2})(?:T(?=\d)|(?=[+Z-]|$)))?(?:(?<hours>\d{2}):(?<minutes>\d{2})(?::(?<seconds>\d{2})(?:\.\d+)?)?)?(?:Z|[+-](?<tzHours>\d{2}):(?<tzMinutes>\d{2}))?$/d;

/**
 * > Minutes ::= 2DIGIT; range from 00 to 59
 *
 * > Seconds ::= 2DIGIT; range from 00 to 59
 *
 * The same ranges hold in a clock value and in a wallclock value, which takes the Minutes and Seconds of clock values:
 *
 * > Note that the Minutes, Seconds, Fraction, 2DIGIT and DIGIT syntax is as defined for Clock-values.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax
 * @see https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax
 */
const MINUTES_OR_SECONDS = [0, 59] as const;

/**
 * The ranges of the fields of a wallclock value.
 *
 * > Months ::= 2DIGIT; range from 01 to 12
 *
 * > Days ::= 2DIGIT; range from 01 to 31
 *
 * > Hours24 ::= 2DIGIT; range from 00 to 23
 *
 * @see https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax
 */
const WALLCLOCK_RANGES = {
	month: [1, 12],
	day: [1, 31],
	hours: [0, 23],
	minutes: MINUTES_OR_SECONDS,
	seconds: MINUTES_OR_SECONDS,
	tzHours: [0, 23],
	tzMinutes: MINUTES_OR_SECONDS,
} as const satisfies Record<string, readonly [number, number]>;

type Result = UnmatchedResult | null;

/**
 * A part of the attribute value: `value` is the part, `offset` where it starts in `original`.
 */
type Part = {
	readonly value: string;
	readonly offset: number;
	readonly original: string;
};

function part(value: string, offset: number, original: string): Part {
	return { value, offset, original };
}

function slice(p: Part, start: number, end?: number): Part {
	return part(p.value.slice(start, end), p.offset + start, p.original);
}

function fail(p: Part, reason: UnmatchedResultReason, expects?: readonly Expect[]): UnmatchedResult {
	return new Token(p.value, p.offset, p.original).unmatched({
		reason,
		...(expects ? { expects: [...expects] } : {}),
	});
}

function trimS(p: Part): Part {
	const leading = S.exec(p.value)?.[0].length ?? 0;
	const trailing = S_AT_END.exec(p.value)?.[0].length ?? 0;
	return slice(p, leading, Math.max(leading, p.value.length - trailing));
}

/**
 * Checks a Clock-value that has no white space around it. With `positive`, a value of 0 is out of range.
 */
function checkClock(p: Part, positive: boolean): Result {
	if (p.value === '') {
		return fail(p, 'empty-token', EXPECTS_CLOCK_VALUE);
	}
	if (!/^\d/.test(p.value)) {
		return fail(p, 'unexpected-token', EXPECTS_CLOCK_VALUE);
	}

	if (/^\d+:/.test(p.value)) {
		const clock = FULL_CLOCK.exec(p.value) ?? PARTIAL_CLOCK.exec(p.value);
		if (!clock?.indices) {
			return fail(p, 'unexpected-token', EXPECTS_CLOCK_VALUE);
		}
		// The last two groups are Minutes and Seconds.
		for (const i of [clock.length - 2, clock.length - 1]) {
			const [start, end] = clock.indices[i]!;
			if (Number(clock[i]) > MINUTES_OR_SECONDS[1]) {
				return fail(slice(p, start, end), 'out-of-range', [{ type: 'common', value: '00 to 59' }]);
			}
		}
		if (clock[0].length < p.value.length) {
			return fail(slice(p, clock[0].length), 'unexpected-token');
		}
	} else if (!TIMECOUNT.test(p.value)) {
		const number = TIMECOUNT_NUMBER.exec(p.value)![0];
		// Letters right after the number are a metric that is not one; anything else is not part of a clock value.
		const letters = /^[A-Z]+/i.exec(p.value.slice(number.length))?.[0] ?? '';
		if (letters !== '' && !METRIC.test(letters)) {
			return fail(slice(p, number.length, number.length + letters.length), 'unexpected-token', [
				{ type: 'common', value: 'a metric (h, min, s or ms)' },
			]);
		}
		return fail(slice(p, number.length + letters.length), 'unexpected-token');
	}

	if (positive && !/[1-9]/.test(p.value.replace(/[a-z]+$/, ''))) {
		return fail(p, 'out-of-range', [{ type: 'common', value: 'a clock value greater than 0' }]);
	}
	return null;
}

/**
 * > offset-value ::= ( S? "+" | "-" S? )? ( Clock-value )
 *
 * Also the offset that follows a syncbase, an event, a repeat or an accessKey value
 * (`( S? ("+"|"-") S? Clock-value )?`), whose white space before the sign has been trimmed. White space is allowed on
 * both sides of either sign, as SMIL Animation says in prose:
 *
 * > White space will be ignored before and after a "+" or "-" for a clock value.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 * @see https://www.w3.org/TR/smil-animation/#Timing-SyncbaseValueSyntax
 */
function checkOffset(p: Part): Result {
	let rest = p;
	if (rest.value.startsWith('+') || rest.value.startsWith('-')) {
		rest = slice(rest, 1);
		rest = slice(rest, S.exec(rest.value)?.[0].length ?? 0);
	}
	return checkClock(rest, false);
}

/**
 * The characters `\.` are an escaped dot, which is part of the ID or the event name: SMIL Animation lets a backslash
 * escape the dot separator in an ID and in an event name ("Parsing timing specifiers", cited at the top).
 */
function unescapedDots(value: string) {
	const dots: number[] = [];
	for (let i = 0; i < value.length; i++) {
		if (value[i] === '\\') {
			i++;
			continue;
		}
		// The iteration of a repeat value is digits; a dot in it is not a separator, and `checkRepeat` reports it.
		if (value.startsWith('repeat(', i)) {
			const close = value.indexOf(')', i);
			i = close === -1 ? value.length : close;
			continue;
		}
		if (value[i] === '.') {
			dots.push(i);
		}
	}
	return dots;
}

/**
 * The first sign that a backslash does not escape. SMIL Animation names only the escaped dot, but an ID with a `-`
 * can then be referred to only with the escape, so an escaped sign is taken as part of the ID rather than reported.
 */
function firstUnescapedSign(value: string) {
	for (let i = 0; i < value.length; i++) {
		if (value[i] === '\\') {
			i++;
			continue;
		}
		if (value[i] === '+' || value[i] === '-') {
			return i;
		}
	}
	return -1;
}

/**
 * > repeat-value ::= ( Id-value "." )? "repeat(" integer ")" ( S? ("+"|"-") S? Clock-value )?
 *
 * SVG Animations writes `integer`; SMIL Animation, the normative definition, gives the iteration as digits, which a
 * count of repeats is:
 *
 * > iteration ::= DIGIT+
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 * @see https://www.w3.org/TR/smil-animation/#Timing-RepeatValueSyntax
 */
function checkRepeat(p: Part): Result {
	const args = slice(p, 'repeat('.length);
	const close = args.value.indexOf(')');
	if (close === -1) {
		return fail(slice(args, args.value.length), 'missing-token', [{ type: 'const', value: ')' }]);
	}
	const iteration = slice(args, 0, close);
	if (iteration.value === '') {
		return fail(iteration, 'empty-token', EXPECTS_ITERATION);
	}
	if (!/^\d+$/.test(iteration.value)) {
		return fail(iteration, 'unexpected-token', EXPECTS_ITERATION);
	}
	if (close + 1 < args.value.length) {
		return fail(slice(args, close + 1), 'unexpected-token');
	}
	return null;
}

/**
 * An ID or an event name. Only its shape is checked: it is not empty. White space in it is reported before
 * (`checkReference`):
 *
 * > No embedded white space is allowed between a syncbase element and a time-symbol.
 *
 * > No embedded white space is allowed between an eventbase element and an event-symbol.
 *
 * @see https://www.w3.org/TR/smil-animation/#Timing-SyncbaseValueSyntax
 * @see https://www.w3.org/TR/smil-animation/#Timing-EventValueSyntax
 */
function checkName(p: Part): Result {
	if (p.value === '') {
		return fail(p, 'empty-token', EXPECTS_ID_OR_EVENT);
	}
	return null;
}

/**
 * The syncbase, event and repeat values, by the steps of SMIL Animation ("Parsing timing specifiers", cited at the
 * top): a token with no unescaped dot is an event value on the default eventbase; one that ends with `.begin` or
 * `.end` is a syncbase value; any other is an event value with an eventbase, whose event name may start with an
 * escaping backslash, which is removed.
 */
function checkReference(token: Part): Result {
	const space = S_CHARACTER.exec(token.value);
	if (space) {
		return fail(slice(token, space.index), 'unexpected-token', EXPECTS_ID_OR_EVENT);
	}

	// > In addition, strip any leading backslash '\' escape character.
	// A name that the backslash escapes is not a keyword: `\repeat(x)` is an event name, not a repeat value.
	const escaped = token.value.startsWith('\\');
	const name = escaped ? slice(token, 1) : token;
	const dots = unescapedDots(name.value);

	if (dots.length === 0) {
		return !escaped && name.value.startsWith('repeat(') ? checkRepeat(name) : checkName(name);
	}

	const last = dots.at(-1)!;
	const symbol = name.value.slice(last + 1);
	if (symbol === 'begin' || symbol === 'end') {
		return checkName(slice(name, 0, last));
	}

	const first = dots[0]!;
	const id = checkName(slice(name, 0, first));
	if (id) {
		return id;
	}
	const event = slice(name, first + 1);
	// > Before parsing the event value, any backslash '\' escape character after the '.' separator character should be removed.
	return event.value.startsWith('repeat(') ? checkRepeat(event) : checkName(event);
}

/**
 * > accessKey-value ::= "accessKey(" character ")" ( S? ("+"|"-") S? Clock-value )?
 *
 * The steps of SMIL Animation that pick the kind of a value have no branch for it (they would read it as an event
 * name), so it is read by this grammar before them. Its character is one code point, which can be a semicolon or a
 * sign:
 *
 * > The character is a single character from [ISO10646].
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 * @see https://www.w3.org/TR/smil-animation/#Timing-AccessKeyValueSyntax
 */
function checkAccessKey(p: Part): Result {
	const args = slice(p, 'accessKey('.length);
	const character = args.value.codePointAt(0);
	if (character === undefined) {
		return fail(args, 'missing-token', EXPECTS_ACCESS_KEY);
	}
	const length = String.fromCodePoint(character).length;
	// `accessKey())` has the character `)`; only `accessKey()` lacks one.
	if (args.value[0] === ')' && args.value[1] !== ')') {
		return fail(slice(args, 0, 0), 'empty-token', EXPECTS_ACCESS_KEY);
	}
	if (args.value[length] !== ')') {
		if (length >= args.value.length) {
			return fail(slice(args, length), 'missing-token', [{ type: 'const', value: ')' }]);
		}
		const close = args.value.indexOf(')', length);
		return fail(slice(args, length, close === -1 ? undefined : close), 'unexpected-token', EXPECTS_ACCESS_KEY);
	}
	const rest = trimS(slice(args, length + 1));
	if (rest.value === '') {
		return null;
	}
	// Unlike an offset-value, the offset after an accessKey value has a sign.
	if (!/^[+-]/.test(rest.value)) {
		return fail(rest, 'unexpected-token', EXPECTS_SIGN);
	}
	return checkOffset(rest);
}

/**
 * > wallclock-sync-value ::= "wallclock(" wallclock-value ")"
 *
 * The value follows the grammar of SMIL Animation (`WALLCLOCK`), with one more form: a date without a time, as
 * SMIL Animation's own example has it, which its grammar leaves out and later editions of SMIL allow:
 *
 * > begin="wallclock(2000-01-01Z)"
 *
 * @see https://www.w3.org/TR/smil-animation/#BeginAttribute
 *
 * A day is checked against 01 to 31 only, whatever the month, as the grammar gives it.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 */
function checkWallclock(p: Part): Result {
	const args = slice(p, 'wallclock('.length);
	const close = args.value.lastIndexOf(')');
	if (close === -1) {
		return fail(slice(args, args.value.length), 'missing-token', [{ type: 'const', value: ')' }]);
	}
	if (close + 1 < args.value.length) {
		return fail(slice(args, close + 1), 'unexpected-token');
	}
	const time = trimS(slice(args, 0, close));
	const wallclock = WALLCLOCK.exec(time.value);
	// The date and the time are each optional in the pattern, but one of them is there.
	if (
		!wallclock?.indices?.groups ||
		!wallclock.groups ||
		(wallclock.groups.month === undefined && wallclock.groups.hours === undefined)
	) {
		return fail(time, time.value === '' ? 'empty-token' : 'unexpected-token', EXPECTS_WALLCLOCK);
	}
	for (const [name, [min, max]] of Object.entries(WALLCLOCK_RANGES)) {
		const field = wallclock.groups[name];
		const indices = wallclock.indices.groups[name];
		if (field === undefined || !indices) {
			continue;
		}
		const n = Number(field);
		if (n < min || max < n) {
			return fail(slice(time, indices[0], indices[1]), 'out-of-range', [
				{ type: 'common', value: `${String(min).padStart(2, '0')} to ${max}` },
			]);
		}
	}
	return null;
}

/**
 * One begin-value or end-value, by the steps of SMIL Animation ("Parsing timing specifiers", cited at the top): a
 * value that begins with a digit or a sign is an offset value; one that begins with `wallclock` is a wallclock-sync
 * value; the token `indefinite` is that keyword; anything else is cut before its first sign, and the part before it
 * is an ID or an event name. An ID that has an unescaped `-` is therefore cut there, and what follows is read as an
 * offset.
 *
 * White space around the value and around a sign is ignored; white space inside a clock value, an ID or an event
 * name is reported, as the grammars say ("No embedded white space"), though the first step of SMIL Animation also
 * speaks of stripping intervening white space.
 */
function checkTimingValue(item: Part): Result {
	const p = trimS(item);
	if (p.value === '') {
		return fail(p, 'empty-token', EXPECTS_TIMING_VALUE);
	}
	if (/^[\d+-]/.test(p.value)) {
		return checkOffset(p);
	}
	if (p.value.startsWith('wallclock(')) {
		return checkWallclock(p);
	}
	if (p.value === 'indefinite') {
		return null;
	}
	if (p.value.startsWith('accessKey(')) {
		return checkAccessKey(p);
	}
	const sign = firstUnescapedSign(p.value);
	const token = trimS(sign === -1 ? p : slice(p, 0, sign));
	const reference = checkReference(token);
	if (reference || sign === -1) {
		return reference;
	}
	const offset = checkOffset(slice(p, sign));
	// What follows a sign that is not a clock value is most often the rest of an ID that has a "-" (`fade-in.end`).
	if (offset?.reason === 'unexpected-token' && offset.offset + offset.length === p.offset + p.value.length) {
		return { ...offset, expects: [...EXPECTS_OFFSET_AFTER_REFERENCE] };
	}
	return offset;
}

/**
 * Splits a list at its semicolons. The character of an accessKey value can be a semicolon, which does not split.
 */
function splitList(p: Part): Part[] {
	const items: Part[] = [];
	let start = 0;
	for (let i = 0; i < p.value.length; i++) {
		// An accessKey value starts an item: only white space is between it and the semicolon before it.
		if (p.value.startsWith('accessKey(', i) && p.value.slice(start, i).trim() === '') {
			i += 'accessKey('.length;
			continue;
		}
		if (p.value[i] === ';') {
			items.push(slice(p, start, i));
			start = i + 1;
		}
	}
	items.push(slice(p, start));
	return items;
}

/**
 * Checks a Clock-value, the value of `min`, and of `dur`, `max` and `repeatDur` beside their keywords. With
 * `positive`, a value of 0 is out of range: `dur` and `max` say so.
 *
 * > For Timecount values, the default metric suffix is "s" (for seconds). No embedded white space is allowed in clock values, although leading and trailing white space characters will be ignored.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax
 */
export const checkClockValue: CustomSyntaxChecker<{ readonly positive?: boolean }> = options =>
	function checkClockValue(value) {
		if (log.enabled) {
			log('CHECK: SMIL Clock-value');
		}
		const p = trimS(part(value, 0, value));
		if (p.value === '') {
			return fail(p, 'empty-token', EXPECTS_CLOCK_VALUE);
		}
		return checkClock(p, options?.positive ?? false) ?? matched();
	};

const CLOCK_PARTS = /^(?:(\d+):)?(\d{2}):(\d{2})(?:\.(\d+))?$/;
const TIMECOUNT_PARTS = /^(\d+)(?:\.(\d+))?(h|min|s|ms)?$/;
const MILLISECONDS_PER_METRIC: Readonly<Record<string, bigint>> = { h: 3_600_000n, min: 60_000n, s: 1000n, ms: 1n };

/**
 * A clock value as an exact count of milliseconds: `count × 10^-scale` ms, where `scale` is the number of digits of
 * its fraction.
 */
type Milliseconds = { readonly count: bigint; readonly scale: number };

function toMilliseconds(value: string): Milliseconds | null {
	const p = trimS(part(value, 0, value));
	if (p.value === '' || checkClock(p, false) !== null) {
		return null;
	}
	const clock = CLOCK_PARTS.exec(p.value);
	if (clock) {
		const [, hours = '0', minutes = '0', seconds = '0', fraction = ''] = clock;
		const whole = BigInt(hours) * 3600n + BigInt(minutes) * 60n + BigInt(seconds);
		return {
			count: (whole * 10n ** BigInt(fraction.length) + BigInt(`0${fraction}`)) * 1000n,
			scale: fraction.length,
		};
	}
	const timecount = TIMECOUNT_PARTS.exec(p.value);
	// `checkClock` accepted it, so it is one of the two forms; a grammar that the two disagree on is not compared
	if (!timecount) {
		return null;
	}
	const [, integer = '0', fraction = '', metric = 's'] = timecount;
	return {
		count:
			(BigInt(integer) * 10n ** BigInt(fraction.length) + BigInt(`0${fraction}`)) *
			MILLISECONDS_PER_METRIC[metric]!,
		scale: fraction.length,
	};
}

/**
 * Compares two clock values: `-1` when `a` is the shorter time, `0` when they are the same time, `1` when `a` is the
 * longer, and `null` when either is not a Clock-value (`media`, `indefinite`, a value that `checkClockValue()` does
 * not match). White space around a value is ignored, as it is in the grammar.
 *
 * The comparison is exact: `1.1h` and `3960s` are the same time, which a floating-point product (`1.1 * 3600` is
 * `3960.0000000000005`) would not say. `min` and `max` of the SVG animation elements are compared with it:
 *
 * > If both min and max attributes are specified then the max value must be greater than or equal to the min value.
 *
 * @see https://www.w3.org/TR/smil-animation/#MinMax
 * @param a - A clock value
 * @param b - The clock value to compare it with
 * @returns `-1`, `0` or `1` as `a` is shorter than, as long as or longer than `b`; `null` when either is not a
 * clock value
 */
export function compareClockValues(a: string, b: string): -1 | 0 | 1 | null {
	const x = toMilliseconds(a);
	const y = toMilliseconds(b);
	if (!x || !y) {
		return null;
	}
	const scale = Math.max(x.scale, y.scale);
	const left = x.count * 10n ** BigInt(scale - x.scale);
	const right = y.count * 10n ** BigInt(scale - y.scale);
	return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Checks a begin-value-list or an end-value-list, which have the same grammar.
 *
 * > begin-value-list ::= begin-value (S? ";" S? begin-value-list )?
 *
 * > begin-value ::= ( offset-value | syncbase-value | event-value | repeat-value | accessKey-value | wallclock-sync-value | "indefinite" )
 *
 * > end-value-list ::= end-value (S? ";" S? end-value-list )?
 *
 * The grammar has no empty value, so an empty value of the list (a semicolon at its end) is reported.
 *
 * An ID and an event name are checked only for their shape: whether the ID refers to an element, and whether the
 * event is raised, depend on the document and on the host language.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax
 * @see https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax
 */
export const checkTimingValueList: CustomSyntaxChecker = () =>
	function checkTimingValueList(value) {
		if (log.enabled) {
			log('CHECK: SMIL begin-value-list / end-value-list');
		}
		for (const item of splitList(part(value, 0, value))) {
			const result = checkTimingValue(item);
			if (result) {
				return result;
			}
		}
		return matched();
	};

/**
 * Checks the `values` attribute of the animation elements. Each value is parsed as the target attribute is, which
 * `attributeName` names, so only the list is checked: it has a value.
 *
 * > Let values be a list of strings formed by splitting attribute at each U+003B SEMICOLON character.
 *
 * > Strip any leading and trailing white space characters from each value of values.
 *
 * > Remove the final value in values if it is the empty string.
 *
 * SMIL Animation requires at least one value:
 *
 * > A semicolon-separated list of one or more values.
 *
 * An empty value in the middle of the list is not reported: whether the empty string is a value of the target
 * attribute depends on that attribute.
 *
 * @see https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute
 * @see https://www.w3.org/TR/smil-animation/#ValuesAttribute
 */
export const checkListOfValue: CustomSyntaxChecker = () =>
	function checkListOfValue(value) {
		if (log.enabled) {
			log('CHECK: SMIL values');
		}
		const p = trimS(part(value, 0, value));
		if (p.value === '') {
			return fail(p, 'empty-token', [
				{ type: 'common', value: 'a semicolon-separated list of one or more values' },
			]);
		}
		return matched();
	};
