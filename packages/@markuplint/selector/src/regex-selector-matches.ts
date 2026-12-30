import { InvalidRegexLiteralError, regexParser } from '@markuplint/shared';

/**
 * The regular expression of each field, compiled once: a selector is matched for every node and
 * attribute of a document. The key is the field with `ignoreCase`. What `RegExp` rejects is not stored, so
 * it throws on every call.
 */
const compiled = new Map<string, RegExp>();

function compile(reg: string, ignoreCase: boolean) {
	const key = `${ignoreCase ? 'i' : '-'}${reg}`;
	let regex = compiled.get(key);
	if (!regex) {
		const literal = regexParser(reg);
		regex = literal
			? new RegExp(
					literal.source,
					ignoreCase && !literal.flags.includes('i') ? `${literal.flags}i` : literal.flags,
				)
			: compileWhole(reg, ignoreCase);
		compiled.set(key, regex);
	}
	return regex;
}

function compileWhole(pattern: string, ignoreCase: boolean) {
	try {
		return new RegExp(`^${pattern.trim()}$`, ignoreCase ? 'i' : undefined);
	} catch (error: unknown) {
		// The fault of the configuration, as a literal that `regexParser` reads is: not a fatal error
		if (error instanceof SyntaxError) {
			throw new InvalidRegexLiteralError(pattern, { cause: error });
		}
		throw error;
	}
}

/**
 * What may be beside a text that is known, one for each kind that `^`, `$`, `\b` and `\B` tell apart: nothing, a character of
 * a word, another character, and a line break.
 */
const NEIGHBORS = ['', 'a', '-', '\n'];

const LOOKAROUND = /\(\?<?[!=]/;

/**
 * As {@link regexSelectorMatches}, for a value of which only some texts are known. It matches where the pattern is found in
 * one of them whatever is beside it. A pattern that looks around, and one with a capture that ends where the text does, are
 * not known to match.
 *
 * @param reg - The field of `regexSelector`
 * @param texts - The texts before, between and after the parts that are not known
 * @param ignoreCase - Whether to match without regard to case
 * @returns The captures, or `null` when the texts do not decide that it matches
 * @throws {InvalidRegexLiteralError} When the field is not a regular expression that `RegExp` accepts
 */
export function regexSelectorMatchesKnownTexts(reg: string, texts: readonly string[], ignoreCase: boolean) {
	const regex = compile(reg, ignoreCase);
	if (LOOKAROUND.test(regex.source)) {
		return null;
	}
	// What the pattern has not asked of the neighbors of a match cannot undo it
	const asksBefore = regex.sticky || /\^|\\b/i.test(regex.source);
	const asksAfter = /\$|\\b/i.test(regex.source);
	for (const [i, text] of texts.entries()) {
		const isFirst = i === 0;
		const isLast = i === texts.length - 1;
		const isFoundIn = (before: string, after: string) => {
			regex.lastIndex = 0;
			const matched = regex.exec(before + text + after);
			if (!matched) {
				return false;
			}
			const start = matched.index - before.length;
			const end = start + matched[0].length;
			const margin = matched.length > 1 ? 1 : 0;
			return start >= (isFirst ? 0 : margin) && end <= text.length - (isLast ? 0 : margin);
		};
		const befores = isFirst || !asksBefore ? [''] : NEIGHBORS;
		const afters = isLast || !asksAfter ? [''] : NEIGHBORS;
		if (befores.every(before => afters.every(after => isFoundIn(before, after)))) {
			return regexSelectorMatches(reg, text, ignoreCase);
		}
	}
	return null;
}

/**
 * Matches `raw` against a `regexSelector` field (`nodeName`, `attrName`, `attrValue`).
 *
 * A string in the form of a regular expression literal (`/^x/s`, read by `regexParser` of
 * `@markuplint/shared`) is that regular expression with the flags it is written with. Any other string
 * is a pattern of the whole `raw`. With `ignoreCase`, `i` is added to the flags that are written.
 *
 * @param reg - The field of `regexSelector`
 * @param raw - The name or the value to match
 * @param ignoreCase - Whether to match without regard to case
 * @returns The captures (`$0`, `$1`, ... and the named groups), or `null` when it does not match
 * @throws {InvalidRegexLiteralError} When the field is not a regular expression that `RegExp` accepts
 */
export function regexSelectorMatches(reg: string | undefined, raw: string, ignoreCase: boolean) {
	if (!reg) {
		return null;
	}

	const res: Record<string, string> = {};
	const regex = compile(reg, ignoreCase);
	// A `g` or `y` flag would carry `lastIndex` over to the next call
	regex.lastIndex = 0;
	const matched = regex.exec(raw);
	if (!matched) {
		return null;
	}
	for (const [i, val] of matched.entries()) res[`$${i}`] = val;
	return {
		...res,
		...matched.groups,
	};
}
