import type { CLIOptions } from '../cli/bootstrap.js';
import type * as CLIUtils from '@markuplint/cli-utils';

import { font } from '@markuplint/cli-utils';
import stripAnsi from 'strip-ansi';
import { describe, expect, test, vi } from 'vitest';

import { standardReporter } from './standard-reporter.js';

// Whether the real functions write color depends on where the specs run. `{` and `}` are around what has the red background
// here, and what is left of the colors (of the marks for white space) is removed.
vi.mock('@markuplint/cli-utils', async importOriginal => {
	const original = await importOriginal<typeof CLIUtils>();
	const plain = (text: string | number | null | undefined) => `${text}`;
	return {
		...original,
		font: { ...original.font, isColorSupported: true, cyan: plain, bgRed: (text: string) => `{${text}}` },
	};
});

function linesOf(
	sourceCode: string,
	violation: { readonly line: number; readonly col: number; readonly raw: string; readonly ruleId?: string },
	color: boolean,
) {
	const [, ...lines] = standardReporter(
		{
			filePath: 'file.html',
			sourceCode,
			fixedCode: sourceCode,
			status: 'processed',
			violations: [{ severity: 'error', message: 'the message', ruleId: 'the-rule', ...violation }],
		},
		{ color } as CLIOptions,
	);
	return lines.map(line => stripAnsi(line));
}

describe('the lines of the source', () => {
	test.each([
		['the part', 'a\n<b c>\nd', { line: 2, col: 4, raw: 'c' }, ['  1: a', '  2: <b•{c}>', '  3: d']],
		['the whole document', '<b>', { line: 1, col: 1, raw: '<b>' }, ['  1: {<b>}']],
		['white space inside of it', '<b  c>', { line: 1, col: 1, raw: '<b  c>' }, ['  1: {<b  c>}']],
		['a tab inside of it', '<b\tc>d', { line: 1, col: 1, raw: '<b\tc>' }, ['  1: {<b    c>}d']],
		['a space before it and after it', 'a - b c', { line: 1, col: 2, raw: ' - b ' }, ['  1: a{ - b }c']],
		['white space alone', '<a  b>', { line: 1, col: 3, raw: '  ' }, ['  1: <a{••}b>']],
		[
			'more than one line',
			'a\n  <b\n    c>d\ne\nf',
			{ line: 2, col: 3, raw: '<b\n    c>' },
			['  1: a', '  2: ••{<b}', '  3: ••••{c>}d', '  4: e'],
		],
		[
			'an empty line and one of spaces inside of it',
			'<a\n\n  \nb>',
			{ line: 1, col: 1, raw: '<a\n\n  \nb>' },
			['  1: {<a}', '  2: ', '  3: ••', '  4: {b>}'],
		],
		['a line break before it', '<a>\n<b>', { line: 1, col: 4, raw: '\n<b>' }, ['  1: <a>{ }', '  2: {<b>}']],
		['line breaks alone', 'a\n\nb', { line: 1, col: 2, raw: '\n\n' }, ['  1: a{ }', '  2: ', '  3: b']],
		[
			'white space alone in more than one line',
			'a \n  b\nc',
			{ line: 1, col: 2, raw: ' \n  ' },
			['  1: a{•}', '  2: {••}b', '  3: c'],
		],
		[
			'CRLF',
			'a\r\n<b\r\nc>\r\nd',
			{ line: 2, col: 1, raw: '<b\r\nc>' },
			['  1: a', '  2: {<b}', '  3: {c>}', '  4: d'],
		],
		['a line break after it', '<b>\n', { line: 1, col: 1, raw: '<b>' }, ['  1: {<b>}', '  2: ']],
		['a position before a character', 'ab', { line: 1, col: 2, raw: '' }, ['  1: a{b}']],
		['a position before a character of two code units', 'a😀b', { line: 1, col: 2, raw: '' }, ['  1: a{😀}b']],
		[
			'a position before a character of more than one code point',
			'a👨\u200D👩b',
			{ line: 1, col: 2, raw: '' },
			['  1: a{👨\u200D👩}b'],
		],
		['a position before a space', 'a b', { line: 1, col: 2, raw: '' }, ['  1: a{ }b']],
		['a position before a BOM', '\uFEFF<a>', { line: 1, col: 1, raw: '' }, ['  1: {\uFEFF<}a>']],
		['a BOM', '\uFEFF<a>', { line: 1, col: 1, raw: '\uFEFF' }, ['  1: {\uFEFF<}a>']],
		['the CR of an empty line', '\r\na', { line: 1, col: 1, raw: '\r' }, ['  1: { }', '  2: a']],
		['a position at the end of a line', 'a\nb', { line: 1, col: 2, raw: '' }, ['  1: a{ }', '  2: b']],
		[
			'a position at the end of a line before CRLF',
			'a\r\nb',
			{ line: 1, col: 2, raw: '' },
			['  1: a{ }', '  2: b'],
		],
		['a position after the end of the line', 'ab', { line: 1, col: 5, raw: '' }, ['  1: ab{ }']],
		['a line after the end of the document', 'ab', { line: 2, col: 1, raw: '' }, ['  1: ab']],
		['control characters', 'a\rb\u001B[0m', { line: 1, col: 2, raw: '\rb' }, ['  1: a{␍b}␛[0m']],
		['a position at the end of the document', 'a\n', { line: 2, col: 1, raw: '' }, ['  1: a', '  2: { }']],
		['a position in an empty document', '', { line: 1, col: 1, raw: '' }, ['  1: { }']],
		['a line without a column', 'a\nb\nc', { line: 2, col: 0, raw: '' }, ['  1: a', '  2: b', '  3: c']],
		['no position', 'a\nb', { line: 0, col: 0, raw: '' }, []],
	])('%s', (_, sourceCode, violation, expected) => {
		expect(linesOf(sourceCode, violation, true)).toStrictEqual(expected);
	});

	test.each(['config-error', 'rule-deprecation'])('%s has no place in the document to mark', ruleId => {
		const violation = { line: 1, col: 1, raw: '', ruleId };
		expect(linesOf('a\nb', violation, true)).toStrictEqual(['  1: a', '  2: b']);
		expect(linesOf('a\nb', violation, false)).toStrictEqual(['  1: a', '  2: b']);
	});

	test('the numbers of the lines are as wide as the greatest of them', () => {
		const lines = (count: number) => Array.from({ length: count }, () => 'a').join('\n');
		expect(linesOf(lines(12), { line: 9, col: 1, raw: 'a' }, true)).toStrictEqual([
			'   8: a',
			'   9: {a}',
			'  10: a',
		]);
		expect(linesOf(lines(9), { line: 9, col: 1, raw: 'a' }, true)).toStrictEqual(['  8: a', '  9: {a}']);
		expect(linesOf(lines(100), { line: 2, col: 1, raw: 'a' }, true)[0]).toBe('  1: a');
		expect(linesOf(`a\n${'b'.repeat(100)}`, { line: 2, col: 100, raw: 'b' }, true)[0]).toBe('  1: a');
	});
});

