import { describe, test, expect } from 'vitest';

import { checkClockValue, checkListOfValue, checkTimingValueList, compareClockValues } from './check-smil-timing.js';

describe('Clock-value', () => {
	const check = checkClockValue();

	// > 02:30:03 = 2 hours, 30 minutes and 3 seconds
	// @see https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax
	test.each([
		'02:30:03',
		'50:00:10.25',
		'02:33',
		'00:10.5',
		'3.2h',
		'45min',
		'30s',
		'5ms',
		'12.467',
		'00.5s',
		'00:00.005',
		'0',
		'123:59:59',
		// > No embedded white space is allowed in clock values, although leading and trailing white space characters will be ignored.
		' 5s ',
		'\t5s\n',
	])('valid: %j', value => {
		expect(check(value).matched).toBe(true);
	});

	test.each([
		['', { reason: 'empty-token' }],
		['   ', { reason: 'empty-token' }],
		['foo', { reason: 'unexpected-token', raw: 'foo', offset: 0 }],
		['5 s', { reason: 'unexpected-token', raw: ' s', offset: 1 }],
		['5S', { reason: 'unexpected-token', raw: 'S', offset: 1 }],
		['5sec', { reason: 'unexpected-token', raw: 'sec', offset: 1 }],
		['.5s', { reason: 'unexpected-token', raw: '.5s', offset: 0 }],
		['5.s', { reason: 'unexpected-token', raw: '.s', offset: 1 }],
		['-5s', { reason: 'unexpected-token', raw: '-5s', offset: 0 }],
		['1:30', { reason: 'unexpected-token', raw: '1:30', offset: 0 }],
		['01:3', { reason: 'unexpected-token', raw: '01:3', offset: 0 }],
		// > Minutes ::= 2DIGIT; range from 00 to 59
		['01:60', { reason: 'out-of-range', raw: '60', offset: 3 }],
		['60:00', { reason: 'out-of-range', raw: '60', offset: 0 }],
		['1:60:00', { reason: 'out-of-range', raw: '60', offset: 2 }],
		['00:01.5s', { reason: 'unexpected-token', raw: 's', offset: 7 }],
		['1:00:00:00', { reason: 'unexpected-token', raw: ':00', offset: 7 }],
		['10:00:00.5ms', { reason: 'unexpected-token', raw: 'ms', offset: 10 }],
		['5MS', { reason: 'unexpected-token', raw: 'MS', offset: 1 }],
		// What is after a valid number and metric is not a metric that is wrong.
		['1s 2s', { reason: 'unexpected-token', raw: ' 2s', offset: 2 }],
	] as const)('invalid: %j', (value, expected) => {
		expect(check(value)).toMatchObject({ matched: false, ...expected });
	});
});

describe('Clock-value greater than 0', () => {
	const check = checkClockValue({ positive: true });

	test.each(['5s', '0.001', '00:00.001', '0:00:01'])('valid: %j', value => {
		expect(check(value).matched).toBe(true);
	});

	// > Value must be greater than 0.
	// @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
	test.each(['0', '0s', '0.0ms', '00:00', '0:00:00.000'])('invalid: %j', value => {
		expect(check(value)).toMatchObject({ matched: false, reason: 'out-of-range' });
	});
});

