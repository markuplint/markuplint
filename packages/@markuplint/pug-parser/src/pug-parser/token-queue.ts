import type lexer from 'pug-lexer';

/**
 * The tokens that pug-parser reads, in place of its own stream (the `token-stream` package), whose interface this has.
 * That one takes each token with `Array#shift`, which moves all of the tokens after it when the array is large
 * (measured with Node.js 26: from tens of thousands of tokens), so the time grows with the square of their number.
 */
export class TokenQueue {
	readonly #tokens: readonly lexer.Token[];
	/** The tokens that were put back, the next one last */
	readonly #deferred: lexer.Token[] = [];
	#index = 0;
	/** The token that was read last */
	last: lexer.Token | null = null;

	constructor(tokens: readonly lexer.Token[]) {
		this.#tokens = tokens;
	}

	advance() {
		const token = this.peek();
		if (this.#deferred.length > 0) {
			this.#deferred.pop();
		} else {
			this.#index++;
		}
		this.last = token;
		return token;
	}

	defer(token: lexer.Token) {
		this.#deferred.push(token);
	}

	lookahead(index: number) {
		const deferred = this.#deferred.length;
		const token =
			index < deferred ? this.#deferred[deferred - 1 - index] : this.#tokens[this.#index + index - deferred];
		if (!token) {
			throw new Error('Cannot read past the end of a stream');
		}
		return token;
	}

	peek() {
		return this.lookahead(0);
	}
}
