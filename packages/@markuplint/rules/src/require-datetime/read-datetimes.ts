/**
 * Reads the text of a `time` element with the locale parsers of chrono.
 *
 * chrono finds a date in a sentence, and says nothing about what it leaves out. A `datetime` value has to represent
 * the contents of the element, so the text around what it found decides whether that is the whole of them.
 *
 * A language added to `Lang` needs its words in the patterns below: no test tells that they are missing.
 * The comments that say what chrono reads wrong hold for the installed version. To see whether a workaround is still
 * needed after an update, remove it and run the specs of this directory.
 *
 * @module
 */

import type { Lang } from './types.js';

import * as chrono from 'chrono-node';

/** What a locale parser read. */
type Reading = {
	/** The one date or time of the text, or `null` when it has more of them, or the parser left a part of it out */
	readonly result: chrono.ParsedResult | null;
	/** The number of characters read, without a day of the week that stands apart from the date */
	readonly length: number;
	/** Whether the day of the week in the text is the one of the date, or `null` when the text does not tell */
	readonly weekdayMatches: boolean | null;
};

/**
 * What joins the dates of a list or the ends of a range, in the languages of the parsers.
 *
 * `a` and `e` are Portuguese, `и` is Russian, `of` is the Dutch "or", and `met` is of the Dutch "tot en met".
 */
const JOINT =
	"(?:[-−–—~〜→,、;&+/・至到和及或とや]|から|または|t/m|(?:and|or|to|'?till?|until|through|thru|the|et|ou|au|à|und|oder|bis|einschließlich|en|of|tot|met|[aeи]|até|или|по|до)(?!\\p{L}))";

const DIGIT = '[\\d〇一二三四五六七八九十]';

/** The unit of an hour, as a word */
const HOUR = "heures?|horas?|uhr|uur|час(?:а|ов)?|o'clock";

/** The same, as a letter or two after a number */
const HOUR_MARK = '(?:h|[ap]\\.?m)(?!\\p{L})';

/** At the end of the text before a date: a number that is joined to it (`5 and 7 January 2024`) */
const JOINED_BEFORE = new RegExp(`\\d(?:st|nd|rd|th|er|\\.)?\\s*(?:${JOINT}\\s*)*$`, 'iu');

/** At the start of the text after a date: a number that is joined to it (`Jan 5 and 7, 2024`) */
const JOINED_AFTER = new RegExp(`^\\s*(?:${JOINT}\\s*)*\\d[\\d.,]*(?:st|nd|rd|th|er)?(?<word>\\s*\\p{L})?`, 'iu');

/**
 * A date that starts with the day, or with the month in digits. Only to this one can a number before it be joined: in
 * `Top 10 of Jan 5, 2024` the 10 is not a day.
 */
const DAY_FIRST = /^\s*\d{1,2}(?!\d)/;

/** A number with a unit, except the `第3号` of an issue */
const WITH_UNIT = new RegExp(
	[`${DIGIT}\\s*[年月日時时點点分秒]`, '(?<!第\\d{0,8})\\d[号號]', '\\d\\s*:\\s*\\d', `\\d\\s*${HOUR_MARK}`].join(
		'|',
	),
	'iu',
);

const STARTS_WITH_HOUR_UNIT = new RegExp(`^\\s*(?:${HOUR_MARK}|${HOUR})`, 'iu');

