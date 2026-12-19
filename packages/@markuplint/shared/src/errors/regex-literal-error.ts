/**
 * Thrown by `regexParser` when a string in the form of a regular expression literal
 * (`/pattern/flags`) is not one that `RegExp` accepts: a pattern that does not compile (`/[/`) or flags
 * that cannot be combined (`/a/gg`, `/a/uv`).
 *
 * The literal is what a user wrote in a configuration (a `parser` key, a rule option, a
 * `regexSelector`, ...), so this is not a bug of markuplint: it is not a `SyntaxError`, which
 * {@link isFatalError} takes for one. `cause` is the `SyntaxError` of `RegExp`.
 */
export class InvalidRegexLiteralError extends Error {
	name = 'InvalidRegexLiteralError';

	/** The string as the user wrote it, `/pattern/flags`. */
	literal: string;

	/**
	 * @param literal - The string as the user wrote it
	 * @param options - `cause`: the `SyntaxError` that `RegExp` threw
	 */
	constructor(literal: string, options?: ErrorOptions) {
		const reason = options?.cause instanceof Error ? `: ${options.cause.message}` : '';
		super(`Invalid regular expression literal "${literal}"${reason}`, options);
		this.literal = literal;
	}
}
