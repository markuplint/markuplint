import type lexer from 'pug-lexer';

import { describe, test, expect } from 'vitest';

import { PugSource } from './pug-source.js';

type Place = readonly [type: string, line: number, column: number];

function createTokens(places: readonly Place[], onRead?: () => void) {
	return places.map(([type, line, column]) => ({
		type,
		get loc() {
			onRead?.();
			return { start: { line, column }, end: { line, column: column + 1 } };
		},
	})) as unknown as lexer.Token[];
}

const describeToken = (token: lexer.Token | null) =>
	token && `${token.type}@${token.loc.start.line}:${token.loc.start.column}`;

describe('PugSource', () => {
	// The end of a block is told at the place of the line after it
	const source = new PugSource(
		'a\n  b\nc\n',
		createTokens([
			['tag', 1, 1],
			['indent', 2, 1],
			['tag', 2, 3],
			['class', 2, 3],
			['outdent', 3, 1],
			['tag', 3, 1],
			['eos', 4, 1],
		]),
	);

	test('tokenAt gives the first token at a position, of a type when one is given', () => {
		expect(describeToken(source.tokenAt(2, 3))).toBe('tag@2:3');
		expect(describeToken(source.tokenAt(2, 3, ['class', 'id']))).toBe('class@2:3');
		expect(source.tokenAt(2, 3, ['id'])).toBeNull();
		expect(source.tokenAt(2, 2)).toBeNull();
	});

	test('tokenAt gives a token that a node starts with before the ones of the lines, unless a type is given', () => {
		expect(describeToken(source.tokenAt(3, 1))).toBe('tag@3:1');
		expect(describeToken(source.tokenAt(3, 1, ['outdent']))).toBe('outdent@3:1');
		expect(describeToken(source.tokenAt(2, 1))).toBe('indent@2:1');
	});

	test('previousOf and nextOf give the tokens around one', () => {
		const token = source.tokenAt(2, 3)!;
		expect(describeToken(source.previousOf(token))).toBe('indent@2:1');
		expect(describeToken(source.nextOf(token))).toBe('class@2:3');
		expect(source.previousOf(source.tokenAt(1, 1)!)).toBeNull();
		expect(source.nextOf(source.tokenAt(4, 1)!)).toBeNull();
	});

	test('rangeOf and placeOf tell where a token and an offset are', () => {
		expect(source.rangeOf(source.tokenAt(2, 3)!)).toStrictEqual({ offset: 4, endOffset: 5 });
		expect(source.placeOf(4)).toStrictEqual({ line: 2, column: 3 });
	});

	test('isInTextBlock tells the tokens between the start and the end of a block of text', () => {
		const tokens = createTokens([
			['tag', 1, 1],
			['start-pipeless-text', 1, 3],
			['text', 2, 3],
			['end-pipeless-text', 2, 4],
			['text', 3, 1],
		]);
		const withTextBlock = new PugSource('p.\n  a\nb', tokens);
		expect(
			tokens.filter(token => withTextBlock.isInTextBlock(token)).map(token => describeToken(token)),
		).toStrictEqual(['start-pipeless-text@1:3', 'text@2:3']);
	});

	test('tokenOnLine gives the first token of a type on a line', () => {
		expect(describeToken(source.tokenOnLine('tag', 2))).toBe('tag@2:3');
		expect(source.tokenOnLine('else', 2)).toBeNull();
	});

	test('tokensFrom gives the tokens from a position on, each with the one before it', () => {
		const tokens = [...source.tokensFrom(3, 1)];
		expect(tokens.map(({ token }) => describeToken(token))).toStrictEqual(['outdent@3:1', 'tag@3:1', 'eos@4:1']);
		expect(tokens.map(({ previous }) => describeToken(previous))).toStrictEqual([
			'class@2:3',
			'outdent@3:1',
			'tag@3:1',
		]);
	});

	test('tokensFrom starts at the first token after the position when the tokens are in another order', () => {
		const unordered = new PugSource(
			'',
			createTokens([
				['a', 3, 1],
				['b', 1, 1],
				['c', 2, 1],
			]),
		);
		expect([...unordered.tokensFrom(2, 1)].map(({ token }) => token.type)).toStrictEqual(['a', 'b', 'c']);
	});

	test('pipelessText gives the last pair of tokens around a pipeless text', () => {
		expect(source.pipelessText).toBeNull();
		const { pipelessText } = new PugSource(
			'',
			createTokens([
				['start-pipeless-text', 1, 8],
				['end-pipeless-text', 2, 3],
				['start-pipeless-text', 3, 8],
				['end-pipeless-text', 4, 3],
			]),
		);
		expect(pipelessText?.start.loc.start.line).toBe(3);
		expect(pipelessText?.end.loc.start.line).toBe(4);
	});

	test('reads the tokens a number of times that does not grow with the square of their number', () => {
		const readsOf = (count: number) => {
			let reads = 0;
			const many = new PugSource(
				'',
				createTokens(
					Array.from({ length: count }, (_, i): Place => ['tag', i + 1, 1]),
					() => reads++,
				),
			);
			for (let line = 1; line <= count; line++) {
				many.tokenAt(line, 1);
				many.tokenOnLine('tag', line);
				many.tokensFrom(line, 1).next();
			}
			return reads;
		};
		// Twice the tokens: about 2 times the reads, and 4 times when each question looks through all of them
		expect(readsOf(400) / readsOf(200)).toBeLessThan(2.5);
	});
});
