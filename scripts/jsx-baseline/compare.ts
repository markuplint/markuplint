/**
 * Compares what two implementations of the JSX parser and of Pretenders gave for the same inputs, and sorts every
 * difference into one of eight classes, so that a report of thousands of them can be read by what they mean.
 *
 * - `lost` / `added`: something that only the one or the other has: a node, an attribute, a violation, a component.
 * - `changed`: the same thing says something else.
 * - `location`: the same thing is reported at another place.
 * - `ordering`: the same things come in another order. The order of the nodes is the order in which the rules walk, and of
 *   two attributes of one name the last wins, so an order is not a detail of the output.
 * - `resolution`: a name leads to another file or module, or to none.
 * - `error`: one of the two fails, or both do and say something else.
 * - `performance`: a figure that was measured to be higher (`perf.ts`).
 *
 * The classes say what a difference is, not whether it is right: the reference of a comparison has bugs of its own. That
 * is for whoever reads the report.
 *
 * The hard part is to say which item of one list is which of the other. A list compared by index would report every
 * item after a lost one, so the items are matched first ({@link match}), by all that they say, then by less and less,
 * and what refers to an item by its place (`parentNodeUuid`, `childNodes`) is followed through the match. A lost node is
 * then one difference, wherever it was, and one more for each node that names it as the only one of its kind: its end
 * tag as `pairNodeUuid`, it as the parent of what was in it. Those say what the nodes that are left refer to now.
 *
 * @module
 */
import type { Item, Json, Recording } from './recording.ts';

import { isTokenRecord } from './recording.ts';

/** The classes, in the order in which a report lists them. */
export const DIFFERENCE_CLASSES = [
	'lost',
	'added',
	'changed',
	'location',
	'ordering',
	'resolution',
	'error',
	'performance',
] as const;

/** What kind of difference it is. */
export type DifferenceClass = (typeof DIFFERENCE_CLASSES)[number];

/** One difference between two recordings. */
export interface Difference {
	readonly class: DifferenceClass;
	readonly input: string;
	/** What was recorded (`Recording.of`). */
	readonly of: string;
	/** The item that differs, in words. */
	readonly item?: string;
	/** The path of the field that differs. */
	readonly field?: string;
	readonly before?: Json;
	readonly after?: Json;
}

/** How the items of a recording are matched and what their fields mean. */
interface Shape {
	/** The fields that tell that two items are the same thing, from the strictest to the loosest. */
	readonly keys: readonly (readonly string[])[];
	/** The fields that say what a name leads to. */
	readonly resolution: ReadonlySet<string>;
	/** The fields that name another item of the list by its place. */
	readonly references: ReadonlySet<string>;
}

const LOCATION: ReadonlySet<string> = new Set(['offset', 'line', 'col']);

/** The field that says of a list what its items cannot, because it has only a part of them (`recordPretenders`). */
const ORDERING = 'isInOrder';

const NONE: ReadonlySet<string> = new Set();

const MLAST: Shape = {
	keys: [
		['type', 'nodeName', 'raw', 'offset'],
		['type', 'nodeName', 'raw'],
		['type', 'offset'],
	],
	resolution: NONE,
	references: new Set(['parentNodeUuid', 'parentNode', 'pairNodeUuid', 'pairNode', 'childNodes']),
};

const LINT: Shape = {
	keys: [
		['ruleId', 'message', 'raw', 'line', 'col'],
		['ruleId', 'message', 'raw'],
		['ruleId', 'line', 'col'],
		// The one item of a fix (`recordLint`)
		['name'],
	],
	resolution: NONE,
	references: NONE,
};

const PRETENDERS: Shape = {
	keys: [['selector', 'file', 'line', 'col'], ['selector', 'file'], ['selector'], ['name']],
	resolution: new Set(['file', 'filePath']),
	references: NONE,
};

const FLAGS: Shape = { keys: [['name']], resolution: NONE, references: NONE };