/** A year of four digits, or one cut to two (`'24`) */
const YEAR = /(?<!\d)\d{4}(?!\d)|['’]\d{2}/;

/**
 * The era before the common one, in the forms that chrono leaves out of what it reads. It then takes the year for one
 * of the common era: the 44 of `44 avant J.-C.` is 2044. The forms that it knows give a negative year, which
 * `datetime` does not accept.
 */
const BCE_AFTER = new RegExp(
	`^\\s*(?:,\\s*)?(?:${[
		'b\\.?\\s?c\\.?(?!\\p{L})|before (?:christ|the common era)',
		"av(?:ant|\\.)\\s*(?:j\\.?-?\\s?c|jésus|notre ère|l['’]ère)",
		'(?:v\\.|vor|voor)\\s*(?:chr|u\\.\\s?z|unserer zeit|onze jaartelling)',
		'a\\.\\s?c\\.|antes de cristo',
		'до (?:н\\.\\s?э|нашей эры|р\\.\\s?х|рождества)',
	].join('|')})`,
	'iu',
);

/** The same before the date: `紀元前44年` */
const BCE_BEFORE = /(?:紀元|公元|西元)前\s*$/;

/** The common era before the date: `西暦794年` */
const CE_BEFORE = /(?:西暦|西元|公元)\s*$/;

/** An era of which the year is as long as one of the common era: 2684 of `皇紀` is 2024 */
const LONG_ERA_BEFORE = /(?:皇紀|[佛仏][曆历暦])\s*$/;

/** A time that is told in words, which chrono leaves out: `at ten o'clock`, `half past 10` */
const TIME_IN_WORDS = new RegExp(
	`(?<!\\p{L})(?:${[
		HOUR,
		'half past|quarter (?:past|to|of)',
		'et (?:demie|quart)|moins le quart',
		'halb|viertel (?:nach|vor)',
		'(?:om )?half \\d|om half|kwart (?:over|voor)',
		'половин\\p{L}*',
		'e meia',
	].join('|')})(?!\\p{L})`,
	'iu',
);

/** An hour with a part of the day that makes it 12 hours later, which chrono does not take in: `夜8時` is 20:00 */
const LATER_HALF = new RegExp(
	[`(?:(?<!深)夜晚?|晩|夕方?|傍晚|昼)の?\\s*${DIGIT}`, "['’]s (?:na)?(?:middags|avonds)", 'час(?:а|ов)? дня'].join(
		'|',
	),
	'iu',
);

/** A year that is told by another one, which chrono leaves out: `昨年の1月5日` */
const RELATIVE_YEAR = new RegExp(
	[
		'[昨去来翌今明本同前]年',
		'(?:last|next|this|that|same|previous|following) year',
		"l['’]an(?:née)? (?:derni(?:er|ère)|pass|prochain|suivant|précédent)|(?:cette|même) année",
		'(?:letzten|vorigen|nächsten|folgenden|dieses|selben) jahres',
		'(?:vorig|afgelopen|volgend|komend|dit|hetzelfde) jaar',
		'(?:прошлого|следующего|будущего|этого|того же) года',
		'ano (?:passado|que vem|seguinte)|(?:este|próximo|mesmo) ano',
	].join('|'),
	'iu',
);

const LEAP_YEAR = new Date(2000, 0, 1);

/**
 * Reads the text with the locale parsers, and gives the results that stand for the whole of it.
 *
 * The parsers that read the most of the text are the ones that know its language: in `Monday, 10:00` French finds the
 * time alone. Of them, one that finds the right day of the week comes first, as this tells the order of the day and
 * the month (`05.01.2024 (Freitag)`). One that finds a wrong day of the week is asked only when there is no other. The
 * rest are in the order of `langs`.
 *
 * More than one result is given because a parser may read the whole text as what has no value: English reads
 * `10. August 2012` as ten o'clock, and German as the date. The list ends at the first parser that finds only a part
 * of the text: the next ones read no more of it, and may not tell that a part is left out.
 *
 * @param text - The text to parse.
 * @param langs - Locale codes in the order of priority.
 * @param base - Optional reference date for relative date parsing.
 * @returns The parse results in the order of priority.
 */
export function readDatetimes(text: string, langs: readonly Lang[], base?: Readonly<Date>) {
	const content = blankStrayNumbers(normalize(text), langs, base);
	const readings = langs.map(lang => read(content, lang, base)).filter(({ length }) => length > 0);
	const notWrong = readings.filter(({ weekdayMatches }) => weekdayMatches !== false);
	const candidates = notWrong.length > 0 ? notWrong : readings;
	const longest = Math.max(...candidates.map(({ length }) => length));
	const best = candidates
		.filter(({ length }) => length === longest)
		.toSorted((a, b) => Number(b.weekdayMatches === true) - Number(a.weekdayMatches === true));

	const results: chrono.ParsedResult[] = [];
	for (const { result } of best) {
		if (!result) {
			break;
		}
		results.push(result);
	}
	return results;
}

/**
 * Rewrites what the parsers of chrono do not read, or read wrong.
 *
 * @param text - The text to parse.
 * @returns The text that the parsers read as it is meant.
 */
function normalize(text: string) {
	return (
		text
			// Only the Japanese parser reads full-width characters
			.replaceAll(/[\uFF01-\uFF5E]/g, char => char.normalize('NFKC'))
			// The time that the Portuguese parser takes grows steeply with the spaces of an indented template (seconds for
			// some hundreds of them)
			.replaceAll(/\s+/g, ' ')
			// The digits after the decimal point are taken for a number of milliseconds (`.5` is 5), and more than four of
			// them are not read. `datetime` has three at most.
			.replaceAll(
				/(:\d{1,2}:\d{2}\.)(\d+)/g,
				(_, time: string, fraction: string) => `${time}${fraction.slice(0, 3).padEnd(3, '0')}`,
			)
			// Without the `T`, most parsers read the offset `-05` as the end of a range. After the minutes, only one with a
			// leading zero or of four digits is taken for an offset: `10:30-12` is a range.
			.replace(
				/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?[-+]\d{2}(?::?\d{2})?|[-+](?:0\d|\d{4})))(?![\d:])/,
				'$1T$2',
			)
			// Nor is the `Z` read without the `T`
			.replace(/( \d{1,2}:\d{2}(?::\d{2}(?:\.\d{3})?)?) ?Z\b/i, '$1 UTC')
	);
}

