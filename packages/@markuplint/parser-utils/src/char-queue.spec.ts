import { describe, expect, test } from 'vitest';

import { CharQueue } from './char-queue.js';

describe('CharQueue', () => {
	test('reads code points, not UTF-16 units', () => {
		const queue = new CharQueue('a😀b');
		expect([queue.shift(), queue.shift(), queue.shift(), queue.shift()]).toStrictEqual(['a', '😀', 'b', undefined]);
		expect(queue.hasNext).toBe(false);
	});

	test('puts back what it has just read, and the rest is the end of the source', () => {
		const queue = new CharQueue('abc def');
		queue.shift();
		queue.shift();
		const last = queue.shift()!;
		expect(queue.rest()).toBe(' def');
		queue.unshift('b', last);
		expect(queue.rest()).toBe('bc def');
		expect(queue.shift()).toBe('b');
	});

	test('holds what was not read from the source in front of the rest', () => {
		const queue = new CharQueue('abc');
		queue.shift();
		queue.unshift('xy');
		expect(queue.rest()).toBe('xybc');
		expect([queue.shift(), queue.shift(), queue.shift()]).toStrictEqual(['x', 'y', 'b']);
		expect(queue.rest()).toBe('c');
	});

	test('puts back several pieces in the order given, also in front of a held piece', () => {
		const queue = new CharQueue('abcd');
		queue.shift();
		queue.unshift('Z');
		queue.unshift('1', '2');
		expect(queue.rest()).toBe('12Zbcd');
	});

	test('skips code points', () => {
		const queue = new CharQueue('a😀bc');
		queue.skip(2);
		expect(queue.rest()).toBe('bc');
		queue.skip(9);
		expect(queue.hasNext).toBe(false);
	});

	test('is cleared, or takes the end of the source as the rest', () => {
		const queue = new CharQueue('abcdef');
		queue.shift();
		queue.replaceRest('ef');
		expect(queue.rest()).toBe('ef');
		queue.clear();
		expect(queue.hasNext).toBe(false);
		expect(queue.rest()).toBe('');
	});
});