const IMPORTS: Shape = {
	keys: [
		['name', 'localName', 'importedName', 'source', 'type'],
		['name', 'localName', 'importedName'],
		['name', 'localName'],
	],
	resolution: new Set(['source', 'result']),
	references: NONE,
};

/** A list inside an item: the attributes of an element, the contents of a component, the violations that a fix left. */
const NESTED: Shape = {
	keys: [
		['ruleId', 'message', 'type', 'nodeName', 'element', 'name', 'raw', 'offset', 'line', 'col'],
		['ruleId', 'message', 'type', 'nodeName', 'element', 'name', 'raw'],
		['ruleId', 'type', 'nodeName', 'element', 'name'],
		['offset'],
	],
	resolution: NONE,
	references: NONE,
};

function shapeOf(of: string): Shape {
	const [name] = of.split(' ');
	switch (name) {
		case 'mlast': {
			return MLAST;
		}
		case 'lint': {
			return LINT;
		}
		case 'flags': {
			return FLAGS;
		}
		case 'analyzeImports':
		case 'resolveComponentImport':
		case 'resolveBarrelExport': {
			return IMPORTS;
		}
		default: {
			return PRETENDERS;
		}
	}
}

function isRecord(value: Json | undefined): value is Item {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function same(a: Json | undefined, b: Json | undefined): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/** The key of an item for one pass, or `null` when it has none of the fields. A token stands for its text. */
function keyOf(item: Item, fields: readonly string[]): string | null {
	const values = fields.map(field => {
		const value = item[field];
		return isTokenRecord(value) ? value[0] : value;
	});
	return values.every(value => value === undefined) ? null : JSON.stringify(values);
}

/**
 * Matches the items of two lists.
 *
 * Each pass takes the items that are left and pairs those with the same key, the first with the first, so that a list
 * with two items that say the same has them paired in their order.
 *
 * @param before - The old list
 * @param after - The new list
 * @param keys - The fields of each pass
 * @returns The place in the new list of each item of the old one that has a counterpart
 */
export function match(
	before: readonly Item[],
	after: readonly Item[],
	keys: readonly (readonly string[])[],
): Map<number, number> {
	const pairs = new Map<number, number>();
	const taken = new Set<number>();
	const passes: ((item: Item) => string | null)[] = [
		item => JSON.stringify(item),
		...keys.map(fields => (item: Item) => keyOf(item, fields)),
	];
	for (const pass of passes) {
		const waiting = new Map<string, number[]>();
		for (const [index, item] of after.entries()) {
			const key = taken.has(index) ? null : pass(item);
			if (key !== null) {
				waiting.set(key, [...(waiting.get(key) ?? []), index]);
			}
		}
		for (const [index, item] of before.entries()) {
			const key = pairs.has(index) ? null : pass(item);
			const found = key === null ? undefined : waiting.get(key)?.shift();
			if (found !== undefined) {
				pairs.set(index, found);
				taken.add(found);
			}
		}
	}
	return pairs;
}

/** What a comparison of two values found; the input and the recording are added by the caller. */
type Found = Omit<Difference, 'input' | 'of'>;

function describeItem(item: Item): string {
	const name = ['type', 'ruleId', 'nodeName', 'selector', 'localName', 'name', 'importedName']
		.map(key => item[key])
		.filter(value => typeof value === 'string')
		.join(' ');
	const raw = typeof item.raw === 'string' ? ` ${JSON.stringify(item.raw.slice(0, 40))}` : '';
	const file = typeof item.file === 'string' ? ` in ${item.file}` : '';
	const at = typeof item.line === 'number' ? ` at ${item.line}:${String(item.col)}` : '';
	return `${name}${raw}${file}${at}`.trim() || JSON.stringify(item).slice(0, 60);
}

/**
 * What a reference of the old list is in the new one: `undefined` when the item is lost, and the value itself when it is
 * no reference to an item (`null`, or a node that is not in the list and is written where it is).
 */
type Follow = (value: Json) => Json | undefined;

/** The place that a reference (`#3`) names, or `null` for a value that is none. */
function placeOf(value: Json): number | null {
	const place = typeof value === 'string' ? /^#(?<place>\d+)$/.exec(value)?.groups?.place : undefined;
	return place === undefined ? null : Number(place);
}

function compareReferences(
	field: string,
	before: Json | undefined,
	after: Json | undefined,
	follow: Follow,
	isMatched: (value: Json) => boolean,
): Found[] {
	if (Array.isArray(before) && Array.isArray(after)) {
		// What is lost or added is reported as an item of the list; here it is only a consequence.
		const old = (before as readonly Json[]).map(value => follow(value)).filter(value => value !== undefined);
		const now = (after as readonly Json[]).filter(value => isMatched(value));
		if (same(old, now)) {
			return [];
		}
		const isMoved = same(sorted(old), sorted(now));
		return [{ class: isMoved ? 'ordering' : 'changed', field, before, after }];
	}
	const followed = before === undefined ? undefined : follow(before);
	const isLost = before !== undefined && followed === undefined;
	return !isLost && same(followed, after) ? [] : [difference('changed', field, before, after)];
}

function sorted(values: readonly Json[]): string[] {
	return values.map(value => JSON.stringify(value)).toSorted();
}

function difference(name: DifferenceClass, field: string, before: Json | undefined, after: Json | undefined): Found {
	return {
		class: name,
		field,
		...(before === undefined ? {} : { before }),
		...(after === undefined ? {} : { after }),
	};
}

function compareValues(path: string, before: Json | undefined, after: Json | undefined, shape: Shape): Found[] {
	if (same(before, after)) {
		return [];
	}
	if (isTokenRecord(before) && isTokenRecord(after)) {
		const [oldRaw, ...oldPlace] = before;
		const [newRaw, ...newPlace] = after;
		return [
			...(oldRaw === newRaw ? [] : [difference('changed', `${path}.raw`, oldRaw, newRaw)]),
			...(same(oldPlace, newPlace) ? [] : [difference('location', path, oldPlace, newPlace)]),
		];
	}
	if (Array.isArray(before) && Array.isArray(after)) {
		const items = (list: readonly Json[]) => list.map(item => (isRecord(item) ? item : { value: item }));
		return compareLists(items(before), items(after), { ...NESTED, resolution: shape.resolution }).map(found => ({
			...found,
			// The item of the outer list is what the report names
			item: undefined,
			field: found.field === undefined ? path : `${path}.${found.field}`,
		}));
	}
	if (isRecord(before) && isRecord(after)) {
		return compareFields(before, after, shape, path);
	}
	const field = path.slice(path.lastIndexOf('.') + 1);
	return [difference(classOf(field, shape), path, before, after)];
}

function classOf(field: string, shape: Shape): DifferenceClass {
	if (field === ORDERING) {
		return 'ordering';
	}
	return LOCATION.has(field) ? 'location' : shape.resolution.has(field) ? 'resolution' : 'changed';
}

function compareFields(before: Item, after: Item, shape: Shape, path = ''): Found[] {
	const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
	return [...fields]
		.filter(field => path !== '' || !shape.references.has(field))
		.flatMap(field => compareValues(path === '' ? field : `${path}.${field}`, before[field], after[field], shape));
}

function compareLists(before: readonly Item[], after: readonly Item[], shape: Shape): Found[] {
	const pairs = match(before, after, shape.keys);
	const matched = new Set(pairs.values());
	const follow: Follow = value => {
		const place = placeOf(value);
		if (place === null) {
			return value;
		}
		const counterpart = pairs.get(place);
		return counterpart === undefined ? undefined : `#${counterpart}`;
	};
	const isMatched = (value: Json) => {
		const place = placeOf(value);
		return place === null || matched.has(place);
	};

	const found: Found[] = [];
	for (const [index, item] of before.entries()) {
		const counterpart = after[pairs.get(index) ?? -1];
		if (!counterpart) {
			found.push({ class: 'lost', item: describeItem(item), before: item });
			continue;
		}
		const differences = [
			...compareFields(item, counterpart, shape),
			...[...shape.references].flatMap(field =>
				item[field] === undefined && counterpart[field] === undefined
					? []
					: compareReferences(field, item[field], counterpart[field], follow, isMatched),
			),
		];
		found.push(...differences.map(value => ({ ...value, item: describeItem(item) })));
	}
	for (const [index, item] of after.entries()) {
		if (!matched.has(index)) {
			found.push({ class: 'added', item: describeItem(item), after: item });
		}
	}
	// The pairs are in the order in which the passes found them
	const moved = firstMoved([...pairs].toSorted(([a], [b]) => a - b).map(([, place]) => place));
	if (moved !== null) {
		found.push({ class: 'ordering', item: describeItem(after[moved] ?? {}) });
	}
	return found;
}

/** The first of the places that comes after a later one, or `null` when they only go up. */
function firstMoved(places: readonly number[]): number | null {
	let last = -1;
	for (const place of places) {
		if (place < last) {
			return place;
		}
		last = place;
	}
	return null;
}

function compareErrors(before: Item | undefined, after: Item | undefined): Found[] {
	if (same(before, after)) {
		return [];
	}
	return [
		{
			class: 'error',
			...(before === undefined ? {} : { before }),
			...(after === undefined ? {} : { after }),
		},
	];
}

/**
 * Compares the recordings of two implementations.
 *
 * @param before - What the reference gave
 * @param after - What the other gave
 * @returns Every difference, in the order of the inputs
 */
export function compareRecordings(before: readonly Recording[], after: readonly Recording[]): Difference[] {
	const nameOf = ({ input, of }: Recording) => JSON.stringify([input, of]);
	const counterparts = new Map(after.map(recording => [nameOf(recording), recording]));
	const known = new Set(before.map(recording => nameOf(recording)));
	return [
		...before.flatMap(old => {
			const { input, of } = old;
			const now = counterparts.get(nameOf(old));
			if (!now) {
				return [{ class: 'lost' as const, input, of }];
			}
			const found =
				old.error || now.error
					? compareErrors(old.error, now.error)
					: compareLists(old.items, now.items, shapeOf(of));
			return found.map(value => ({ input, of, ...value }));
		}),
		...after
			.filter(recording => !known.has(nameOf(recording)))
			.map(({ input, of }) => ({ class: 'added' as const, input, of })),
	];
}

/**
 * Counts the differences of each class.
 *
 * @param differences - The differences
 * @returns The count of every class, zero included: a class that is not in a report could be one that was not looked for
 */
export function countByClass(differences: readonly Difference[]): Record<DifferenceClass, number> {
	const counts = Object.fromEntries(DIFFERENCE_CLASSES.map(name => [name, 0])) as Record<DifferenceClass, number>;
	for (const { class: name } of differences) {
		counts[name]++;
	}
	return counts;
}

/**
 * Writes the differences for a reader: the counts, then a line for each, by class.
 *
 * @param differences - The differences
 * @returns The report
 */
export function renderDifferences(differences: readonly Difference[]): string {
	const counts = countByClass(differences);
	const lines = DIFFERENCE_CLASSES.flatMap(name =>
		differences
			.filter(value => value.class === name)
			.map(({ input, of, item, field, before, after }) => {
				const isWhole = field === undefined && (name === 'lost' || name === 'added');
				const values =
					isWhole || (before === undefined && after === undefined)
						? undefined
						: `${JSON.stringify(before) ?? 'none'} → ${JSON.stringify(after) ?? 'none'}`;
				const place = field === undefined || values === undefined ? (field ?? values) : `${field}: ${values}`;
				return `[${name}] ${[JSON.stringify(input).slice(1, -1), of, item, place].filter(Boolean).join(' — ')}`;
			}),
	);
	return [DIFFERENCE_CLASSES.map(name => `${name}: ${counts[name]}`).join(', '), ...lines].join('\n');
}