describe('the marks without color', () => {
	const marksOf = (...args: readonly [Parameters<typeof linesOf>[0], Parameters<typeof linesOf>[1]]) =>
		linesOf(...args, false)
			.filter(line => /^[ ^]*$/.test(line))
			.map(line => line.trimEnd());

	test('are under the text, as wide as the line, and only where there is one', () => {
		expect(linesOf('<a\n\nb>c\nd', { line: 1, col: 1, raw: '<a\n\nb>' }, false)).toStrictEqual([
			'  1: {<a}',
			'     ^^',
			'  2: ',
			'  3: {b>}c',
			'     ^^ ',
			'  4: d',
		]);
	});

	test('are there with the option for color too when no color can be written', () => {
		const { isColorSupported } = font;
		Object.assign(font, { isColorSupported: false });
		try {
			expect(linesOf('ab', { line: 1, col: 1, raw: 'a' }, true)).toStrictEqual(['  1: {a}b', '     ^ ']);
		} finally {
			Object.assign(font, { isColorSupported });
		}
	});

	test.each([
		['the part', '<b c>', { line: 1, col: 4, raw: 'c' }, ['        ^']],
		['a space before it and after it', 'a - b c', { line: 1, col: 2, raw: ' - b ' }, ['      ^^^^^']],
		['white space alone', '<a  b>', { line: 1, col: 3, raw: '  ' }, ['       ^^']],
		['a tab before it', '\t<b>', { line: 1, col: 2, raw: '<b>' }, ['         ^^^']],
		['a tab inside of it', '<b\tc>', { line: 1, col: 1, raw: '<b\tc>' }, ['     ^^^^^^^^']],
		['wide characters before it', '日本語<b>', { line: 1, col: 4, raw: '<b>' }, ['           ^^^']],
		['wide characters inside of it', '<b>日本</b>', { line: 1, col: 4, raw: '日本' }, ['        ^^^^']],
		['more than one line', '<b\n  c>', { line: 1, col: 1, raw: '<b\n  c>' }, ['     ^^', '       ^^']],
		['a BOM', '\uFEFF<a>', { line: 1, col: 1, raw: '' }, ['     ^']],
		['an emoji of more than one code point', 'x⚠\uFE0Fy', { line: 1, col: 2, raw: '' }, ['      ^^']],
		['a position', 'ab', { line: 1, col: 2, raw: '' }, ['      ^']],
		['a position at the end of a line', '日\nb', { line: 1, col: 2, raw: '' }, ['       ^']],
		['a line without a column', 'a', { line: 1, col: 0, raw: '' }, []],
		['no position', 'a', { line: 0, col: 0, raw: '' }, []],
	])('%s', (_, sourceCode, violation, expected) => {
		expect(marksOf(sourceCode, violation)).toStrictEqual(expected);
	});
});
