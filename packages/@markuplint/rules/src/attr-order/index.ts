import type { FixToken } from '@markuplint/ml-config';
import type { Attr, FlatBranch } from '@markuplint/ml-core';

import { createRule, endsInAnotherFlatBranch, getFlatBranchesIn, mayBeRenderedTogether } from '@markuplint/ml-core';
import { asciiLowerCase, regexParser } from '@markuplint/shared';

import { isEndOfAttr, matchesNamePattern, namePatternOf, namespaceKeyOf } from '../helpers.js';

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
 * What the order reads of an attribute: the name that it resolves to (`name`: `pattern`, messages; `onclick` for the
 * `@click` of Vue, and as written for any other), the name as written (`nameNode`: {@link matchEntry}), the name the DOM
 * gives it (`namespaceKeyOf`: alphabetical order and the predefined groups, whose sets are of
 * lower-case names; the name as written for the prop of a component, which `nameKey` camelizes in
 * Vue), and whether a name of the configuration is this attribute (`isNamedBy`).
 */
type NamedAttr = Pick<Attr<Value, Options>, 'name' | 'nameKey' | 'isNamedBy' | 'isPrefixedBy' | 'isWrittenAs'> & {
	readonly nameNode: { readonly raw: string } | null;
	readonly ownerElement: { readonly elementType: string };
};

