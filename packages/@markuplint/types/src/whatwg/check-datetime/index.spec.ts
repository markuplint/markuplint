// @ts-nocheck

import { describe, expect, test } from 'vitest';

import { checkDateString } from './date-string.js';
import { getMaxWeekNum } from './datetime-tokens.js';
import { checkDurationISO8601LikeString, checkDurationComponentListString } from './duration-string.js';
import { checkGlobalDateAndTimeString } from './global-date-and-time-string.js';
import { checkLocalDateAndTimeString, checkNormalizedLocalDateAndTimeString } from './local-date-and-time-string.js';
import { checkMonthString } from './month-string.js';
import { checkTimeString } from './time-string.js';
import { checkTimeZoneOffsetString } from './time-zone-offset-string.js';
import { checkWeekString } from './week-string.js';
import { checkYearString } from './year-string.js';
import { checkYearlessDateString } from './yearless-date-string.js';

import { checkDateTime } from './index.js';

const isMonth = checkMonthString();
const isDate = checkDateString();
const isYearlessDate = checkYearlessDateString();
const isTimeString = checkTimeString();
const isLocalDateAndTime = checkLocalDateAndTimeString();
const isNormalizedLocalDateAndTime = checkNormalizedLocalDateAndTimeString();
const isTimeZoneOffset = checkTimeZoneOffsetString();
const isGlobalDateAndTime = checkGlobalDateAndTimeString();
const isWeek = checkWeekString();
const isYear = checkYearString();
const isDurationISO8601Like = checkDurationISO8601LikeString();
const isDurationComponentList = checkDurationComponentListString();
const isDateTime = checkDateTime();

test('max-week', () => {
	expect(getMaxWeekNum(1976)).toBe(53);
	expect(getMaxWeekNum(1977)).toBe(52);
	expect(getMaxWeekNum(1978)).toBe(52);
	expect(getMaxWeekNum(1979)).toBe(52);
	expect(getMaxWeekNum(1981)).toBe(53);
});

test('max-week of years outside the range of two-digit and Date years', () => {
	// January 1st of the year 99 is a Thursday (not of 1999, a Friday)
	expect(getMaxWeekNum(99)).toBe(53);
	expect(isWeek('0099-W53').matched).toBe(true);
	// January 1st of the year 81 is a Wednesday in a common year (not of 1981, a Thursday)
	expect(getMaxWeekNum(81)).toBe(52);
	expect(isWeek('0081-W53')).toMatchObject({ reason: { type: 'out-of-range', gte: 1, lte: 52 }, partName: 'week' });
	// The Gregorian calendar repeats every 400 years: 300099 is 99, 300000 is 2000 (a Saturday)
	expect(getMaxWeekNum(300_099)).toBe(53);
	expect(getMaxWeekNum(300_000)).toBe(52);
	expect(isWeek('300099-W53').matched).toBe(true);
});

test('max-week of a year starting on a Wednesday depends on the leap year', () => {
	// 2025 is a common year, 2020 a leap year
	expect(getMaxWeekNum(2025)).toBe(52);
	expect(getMaxWeekNum(2020)).toBe(53);
	// 2200 is not a leap year (divisible by 100, not by 400)
	expect(getMaxWeekNum(2200)).toBe(52);
});

test('a year with more digits than a number holds exactly', () => {
	// 9007199254740995 mod 400 is 195 (January 1st is a Thursday); as a number it rounds to …996
	expect(isWeek('9007199254740995-W53').matched).toBe(true);
	// 9007199254740993 is not a leap year; as a number it rounds to …992, which is a leap year
	expect(isDate('9007199254740993-02-29')).toMatchObject({
		reason: { type: 'out-of-range', gte: 1, lte: 28 },
		partName: 'date',
	});
	expect(isDate('9007199254740992-02-29').matched).toBe(true);
});

test('date-string takes the leap year from the year', () => {
	expect(isDate('0400-02-29').matched).toBe(true);
	expect(isDate('0100-02-29')).toMatchObject({ reason: { type: 'out-of-range', gte: 1, lte: 28 }, partName: 'date' });
	// A yearless date after a common year still allows February 29th
	expect(isDate('2001-02-29').matched).toBe(false);
	expect(isYearlessDate('02-29').matched).toBe(true);
});

