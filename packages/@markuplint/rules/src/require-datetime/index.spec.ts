import type { Pretender, PretenderContent } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[require-datetime-001] Valid', async () => {
	expect((await mlRuleTest(rule, '<time>2000-01-01</time>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<time datetime="2000-01-01">2000/01/01</time>')).violations).toStrictEqual([]);
});

test('[require-datetime-002] Mutable', async () => {
	expect(
		(
			await mlRuleTest(rule, '<time>{foo}</time>', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[require-datetime-003] a time in the content of a template is checked', async () => {
	expect((await mlRuleTest(rule, '<template><time>Content</time></template>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			raw: '<time>',
			message: 'Need the "datetime" attribute',
		},
	]);
});

test('[require-datetime-004] Need', async () => {
	expect((await mlRuleTest(rule, '<time>Content</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need the "datetime" attribute',
		},
	]);
});

test('[require-datetime-005] Candidates', async () => {
	expect((await mlRuleTest(rule, '<time>2000/01/01</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need datetime="2000-01-01"',
		},
	]);

	expect((await mlRuleTest(rule, '<time>令和5年1月3日</time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<time>',
			message: 'Need datetime="2023-01-03"',
		},
	]);
});

test('[require-datetime-006] The `as` attribute', async () => {
	expect((await mlRuleTest(rule, '<x-time as="time">2000/01/01</x-time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-time as="time">',
			message: 'Need datetime="2000-01-01"',
		},
	]);

	expect((await mlRuleTest(rule, '<x-time as="time">令和5年1月3日</x-time>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			raw: '<x-time as="time">',
			message: 'Need datetime="2023-01-03"',
		},
	]);
});

/**
 * A component that no pretender resolved renders something that is not known: it may render
 * the text that is a valid date and time.
 */
describe('A component that no pretender resolved', () => {
	const jsx = {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	};

	test('[require-datetime-007] the component in time may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time><FormattedDate /></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-008] a component in a descendant of time may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time><b><FormattedDate /></b></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-009] a component that a pretender resolved is the element that it renders', async () => {
		const { violations } = await mlRuleTest(rule, '<time><FormattedDate /></time>', {
			...jsx,
			pretenders: [{ selector: 'FormattedDate', as: 'span' }],
		});
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				raw: '<time>',
				message: 'Need the "datetime" attribute',
			},
		]);
	});

	test('[require-datetime-010] text beside a component may be completed by it', async () => {
		expect((await mlRuleTest(rule, '<time>2026<FormattedDate /></time>', jsx)).violations).toStrictEqual([]);
	});

	test('[require-datetime-011] a component inside an element that a pretender resolved is not known either', async () => {
		const { violations } = await mlRuleTest(rule, '<time><span><FormattedDate /></span></time>', {
			...jsx,
			pretenders: [{ selector: 'span', as: 'span' }],
		});
		expect(violations).toStrictEqual([]);
	});
});

describe('an expression, a component or a loop block that may render the date and time', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[require-datetime-012] an expression in a branch of a conditional block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#if a}{date}{/if}</time>', svelte)).violations).toStrictEqual([]);
	});

	test('[require-datetime-013] a component in a branch of a conditional block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#if a}<FormattedDate />{/if}</time>', svelte)).violations).toStrictEqual(
			[],
		);
	});

	test('[require-datetime-014] an expression in a loop block may render the date and time', async () => {
		expect((await mlRuleTest(rule, '<time>{#each xs as x}{x}{/each}</time>', svelte)).violations).toStrictEqual([]);
	});
});

test('[require-datetime-015] the content is read with its character references decoded', async () => {
	expect((await mlRuleTest(rule, '<time>2024&#x2D;01&#x2D;01</time>')).violations).toStrictEqual([]);
});

/**
 * The value that the message suggests is one that `datetime` accepts and that represents the whole text, or there is
 * none. A time zone is left out where `datetime` has no place for it (`10:00 PDT`).
 *
 * > The datetime attribute may be present. If present, its value must be a representation of the element's contents in a machine-readable format.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-time-element
 */
