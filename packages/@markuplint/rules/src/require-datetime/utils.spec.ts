import { test, expect } from 'vitest';

import { parseADatetime, getCandidateDatetimeString } from './utils.js';

test('parseADatetime', () => {
	expect(parseADatetime('2000/1/1', ['en'])).toStrictEqual({
		datetime: {
			year: 2000,
			month: 1,
			day: 1,
		},
	});
	expect(parseADatetime('3:00PM', ['en'])).toStrictEqual({
		datetime: {
			hour: 15,
			minute: 0,
		},
	});
	expect(parseADatetime('5 days ago', ['en'], new Date(2023, 1 - 1, 20))).toStrictEqual({
		datetime: {
			day: 15,
			month: 1,
			year: 2023,
		},
	});
	expect(parseADatetime('Sat Aug 17 2013 18:40:39 GMT+0900 (JST)', ['en'])).toStrictEqual({
		datetime: {
			day: 17,
			hour: 18,
			minute: 40,
			month: 8,
			second: 39,
			year: 2013,
		},
		zone: 540,
	});

	expect(parseADatetime('午後2時', ['en', 'ja'])).toStrictEqual({
		datetime: {
			hour: 14,
			minute: 0,
		},
	});

	// attributable to chrono
	expect(parseADatetime('2015', ['en'])).toStrictEqual(null);
	expect(parseADatetime('令和5年', ['ja'])).toStrictEqual(null);
});

test('getCandidateDatetimeString', () => {
	expect(getCandidateDatetimeString('2000/1/1')).toBe('2000-01-01');
	expect(getCandidateDatetimeString('1/2/2011')).toBe('2011-01-02');
	expect(getCandidateDatetimeString('2000/1/2 12:15')).toBe('2000-01-02T12:15');
	expect(getCandidateDatetimeString('3000/12/31 23:59:59.999')).toBe('3000-12-31T23:59:59.999');
	expect(getCandidateDatetimeString('Sat Aug 17 2013 18:40:39 GMT+0900 (JST)')).toBe('2013-08-17T18:40:39+0900');
	expect(getCandidateDatetimeString('2014-11-30T08:15:30-05:30')).toBe('2014-11-30T08:15:30-0530');
	expect(getCandidateDatetimeString('6:15PM, June 13, 2022')).toBe('2022-06-13T18:15');
	expect(getCandidateDatetimeString('昭和60年7月9日')).toBe('1985-07-09');
	expect(getCandidateDatetimeString('Le 5 juin 2001')).toBe('2001-06-05');
});

// A Friday in a common year. A relative time has the milliseconds of now.
const base = new Date(2023, 1 - 1, 20, 12, 34, 56, 27);

test.each([
	['in 1.5 days', /^2023-01-22T00:34:56\.027[+-]\d{4}$/],
	['tonight at 8', /^2023-01-20T20:00$/],
	['demain à 8', /^2023-01-21T08:00$/],
	['noon', /^12:00$/],
	['10, today', /^2023-01-20T10:00$/],
	['29 days ago', /^2022-12-22$/],
	['Feb 29', /^02-29$/],
	['2 days ago at 10:00', /^2023-01-18T10:00$/],
	['10 days ago at 10am', /^2023-01-10T10:00$/],
	['1 hour 30 minutes ago', /^2023-01-20T11:04:56\.027[+-]\d{4}$/],
	['10 дней назад в 10 часов', /^2023-01-10T10:00$/],
	['in 2 weeks | 9', /^2023-02-03$/],
])('getCandidateDatetimeString: relative to now: %s', (text, value) => {
	expect(getCandidateDatetimeString(text, undefined, base)).toMatch(value);
});

test.each([
	['10:00:00.27 PDT', '10:00:00.270'],
	['12:30:45.05 GMT', '12:30:45.050'],
	['2012-08-10T10:20:30.005Z', '2012-08-10T10:20:30.005+0000'],
	['2024-01-05 10:00:00.123-05', '2024-01-05T10:00:00.123-0500'],
	['2024-01-05 10:00:00-05:30', '2024-01-05T10:00:00-0530'],
	['2024/1/5 10：30：15.25', '2024-01-05T10:30:15.250'],
])('getCandidateDatetimeString: seconds: %s', (text, value) => {
	expect(getCandidateDatetimeString(text)).toBe(value);
});

