import type { FixToken, PlainData } from '@markuplint/ml-config';
import type { Attr, RuleConfigValue } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { regexParser } from '@markuplint/shared';

import { matchesNamePattern, namePatternOf, namespaceKeyOf } from '../helpers.js';

import meta from './meta.js';

type PredefinedGroup = 'global' | 'event' | 'aria' | 'role' | 'data' | 'spread';

type SortOrder = 'alphabetical' | 'source-order' | string[];

type OrderEntry =
	| string
	| {
			name?: string;
			pattern?: string;
			group?: PredefinedGroup;
			order?: SortOrder;
	  };

type Value = OrderEntry[];

type Options = {
	alphabetical?: boolean;
};

interface AttrToken {
	readonly spacesBeforeName: FixToken | null;
	readonly nameNode: FixToken | null;
	readonly spacesBeforeEqual: FixToken | null;
	readonly equal: FixToken | null;
	readonly spacesAfterEqual: FixToken | null;
	readonly startQuote: FixToken | null;
	readonly valueNode: FixToken | null;
	readonly endQuote: FixToken | null;
}

/**
 * What the order reads of an attribute: the name as written (`pattern`, messages), the name the DOM
 * gives it (`namespaceKeyOf`: alphabetical order and the predefined groups, whose sets are of
 * lower-case names; the name as written for the prop of a component, which `nameKey` camelizes in
 * Vue), and whether a name of the configuration is this attribute (`isNamedBy`).
 */
type NamedAttr = Pick<Attr<RuleConfigValue, PlainData>, 'name' | 'nameKey' | 'isNamedBy'> & {
	readonly ownerElement: { readonly elementType: string };
};

interface AttrInfo {
	readonly attr: NamedAttr;
	readonly name: string;
	readonly index: number;
	readonly isSpread: boolean;
	readonly spacing: string;
	readonly content: string;
	readonly tokens: AttrToken;
	readonly scopeNode: { readonly startLine: number; readonly startCol: number; readonly raw: string } | null;
}

function compareStrings(a: string, b: string): number {
	if (a < b) {
		return -1;
	}
	if (a > b) {
		return 1;
	}
	return 0;
}

function buildAttrContent(attr: AttrToken): string {
	const parts: (FixToken | null)[] = [
		attr.nameNode,
		attr.spacesBeforeEqual,
		attr.equal,
		attr.spacesAfterEqual,
		attr.startQuote,
		attr.valueNode,
		attr.endQuote,
	];
	return parts.map(p => p?.raw ?? '').join('');
}

function getAttrRange(attrs: readonly AttrInfo[]): readonly [number, number] | null {
	if (attrs.length === 0) {
		return null;
	}
	const first = attrs[0]!;
	const last = attrs.at(-1)!;

	const firstToken = first.tokens.spacesBeforeName ?? first.tokens.nameNode;
	const lastAttr = last.tokens;
	const lastTokens: (FixToken | null)[] = [
		lastAttr.endQuote,
		lastAttr.valueNode,
		lastAttr.startQuote,
		lastAttr.spacesAfterEqual,
		lastAttr.equal,
		lastAttr.spacesBeforeEqual,
		lastAttr.nameNode,
		lastAttr.spacesBeforeName,
	];
	const lastToken = lastTokens.find(t => t != null && t.raw.length > 0);

	if (!firstToken || !lastToken) {
		return null;
	}

	return [firstToken.startOffset, lastToken.startOffset + lastToken.raw.length];
}

/**
 * The names of a predefined group of attributes: the keys of a category of the spec data, a key ending with `-*` being
 * a family of names (`msg-*`, {@link namePatternOf}), whose members it matches and which is no name itself.
 */
interface GroupNames {
	readonly exact: ReadonlySet<string>;
	readonly families: readonly string[];
}

function groupNamesOf(keys: readonly string[]): GroupNames {
	const exact = new Set<string>();
	const families: string[] = [];
	for (const key of keys) {
		const prefix = namePatternOf({ name: key });
		if (prefix === null) {
			exact.add(key);
		} else {
			families.push(prefix);
		}
	}
	return { exact, families };
}

function inGroup(names: GroupNames, attr: NamedAttr) {
	return names.exact.has(namespaceKeyOf(attr)) || names.families.some(prefix => matchesNamePattern(attr, prefix));
}

