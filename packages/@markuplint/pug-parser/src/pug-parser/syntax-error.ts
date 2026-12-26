import lexer from 'pug-lexer';

type Place = { readonly line: number; readonly column: number };

/** What the types of pug-lexer do not have */
interface LexerInstance {
	/** What is not read yet */
	readonly input: string;
	readonly lineno: number;
	readonly colno: number;
	getTokens(): lexer.Token[];
}

const BaseLexer = (lexer as unknown as { readonly Lexer: new (pug: string, options?: object) => LexerInstance }).Lexer;

/**
 * The lexer of pug-lexer, whose errors all have a position. It throws an error of JavaScript, or one of character-parser,
 * without one for some syntax errors. Those get the place where it stopped. What is in `#[…]` is read by a lexer
 * of its own, which pug-lexer makes of the same class, so that the place is one in there.
 *
 * The `catch` does not use `isFatalError`: what the library throws for the code of the author may be a `TypeError` or a
 * `SyntaxError`. It wraps the library alone, and throws in every case.
 */
class Lexer extends BaseLexer {
	getTokens() {
		try {
			return super.getTokens();
		} catch (error) {
			// `id` of pug-lexer reads the first character of the name for its message, and there may be none
			const isWithoutId = error instanceof TypeError && /^#(?:\n|$)/.test(this.input);
			throw toPugError(
				error,
				{ line: this.lineno, column: this.colno },
				isWithoutId ? '"" is not a valid ID.' : null,
			);
		}
	}
}

/**
 * What the default function of pug-lexer does, but for the position of the errors ({@link Lexer}).
 *
 * @see https://github.com/pugjs/pug/blob/master/packages/pug-lexer/index.js#lex
 * @param pug - The code of a template
 * @returns Its tokens
 */
export function readTokens(pug: string): lexer.Token[] {
	// The keys whose value is `undefined` are to be dropped
	// eslint-disable-next-line unicorn/prefer-structured-clone
	return JSON.parse(JSON.stringify(new Lexer(pug).getTokens()));
}

/**
 * Runs pug-parser, which throws an error of JavaScript without a position for `a: .`: it makes no node of a `.`
 * that no text follows, and then asks for the type of the node. The error gets the place of the token that was read last.
 *
 * The `catch` does not use `isFatalError`, as that of {@link Lexer}.
 *
 * @param run - Runs the library
 * @param getLastToken - Gives the token that it has read last
 * @returns What it gives
 */
export function runParser<T>(run: () => T, getLastToken: () => lexer.Token): T {
	try {
		return run();
	} catch (error) {
		const token = getLastToken();
		const isWithoutText = error instanceof TypeError && token.type === 'dot';
		throw toPugError(error, token.loc.start, isWithoutText ? 'A text block is expected after ".".' : null);
	}
}

/**
 * @param error - What a library has thrown
 * @param place - Where it was in the code
 * @param message - What is wrong in the code, or `null` when only the error tells
 * @returns The error itself when it is one that `pug-error` has made, and otherwise one with the same properties, but for
 *   `src`: the whole code is not known here
 */
function toPugError(error: unknown, place: Place, message: string | null): unknown {
	if (!(error instanceof Error) || 'msg' in error) {
		return error;
	}
	// The messages of character-parser, and of what pug-lexer asserts, are about the code
	const isOfCode = 'code' in error;
	const msg = message ?? (isOfCode ? error.message : `${error.name}: ${error.message}`);
	return Object.assign(new Error(msg, { cause: error }), { msg, ...place });
}