test.each([
	['10. August 2012', ['en'], null],
	['10. August 2012', ['en', 'de'], '2012-08-10'],
	// The first one of those that read the same text
	['1/2/2011', ['fr', 'en'], '2011-02-01'],
	// A language that reads a part of the text does not stand in for the one that reads it all
	['Dec 5, 10:00', ['ja', 'en'], null],
	['Dec 5, 10:00', ['ja'], null],
	// The day of the week tells which one is right
	['1/5/2024 (Fri)', ['fr', 'en'], '2024-01-05'],
	['01/05/2024 (Wed)', ['fr', 'en'], '2024-05-01'],
	['2024-01-05 10:00:00-05', ['fr'], '2024-01-05T10:00:00-0500'],
	['2024-01-05 10:00-0530', ['fr'], '2024-01-05T10:00-0530'],
	// The number beside the date is not the hour in any language
	['1/5/2024, 3 min read', ['fr'], '2024-05-01'],
	['5 May 2024 at 5', ['en'], '2024-05-05T05:00'],
	['5 de janeiro de 2024, 10 horas', ['pt'], '2024-01-05T10:00'],
	// English reads the end of the range, and Japanese an offset
	['9:00 AM-5', ['ja'], null],
	['10:00-12', ['ja'], null],
	['5 janvier 2024, 5 min de lecture', ['fr'], '2024-01-05'],
	['5 janvier 2024 - 3 commentaires', ['fr'], '2024-01-05'],
	['No. 5, January 5, 2024', ['en'], '2024-01-05'],
	['3: January 5, 2024', ['en'], '2024-01-05'],
	['10am Jan 5, 2024', ['en'], '2024-01-05T10:00'],
	['10-12-2024 3pm', ['en'], '2024-10-12T15:00'],
	['5 Jan 2024 10.30', ['en'], '2024-01-05T10:30'],
	['5 janvier 2024 à 10', ['fr'], '2024-01-05T10:00'],
	['5. Januar 2024 um 10', ['de'], '2024-01-05T10:00'],
	['5 januari 2024 om 10', ['nl'], '2024-01-05T10:00'],
	['5 de janeiro de 2024 às 10', ['pt'], '2024-01-05T10:00'],
	// The number beside the date is not the year
	['10 de janeiro, 5 min de leitura', ['pt'], null],
	['10 de janeiro, 15 min de leitura', ['pt'], null],
	['10 de janeiro de 24', ['pt'], '2024-01-10'],
	['10 de janeiro de 2005, 5', ['pt'], null],
	['Jan 15, 24 at noon', ['en'], '2024-01-15T12:00'],
	['Jan 15, 24', ['en'], '2024-01-15'],
	['5 Jan 24 by John', ['en'], '2024-01-05'],
	['Room 10, Jan 5', ['en', 'pt'], '01-05'],
	['5 à 7', ['en', 'fr'], null],
	['2024/1/5', [], null],
] as const)('getCandidateDatetimeString: %s with the languages %j', (text, langs, value) => {
	expect(getCandidateDatetimeString(text, langs)).toBe(value);
});

test('getCandidateDatetimeString: the spaces of an indented template', () => {
	// The Portuguese parser of chrono takes more than 10 seconds to read as many spaces as they are
	const indent = `\n${' '.repeat(800)}`;
	expect(getCandidateDatetimeString(`${indent}2024/1/5${indent}10:30${indent}`)).toBe('2024-01-05T10:30');
	expect(getCandidateDatetimeString(`2024/1/5${indent}x`)).toBe('2024-01-05');
});

// The signs and the words that join a number to a date
const JOINTS = [
	'- − – — ~ 〜 ～ → , ， 、 ; & + / ・ 至 到 和 及 或 と や から または t/m',
	"and AND or to till 'til until through thru et ou au à und oder bis en of tot a e até и или по до",
	'and_the tot_en_met bis_einschließlich',
].flatMap(joints => joints.split(' ').map(joint => joint.replaceAll('_', ' ')));

test.each(JOINTS)('getCandidateDatetimeString: a number after a date and %j', joint => {
	expect(getCandidateDatetimeString(`Jan 5 ${joint} 7`)).toBeNull();
	expect(getCandidateDatetimeString(`1/5 ${joint} 7`, ['ja'])).toBeNull();
});

test.each([
	'1st and 2 January 2024',
	'2nd and 3 January 2024',
	'3rd and 4 January 2024',
	'5th and 7 January 2024',
	'5 AND 7 January 2024',
	'５ and 7 January 2024',
	'1er et 2 janvier 2024',
	'5 à 7 janvier 2024',
	'5. und 7. Januar 2024',
	'5 bis einschließlich 7. Januar 2024',
	'5 t/m 7 januari 2024',
	'van 5 tot en met 7 januari 2024',
	'January 5, 2024 and 1st',
	'January 5, 2024 and 2nd',
	'January 5, 2024 and 3rd',
	'January 5, 2024 and 7th',
	'5 janvier 2024 et 1er',
	'2024-01-05 10:00:00-12:00:00',
])('getCandidateDatetimeString: a list or a range: %s', text => {
	expect(getCandidateDatetimeString(text)).toBeNull();
});