interface CompiledEntry {
	readonly entryIndex: number;
	readonly order: SortOrder;
	readonly match: (attr: NamedAttr, isSpread: boolean) => boolean;
}

function compileEntries(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	entries: readonly OrderEntry[],
	globalAttrs: GroupNames,
	eventAttrs: GroupNames,
): CompiledEntry[] {
	return entries.map((entry, entryIndex) => {
		if (typeof entry === 'string') {
			return {
				entryIndex,
				order: 'alphabetical' as const,
				match: (attr: NamedAttr) => attr.isNamedBy(entry),
			};
		}

		const order = entry.order ?? 'alphabetical';

		if (entry.name != null) {
			const entryName = entry.name;
			return {
				entryIndex,
				order,
				match: (attr: NamedAttr) => attr.isNamedBy(entryName),
			};
		}

		if (entry.pattern != null) {
			// `/pattern/flags` is read with its flags (`regexParser` of `@markuplint/shared`). A literal that
			// `RegExp` rejects throws `InvalidRegexLiteralError`: it is not caught, so that the file is
			// reported with the configuration that holds it, as every other reader of the notation does.
			let re: RegExp;
			const literal = regexParser(entry.pattern);
			if (literal) {
				re = literal;
			} else {
				try {
					// Any other string is a pattern with no flags
					re = new RegExp(entry.pattern);
				} catch {
					// Invalid regex pattern — skip this entry
					return {
						entryIndex,
						order,
						match: () => false,
					};
				}
			}
			return {
				entryIndex,
				order,
				// The name as written: the case of the name is folded only by an `i` flag of the
				// pattern. `lastIndex` is reset because a `g` / `y` flag would carry it over to the
				// next attribute.
				match: (attr: NamedAttr) => {
					re.lastIndex = 0;
					return re.test(attr.name);
				},
			};
		}

		if (entry.group != null) {
			const group = entry.group;
			const groupOrder = group === 'spread' && entry.order == null ? 'source-order' : order;
			switch (group) {
				case 'global': {
					return {
						entryIndex,
						order: groupOrder,
						match: (attr: NamedAttr) => inGroup(globalAttrs, attr),
					};
				}
				case 'event': {
					return {
						entryIndex,
						order: groupOrder,
						match: (attr: NamedAttr) => inGroup(eventAttrs, attr),
					};
				}
				case 'aria': {
					return {
						entryIndex,
						order: groupOrder,
						match: (attr: NamedAttr) => /^aria-.+$/.test(namespaceKeyOf(attr)),
					};
				}
				case 'role': {
					return {
						entryIndex,
						order: groupOrder,
						match: (attr: NamedAttr) => namespaceKeyOf(attr) === 'role',
					};
				}
				case 'data': {
					return {
						entryIndex,
						order: groupOrder,
						match: (attr: NamedAttr) => /^data-.+$/.test(namespaceKeyOf(attr)),
					};
				}
				case 'spread': {
					return {
						entryIndex,
						order: groupOrder,
						match: (_attr: NamedAttr, isSpread: boolean) => isSpread,
					};
				}
			}
		}

		return {
			entryIndex,
			order,
			match: () => false,
		};
	});
}

function matchEntry(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	compiledEntries: readonly CompiledEntry[],
	attr: NamedAttr,
	isSpread: boolean,
	fallbackIndex: number,
): { entryIndex: number; order: SortOrder } {
	for (const entry of compiledEntries) {
		if (entry.match(attr, isSpread)) {
			return { entryIndex: entry.entryIndex, order: entry.order };
		}
	}
	return { entryIndex: fallbackIndex, order: 'alphabetical' };
}

// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function compareWithinGroup(a: AttrInfo, b: AttrInfo, order: SortOrder): number {
	if (order === 'alphabetical') {
		return compareStrings(namespaceKeyOf(a.attr), namespaceKeyOf(b.attr));
	}
	if (order === 'source-order') {
		return a.index - b.index;
	}
	if (Array.isArray(order)) {
		const ai = order.findIndex(name => a.attr.isNamedBy(name));
		const bi = order.findIndex(name => b.attr.isNamedBy(name));
		const aIdx = ai === -1 ? order.length : ai;
		const bIdx = bi === -1 ? order.length : bi;
		if (aIdx !== bIdx) {
			return aIdx - bIdx;
		}
		if (ai === -1 && bi === -1) {
			return compareStrings(namespaceKeyOf(a.attr), namespaceKeyOf(b.attr));
		}
		return 0;
	}
	return 0;
}