test('week-string names the week as the part', () => {
	expect(isWeek('2000-W53')).toMatchObject({ reason: { type: 'out-of-range', gte: 1, lte: 52 }, partName: 'week' });
	expect(isWeek('2000-')).toMatchObject({ reason: 'missing-token', partName: 'week' });
	expect(isWeek('2000-X01')).toMatchObject({ reason: 'unexpected-token', partName: 'week' });
});

test('week-string reports an invalid year, not the week', () => {
	expect(isWeek('0000-W99')).toMatchObject({ reason: { type: 'out-of-range', gt: 0 }, partName: 'year' });
	expect(isWeek('abcd-W99')).toMatchObject({ reason: 'unexpected-token', partName: 'year' });
	// The week is still held to the most any week-year has, which ranks this syntax among the others
	expect(isWeek('abcd-W53').passCount).toBeGreaterThan(isWeek('abcd-W54').passCount);
});

test('month-string', () => {
	expect(isMonth('').reason).toBe('empty-token');
	expect(isMonth(' ').reason).toBe('unexpected-token');
	expect(isMonth('a').reason).toBe('unexpected-token');
	expect(isMonth('0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 4 });
	expect(isMonth('0000').reason).toStrictEqual({ type: 'out-of-range', gt: 0 });
	expect(isMonth('0001').reason).toBe('missing-token');
	expect(isMonth('0001:').reason).toBe('unexpected-token');
	expect(isMonth('0001-').reason).toBe('missing-token');
	expect(isMonth('0001-a').reason).toBe('unexpected-token');
	expect(isMonth('0001-0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isMonth('0001-001').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isMonth('0001-00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 12 });
	expect(isMonth('0001-13').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 12 });
	expect(isMonth('0001-01').matched).toBe(true);
	expect(isMonth('0001-12').matched).toBe(true);
	expect(isMonth('10001-01').matched).toBe(true);
	expect(isMonth('0001-01-').reason).toBe('extra-token');
});

test('date-string', () => {
	expect(isDate('').reason).toBe('empty-token');
	expect(isDate(' ').reason).toBe('unexpected-token');
	expect(isDate('a').reason).toBe('unexpected-token');
	expect(isDate('0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 4 });
	expect(isDate('0000').reason).toStrictEqual({ type: 'out-of-range', gt: 0 });
	expect(isDate('2000').reason).toBe('missing-token');
	expect(isDate('2000:').reason).toBe('unexpected-token');
	expect(isDate('2000-').reason).toBe('missing-token');
	expect(isDate('2000-a').reason).toBe('unexpected-token');
	expect(isDate('2000-0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isDate('2000-00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 12 });
	expect(isDate('2000-01').reason).toBe('missing-token');
	expect(isDate('2000-01:').reason).toBe('unexpected-token');
	expect(isDate('2000-01-').reason).toBe('missing-token');
	expect(isDate('2000-01-a').reason).toBe('unexpected-token');
	expect(isDate('2000-01-0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isDate('2000-01-001').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isDate('2000-01-00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 31 });
	expect(isDate('2000-01-01').matched).toBe(true);
	expect(isDate('2000-01-31').matched).toBe(true);
	expect(isDate('2000-01-32').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 31 });
	expect(isDate('2000-02-28').matched).toBe(true);
	expect(isDate('2000-02-29').matched).toBe(true);
	expect(isDate('2000-02-30').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 29 });
	expect(isDate('2001-02-28').matched).toBe(true);
	expect(isDate('2001-02-29').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 28 });
});

test('yearless-date-string', () => {
	expect(isYearlessDate('').reason).toBe('empty-token');
	expect(isYearlessDate(' ').reason).toBe('unexpected-token');
	expect(isYearlessDate('a').reason).toBe('unexpected-token');
	expect(isYearlessDate('0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isYearlessDate('00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 12 });
	expect(isYearlessDate('01').reason).toBe('missing-token');
	expect(isYearlessDate('01:').reason).toBe('unexpected-token');
	expect(isYearlessDate('01-').reason).toBe('missing-token');
	expect(isYearlessDate('01-a').reason).toBe('unexpected-token');
	expect(isYearlessDate('01-0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isYearlessDate('01-00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 31 });
	expect(isYearlessDate('01-01').matched).toBe(true);
	expect(isYearlessDate('01-31').matched).toBe(true);
	expect(isYearlessDate('01-32').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 31 });
	expect(isYearlessDate('02-28').matched).toBe(true);
	expect(isYearlessDate('02-29').matched).toBe(true);
	expect(isYearlessDate('02-30').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 29 });
});

