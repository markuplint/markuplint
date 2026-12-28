import type { TokenValue } from './types.js';
import type { Expect, Result, List, UnmatchedResult } from '../types.js';
import type { ReadonlyDeep } from 'type-fest';

import { matched, unmatched } from '../match-result.js';

import { Token } from './token.js';
import { asciiLowerCase } from '@markuplint/shared';

type TokenCollectionOptions = Partial<
	Omit<ReadonlyDeep<List>, 'token'> & {
		specificSeparator: string | string[];
	}
>;

/**
 * Returning a result stops iteration; returning `void` continues to the next token.
 */
export type TokenEachCheck = (
	head: Readonly<Token> | null,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	tail: TokenCollection,
) => Result | void;

export class TokenCollection extends Array<Token> {
	/**
	 * Splits the value into one token per pattern, in the order of the patterns, and the rest into a last token.
	 *
	 * A pattern takes the text at the current position. A match further on is no match: its token is empty, and the text
	 * stays for the next pattern. Skipping to the match would drop the text before it, and a checker, which sees only
	 * the tokens, would accept the value.
	 */
	static fromPatterns(
		value: Readonly<Token> | string,
		patterns: readonly Readonly<RegExp>[],
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		typeOptions?: Omit<TokenCollectionOptions, 'specificSeparator'> & { repeat?: boolean },
	) {
		const originalValue = typeof value === 'string' ? value : value.originalValue;
		let strings = typeof value === 'string' ? value : value.value;
		let cumulativeOffset = typeof value === 'string' ? 0 : value.offset;
		const tokens: Token[] = [];

		function addToken(tokenValue: string) {
			const token = new Token(tokenValue, cumulativeOffset, originalValue);
			tokens.push(token);

			strings = strings.slice(tokenValue.length);
			cumulativeOffset += tokenValue.length;

			return token;
		}

		let isBroken: boolean;
		do {
			isBroken = false;
			for (const pattern of patterns) {
				const res = pattern.exec(strings);
				const isMatched = res?.index === 0;

				if (!isMatched) {
					isBroken = true;
				}

				const token = addToken(isMatched ? res[0] : '');

				// @ts-ignore
				token._ = pattern;
			}
			if (isBroken) {
				addToken(strings);
			}
		} while (typeOptions?.repeat && strings);

		if (strings) {
			addToken(strings);
		}

		return TokenCollection.#new(tokens, new TokenCollection('', typeOptions));
	}

	static get [Symbol.species]() {
		return Array;
	}

