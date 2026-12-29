import type { TagRule } from './types.js';
import type { PermittedContentPattern } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

type Pattern = ReadonlyDeep<PermittedContentPattern>;

const cache = new WeakMap<readonly TagRule[], readonly TagRule[]>();

/** The normalized rules by what they are written as: the setting of each element may be an object of its own */
const sameRules = new Map<string, readonly TagRule[]>();

/**
 * Reads a branch of a `choice` that is written as an entry (`{ "choice": [{ "require": "a" }, { "require": "b" }] }`) as the
 * array that has the entry alone, which is the one form that the content models of the spec have and that every reader of a
 * model knows.
 *
 * @param rules - The tag rules as the user writes them
 * @returns The tag rules in the form of the spec, the same object for the same rules
 */
export function normalizeTagRules(rules: readonly TagRule[]): readonly TagRule[] {
	let normalized = cache.get(rules);
	if (!normalized) {
		const key = JSON.stringify(rules);
		normalized = sameRules.get(key) ?? normalizeRules(rules);
		sameRules.set(key, normalized);
		cache.set(rules, normalized);
	}
	return normalized;
}

function normalizeRules(rules: readonly TagRule[]): readonly TagRule[] {
	return rules.map(rule => ({
		...rule,
		contents: normalizeContents(rule.contents),
		...(rule.conditional && {
			conditional: rule.conditional.map(({ condition, contents }) => ({
				condition,
				contents: normalizeContents(contents),
			})),
		}),
	}));
}

function normalizeContents(contents: TagRule['contents']): TagRule['contents'] {
	return Array.isArray(contents) ? contents.map((entry: Pattern) => normalizeEntry(entry)) : contents;
}

function normalizeEntry(entry: Pattern): Pattern {
	return Object.fromEntries(
		Object.entries(entry).map(([key, value]: [string, unknown]) => {
			if (!Array.isArray(value)) {
				return [key, value];
			}
			if (key === 'choice') {
				return [key, value.map((branch: Pattern | readonly Pattern[]) => [branch].flat().map(normalizeEntry))];
			}
			return [
				key,
				value.map((item: string | Pattern) => (typeof item === 'string' ? item : normalizeEntry(item))),
			];
		}),
	) as Pattern;
}