/**
 * Blanks the numbers that a parser takes for the hour only because they are beside a date.
 *
 * The French parser reads three o'clock in `1/5/2024, 3 min read`, and the English one ten o'clock in
 * `Room 10, Jan 5`. Such a reading is longer than the right ones, and would be chosen for it. What one parser finds is
 * blanked for all of them: the Portuguese one reads the 10 as the day, and the 5 as the year.
 *
 * @param content - The text to parse.
 * @param langs - Locale codes.
 * @param base - Optional reference date for relative date parsing.
 * @returns The text with a `#` for each digit of the numbers.
 */
function blankStrayNumbers(content: string, langs: readonly Lang[], base?: Readonly<Date>) {
	let blanked = content;
	for (const lang of langs) {
		for (const result of parse(blanked, lang, base)) {
			const number = findBareHour(result, blanked);
			if (number) {
				blanked = blanked.slice(0, number.start) + '#'.repeat(number.length) + blanked.slice(number.end);
			}
		}
	}
	return blanked;
}

/**
 * Parses the text with a locale parser.
 *
 * chrono looks a date without a year up in the year of the reference, and drops February 29 in a common year. What is
 * left of `Feb 28 – Feb 29` is a single date then.
 *
 * @param content - The text to parse.
 * @param lang - The locale code.
 * @param base - Optional reference date for relative date parsing.
 * @returns The parse results.
 */
function parse(content: string, lang: Lang, base?: Readonly<Date>) {
	// eslint-disable-next-line import-x/namespace
	const { casual } = chrono[lang];
	if (/29|九/.test(content)) {
		const results = casual.parse(content, LEAP_YEAR);
		if (results.some(({ start, end }) => isLeapDay(start) || (end && isLeapDay(end)))) {
			return results;
		}
	}
	return casual.parse(content, base);
}

/**
 * @param date - The parsed components.
 * @returns `true` for February 29 without a year.
 */
function isLeapDay(date: chrono.ParsedComponents) {
	return !date.isCertain('year') && date.get('month') === 2 && date.get('day') === 29;
}

/**
 * Reads the text with a locale parser.
 *
 * @param content - The text to parse.
 * @param lang - The locale code.
 * @param base - Optional reference date for relative date parsing.
 * @returns What the parser read.
 */
function read(content: string, lang: Lang, base?: Readonly<Date>): Reading {
	const results = parse(content, lang, base);
	const weekdays = results.filter(({ start }) => isWeekdayAlone(start));
	const datetimes = results.filter(({ start }) => !isWeekdayAlone(start));
	const hasDate = datetimes.some(({ start }) => start.isCertain('day'));

	// Beside a date, a day of the week may be another word: `do` is one in Dutch, and `So` in German
	const length = (hasDate ? datetimes : results).reduce((sum, { text }) => sum + text.trim().length, 0);

	const [datetime, anotherDatetime] = datetimes;
	const [weekday, anotherWeekday] = weekdays;

	if (!datetime || anotherDatetime || anotherWeekday || (weekday && !isWeekdayBeside(datetime, weekday, content))) {
		return { result: null, length, weekdayMatches: null };
	}

	return {
		result: isWholeText(datetime, content) ? datetime : null,
		length,
		weekdayMatches: matchesWeekday(datetime.start, (weekday ?? datetime).start),
	};
}

/**
 * Finds a number that is taken for the hour with nothing that says so.
 *
 * @param result - The parse result.
 * @param content - The text that was parsed.
 * @returns The place of the number in the text, or `null` if the hour is written as one.
 */
