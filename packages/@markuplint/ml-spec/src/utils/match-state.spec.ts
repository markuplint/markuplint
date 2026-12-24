import { describe, expect, test } from 'vitest';

import { getMatchState, matchesSpecSelector } from './match-state.js';

describe('getMatchState', () => {
	test('asks `matchState` of an element that has it', () => {
		const el = {
			matchState: (selector: string) => (selector === '[a]' ? 'unknown' : 'matched'),
			matches: () => false,
		};
		expect(getMatchState(el as never, '[a]')).toBe('unknown');
		expect(getMatchState(el as never, '[b]')).toBe('matched');
	});

	test('asks `renderedMatchState` first: a specification is about what is rendered', () => {
		const el = {
			renderedMatchState: () => 'unmatched',
			matchState: () => 'matched',
			matches: () => true,
		};
		expect(getMatchState(el as never, '[a]')).toBe('unmatched');
	});

	test('reads `matches` of an element that has none: the markup is what it has', () => {
		const el = { matches: (selector: string) => selector === '[a]' };
		expect(getMatchState(el as never, '[a]')).toBe('matched');
		expect(getMatchState(el as never, '[b]')).toBe('unmatched');
	});
});

describe('matchesSpecSelector', () => {
	test.each([
		['matched', true],
		['unmatched', false],
		['unknown', false],
	])('%s', (state, expected) => {
		expect(matchesSpecSelector({ renderedMatchState: () => state } as never, '[a]')).toBe(expected);
	});
});