test('time-string', () => {
	expect(isTimeString('').reason).toBe('empty-token');
	expect(isTimeString(' ').reason).toBe('unexpected-token');
	expect(isTimeString('a').reason).toBe('unexpected-token');
	expect(isTimeString('0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('000').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('24').reason).toStrictEqual({ type: 'out-of-range', gte: 0, lte: 23 });
	expect(isTimeString('00').reason).toBe('missing-token');
	expect(isTimeString('00-').reason).toBe('unexpected-token');
	expect(isTimeString('00:').reason).toBe('missing-token');
	expect(isTimeString('00:a').reason).toBe('unexpected-token');
	expect(isTimeString('00:0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('00:000').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('00:00').matched).toBe(true);
	expect(isTimeString('00:59').matched).toBe(true);
	expect(isTimeString('00:60').reason).toStrictEqual({ type: 'out-of-range', gte: 0, lte: 59 });
	expect(isTimeString('00:00-').reason).toBe('unexpected-token');
	expect(isTimeString('00:00:').reason).toBe('missing-token');
	expect(isTimeString('00:00:a').reason).toBe('unexpected-token');
	expect(isTimeString('00:00:0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('00:00:000').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isTimeString('00:00:00').matched).toBe(true);
	expect(isTimeString('00:00:59').matched).toBe(true);
	expect(isTimeString('00:00:60').reason).toStrictEqual({ type: 'out-of-range', gte: 0, lte: 59 });
	expect(isTimeString('00:00:00:').reason).toBe('unexpected-token');
	expect(isTimeString('00:00:00.').reason).toBe('missing-token');
	expect(isTimeString('00:00:00.a').reason).toBe('unexpected-token');
	expect(isTimeString('00:00:00.0').matched).toBe(true);
	expect(isTimeString('00:00:00.9').matched).toBe(true);
	expect(isTimeString('00:00:00.00').matched).toBe(true);
	expect(isTimeString('00:00:00.99').matched).toBe(true);
	expect(isTimeString('00:00:00.000').matched).toBe(true);
	expect(isTimeString('00:00:00.999').matched).toBe(true);
	expect(isTimeString('00:00:00.0000').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 1, lte: 3 });
	expect(isTimeString('00:00:00.1000').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 1, lte: 3 });
});

test('local-date-and-time-string', () => {
	expect(isLocalDateAndTime('').reason).toBe('empty-token');
	expect(isLocalDateAndTime(' ').reason).toBe('unexpected-token');
	expect(isLocalDateAndTime('2020-12-31').reason).toBe('missing-token');
	expect(isLocalDateAndTime('2020-12-31:').reason).toBe('unexpected-token');
	expect(isLocalDateAndTime('2020-12-31T').reason).toBe('missing-token');
	expect(isLocalDateAndTime('2020-12-31 ').reason).toBe('missing-token');
	expect(isLocalDateAndTime('2020-12-31  ').reason).toBe('unexpected-token');
	expect(isLocalDateAndTime('2020-12-31T00:00:00.000').matched).toBe(true);
});

test('normalized-local-date-and-time-string', () => {
	expect(isNormalizedLocalDateAndTime('').reason).toBe('empty-token');
	expect(isNormalizedLocalDateAndTime(' ').reason).toBe('unexpected-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31').reason).toBe('missing-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31:').reason).toBe('unexpected-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T').reason).toBe('missing-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31 ').reason).toBe('unexpected-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00').matched).toBe(true);
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:00').reason).toBe('extra-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:01').matched).toBe(true);
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:00.0').reason).toBe('extra-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:00.00').reason).toBe('extra-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:00.000').reason).toBe('extra-token');
	expect(isNormalizedLocalDateAndTime('2020-12-31T00:00:00.001').matched).toBe(true);
});