	static #new(
		tokens: readonly Readonly<Token>[],
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		old?: TokenCollection,
	) {
		const newCollection = new TokenCollection('', old);
		newCollection.push(...tokens);
		return newCollection;
	}

	/**
	 * Whether an empty list is valid: what the type says, or else whether {@link TokenCollection.number} takes no item.
	 */
	readonly allowEmpty: NonNullable<List['allowEmpty']>;
	readonly caseInsensitive: NonNullable<List['caseInsensitive']>;
	readonly conflicts: NonNullable<ReadonlyDeep<List>['conflicts']>;
	readonly disallowToSurroundBySpaces: NonNullable<List['disallowToSurroundBySpaces']>;
	readonly number: List['number'];
	readonly ordered: NonNullable<List['ordered']>;
	readonly separator: NonNullable<List['separator']>;
	readonly unique: NonNullable<List['unique']>;

	constructor(
		value?: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		typeOptions?: TokenCollectionOptions,
	);

	constructor(value?: number); // for map method etc.
	constructor(
		value?: string | number,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		typeOptions?: TokenCollectionOptions,
	) {
		super();

		this.disallowToSurroundBySpaces = typeOptions?.disallowToSurroundBySpaces ?? false;
		this.number = typeOptions?.number;
		this.allowEmpty = typeOptions?.allowEmpty ?? this.#numberRange().min === 0;
		this.ordered = typeOptions?.ordered ?? false;
		this.unique = typeOptions?.unique ?? false;
		this.caseInsensitive = typeOptions?.caseInsensitive ?? true;
		this.conflicts = typeOptions?.conflicts ?? [];
		this.separator = typeOptions?.separator ?? 'space';

		if (typeof value === 'number') {
			this.length = value;
			return;
		}

		if (!value) {
			return;
		}

		const separators: string[] = [];
		if (this.separator === 'comma') {
			separators.push(',');
		}

		if (typeOptions?.specificSeparator != null) {
			if (typeof typeOptions.specificSeparator === 'string') {
				separators.push(typeOptions.specificSeparator);
			} else {
				separators.push(...typeOptions.specificSeparator);
			}
		}

		const chars = [...value];
		const values: string[] = [];
		let char: string | undefined;
		while ((char = chars.shift())) {
			const last = values.pop();
			if (!last) {
				values.push(char);
				continue;
			}
			const lastChar = last[0];
			if (
				lastChar &&
				!separators.includes(char) &&
				!separators.includes(lastChar) &&
				((Token.whitespace.includes(lastChar) && Token.whitespace.includes(char)) ||
					(!Token.whitespace.includes(lastChar) && !Token.whitespace.includes(char)))
			) {
				values.push(last + char);
			} else {
				values.push(last, char);
			}
		}

		let offset = 0;
		for (const v of values) {
			const token = new Token(v, offset, value, separators);
			this.push(token);
			offset += v.length;
		}
	}

	get value() {
		const value = this.map(t => t.value).join('');
		return value;
	}

	check(options: { expects?: Expect[]; ref?: string; cache?: boolean } = {}) {
		const { expects, ref } = options;

		if (this.separator !== 'space' && this.disallowToSurroundBySpaces) {
			for (const token of this) {
				if (token.type === 13) {
					return token.unmatched({
						reason: 'unexpected-space',
						ref,
						expects,
					});
				}
			}
		}

		if (this.separator === 'comma') {
			const tokensWithoutWP = this.filter(token => token.type !== Token.WhiteSpace);
			const consecutiveComma = tokensWithoutWP.getConsecutiveToken(Token.Comma);
			if (consecutiveComma) {
				return consecutiveComma.unmatched({
					reason: 'unexpected-comma',
					ref,
					expects,
				});
			}

			if (tokensWithoutWP[0] && tokensWithoutWP[0].type === Token.Comma) {
				return tokensWithoutWP[0].unmatched({
					reason: 'unexpected-comma',
					ref,
					expects,
				});
			}

			const takeTurnsError = tokensWithoutWP.takeTurns([Token.Ident, Token.Comma], Token.Ident);
			if (takeTurnsError) {
				if (takeTurnsError.unexpectedLastToken) {
					return takeTurnsError.token.unmatched({
						reason: 'extra-token',
						ref,
						expects,
					});
				} else if (takeTurnsError.token.type === takeTurnsError.expectedTokenNumber) {
					// Consecutive commas
					return takeTurnsError.token.unmatched({
						reason: 'unexpected-comma',
						ref,
						expects,
					});
				}
				return takeTurnsError.token.unmatched({
					reason: 'missing-comma',
					ref,
					expects,
					candidate: `,${takeTurnsError.token.value}`,
				});
			}
		}

		const identTokens = this.getIdentTokens();

		if (identTokens.length === 0) {
			return this.allowEmpty
				? matched()
				: unmatched(this.value, 'empty-token', {
						ref,
						expects,
					});
		}

		if (this.unique) {
			const duplicated = identTokens.getDuplicated();
			if (duplicated) {
				return duplicated.unmatched({
					partName: 'the content of the list',
					reason: 'duplicated',
					ref,
					expects,
				});
			}
		}

		const conflict = this.#findConflict(identTokens);
		if (conflict) {
			return conflict.token.unmatched({
				partName: 'the content of the list',
				reason: 'illegal-combination',
				ref,
				expects: [
					{
						type: 'common',
						value: `"${conflict.token.value}" to be absent when "${conflict.keyword}" is present`,
					},
				],
			});
		}

		// After the checks that name one token: taking a duplicate away changes the number
		const { min, max } = this.#numberRange();
		if (identTokens.length < min || max < identTokens.length) {
			const result = {
				partName: 'the content of the list',
				reason: { type: 'out-of-range-length-list', gte: min, lte: max },
				ref,
				expects,
			} as const;
			// The first item that is one too many; no item is to blame when some are missing
			return identTokens[max]?.unmatched(result) ?? unmatched(this.value, result.reason, result);
		}

		return matched();
	}

	#numberRange() {
		if (typeof this.number === 'object') {
			return this.number;
		}
		return { min: this.number === 'oneOrMore' ? 1 : 0, max: Number.POSITIVE_INFINITY };
	}

	/**
	 * Finds the first entry of `conflicts`, in the order of the entries, whose `keyword` is in the list beside one of
	 * its `with` keywords. The token reported is named as the value spells it; the keyword it conflicts with, as `with`
	 * spells it, is the first of them in the list. `check` runs this after `unique` and before `checkList` checks each
	 * token against its type, so a value gets one report: a duplicate first, then a conflict, then an unknown keyword.
	 */
	#findConflict(identTokens: readonly Readonly<Token>[]) {
		const fold = (value: string) => (this.caseInsensitive ? asciiLowerCase(value) : value);
		for (const entry of this.conflicts) {
			const token = identTokens.find(t => fold(t.value) === fold(entry.keyword));
			if (!token) {
				continue;
			}
			for (const t of identTokens) {
				if (t === token) {
					continue;
				}
				const keyword = entry.with.find(w => fold(w) === fold(t.value));
				if (keyword !== undefined) {
					return { token, keyword } as const;
				}
			}
		}
		return null;
	}

	chunk(split: number) {
		const chunks: TokenCollection[] = [];
		const tokens = this.slice();
		while (tokens.length > 0) {
			const chunkTokens = tokens.splice(0, split);
			const chunk = TokenCollection.#new(chunkTokens, this);
			chunks.push(chunk);
		}
		return chunks;
	}

	compareTokens(callback: (prev: Readonly<Token>, current: Readonly<Token>) => Readonly<Token> | null | void) {
		const _tokens = this.slice();
		let prev = _tokens.shift();
		while (prev) {
			const current = _tokens.shift();
			if (!current) {
				return;
			}
			const result = callback(prev, current);
			if (result) {
				return result;
			}
			prev = current;
		}
		return null;
	}

	divide(position: number) {
		const _a = this.slice(0, position);
		const _b = this.slice(position);
		const a = TokenCollection.#new(_a, this);
		const b = TokenCollection.#new(_b, this);
		return [a, b] as const;
	}

	eachCheck(...callbacks: readonly TokenEachCheck[]): Result {
		let headAndTail = this.headAndTail();
		let head = headAndTail.head;
		let tail = headAndTail.tail;
		let prev: Token | null = null;
		let cumulativeOffset = 0;
		let passCount = 0;
		let firstUnmatched: UnmatchedResult | null = null;
		let wait = 20;
		for (const callback of callbacks) {
			wait--;
			const result = callback.call(this, head, tail);
			if (result && !result.matched) {
				passCount += result.passCount ?? 0;
				if (prev && result.offset === 0 && result.length === 0) {
					const { offset, line, column } = Token.shiftLocation(prev, cumulativeOffset);
					firstUnmatched = firstUnmatched ?? {
						...result,
						offset,
						line,
						column,
					};
				}
				if (!prev && this.value.length === 0) {
					firstUnmatched = firstUnmatched ?? {
						...result,
						reason: 'empty-token',
						expects: undefined,
					};
				}
				switch (result.reason) {
					case 'extra-token': {
						passCount += 1;
						break;
					}
					default: {
						if (typeof result.reason !== 'string') {
							passCount += 2 * wait;
						}
					}
				}
				firstUnmatched = firstUnmatched ?? result;
			} else if (result && !firstUnmatched && result.matched) {
				return result;
			} else {
				if (head?.value && !head.matches(/^\s*$/)) {
					passCount += 4 * wait;
				}
			}
			cumulativeOffset = head?.length ?? 0;
			headAndTail = tail.headAndTail();
			prev = head;
			head = headAndTail.head;
			tail = headAndTail.tail;
		}

		if (firstUnmatched) {
			const res = {
				...firstUnmatched,
				passCount,
			};
			return res;
		}

		return matched();
	}

	filter(callback: Parameters<Array<Token>['filter']>[0]): TokenCollection {
		return TokenCollection.#new(super.filter(callback), this);
	}

	getConsecutiveToken(tokenType: number) {
		const resultToken = this.compareTokens((prev, current) => {
			if (prev.type === tokenType && current.type === tokenType) {
				return current;
			}
		});
		return resultToken ?? null;
	}

	getDuplicated() {
		const aList = this.slice();
		const bList = this.slice();
		for (const aToken of aList) {
			for (const bToken of bList) {
				if (aToken.offset === bToken.offset) {
					continue;
				}
				let a = aToken.value;
				let b = bToken.value;
				if (this.caseInsensitive) {
					a = asciiLowerCase(a);
					b = asciiLowerCase(b);
				}
				if (a === b) {
					return bToken;
				}
			}
		}
		return null;
	}

	getIdentTokens() {
		return this.filter(token => token.type === Token.Ident);
	}

	has(value: TokenValue) {
		return this.some(t => t.matches(value));
	}

	headAndTail(): { head: Token | null; tail: TokenCollection } {
		const copy = this.slice();
		const head = copy.shift();
		if (!head) {
			return { head: head ?? null, tail: TokenCollection.#new([], this) };
		}
		const tail = TokenCollection.#new(copy, this);
		return { head, tail };
	}

	search(value: TokenValue) {
		for (const token of this) {
			if (token.includes(value)) {
				return token;
			}
		}
		return null;
	}

	takeTurns(tokenNumbers: ReadonlyArray<number>, lastTokenNumber?: number) {
		const tokens = this.slice();
		for (let i = 0; i < tokens.length; i++) {
			const token = tokens[i];
			if (!token) {
				continue;
			}
			const expectedTokenNumber = tokenNumbers[i % tokenNumbers.length];
			if (token.type !== expectedTokenNumber) {
				return {
					unexpectedLastToken: false,
					expectedTokenNumber,
					token,
				};
			}
			if (lastTokenNumber != null && i === tokens.length - 1 && token.type !== lastTokenNumber) {
				return {
					unexpectedLastToken: true,
					expectedTokenNumber,
					token,
				};
			}
		}
		return null;
	}

	toJSON() {
		return this.map(t => t.toJSON());
	}
}