describe('the suggested value', () => {
	const violation = (message: string) => [{ severity: 'error', line: 1, col: 1, raw: '<time>', message }];
	const violations = async (text: string, options?: Readonly<{ langs: ('en' | 'fr')[] }>) =>
		(await mlRuleTest(rule, `<time>${text}</time>`, options && { rule: { options } })).violations;

	test.each([
		['Jan 5', '01-05'],
		['July 4th', '07-04'],
		['5 janvier', '01-05'],
		['1月5日', '01-05'],
		['12/25', '12-25'],
		['Tuesday, 5 May', '05-05'],
		['8月10日(土)', '08-10'],
		// Of a leap year, whatever year it is now
		['Feb 29', '02-29'],
		['2月29日', '02-29'],
	])('[require-datetime-016] a date without a year has its month and its day: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		// A month or a day of the week alone
		'Monday',
		'水曜日',
		'last weekend',
		'5月',
		// `datetime` has no value for a time on a date without a year, or on a day of the week
		'Dec 5, 10:00',
		'12月5日 10:00',
		'Monday, 10:00',
		'Montag | 10:00',
		// The day of the week is not one of the month
		'Monday, May 2024',
		// A length of time, not the time that its first characters are
		'3時間',
		'1時間前',
	])('[require-datetime-017] no value is suggested when `datetime` has none for the text: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});

	test.each([
		['10:00 PDT', '10:00'],
		['10:00 GMT-9', '10:00'],
		['10:00:00 PDT', '10:00:00'],
		['2024-01-05 JST', '2024-01-05'],
		['5 May 2024 at 5pm JST', '2024-05-05T17:00+0900'],
		['2024-01-05T10:00:00-05', '2024-01-05T10:00:00-0500'],
		['2024-01-05 10:00:00-05', '2024-01-05T10:00:00-0500'],
		['2024-01-05 10:30-05', '2024-01-05T10:30-0500'],
		['2024/1/5 10:00-0500', '2024-01-05T10:00-0500'],
		['2024/1/5 10:00+5', '2024-01-05T10:00+0500'],
		['2024/1/5 10:30:00Z', '2024-01-05T10:30:00+0000'],
		['Updated 2024-01-05 10:30Z', '2024-01-05T10:30+0000'],
	])('[require-datetime-018] only a date with a time has a time-zone offset: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		// English reads the time alone
		['2024年1月5日(金) 10:30', '2024-01-05T10:30'],
		['Freitag, 5. Januar 2024, 10:30 Uhr', '2024-01-05T10:30'],
		['5 января 2024, 10:30', '2024-01-05T10:30'],
		// English reads the date alone, with the month first
		['05/01/2024 à 10h30', '2024-01-05T10:30'],
		// `10h` is not English, and French and German have the day first
		['1/5/2024 10h', '2024-05-01T10:00'],
		// English reads the day as the hour
		['10. August 2012', '2012-08-10'],
	])('[require-datetime-019] the language that reads the most of the text is taken: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		['2024-01-05 (Fri)', '2024-01-05'],
		['[Fri] 2024-01-05', '2024-01-05'],
		['2024-01-05, Friday', '2024-01-05'],
		['2024年1月5日 星期五', '2024-01-05'],
		// It tells the order of the day and the month
		['05.01.2024 (Freitag)', '2024-01-05'],
		['01/05/2024 (Wed)', '2024-05-01'],
		['Wednesday 01/05/2024', '2024-05-01'],
		// The date is taken as it is written when no language reads it otherwise
		['Thu, Jan 5, 2024', '2024-01-05'],
		['2024/1/5(土)', '2024-01-05'],
		// `do` and `So` are a day of the week in Dutch and in German
		['Due 1/5/2024 (do not miss)', '2024-01-05'],
		['What to do on 1/5/2024', '2024-01-05'],
		['So we met on 1/5/2024', '2024-01-05'],
	])('[require-datetime-020] a day of the week is the one of the date beside it: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		'Jan 5 and Jan 7',
		'Jan 5 and 7, 2024',
		'5 and 7 January 2024',
		'Jan 5 & 7',
		'1/5〜7',
		'2024年1月5日〜7日',
		'２０２４年１月５日〜７日',
		'一月五日至七日',
		'2024/1/5-7',
		// The end of the range is read as a time-zone offset, and the time as well
		'2024/1/5 10:00-12',
		'2024/1/5-10:30',
		'08:30-0930',
		'9:00 AM-5',
		'2024/1/5(金)〜(日)',
		'5. Januar 2024 (Freitag) bis Sonntag',
		'1/5/2024 - Sunday',
		'2024-01-05 (Fri) (Sat)',
		'Friday | 2024-01-05',
		// February 29 is a date in a common year too
		'Feb 28 – Feb 29',
		'Feb 29 – Mar 5',
		'Jan 5 to Feb 29',
	])('[require-datetime-021] no value is suggested for a part of a list or a range: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});

	test.each([
		['v5.11.0 (2024-01-05)', '2024-01-05'],
		['5.11.0 - 2024-01-05', '2024-01-05'],
		['Chapter 3: Jan 5, 2024', '2024-01-05'],
		['Top 10 of Jan 5, 2024', '2024-01-05'],
		['No. 12, January 5, 2024', '2024-01-05'],
		['Windows 11 released Oct 5, 2021', '2021-10-05'],
		['第3号 2024年1月5日', '2024-01-05'],
		['5 January 2024, 3 min read', '2024-01-05'],
		['2024-01-05 1.5 MB', '2024-01-05'],
		// French reads 3 o'clock, and the day first
		['1/5/2024, 3 min read', '2024-01-05'],
		['1/5/2024 3 comments', '2024-01-05'],
		// English reads ten o'clock, and Portuguese the 10 as the day and the 5 as the year
		['Room 10, Jan 5', '01-05'],
		['Top 10 5 January 2024', '2024-01-05'],
	])('[require-datetime-022] a number that is not of the date is left out: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		'1月5日 2024年',
		'Fall 2024 term: Jan 5',
		"Jan 5 '24",
		'2024-01-05 1030',
		'Jan 5, 2024 | 10 Uhr',
		'2024年1月5日 | 30分',
		// The number is read as the year
		'Jan 15, 24 min read',
		'10 de janeiro, 5 min de leitura',
	])('[require-datetime-023] no value is suggested when a number may be of the date: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});

	test.each([
		['西暦794年10月22日', '0794-10-22'],
		['1000年1月5日', '1000-01-05'],
		['10 August 234 AD', '0234-08-10'],
		['5 января 2024 до нашей встречи', '2024-01-05'],
		['名前 2024年1月5日', '2024-01-05'],
	])('[require-datetime-024] a year of the common era is taken: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		'10 August 234 BCE',
		'15 March 44 B.C.',
		'5 mai 44 avant J.-C.',
		'15. März 44 vor Christus',
		'15 de março de 44 antes de Cristo',
		'紀元前2000年3月15日',
		// The number is the year of an era, or is cut to its last two digits
		'令和六年一月五日',
		'令和元年五月一日',
		'R6年1月5日',
		'民國113年1月5日',
		'皇紀2684年1月5日',
		'24年1月5日',
	])('[require-datetime-025] no value is suggested for the year of another era: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});

	test.each([
		['2012/8/10 10:20:30.5', '2012-08-10T10:20:30.500'],
		['2012/8/10 10：20：30.05', '2012-08-10T10:20:30.050'],
		['2012-08-10T10:20:30.123456Z', '2012-08-10T10:20:30.123+0000'],
	])('[require-datetime-026] the fraction of a second has three digits: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test('[require-datetime-027] the option `langs` has the languages in the order of priority', async () => {
		expect(await violations('1/2/2011')).toStrictEqual(violation('Need datetime="2011-01-02"'));
		expect(await violations('1/2/2011', { langs: ['fr', 'en'] })).toStrictEqual(
			violation('Need datetime="2011-02-01"'),
		);
		expect(await violations('5 janvier 2024', { langs: ['en'] })).toStrictEqual(
			violation('Need the "datetime" attribute'),
		);
	});

	test.each([
		['10 am, January 5, 2024', '2024-01-05T10:00'],
		['3 pm on May 5, 2024', '2024-05-05T15:00'],
		['10 PM 2024-01-05', '2024-01-05T22:00'],
		['10 Uhr, 5. Januar 2024', '2024-01-05T10:00'],
		['2024 Jan 5 10:00', '2024-01-05T10:00'],
	])('[require-datetime-028] a number with the unit of an hour is a time: %s', async (text, value) => {
		expect(await violations(text)).toStrictEqual(violation(`Need datetime="${value}"`));
	});

	test.each([
		// 20:00, which is read as 08:00
		'夜8時',
		'2024年1月5日 夜8時',
		"8 uur 's avonds",
		'5 января 2024 в 3 часа дня',
		// 10:15, of which 10:01 is read
		'2024年1月5日 上午10点一刻',
		// The date alone is read
		'Jan 5, 2024 at half past 10',
		'5 janvier 2024 à dix heures',
		// `et` is read as Eastern Time
		'5 janvier 2024 à 10h et quart',
	])('[require-datetime-029] no value is suggested when the words of a time are lost: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});

	test.each([
		'昨年の1月5日',
		'来年の1月5日',
		// It is read as this year
		'同年1月5日',
		'January 5 of that year',
		"5 janvier de l'an dernier",
		'5. Januar dieses Jahres',
	])('[require-datetime-030] no value is suggested when the words of a year are lost: %s', async text => {
		expect(await violations(text)).toStrictEqual(violation('Need the "datetime" attribute'));
	});
});