test('time-zone-offset', () => {
	expect(isTimeZoneOffset('').reason).toBe('empty-token');
	expect(isTimeZoneOffset(' ').reason).toBe('unexpected-token');
	expect(isTimeZoneOffset('a').reason).toBe('unexpected-token');
	expect(isTimeZoneOffset('z').reason).toBe('unexpected-token');
	expect(isTimeZoneOffset('Z').matched).toBe(true);
	expect(isTimeZoneOffset('Z:').reason).toBe('extra-token');
	expect(isTimeZoneOffset('ZZ').reason).toBe('extra-token');
	expect(isTimeZoneOffset('+').reason).toBe('missing-token');
	expect(isTimeZoneOffset('-').reason).toBe('missing-token');
	expect(isTimeZoneOffset('+-').reason).toBe('unexpected-token');
	expect(isTimeZoneOffset('+00').reason).toBe('missing-token');
	expect(isTimeZoneOffset('+00:').reason).toBe('missing-token');
	expect(isTimeZoneOffset('+00:00').matched).toBe(true);
	expect(isTimeZoneOffset('+24:00').matched).toBe(false);
	expect(isTimeZoneOffset('+00:60').matched).toBe(false);
	expect(isTimeZoneOffset('+000:00').matched).toBe(false);
	expect(isTimeZoneOffset('+00:000').matched).toBe(false);
	expect(isTimeZoneOffset('+00:00:').reason).toBe('extra-token');
	expect(isTimeZoneOffset('+0000').matched).toBe(true);
	expect(isTimeZoneOffset('+2400').matched).toBe(false);
	expect(isTimeZoneOffset('+0060').matched).toBe(false);
	expect(isTimeZoneOffset('+00000').matched).toBe(false);
	expect(isTimeZoneOffset('+0000:').reason).toBe('extra-token');
});

test.each(['-00:00', '-0000'])('time-zone-offset-string: an offset of zero is not negative: %s', value => {
	expect(isTimeZoneOffset(value).reason).toBe('unexpected-token');
	expect(isGlobalDateAndTime(`2000-01-01T00:00${value}`).reason).toBe('unexpected-token');
	expect(isTimeZoneOffset(value.replace(/.$/, '1')).matched).toBe(true);
});

test('global-date-and-time-string', () => {
	expect(isGlobalDateAndTime('2000-01-01').reason).toBe('missing-token');
	expect(isGlobalDateAndTime('2000-01-01T00:00').reason).toBe('missing-token');
	expect(isGlobalDateAndTime('2000-01-01T00:00').reason).toBe('missing-token');
	expect(isGlobalDateAndTime('2000-01-01T00:00+').reason).toBe('missing-token');
	expect(isGlobalDateAndTime('2000-01-01T00:00Z').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00+00').reason).toBe('missing-token');
	expect(isGlobalDateAndTime('2000-01-01T00:00+0000').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00+00:00').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00-2359').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00-23:59').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00:00+0000').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00:00.000+0000').matched).toBe(true);
	expect(isGlobalDateAndTime('2000-01-01T00:00:00.000+0000a').reason).toBe('extra-token');
	// Locks down the second-segment pattern that previously accepted comma as
	// a fraction separator. The spec only allows U+002E FULL STOP (`.`).
	expect(isGlobalDateAndTime('2000-01-01T00:00:00,000+0000').matched).toBe(false);
});

test('week-string', () => {
	expect(isWeek('').reason).toBe('empty-token');
	expect(isWeek(' ').reason).toBe('unexpected-token');
	expect(isWeek('a').reason).toBe('unexpected-token');
	expect(isWeek('2000').reason).toBe('missing-token');
	expect(isWeek('2000-').reason).toBe('missing-token');
	expect(isWeek('2000-a').reason).toBe('unexpected-token');
	expect(isWeek('2000-W').reason).toBe('missing-token');
	expect(isWeek('2000-Wa').reason).toBe('unexpected-token');
	expect(isWeek('2000-W0').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 2, lte: 2 });
	expect(isWeek('2000-W00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 52 });
	expect(isWeek('2000-W53').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 52 });
	expect(isWeek('2000-W01').matched).toBe(true);
	expect(isWeek('2000-W52').matched).toBe(true);
	expect(isWeek('2004-W00').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 53 });
	expect(isWeek('2004-W54').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 53 });
	expect(isWeek('2004-W01').matched).toBe(true);
	expect(isWeek('2004-W53').matched).toBe(true);
	expect(isWeek('2000-W01a').reason).toBe('extra-token');
});

test('year-string', () => {
	expect(isYear('').reason).toBe('empty-token');
	expect(isYear(' ').reason).toBe('unexpected-token');
	expect(isYear('a').reason).toBe('unexpected-token');
	expect(isYear('200').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 4 });
	expect(isYear('2000').matched).toBe(true);
	expect(isYear('20000').matched).toBe(true);
});

