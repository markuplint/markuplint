import { describe, expect, test } from 'vitest';

import { getMatchState } from './match-state.js';

describe('getMatchState', () => {
	test('asks `matchState` of an element that has it', () => {
		const el = {
			matchState: (selector: string) => (selector === '[a]' ? 'unknown' : 'matched'),
			matches: () => false,
		};
		expect(getMatchState(el as never, '[a]')).toBe('unknown');
		expect(getMatchState(el as never, '[b]')).toBe('matched');
	});

	test('reads `matches` of an element that has none: the markup is what it has', () => {
		const el = { matches: (selector: string) => selector === '[a]' };
		expect(getMatchState(el as never, '[a]')).toBe('matched');
		expect(getMatchState(el as never, '[b]')).toBe('unmatched');
	});
});
