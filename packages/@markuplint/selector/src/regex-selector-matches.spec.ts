import { test, expect } from 'vitest';

import { regexSelectorMatches } from './regex-selector-matches.js';

test('regexSelectorMatches', () => {
	expect(regexSelectorMatches('/^data-([a-z]+)/', 'data-hoge', true)).toStrictEqual({
		$0: 'data-hoge',
		$1: 'hoge',
	});

	expect(regexSelectorMatches('/^data-(?<dataName>[a-z]+)/', 'data-hoge', true)).toStrictEqual({
		$0: 'data-hoge',
		$1: 'hoge',
		dataName: 'hoge',
	});

	expect(regexSelectorMatches('/^data-(?<dataName>[a-z]+)/', 'noop', true)).toBeNull();
});

test('regexSelectorMatches reads every flag that is written in a regular expression literal', () => {
	// `s`: `.` matches a line terminator
	expect(regexSelectorMatches('/^a.b$/s', 'a\nb', false)).toStrictEqual({ $0: 'a\nb' });
	expect(regexSelectorMatches('/^a.b$/', 'a\nb', false)).toBeNull();
	// `m`: `^` matches after a line terminator
	expect(regexSelectorMatches('/^b/m', 'a\nb', false)).toStrictEqual({ $0: 'b' });
});

test('regexSelectorMatches adds `i` to the flags that are written when it ignores case', () => {
	expect(regexSelectorMatches('/^a.b$/s', 'A\nB', true)).toStrictEqual({ $0: 'A\nB' });
	expect(regexSelectorMatches('/^a.b$/s', 'A\nB', false)).toBeNull();
	expect(regexSelectorMatches('/^a$/i', 'A', false)).toStrictEqual({ $0: 'A' });
});

test('regexSelectorMatches keeps no `lastIndex` of a `g` flag from one call to the next (a guard against reusing one RegExp)', () => {
	expect(regexSelectorMatches('/^data-/g', 'data-a', false)).toStrictEqual({ $0: 'data-' });
	expect(regexSelectorMatches('/^data-/g', 'data-b', false)).toStrictEqual({ $0: 'data-' });
});