test('duration-string (IS08601 like)', () => {
	expect(isDurationISO8601Like('').reason).toBe('empty-token');
	expect(isDurationISO8601Like(' ').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('a').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0D').matched).toBe(true);
	expect(isDurationISO8601Like('P0H').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P0Dt').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P0DT').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H0M').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0M0').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H0M0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0M0.').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H0M0M').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P0DT0H0M0.0').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H0M0.0M').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P0DT0H0M0.000').reason).toBe('missing-token');
	expect(isDurationISO8601Like('P0DT0H0M0.0000').reason).toStrictEqual({
		gte: 1,
		lte: 3,
		type: 'out-of-range-length-digit',
	});
	expect(isDurationISO8601Like('P0DT0H0M0.000S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0M0.000S0').reason).toBe('extra-token');
	expect(isDurationISO8601Like('P0DT0H0M0.000S0H').reason).toBe('extra-token');
	expect(isDurationISO8601Like('P0DT0M').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0.0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0M0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0H0.0S').matched).toBe(true);
	expect(isDurationISO8601Like('P0DT0M0H').reason).toBe('unexpected-token');
	expect(isDurationISO8601Like('P0DT0S0M').reason).toBe('extra-token');
	expect(isDurationISO8601Like('P0DT0.0S0M').reason).toBe('extra-token');
	expect(isDurationISO8601Like('PT4H18M3S').matched).toBe(true);
});

test('duration-string (duration component list)', () => {
	expect(isDurationComponentList('').reason).toBe('empty-token');
	expect(isDurationComponentList(' ').reason).toBe('missing-token');
	expect(isDurationComponentList(' a').reason).toBe('unexpected-token');
	expect(isDurationComponentList(' 0').reason).toBe('missing-token');
	expect(isDurationComponentList(' 0a').reason).toBe('unexpected-token');
	expect(isDurationComponentList(' 0w').matched).toBe(true);
	expect(isDurationComponentList(' 0ww').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0w').matched).toBe(true);
	expect(isDurationComponentList('0w ').matched).toBe(true);
	expect(isDurationComponentList('0w 0').reason).toBe('missing-token');
	expect(isDurationComponentList('0w 0w').reason).toBe('duplicated');
	expect(isDurationComponentList('0w 0d').matched).toBe(true);
	expect(isDurationComponentList('0w  0d').matched).toBe(true);
	expect(isDurationComponentList(' 0w  0d').matched).toBe(true);
	expect(isDurationComponentList(' 0w  0d ').matched).toBe(true);
	expect(isDurationComponentList('0w  0d  ').matched).toBe(true);
	expect(isDurationComponentList('\n0w\n0d\n').matched).toBe(true);
	expect(isDurationComponentList('0w 0.').reason).toBe('missing-token');
	expect(isDurationComponentList('0w 0.0').reason).toBe('missing-token');
	expect(isDurationComponentList('0w 0.0s').matched).toBe(true);
	expect(isDurationComponentList('0w 0.0d').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0s 0.').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0s 0.0').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0s 0.0s').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0w 0.00s').matched).toBe(true);
	expect(isDurationComponentList('0w 0.000s').matched).toBe(true);
	expect(isDurationComponentList('0w 0.0000s').reason).toStrictEqual({
		gte: 1,
		lte: 3,
		type: 'out-of-range-length-digit',
	});
	expect(isDurationComponentList('0s 0.000s').reason).toBe('unexpected-token');
	expect(isDurationComponentList('0.000s 0s').reason).toBe('duplicated');
	expect(isDurationComponentList('0w0d0h0m0.000s').matched).toBe(true);
	expect(isDurationComponentList('0w 0d 0h 0m 0.000s').matched).toBe(true);
	expect(isDurationComponentList('0w 0d0h 0m0.000s').matched).toBe(true);
	expect(isDurationComponentList(' 2w 3d6m 3.4s 93xxxxxxx').reason).toBe('unexpected-token');
});

test('date-time', () => {
	expect(isDateTime('200-1-1').reason).toStrictEqual({ type: 'out-of-range-length-digit', gte: 4 });
	expect(isDateTime('2001-02-29').reason).toStrictEqual({ type: 'out-of-range', gte: 1, lte: 28 });
	expect(isDateTime('2001-02-28T').reason).toBe('missing-token');
	expect(isDateTime('2001-02-28T00').reason).toBe('missing-token');
	expect(isDateTime('2001-02-28T00:0').reason).toStrictEqual({ gte: 2, lte: 2, type: 'out-of-range-length-digit' });
	expect(isDateTime('2000-01-01T00:00:00.000+0000a').reason).toBe('extra-token');
	expect(isDateTime('P0DT0M0H').reason).toBe('unexpected-token');
});

