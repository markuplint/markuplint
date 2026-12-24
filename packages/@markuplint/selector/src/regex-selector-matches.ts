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