function sortAttrs(
	attrInfos: readonly AttrInfo[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	compiledEntries: readonly CompiledEntry[],
	alphabetical: boolean,
): AttrInfo[] {
	const fallbackIndex = compiledEntries.length;

	const tagged = attrInfos.map(info => {
		const { entryIndex, order } = matchEntry(compiledEntries, info.attr, info.isSpread, fallbackIndex);
		return { info, entryIndex, order };
	});

	return tagged
		.toSorted((a, b) => {
			if (a.entryIndex !== b.entryIndex) {
				return a.entryIndex - b.entryIndex;
			}
			const isFallback = a.entryIndex === fallbackIndex;
			if (isFallback) {
				return alphabetical
					? compareStrings(namespaceKeyOf(a.info.attr), namespaceKeyOf(b.info.attr))
					: a.info.index - b.info.index;
			}
			return compareWithinGroup(a.info, b.info, a.order);
		})
		.map(t => t.info);
}

export default createRule<Value, Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultValue: [],
	defaultOptions: {
		alphabetical: true,
	},
	async verify({ document, report, t }) {
		const defs = document.specs.def?.['#globalAttrs'];
		// `#HTMLGlobalAttrs` only: framework `#extends` names are not HTML globals.
		const globalAttrs = groupNamesOf(Object.keys(defs?.['#HTMLGlobalAttrs'] ?? {}));
		const eventAttrs = groupNamesOf(Object.keys(defs?.['#GlobalEventAttrs'] ?? {}));

		let cachedValue: readonly OrderEntry[] | undefined;
		let cachedCompiled: CompiledEntry[] | undefined;

		await document.walkOn('Element', node => {
			// An attribute that a pretender made is not in the source, so it has no place in the order of it
			const attrs = node.getAttributeTokens().filter(attr => !attr.isPretended);
			if (attrs.length <= 1) {
				return;
			}

			const value = node.rule.value;
			const options = node.rule.options;
			const alphabetical = options.alphabetical ?? true;
			const ms = node.rule.severity === 'error' ? 'must' : 'should';

			const entries: readonly OrderEntry[] = value.length > 0 ? value : [];
			const isAlphabeticalOnly = entries.length === 0;

			let compiledEntries: CompiledEntry[];
			if (cachedValue === value) {
				compiledEntries = cachedCompiled!;
			} else {
				compiledEntries = compileEntries(entries, globalAttrs, eventAttrs);
				cachedValue = value;
				cachedCompiled = compiledEntries;
			}

			const attrInfos: AttrInfo[] = attrs.map((attr, i) => {
				const nameNode = attr.nameNode;
				return {
					attr,
					name: attr.name,
					index: i,
					isSpread: nameNode == null,
					spacing: attr.spacesBeforeName?.raw ?? '',
					content: buildAttrContent(attr),
					tokens: attr,
					scopeNode: nameNode ?? attr.spacesBeforeName,
				};
			});

			const sorted = isAlphabeticalOnly
				? alphabetical
					? [...attrInfos].toSorted((a, b) => compareStrings(namespaceKeyOf(a.attr), namespaceKeyOf(b.attr)))
					: attrInfos
				: sortAttrs(attrInfos, compiledEntries, alphabetical);

			// Find first violation
			for (let i = 0; i < attrInfos.length; i++) {
				if (attrInfos[i] !== sorted[i]) {
					const actual = attrInfos[i]!;
					const expected = sorted[i]!;
					const scope = expected.scopeNode;
					if (!scope) {
						continue;
					}

					report({
						scope: {
							rule: node.rule,
							startLine: scope.startLine,
							startCol: scope.startCol,
							raw: scope.raw,
						},
						message: t(
							`{0} ${ms} be before {1}`,
							`"${expected.name || '(spread)'}"`,
							`"${actual.name || '(spread)'}"`,
						),
						fix: fixer => {
							const range = getAttrRange(attrInfos);
							if (!range) {
								return [];
							}
							const newText = sorted
								.map((info, j) => {
									const spacing = attrInfos[j]!.spacing;
									return spacing + info.content;
								})
								.join('');
							return fixer.replaceRange(range, newText);
						},
					});
					break;
				}
			}
		});
	},
});