test('[require-datetime-031] nodeRules turn the rule off for a time', async () => {
	const { violations } = await mlRuleTest(rule, '<time class="x">a</time><time>b</time>', {
		rule: true,
		nodeRule: [{ selector: '.x', rule: false }],
	});
	expect(violations).toStrictEqual([
		{ severity: 'error', message: 'Need the "datetime" attribute', line: 1, col: 25, raw: '<time>' },
	]);
});

test('[require-datetime-032] an element whose name has a prefix is not a time', async () => {
	const { violations } = await mlRuleTest(rule, '<x:time>a</x:time>');
	expect(violations).toStrictEqual([]);
});

test.each([
	['<time><% if (a) { %>2024-01-05<% } else { %>2024-01-06<% } %></time>', '@markuplint/ejs-parser'],
	['<time><% if (a) { %>2024-01-05<% } %></time>', '@markuplint/ejs-parser'],
	['<time><% if (a) { %>2024<% } else { %>2025<% } %>-01-05</time>', '@markuplint/ejs-parser'],
	['<time><b><% if (a) { %>2024<% } else { %>2025<% } %></b>-01</time>', '@markuplint/ejs-parser'],
	['<time>{#if a}2024-01-05{:else}2024-01-06{/if}</time>', '@markuplint/svelte-parser'],
	['<time><% if (a) { %>2024-01-05 <% } %><b>10:00</b></time>', '@markuplint/ejs-parser'],
])('[require-datetime-033] the text is a value in each branch: %s', async (code, parser) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([]);
});