// A number with a unit is of the date
const WITH_UNIT = [
	'10年 10月 7日 10時 10时 10點 10点 30分 30秒 7号 7號 10:30 10：30 10h 10h30 10am 10_PM 10_p.m.',
	"10_时 10_heures 10_heure 10_horas 10_hora 10_Uhr 10_uur 10_час 10_часа 10_часов 10_o'clock",
	'〇時 一時 二時 三時 四時 五時 六時 七時 八時 九時 十時',
].flatMap(numbers => numbers.split(' ').map(number => number.replaceAll('_', ' ')));

test.each(WITH_UNIT)('getCandidateDatetimeString: a date and %j', number => {
	expect(getCandidateDatetimeString(`2024/1/5 | ${number}`, ['en'])).toBeNull();
	expect(getCandidateDatetimeString(`2024/1/5 | ${number}`, ['ja'])).toBeNull();
});

test.each([
	['2024/1/5 | 第12号', '2024-01-05'],
	['Jan 5, 2024 | 10 hours', '2024-01-05'],
	['Jan 5, 2024 | 10 amazing things', '2024-01-05'],
	['Jan 5, 2024 | 2025', '2024-01-05'],
	['2024-01-05 1,234 views', '2024-01-05'],
	['2024-01-05 99,999 views', '2024-01-05'],
	['2024-01-05 99.5 MB', '2024-01-05'],
	['Jan 5 | 12024', '01-05'],
	['2024年1月5日間', '2024-01-05'],
	// `au` and `to` are the starts of the word only
	['Jan 5 auto 7', '01-05'],
	['2024-01-05 10:30 Zoom', '2024-01-05T10:30'],
	['2024-01-05、Friday', '2024-01-05'],
	['Jan 5, 2024 BCN', '2024-01-05'],
	['Jan 5, 2024, Vancouver, BC', '2024-01-05'],
	['5 janvier 2024 avant le match', '2024-01-05'],
	['5 januari 2024 voor onze klanten', '2024-01-05'],
	['5. Januar 2024 vor unserer Haustür', '2024-01-05'],
	['以前 2024年1月5日', '2024-01-05'],
	['西元794年10月22日', '0794-10-22'],
	['公元 794年10月22日', '0794-10-22'],
])('getCandidateDatetimeString: what is beside the date is not of it: %s', (text, value) => {
	expect(getCandidateDatetimeString(text)).toBe(value);
});

test.each([
	'15 March 1200 BC',
	'15 March 1200, B.C.',
	'15 March 1200 B C',
	'15 March 1200 before Christ',
	'15 March 1200 before the common era',
	'5 mai 1200 av. J.-C.',
	'5 mai 1200 avant Jésus-Christ',
	'5 mai 1200 avant notre ère',
	"5 mai 1200 avant l'ère commune",
	'5 mai 1200 avant l’ère commune',
	'15. März 1200 v. Chr.',
	'15. März 1200 vor unserer Zeit',
	'15 maart 1200 v.Chr.',
	'15 maart 1200 v.u.Z.',
	'15 maart 1200 voor Christus',
	'15 maart 1200 voor onze jaartelling',
	'15 de março de 1200 a.C.',
	'15 de março de 1200 antes de Cristo',
	'2000/3/15 до н. э.',
	'15 марта 1200 до нашей эры',
	'15 марта 1200 до р. х.',
	'15 марта 1200 до рождества Христова',
	'紀元前 2000年3月15日',
	'公元前2000年3月15日',
	'西元前2000年3月15日',
	'佛曆2567年1月5日',
	'佛历2567年1月5日',
	'仏暦2567年1月5日',
	'999年1月5日',
])('getCandidateDatetimeString: the year of another era: %s', text => {
	expect(getCandidateDatetimeString(text)).toBeNull();
});

