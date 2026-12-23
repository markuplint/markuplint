import type lexer from 'pug-lexer';

import { PositionFinder } from '@markuplint/parser-utils';

/**
 * A Pug code and its tokens, asked about by position. The nodes of pug-parser have no end and no raw, so each one
 * needs the token at its start and what follows it; a look through all of the tokens for each node makes the time grow
 * with the square of the number of nodes.
 */
export class PugSource {
	readonly code: string;
	readonly #tokens: readonly lexer.Token[];
	readonly #positions: PositionFinder;
	readonly #tokensByStart = new Map<string, lexer.Token[]>();
	readonly #firstTokenByTypeAndLine = new Map<string, lexer.Token>();
	/**
	 * For each token, the furthest start of the tokens up to it. The first token that starts after a position is the
	 * first one here too, whether or not the tokens are in the order of the code.
	 */
	readonly #furthestStarts: lexer.Token['loc']['start'][] = [];
	#pipelessText: { readonly start: lexer.Token; readonly end: lexer.Token } | null = null;

	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	constructor(code: string, tokens: readonly lexer.Token[]) {
		this.code = code;
		this.#tokens = tokens;
		this.#positions = new PositionFinder(code);

		let furthest: lexer.Token['loc']['start'] | null = null;
		let start: lexer.Token | null = null;
		let end: lexer.Token | null = null;
		for (const token of tokens) {
			const position = token.loc.start;
			const key = `${position.line}:${position.column}`;
			const sameStart = this.#tokensByStart.get(key);
			if (sameStart) {
				sameStart.push(token);
			} else {
				this.#tokensByStart.set(key, [token]);
			}

			const typeAndLine = `${token.type}:${position.line}`;
			if (!this.#firstTokenByTypeAndLine.has(typeAndLine)) {
				this.#firstTokenByTypeAndLine.set(typeAndLine, token);
			}

			if (!furthest || compare(position, furthest) > 0) {
				furthest = position;
			}
			this.#furthestStarts.push(furthest);

			if (token.type === 'start-pipeless-text') {
				start = token;
			}
			if (token.type === 'end-pipeless-text') {
				end = token;
			}
		}

		if (start && end) {
			this.#pipelessText = { start, end };
		}
	}

	/** The tokens at the last pipeless text of the code (`script.`), or `null` when it has none */
	get pipelessText() {
		return this.#pipelessText;
	}

	/**
	 * @param line - The line (1-based)
	 * @param column - The column (1-based)
	 * @returns The offset (0-based)
	 */
	offsetOf(line: number, column: number) {
		return this.#positions.offsetOf(line, column);
	}

	/** The first token that starts at the position, of one of the types when they are given */
	tokenAt(line: number, column: number, types?: readonly string[]): lexer.Token | null {
		const tokens = this.#tokensByStart.get(`${line}:${column}`) ?? [];
		return tokens.find(token => !types || types.includes(token.type)) ?? null;
	}

	/** The first token of the type that starts on the line */
	tokenOnLine(type: lexer.Token['type'], line: number): lexer.Token | null {
		return this.#firstTokenByTypeAndLine.get(`${type}:${line}`) ?? null;
	}

	/**
	 * The tokens from the first one that starts at the position or after it. One that starts before the position may
	 * follow it.
	 *
	 * @returns Each token with the one before it in the code
	 */
	*tokensFrom(
		line: number,
		column: number,
	): Generator<{
		readonly token: lexer.Token;
		readonly previous: lexer.Token | null;
	}> {
		let low = 0;
		let high = this.#tokens.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (compare(this.#furthestStarts[middle]!, { line, column }) < 0) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		for (let i = low; i < this.#tokens.length; i++) {
			yield { token: this.#tokens[i]!, previous: this.#tokens[i - 1] ?? null };
		}
	}
}

type Position = { readonly line: number; readonly column: number };

function compare(a: Position, b: Position) {
	return a.line - b.line || a.column - b.column;
}
