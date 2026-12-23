type Tokenizer = {
	readonly rawCode: string;
	tokenize: (...args: any[]) => any;
};

/**
 * Counts the characters that the parsers of a class tokenize, to tell whether a parser of a language that has code of
 * another one (Pug, Markdown) reads its source once or again for each part.
 *
 * @param prototype - The prototype of the parser class of the embedded code
 * @param run - Parses a source
 * @returns The number of the characters of the codes given to the tokenizer, one after another
 */
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
export function countTokenizedCharacters(prototype: Tokenizer, run: () => void): number {
	let characters = 0;
	const { tokenize } = prototype;
	prototype.tokenize = function (this: Tokenizer, ...args: any[]) {
		characters += this.rawCode.length;
		return tokenize.apply(this, args);
	};
	try {
		run();
	} finally {
		prototype.tokenize = tokenize;
	}
	return characters;
}