describe('the value is one of the formats as a whole', () => {
	test.each([
		['10:00:00.123x', { reason: 'extra-token', raw: 'x', offset: 12 }],
		['10:00:00.123 junk', { reason: 'extra-token', raw: ' junk', offset: 12 }],
		['10:00:00.123Z', { reason: 'extra-token', raw: 'Z', offset: 12 }],
		['10:00:00.12:3', { reason: 'extra-token', raw: ':3', offset: 11 }],
		['1wxy2d 3h 4m 5.5s', { matched: false }],
		['xx1w 2d 3h 4m 5.5s', { matched: false }],
		// Unicode white space that is not ASCII white space
		['1w\u00A02d', { matched: false }],
		['1w\u30002d', { matched: false }],
	])('%j', (value, expected) => {
		expect(isDateTime(value)).toMatchObject({ matched: false, ...expected });
	});

	test.each([
		['2024-01-05 10:00:00.1.23+09:00', '.23', 21],
		['2024-01-05T10:00:00.123.Z', '.', 23],
	])('the seconds are followed by the time zone: %s', (value, raw, offset) => {
		expect(isGlobalDateAndTime(value)).toMatchObject({ matched: false, reason: 'extra-token', raw, offset });
	});

	// > Optionally, a U+002E FULL STOP character (.) followed by one, two, or three ASCII digits, representing a fraction of a second
	// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#durations
	test.each([
		['PT1.5H', 'H', 5],
		['PT4H1.8M3S', 'M', 7],
	])('only the seconds of a duration have a fraction: %s', (value, raw, offset) => {
		expect(isDurationISO8601Like(value)).toMatchObject({
			matched: false,
			reason: 'unexpected-token',
			expects: [{ type: 'const', value: 'S' }],
			raw,
			offset,
		});
	});

	test('a component of a duration is followed by the next one', () => {
		expect(isDurationComponentList('1w2d')).toMatchObject({ matched: true });
		expect(isDurationComponentList('1wxy2d 3h 4m 5.5s')).toMatchObject({
			matched: false,
			reason: 'unexpected-token',
			offset: 2,
		});
	});

	test('a time is followed by nothing', () => {
		expect(isTimeString('10:00:00.123').matched).toBe(true);
		expect(isTimeString('10:00:00.123x')).toMatchObject({ reason: 'extra-token', raw: 'x', offset: 12 });
	});
});

describe('valid values', () => {
	// > Optionally, two U+002D HYPHEN-MINUS characters (-)
	// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#yearless-dates
	test.each(['--01-05', '--02-29'])('a yearless date with the two hyphens: %s', value => {
		expect(isYearlessDate(value).matched).toBe(true);
		expect(isDateTime(value).matched).toBe(true);
	});

	test.each(['-01-05', '---01-05', '--1-5', '--01-32', '--13-01', '--01-05x', '--'])(
		'not a yearless date: %s',
		value => {
			expect(isDateTime(value).matched).toBe(false);
		},
	);

	// > A literal U+0050 LATIN CAPITAL LETTER P character followed by one or more of the following subcomponents
	// @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#durations
	test.each(['P1D', 'P10D'])('a duration of days alone: %s', value => {
		expect(isDurationISO8601Like(value).matched).toBe(true);
		expect(isDateTime(value).matched).toBe(true);
	});

	test.each(['P', 'PD', 'P1', 'P1DT', 'P1Dx', 'P1D2H', 'P1H', 'PT', 'p1D', 'P1d'])('not a duration: %s', value => {
		expect(isDateTime(value).matched).toBe(false);
	});

	// > One of the following characters, representing the duration time component scale
	test.each(['1W 2D 3H 4M 5.5S', '4H 18M 3S', '4h 18M', '3S'])('a unit in upper case: %s', value => {
		expect(isDurationComponentList(value).matched).toBe(true);
		expect(isDateTime(value).matched).toBe(true);
	});

	test.each(['1.5H', '1.5D', '1H 2h', '1S 2.5s'])('not a list of duration time components: %s', value => {
		expect(isDateTime(value).matched).toBe(false);
	});
});