test.each([
	['<time><% if (a) { %>2024-01-05<% } else { %>Jan 6<% } %></time>', '@markuplint/ejs-parser'],
	['<time>{#if a}2024-01-05{:else}Jan 6{/if}</time>', '@markuplint/svelte-parser'],
])('[require-datetime-034] no value is suggested when the branches differ: %s', async (code, parser) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([
		{ severity: 'error', message: 'Need the "datetime" attribute', line: 1, col: 1, raw: '<time>' },
	]);
});

const needsDatetime = (raw: string, message = 'Need the "datetime" attribute') => [
	{ severity: 'error', line: 1, col: 1, message, raw },
];

test.each([
	['jsx', '<time>{"a"}</time>'],
	['erb', '<time>a<%# b %></time>'],
	['jsx', '<time>{a ? "a" : "b"}</time>'],
])('[require-datetime-035] code whose text is known is read (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(needsDatetime('<time>'));
});

test.each([
	['jsx', '<time>{"2024-01-01"}</time>'],
	['jsx', '<time>a{b}</time>'],
	['jsx', '<time>{a ? "2024" : b}</time>'],
	['erb', '<time><%= b %></time>'],
	['svelte', '<time>{#if a}2024-01-01{:else}{b}{/if}</time>'],
	['svelte', '<time>{#each as as a}b{/each}</time>'],
	['svelte', '<time>{@html a}</time>'],
	['vue', '<template><time><slot></slot></time></template>'],
])(
	'[require-datetime-036] a text that the markup does not tell may be the date and time (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test('[require-datetime-037] the text that a component renders by itself, and what is given to it', async () => {
	const time = (contents: readonly PretenderContent[]) => ({ element: 'time', contents });
	const violations = async (
		code: string,
		as: Exclude<Pretender['as'], string>,
		nodeRule?: { readonly selector: string; readonly rule: boolean }[],
	) =>
		(
			await mlRuleTest(rule, code, {
				parser: { '.*': '@markuplint/jsx-parser' },
				pretenders: [{ selector: 'Time', as }],
				nodeRule,
			})
		).violations;
	const date = { element: 'span', contents: [{ text: '2024-01-01' }] };
	expect(await violations('<Time />', time([date]))).toStrictEqual([]);
	expect(await violations('<Time />', time([{ dynamic: true }]))).toStrictEqual([]);
	expect(await violations('<Time />', time([{ text: 'a' }]))).toStrictEqual(needsDatetime('<Time />'));
	expect(await violations('<Time />', time([{ text: 'a' }]), [{ selector: 'Time', rule: false }])).toStrictEqual([]);
	expect(await violations('<Time>2024-01-01</Time>', time([{ slot: true }, { text: ' ago' }]))).toStrictEqual(
		needsDatetime('<Time>', 'Need datetime="2024-01-01"'),
	);
	const wrapped = { element: 'div', contents: [time([{ slot: true }])] };
	expect(await violations('<Time>2024-01-01</Time>', wrapped)).toStrictEqual([]);
	expect(await violations('<Time>a</Time>', wrapped)).toStrictEqual(needsDatetime('<Time>'));
});