test.each([
	'Jan 5, 2024 half past ten',
	'Jan 5, 2024 quarter past ten',
	'Jan 5, 2024 quarter to ten',
	'Jan 5, 2024 quarter of ten',
	"Jan 5, 2024 ten o'clock",
	'5 janvier 2024 une heure',
	'5 janvier 2024 dix heures',
	'5 janvier 2024 à 10 heures et demie',
	'5 janvier 2024 à 10 heures et quart',
	'5 janvier 2024 à 10 heures moins le quart',
	'5. Januar 2024 zehn Uhr',
	'5. Januar 2024 halb elf',
	'5. Januar 2024 Viertel nach zehn',
	'5. Januar 2024 Viertel vor zehn',
	'5 januari 2024 tien uur',
	'5 januari 2024 om half elf',
	'5 januari 2024 half 11',
	'5 januari 2024 kwart over tien',
	'5 januari 2024 kwart voor tien',
	'5 января 2024 в час',
	'5 января 2024 два часа',
	'5 января 2024 десять часов',
	'5 января 2024 в половине одиннадцатого',
	'5 de janeiro de 2024 uma hora',
	'5 de janeiro de 2024 dez horas',
	'5 de janeiro de 2024 às 10 e meia',
	'10点一刻',
	'夜8時',
	'夜の8時',
	'夜晚8点',
	'昨夜八時',
	'晩8時',
	'夕5時',
	'夕方5時',
	'傍晚6点',
	'昼の1時',
	"3 uur 's middags",
	"3 uur 's namiddags",
	'8 uur ’s avonds',
	'5 января 2024 в 1 час дня',
	'5 января 2024 в 3 часа дня',
	'5 января 2024 в 5 часов дня',
	'5. Januar 2024 um 10:00 ist Beginn',
	'Jan 5, 2024 10:00 pst daily',
])('getCandidateDatetimeString: the words of a time: %s', text => {
	expect(getCandidateDatetimeString(text)).toBeNull();
});

test.each([
	['Jan 5, 2024 10:00 pst', '2024-01-05T10:00-0800'],
	['Jan 5, 2024 10:00 PST daily', '2024-01-05T10:00-0800'],
	['深夜1時', '01:00'],
	['お昼の12時', '12:00'],
	['今夜 2024年1月5日 20時', null],
	['昼食 1月5日', '01-05'],
	['Jan 5 | ano', '01-05'],
	// A word that has the one of an hour in it
	['5 januari 2024 | natuur', '2024-01-05'],
	['5 января 2024 | тотчас', '2024-01-05'],
	['5 января 2024 | часть', '2024-01-05'],
	['5. Januar 2024 | Halbjahr', '2024-01-05'],
	['Jan 5 | New Year', '01-05'],
	['2024年1月5日 午後8時 夜8時', null],
	['The first half of Jan 5, 2024', '2024-01-05'],
	['A quarter of Jan 5, 2024', null],
])('getCandidateDatetimeString: a word that may be of a time or a year: %s', (text, value) => {
	expect(getCandidateDatetimeString(text)).toBe(value);
});

// The words for a year that is told by another one
const RELATIVE_YEARS = [
	'昨年 去年 来年 翌年 明年 今年 本年 同年 前年',
	'last_year next_year this_year that_year same_year previous_year following_year',
	"l'an_dernier l’année_dernière l'année_passée l'an_passé l'an_prochain l'année_prochaine l'année_suivante",
	"l'année_précédente cette_année même_année",
	'letzten_Jahres vorigen_Jahres nächsten_Jahres folgenden_Jahres dieses_Jahres desselben_Jahres selben_Jahres',
	'vorig_jaar afgelopen_jaar volgend_jaar komend_jaar dit_jaar hetzelfde_jaar',
	'прошлого_года следующего_года будущего_года этого_года того_же_года',
	'ano_passado ano_que_vem ano_seguinte deste_ano este_ano próximo_ano mesmo_ano',
].flatMap(years => years.split(' ').map(year => year.replaceAll('_', ' ')));

test.each(RELATIVE_YEARS)('getCandidateDatetimeString: a date and %j', year => {
	expect(getCandidateDatetimeString(`5/1 | ${year}`, ['pt'])).toBeNull();
	expect(getCandidateDatetimeString(`5/1/2024 | ${year}`, ['pt'])).toBe('2024-01-05');
});

test('getCandidateDatetimeString: the year is unknown', () => {
	expect(getCandidateDatetimeString('Jan 5 ’24')).toBeNull();
	// The day of the week is that of 5 January and of 1 May in other years
	expect(getCandidateDatetimeString('1/5 (Sat)', ['en', 'fr'], base)).toBe('01-05');
	expect(getCandidateDatetimeString('1/5 (Mon)', ['en', 'fr'], base)).toBe('01-05');
});

test('getCandidateDatetimeString: a year has four digits at least', () => {
	expect(getCandidateDatetimeString('10 August 234 AD')).toBe('0234-08-10');
	expect(getCandidateDatetimeString('5 May 44 AD')).toBe('0044-05-05');
	expect(getCandidateDatetimeString('10 August 12024')).toBeNull();
});