function findBareHour(result: chrono.ParsedResult, content: string) {
	const { start, index, text } = result;

	// The number at the start of `10 days ago at 10am` is of the date
	if (!start.isCertain('hour') || !start.isCertain('day') || result.tags().has('result/relativeDate')) {
		return null;
	}

	// The one at the start is the day in `5 May 2024 at 5pm` and the year in `2024 May 5 at 5pm`, and there is no other
	// number in `10, today`
	const before = /^\d{1,4}(?=[\s,])/.exec(text)?.[0];
	const rest = text.slice(before?.length);
	const next = /\d+/.exec(rest)?.[0];
	if (
		before &&
		next &&
		(before === next || ![start.get('day'), start.get('year')].includes(Number(before))) &&
		!STARTS_WITH_HOUR_UNIT.test(rest)
	) {
		return { start: index, end: index + before.length, length: before.length };
	}

	// The one at the end is the year in `10am Jan 5, 2024`
	const after = /(?<=\d(?:,|\s-)?\s)\d{1,4}$/.exec(text)?.[0];
	const end = index + text.length;
	if (!after || Number(after) === start.get('year') || STARTS_WITH_HOUR_UNIT.test(content.slice(end))) {
		return null;
	}
	return { start: end - after.length, end, length: after.length };
}

/**
 * Whether a parse result is a day of the week and nothing else.
 *
 * @param date - The parsed components.
 * @returns `true` for a day of the week alone.
 */
function isWeekdayAlone(date: chrono.ParsedComponents) {
	return date.isCertain('weekday') && !date.isCertain('day') && !date.isCertain('hour');
}

/**
 * Whether a day of the week is the one of the date beside it (`2024-01-05 (Fri)`), and not another date, such as
 * the end of a range (`2024/1/5(金)〜(日)`).
 *
 * @param datetime - The parse result of the date.
 * @param weekday - The parse result of the day of the week.
 * @param content - The text that was parsed.
 * @returns `true` if nothing but spaces, brackets and commas is between the two.
 */
function isWeekdayBeside(datetime: chrono.ParsedResult, weekday: chrono.ParsedResult, content: string) {
	const [first, second] = datetime.index < weekday.index ? [datetime, weekday] : [weekday, datetime];
	const between = content.slice(first.index + first.text.length, second.index);
	return datetime.start.isCertain('day') && !weekday.end && /^[\s\p{Ps}\p{Pe},、]*$/u.test(between);
}

/**
 * Whether the day of the week is the one that the date has.
 *
 * @param date - The parsed components of the date.
 * @param weekday - The parsed components that have the day of the week.
 * @returns `null` if there is no day of the week, or the date has no year to look it up in.
 */
function matchesWeekday(date: chrono.ParsedComponents, weekday: chrono.ParsedComponents) {
	if (!weekday.isCertain('weekday') || !date.isCertain('year') || !date.isCertain('day')) {
		return null;
	}
	// `Date.UTC()` takes the years 0 to 99 for 1900 to 1999
	const day = new Date(0);
	day.setUTCFullYear(date.get('year')!, date.get('month')! - 1, date.get('day')!);
	return day.getUTCDay() === weekday.get('weekday');
}

/**
 * Whether a parse result stands for the whole text, and not for a part of it, such as the start of a range.
 *
 * The words beside it do not count (`Le 5 juin 2001`), and neither do the numbers that are not of a date
 * (`v5.11.0 (2024-01-05)`).
 *
 * @param result - The parse result.
 * @param content - The text that was parsed.
 * @returns `true` if nothing that tells a date or a time is lost.
 */