test.each([
	['astro', '<time>{"a"}</time>', 1],
	['svelte', '<time>{"a"}</time>', 1],
	['vue', '<template><time>{{ "a" }}</time></template>', 11],
])('[require-datetime-038] a string in an expression is read (%s: %s)', async (language, code, col) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([
		{ severity: 'error', line: 1, col, message: 'Need the "datetime" attribute', raw: '<time>' },
	]);
});

test.each([
	['vue', '<template><time v-text="a"></time></template>'],
	['vue', '<template><time v-html="a"></time></template>'],
	['vue', '<template><time><b v-text="a"></b></time></template>'],
	['svelte', '<time contenteditable bind:textContent={a}></time>'],
	['astro', '<time set:text={a} />'],
	['astro', '<time><b set:html={a} /></time>'],
])('[require-datetime-039] the text that an attribute gives is not known (%s: %s)', async (language, code) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': `@markuplint/${language}-parser` },
		...(language === 'astro' ? {} : { specs: { '.*': `@markuplint/${language}-spec` } }),
	});
	expect(violations).toStrictEqual([]);
});

test.each(['jsx', 'astro'])(
	'[require-datetime-040] the text that an expression renders or not is read (%s)',
	async language => {
		const lint = async (code: string) =>
			(await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } })).violations;
		expect(await lint('<time>{a && <b>x</b>}</time>')).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message: 'Need the "datetime" attribute', raw: '<time>' },
		]);
		expect(await lint('<time>{a && <b>2020</b>}</time>')).toStrictEqual([]);
		expect(await lint('<time>{a && <b>{b}</b>}</time>')).toStrictEqual([]);
	},
);

describe('content that is known in part', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([
		['jsx', '<time>{a && <b>2020-01-01</b>}{!a && <i>2021-01-01</i>}</time>'],
		['jsx', '<time>{a && <b>2020</b>}{b && <b>-01</b>}</time>'],
		['jsx', '<time>{a ? <b>2020</b> : "2021"}</time>'],
		['astro', '<time><Fragment set:html={b} /></time>'],
		['vue', '<template><time :textContent="a"></time></template>'],
		['jsx', '<time children={a} />'],
	])(
		'[require-datetime-041] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'svelte',
			'<time>{#if a}2020-01-01{:else}yesterday{/if}</time>',
			[{ severity: 'error', line: 1, col: 1, message: 'Need the "datetime" attribute', raw: '<time>' }],
		],
		[
			'jsx',
			'<time>{a ? <b>x</b> : <b>y</b>}</time>',
			[{ severity: 'error', line: 1, col: 1, message: 'Need the "datetime" attribute', raw: '<time>' }],
		],
		[
			'jsx',
			'<time>{a ? "x" : "y"}</time>',
			[{ severity: 'error', line: 1, col: 1, message: 'Need the "datetime" attribute', raw: '<time>' }],
		],
	])(
		'[require-datetime-042] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

test('[require-datetime-043] a condition that is not met counts too', async () => {
	const parser = { '.*': '@markuplint/svelte-parser' };
	const lint = async (code: string) => (await mlRuleTest(rule, code, { parser })).violations;
	expect(await lint('<time>{#if a}2024-{/if}05</time>')).toStrictEqual(needsDatetime('<time>'));
	expect(await lint('<time>2024{#if a}-05{/if}</time>')).toStrictEqual([]);
	expect(await lint('<time>{#if a}2024{/if}{#if b}-05{/if}</time>')).toStrictEqual([]);
});