interface AttrInfo {
	readonly attr: Attr<Value, Options>;
	readonly name: string;
	readonly index: number;
	readonly isSpread: boolean;
	/** `null` for a spread attribute, which has no name */
	readonly written: ReturnType<typeof getWritten>;
	/** Whether which one wins depends on the order of it and another attribute */
	readonly isOrderSensitive: boolean;
	/** The innermost branch of a template language that it is in and the element is not */
	readonly branch: FlatBranch | null;
	readonly scopeNode: { readonly startLine: number; readonly startCol: number; readonly raw: string };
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

/**
 * The attribute as it is written, from its name to the end of its value.
 *
 * @returns The place and the text, or `null` for a spread attribute, which has no name
 */
function getWritten(attr: AttrToken): { readonly startOffset: number; readonly raw: string } | null {
	const tokens = [
		attr.nameNode,
		attr.spacesBeforeEqual,
		attr.equal,
		attr.spacesAfterEqual,
		attr.startQuote,
		attr.valueNode,
		attr.endQuote,
	].filter(token => token !== null && token.raw !== '');
	const first = tokens[0];
	return first ? { startOffset: first.startOffset, raw: tokens.map(token => token!.raw).join('') } : null;
}

/**
 * Whether one of two attributes of one name is in a branch that the other is not in. Which one the element gets depends on
 * their order, so neither is moved (`<% if (a) { %> id="a" <% } %> id="b"`).
 */
function isRepeatedInAnotherBranch(info: AttrInfo, attrs: readonly AttrInfo[]) {
	const key = info.attr.duplicateKey;
	return key !== null && attrs.some(other => other.branch !== info.branch && other.attr.duplicateKey === key);
}

/**
 * Sorts the attributes as far as it does not change what the element has. What is between them (white space, a comment,
 * the code of a template language) stays, and so does an attribute that would go over a spread attribute, as the later of
 * the two wins (`{...props} id="a"`), or into or out of a branch of a template language
 * (`<% if (a) { %> id="a" <% } %>`). Two attributes of one name keep their order.
 *
 * @param source - The source of the document
 * @param attrs - The attributes, in the order of the source
 * @param sorted - The attributes in the order of the rule
 * @returns The range to replace and its text, or `null` when no attribute can be moved
 */
function rearrange(
	source: string,
	attrs: readonly AttrInfo[],
	sorted: readonly AttrInfo[],
): { readonly range: readonly [number, number]; readonly text: string } | null {
	const placeOf = new Map(
		attrs.map((info, index) => {
			const spreads = attrs.slice(0, index).filter(({ isOrderSensitive }) => isOrderSensitive).length;
			return [info, { spreads, branch: info.branch }] as const;
		}),
	);
	const isFixed = (info: AttrInfo) =>
		!info.written ||
		info.isOrderSensitive ||
		isRepeatedInAnotherBranch(info, attrs) ||
		endsInAnotherFlatBranch(info.attr);
	const rest = sorted.filter(info => !isFixed(info));
	const arranged = attrs.map(info => {
		if (isFixed(info)) {
			return info;
		}
		const place = placeOf.get(info)!;
		const index = rest.findIndex(other => {
			const otherPlace = placeOf.get(other)!;
			return otherPlace.spreads === place.spreads && otherPlace.branch === place.branch;
		});
		return rest.splice(index, 1)[0]!;
	});

	const first = arranged.findIndex((info, index) => info !== attrs[index]);
	if (first === -1) {
		return null;
	}
	const last = arranged.findLastIndex((info, index) => info !== attrs[index]);
	const start = attrs[first]!.written!.startOffset;
	let offset = start;
	let text = '';
	for (let index = first; index <= last; index++) {
		const { written } = attrs[index]!;
		if (written) {
			const { attr, written: moved } = arranged[index]!;
			text += source.slice(offset, written.startOffset) + moved!.raw;
			offset = written.startOffset + written.raw.length;
			// Only a quotation mark ends an attribute without white space (`<img src=a alt="b"/>`)
			if (arranged[index] !== attrs[index] && !attr.endQuote?.raw && !isEndOfAttr(attr.ownerElement, offset)) {
				text += ' ';
			}
		}
	}
	return { range: [start, offset], text };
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
	/** Whether the entry is the very name that a directive is written with (`:title`) */
	readonly namesWritten?: (attr: NamedAttr) => boolean;
	/** Whether the name as written is of the entry, for an attribute that resolves to another name */
	readonly matchWritten?: (attr: NamedAttr, written: string) => boolean;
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
				namesWritten: (attr: NamedAttr) => attr.isWrittenAs(entry),
			};
		}

		const order = entry.order ?? 'alphabetical';

		if (entry.name != null) {
			const entryName = entry.name;
			return {
				entryIndex,
				order,
				match: (attr: NamedAttr) => attr.isNamedBy(entryName),
				namesWritten: (attr: NamedAttr) => attr.isWrittenAs(entryName),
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
			// The case of the name is folded only by an `i` flag of the pattern. `lastIndex` is reset
			// because a `g` / `y` flag would carry it over to the next test.
			const test = (name: string) => {
				re.lastIndex = 0;
				return re.test(name);
			};
			return {
				entryIndex,
				order,
				match: (attr: NamedAttr) => test(attr.name),
				matchWritten: (_attr: NamedAttr, written: string) => test(written),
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
						matchWritten: (attr: NamedAttr) => attr.isPrefixedBy('data-'),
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

function ordersSpread(entries: readonly OrderEntry[]) {
	return entries.some(entry => typeof entry === 'object' && entry.group === 'spread');
}

/**
 * The entry of an attribute, in this order:
 *
 * 1. The one that is the name that a directive is written with (`:title` of Vue), as `createNameOptionLookup` does
 * 2. The first that the name that it resolves to is of (`onclick` for `@click`)
 * 3. The first that the name as written is of
 *
 * 2 and 3 are not one step: `/^(?!on)/`, which leaves event handlers out, would take `@click` in.
 */
function matchEntry(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	compiledEntries: readonly CompiledEntry[],
	attr: NamedAttr,
	isSpread: boolean,
	fallbackIndex: number,
): { entryIndex: number; order: SortOrder; byWrittenName: boolean } {
	const named = compiledEntries.find(entry => entry.namesWritten?.(attr));
	if (named) {
		return { entryIndex: named.entryIndex, order: named.order, byWrittenName: true };
	}
	const resolved = compiledEntries.find(entry => entry.match(attr, isSpread));
	if (resolved) {
		return { entryIndex: resolved.entryIndex, order: resolved.order, byWrittenName: false };
	}
	const written = attr.nameNode?.raw;
	if (written && written !== attr.name) {
		const byWritten = compiledEntries.find(entry => entry.matchWritten?.(attr, written));
		if (byWritten) {
			return { entryIndex: byWritten.entryIndex, order: byWritten.order, byWrittenName: true };
		}
	}
	return { entryIndex: fallbackIndex, order: 'alphabetical', byWrittenName: false };
}

interface PlacedAttr {
	readonly info: AttrInfo;
	readonly entryIndex: number;
	readonly order: SortOrder;
	/** The name of the alphabetical order: the one by which the attribute is of its entry */
	readonly sortKey: string;
}

/** The place in an `order` array: that of the name as written, and otherwise that of the name in the DOM */
function placeIn(order: readonly string[], attr: NamedAttr): number {
	const written = order.findIndex(name => attr.isWrittenAs(name));
	const index = written === -1 ? order.findIndex(name => attr.isNamedBy(name)) : written;
	return index === -1 ? order.length : index;
}

// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function compareWithinGroup(a: PlacedAttr, b: PlacedAttr, order: SortOrder): number {
	if (order === 'alphabetical') {
		return compareStrings(a.sortKey, b.sortKey);
	}
	if (order === 'source-order') {
		return a.info.index - b.info.index;
	}
	if (Array.isArray(order)) {
		const aIdx = placeIn(order, a.info.attr);
		const bIdx = placeIn(order, b.info.attr);
		if (aIdx !== bIdx) {
			return aIdx - bIdx;
		}
		return aIdx === order.length ? compareStrings(a.sortKey, b.sortKey) : 0;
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

	const tagged = attrInfos.map((info): PlacedAttr => {
		const { attr, isSpread } = info;
		const { entryIndex, order, byWrittenName } = matchEntry(compiledEntries, attr, isSpread, fallbackIndex);
		const written = byWrittenName ? attr.nameNode?.raw : undefined;
		return {
			info,
			entryIndex,
			order,
			sortKey: written === undefined ? namespaceKeyOf(attr) : asciiLowerCase(written),
		};
	});

	return tagged
		.toSorted((a, b) => {
			if (a.entryIndex !== b.entryIndex) {
				return a.entryIndex - b.entryIndex;
			}
			const isFallback = a.entryIndex === fallbackIndex;
			if (isFallback) {
				return alphabetical ? compareStrings(a.sortKey, b.sortKey) : a.info.index - b.info.index;
			}
			return compareWithinGroup(a, b, a.order);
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
			const allAttrs = node.getAttributeTokens().filter(attr => !attr.isPretended);
			if (allAttrs.length <= 1) {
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

			const all: AttrInfo[] = allAttrs.map((attr, i) => ({
				attr,
				name: attr.name,
				index: i,
				isSpread: attr.nameNode == null,
				written: attr.nameNode ? getWritten(attr) : null,
				isOrderSensitive: attr.isSpread === true && !attr.spreadOverridesWritten,
				branch: getFlatBranchesIn(attr, node).at(-1) ?? null,
				scopeNode: attr.nameNode ?? attr,
			}));
			// The order of a spread attribute, which has no name, is only what the configuration says of it
			const attrInfos = ordersSpread(entries) ? all : all.filter(({ isSpread }) => !isSpread);

			const sorted = isAlphabeticalOnly
				? alphabetical
					? [...attrInfos].toSorted((a, b) => compareStrings(namespaceKeyOf(a.attr), namespaceKeyOf(b.attr)))
					: attrInfos
				: sortAttrs(attrInfos, compiledEntries, alphabetical);

			// The name that put the attribute where it is
			const nameOf = ({ attr, name, isSpread }: AttrInfo) =>
				matchEntry(compiledEntries, attr, isSpread, compiledEntries.length).byWrittenName
					? (attr.nameNode?.raw ?? name)
					: name;

			const position = new Map(sorted.map((info, i) => [info, i]));
			for (const actual of attrInfos) {
				// The first of those after it that should be before it, in the same render
				const expected = attrInfos
					.slice(attrInfos.indexOf(actual) + 1)
					.filter(
						info =>
							position.get(info)! < position.get(actual)! &&
							(info.branch === actual.branch || mayBeRenderedTogether(info.attr, actual.attr)),
					)
					.toSorted((a, b) => position.get(a)! - position.get(b)!)[0];
				if (!expected) {
					continue;
				}
				const { startLine, startCol, raw } = expected.scopeNode;
				report({
					scope: { rule: node.rule, startLine, startCol, raw },
					message: t(`{0} ${ms} be before {1}`, `"${nameOf(expected)}"`, `"${nameOf(actual)}"`),
					fix: fixer => {
						const arranged = rearrange(document.raw, all, sorted);
						return arranged ? fixer.replaceRange(arranged.range, arranged.text) : [];
					},
				});
				break;
			}
		});
	},
});