function isWholeText(result: chrono.ParsedResult, content: string) {
	const { start, end, index, text } = result;
	const before = content.slice(0, index);
	// Some parsers leave out the unit of the hour that they read (`10 horas`)
	const after = content.slice(index + text.length).replace(start.isCertain('hour') ? STARTS_WITH_HOUR_UNIT : '', '');
	const hasYear = start.isCertain('year');

	if (end || hasFalseOffset(result, after) || hasNumberForYear(result, after)) {
		return false;
	}

	if (DAY_FIRST.test(text) && JOINED_BEFORE.test(before)) {
		return false;
	}

	// After a year, a number with a word is of something else: `5 January 2024, 3 min read`
	const joined = JOINED_AFTER.exec(after);
	if (joined && !(hasYear && joined.groups?.word)) {
		return false;
	}

	if (
		[before, after].some(
			rest =>
				WITH_UNIT.test(rest) ||
				TIME_IN_WORDS.test(rest) ||
				(!hasYear && (YEAR.test(rest) || RELATIVE_YEAR.test(rest))),
		)
	) {
		return false;
	}

	// `datetime` has no value for a day of the week
	if (start.isCertain('weekday') && !start.isCertain('day')) {
		return false;
	}

	// chrono reads a time in the first characters of a length of time (`3時間`), and the `一` of a quarter past
	// (`10点一刻`) as a minute
	if (start.isCertain('hour') && /^[間刻]/.test(after)) {
		return false;
	}

	if (start.isCertain('hour') && start.get('hour')! < 12 && LATER_HALF.test(content)) {
		return false;
	}

	return hasYearOfCommonEra(result, before, after);
}

/**
 * Whether what chrono read as the year is a number beside the date: it reads `10 de janeiro, 5 min de leitura` as of
 * 2005, and `Jan 15, 24 min read` as of 2024.
 *
 * @param result - The parse result.
 * @param after - The text after the result.
 * @returns `true` if the number has one digit, or a word after it that it counts.
 */
function hasNumberForYear({ start, text }: chrono.ParsedResult, after: string) {
	const { digit, digits } = /(?:,\s?(?<digits>\d{2})|\D(?<digit>\d))$/.exec(text)?.groups ?? {};
	return (
		!/\d{4}/.test(text) &&
		start.isCertain('year') &&
		start.isCertain('day') &&
		start.get('year')! % 100 === Number(digit ?? digits) &&
		(!digits || /^\s?\p{L}/u.test(after))
	);
}

/**
 * Whether the year is the one of the common era, which `datetime` has.
 *
 * chrono drops the year that it cannot read (`令和六年一月五日`), and reads the one that was told before (`同年1月5日`)
 * as this year. It takes the number before `年` as it is, whether it is the year of an era that it does not know
 * (`R6年1月5日`, `民國113年1月5日`) or one cut to two digits (`24年1月5日`). Such a number has three digits at most, so a
 * year under 1000 counts only when the text names the common era (`西暦794年`).
 *
 * @param result - The parse result.
 * @param before - The text before the result.
 * @param after - The text after the result.
 * @returns `true` for a year of the common era, and for a date without a year.
 */
function hasYearOfCommonEra({ start, text }: chrono.ParsedResult, before: string, after: string) {
	if (BCE_BEFORE.test(before) || LONG_ERA_BEFORE.test(before) || BCE_AFTER.test(after) || /^同?年/.test(text)) {
		return false;
	}
	return !text.includes('年') || start.get('year')! >= 1000 || CE_BEFORE.test(before);
}

/**
 * Whether what chrono read as a time-zone offset is another part of the text: it reads the end of the range
 * `2024/1/5-7` as UTC-7, and the time of `2024/1/5-10:30` as UTC-10:30.
 *
 * A date without a time has no offset. After a time without a date a minus is the sign of a range (`08:30-0930`), and
 * so is one with the hour alone after both (`10:00-12`), except in the ISO 8601 format (`T10:00-05`).
 *
 * Neither is a word of the sentence the name of a time zone: the French `et` in `à 10h et plus` and the German `ist` in
 * `um 10:00 ist Beginn` are read as Eastern Time and India Standard Time.
 *
 * @param result - The parse result.
 * @param after - The text after the result.
 * @returns `true` if what is at the end is not an offset.
 */
function hasFalseOffset({ start, text }: chrono.ParsedResult, after: string) {
	if (start.isCertain('timezoneOffset') && /\s\p{Ll}+$/u.test(text) && /^\s\p{L}/u.test(after)) {
		return true;
	}

	const offset = /(?<name>[a-z]*)\.? ?(?<sign>[-+]) ?\d{1,2}(?<minute>:?\d{2})?$/i.exec(text)?.groups;

	// The one after a name (`GMT-9`) is an offset, unlike the one after `AM` and `p.m.`
	if (!start.isCertain('timezoneOffset') || !offset || !/^[ap]?m?$/i.test(offset.name ?? '')) {
		return false;
	}

	if (!start.isCertain('hour')) {
		return true;
	}

	return offset.sign === '-' && (!start.isCertain('day') || (!offset.minute && !/\dT\d/.test(text)));
}