describe('begin-value-list / end-value-list', () => {
	const check = checkTimingValueList();

	test.each([
		'0s',
		'5s',
		'-1s',
		'+ 1s',
		'- 1s',
		'indefinite',
		'0s; foo.click+1s',
		'0s;foo.click + 1s',
		' x.begin ',
		'x.end-5s',
		'x.begin + 01:00',
		'x.load',
		'x.focus+3s',
		'x.endEvent+1.5s',
		'x.repeat',
		'click',
		'click+2s',
		'repeat(2)',
		'foo.repeat(2)',
		'foo.repeat(2) - 1s',
		'accessKey(a)',
		'accessKey(;)',
		'accessKey(a)+1s',
		'wallclock(1997-07-16T19:20:30.45+01:00)',
		'wallclock( 1997-07-16T19:20Z )',
		'wallclock(19:20)',
		'wallclock(19:20:30)',
		// > The backslash character '\' can be used to escape the dot separator within identifier and event-name references.
		String.raw`a\.b.begin`,
		String.raw`a\.b.click`,
		String.raw`\indefinite`,
		// A sign escaped by a backslash is part of the ID.
		String.raw`my\-anim.end`,
		String.raw`my\-anim.end-1s`,
		// What the token holds after the first unescaped dot is an event name, which is checked only for its shape.
		'Indefinite',
		'a.b.c',
		// > Else if the value is the token "indefinite", it should be parsed as the value "indefinite".
		// With an offset, it is not that token, and the steps read it as an event name.
		'indefinite+5s',
		// A leading backslash makes a name that looks like a keyword an event name.
		String.raw`\repeat(x)`,
		String.raw`x.\repeat(x)`,
		// A backslash at the end escapes nothing and is part of the name.
		'x\\',
		'accessKey())',
		'accessKey())+1s',
		'accessKey(😀)',
		// > begin="wallclock(2000-01-01Z)"
		// @see https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax
		'wallclock(2000-01-01Z)',
		'wallclock(1997-07-16)',
		// An ID can have "accessKey(" in it, which does not keep a semicolon from splitting the list.
		'x.accessKey(;y.click',
	])('valid: %j', value => {
		expect(check(value).matched).toBe(true);
	});

	test.each([
		['', { reason: 'empty-token' }],
		['baz baz', { reason: 'unexpected-token', raw: ' baz', offset: 3 }],
		// > begin-value-list ::= begin-value (S? ";" S? begin-value-list )?
		['0s;', { reason: 'empty-token', offset: 3 }],
		[';0s', { reason: 'empty-token', offset: 0 }],
		['0s;;1s', { reason: 'empty-token', offset: 3 }],
		['5S', { reason: 'unexpected-token', raw: 'S', offset: 1 }],
		['-', { reason: 'empty-token', offset: 1 }],
		['x.begin+', { reason: 'empty-token', offset: 8 }],
		['x.begin+foo', { reason: 'unexpected-token', raw: 'foo', offset: 8 }],
		// > Build a token substring up to but not including any sign indicator (i.e. strip off any offset).
		['my-anim.end', { reason: 'unexpected-token', raw: 'anim.end', offset: 3 }],
		// The first sign ends the token, a "-" in the ID included, though an offset with "+" follows.
		['my-anim.end+1s', { reason: 'unexpected-token', raw: 'anim.end+1s', offset: 3 }],
		['.begin', { reason: 'empty-token', offset: 0 }],
		['x.', { reason: 'empty-token', offset: 2 }],
		['.click', { reason: 'empty-token', offset: 0 }],
		['repeat(a)', { reason: 'unexpected-token', raw: 'a', offset: 7 }],
		['repeat()', { reason: 'empty-token', offset: 7 }],
		['repeat(1', { reason: 'missing-token', offset: 8 }],
		['accessKey()', { reason: 'empty-token', offset: 10 }],
		['accessKey(ab)', { reason: 'unexpected-token', raw: 'b', offset: 11 }],
		['wallclock(1997-13-16T19:20)', { reason: 'out-of-range', raw: '13', offset: 15 }],
		['wallclock(1997-07-32T19:20)', { reason: 'out-of-range', raw: '32', offset: 18 }],
		['wallclock(24:00)', { reason: 'out-of-range', raw: '24', offset: 10 }],
		['wallclock(19:20', { reason: 'missing-token', offset: 15 }],
		['wallclock(19)', { reason: 'unexpected-token', offset: 10 }],
		['wallclock(Z)', { reason: 'unexpected-token', raw: 'Z', offset: 10 }],
		['wallclock(19:20:60)', { reason: 'out-of-range', raw: '60', offset: 16 }],
		['wallclock(19:20+24:00)', { reason: 'out-of-range', raw: '24', offset: 16 }],
		['wallclock(19:20+01:60)', { reason: 'out-of-range', raw: '60', offset: 19 }],
		['wallclock(19:20)a', { reason: 'unexpected-token', raw: 'a', offset: 16 }],
		// > accessKey-value ::= "accessKey(" character ")" ( S? ("+"|"-") S? Clock-value )?
		['accessKey(a)1s', { reason: 'unexpected-token', raw: '1s', offset: 12 }],
		['accessKey(a) 1s', { reason: 'unexpected-token', raw: '1s', offset: 13 }],
		['accessKey(a', { reason: 'missing-token', offset: 11 }],
		['accessKey(ab', { reason: 'unexpected-token', raw: 'b', offset: 11 }],
		// > iteration ::= DIGIT+
		['repeat(1.5)', { reason: 'unexpected-token', raw: '1.5', offset: 7 }],
		['x.repeat(2.5)', { reason: 'unexpected-token', raw: '2.5', offset: 9 }],
		['x.repeat(1)extra', { reason: 'unexpected-token', raw: 'extra', offset: 11 }],
		['+-1s', { reason: 'unexpected-token', raw: '-1s', offset: 1 }],
		['x.begin+-1s', { reason: 'unexpected-token', raw: '-1s', offset: 8 }],
		['x.click; ;y.click', { reason: 'empty-token', offset: 9 }],
		['wallclock(19:20+1:00)', { reason: 'unexpected-token', raw: '19:20+1:00', offset: 10 }],
	] as const)('invalid: %j', (value, expected) => {
		expect(check(value)).toMatchObject({ matched: false, ...expected });
	});
});

describe('values', () => {
	const check = checkListOfValue();

	// > Remove the final value in values if it is the empty string.
	// @see https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute
	test.each(['1;2', '1', '1;', ' 1 ; 2 ; ', ';', '1;;2'])('valid: %j', value => {
		expect(check(value).matched).toBe(true);
	});

	test.each(['', '  '])('invalid: %j', value => {
		expect(check(value)).toMatchObject({ matched: false, reason: 'empty-token' });
	});
});

describe('compareClockValues', () => {
	// > If both min and max attributes are specified then the max value must be greater than or equal to the min value.
	// @see https://www.w3.org/TR/smil-animation/#MinMax
	test.each([
		['1.1h', '3960s'],
		['1.1h', '01:06:00'],
		['0.001s', '1ms'],
		['02:33', '153s'],
		['00:01.5', '1.5'],
		['00.5s', '500ms'],
		[' 5s ', '5'],
		['1min', '60s'],
		['0', '00:00:00'],
	])('equal: %j and %j', (a, b) => {
		expect(compareClockValues(a, b)).toBe(0);
		expect(compareClockValues(b, a)).toBe(0);
	});

	test.each([
		['50:00:10.25', '50:00:10.3'],
		['1ms', '0.0011s'],
		['179min', '3h'],
		['2s', '5s'],
		['59:59', '1h'],
		['0.5ms', '0.0005001s'],
	])('less: %j than %j', (a, b) => {
		expect(compareClockValues(a, b)).toBe(-1);
		expect(compareClockValues(b, a)).toBe(1);
	});

	test.each([
		['media', '5s'],
		['5s', 'indefinite'],
		['5 s', '5s'],
		['5s', '00:60'],
		['', '5s'],
		['5s', '5S'],
	])('not clock values: %j and %j', (a, b) => {
		expect(compareClockValues(a, b)).toBeNull();
	});
});
