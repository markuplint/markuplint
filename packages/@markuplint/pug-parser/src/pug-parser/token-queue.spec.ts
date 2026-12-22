import type lexer from 'pug-lexer';

import { afterEach, describe, test, expect, vi } from 'vitest';

import { pugParse } from './index.js';
import { TokenQueue } from './token-queue.js';

afterEach(() => {
	vi.restoreAllMocks();
});

const createTokens = (...types: readonly string[]) => types.map(type => ({ type })) as unknown as lexer.Token[];

describe('TokenQueue', () => {
	test('gives the tokens in order', () => {
		const [a, b, c] = createTokens('a', 'b', 'c');
		const queue = new TokenQueue([a!, b!, c!]);
		expect(queue.peek()).toBe(a);
		expect(queue.lookahead(0)).toBe(a);
		expect(queue.lookahead(2)).toBe(c);
		expect(queue.advance()).toBe(a);
		expect(queue.peek()).toBe(b);
		expect(queue.lookahead(1)).toBe(c);
		expect(queue.advance()).toBe(b);
		expect(queue.advance()).toBe(c);
	});

	test('gives a deferred token next, and the last one that is deferred first', () => {
		const [a, b, x, y] = createTokens('a', 'b', 'x', 'y');
		const queue = new TokenQueue([a!, b!]);
		queue.defer(x!);
		queue.defer(y!);
		expect([queue.lookahead(0), queue.lookahead(1), queue.lookahead(2), queue.lookahead(3)]).toStrictEqual([
			y,
			x,
			a,
			b,
		]);
		expect([queue.advance(), queue.advance(), queue.advance()]).toStrictEqual([y, x, a]);
		queue.defer(x!);
		expect([queue.advance(), queue.advance()]).toStrictEqual([x, b]);
	});

	test('throws at the end', () => {
		const queue = new TokenQueue(createTokens('a'));
		expect(() => queue.lookahead(1)).toThrow('Cannot read past the end of a stream');
		queue.advance();
		expect(() => queue.peek()).toThrow('Cannot read past the end of a stream');
		expect(() => queue.advance()).toThrow('Cannot read past the end of a stream');
		expect(() => queue.lookahead(0)).toThrow('Cannot read past the end of a stream');
	});

	test('does not change the tokens that it is given', () => {
		const tokens = createTokens('a', 'b');
		const queue = new TokenQueue(tokens);
		queue.advance();
		queue.defer(createTokens('x')[0]!);
		expect(tokens.map(token => token.type)).toStrictEqual(['a', 'b']);
	});
});

describe('pugParse', () => {
	test('has pug-parser take the tokens from a TokenQueue', () => {
		const advance = vi.spyOn(TokenQueue.prototype, 'advance');
		pugParse('p a');
		expect(advance).toHaveBeenCalled();
	});
});
