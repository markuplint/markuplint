/**
 * What an implementation of the JSX parser and of Pretenders gives for an input, as data that can be written to a file,
 * read back and compared (`compare.ts`).
 *
 * A recording leaves out nothing that a consumer can see, but for what is another value in each run: a UUID is replaced
 * by the place of the node that it names (`#3` is the fourth node of the list), and the directory of the checkout by
 * nothing. A field that is not known here is recorded as it is, so that one that an implementation adds, or that a
 * later version of the tree has, is a difference and not an omission.
 *
 * @module
 */
import type { MLASTDocument } from '@markuplint/ml-ast';

/** A value that JSON can hold. */
export type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

/** One thing of a recording: a node, a violation, a component, an import. */
export type Item = Readonly<Record<string, Json>>;

/** What one function gave for one input. */
export interface Recording {
	/** The path of the file, or the code itself for a snippet. */
	readonly input: string;
	/** What was recorded: `mlast`, `lint`, or the name of a function of `@markuplint/pretenders`. */
	readonly of: string;
	readonly items: readonly Item[];
	/** The error, when the function threw. */
	readonly error?: Item;
}

/** A piece of the source and where it is: `[raw, offset, line, col]`. */
export type TokenRecord = readonly [raw: string, offset: number, line: number, col: number];

const TOKEN_KEYS = ['col', 'line', 'offset', 'raw', 'uuid'].join(',');

/** The fields that identify a node come first, so that a line of a file is read from the left. */
const LEADING_KEYS = ['type', 'nodeName', 'ruleId', 'selector', 'localName', 'name', 'raw', 'offset', 'line', 'col'];

/**
 * Tells a token of a recording from a list.
 *
 * @param value - A value of a recording
 * @returns `true` for a {@link TokenRecord}
 */
export function isTokenRecord(value: Json | undefined): value is TokenRecord {
	return (
		Array.isArray(value) &&
		value.length === 4 &&
		typeof value[0] === 'string' &&
		value.slice(1).every(item => typeof item === 'number')
	);
}

function rank(key: string): number {
	const at = LEADING_KEYS.indexOf(key);
	return at === -1 ? LEADING_KEYS.length : at;
}

function entriesInOrder(value: object): [string, unknown][] {
	return Object.entries(value).toSorted(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

function isUuid(value: unknown): value is string {
	return typeof value === 'string' && value !== '';
}

/**
 * A value of the tree without its UUIDs. `places` has the place of each node of the list by its UUID, and `uuids` gets
 * every UUID, or `null` for something of the tree that has none.
 */
function withoutUuids(value: unknown, places: ReadonlyMap<string, number>, uuids: (string | null)[]): Json {
	if (Array.isArray(value)) {
		return value.map(item => withoutUuids(item, places, uuids));
	}
	if (typeof value === 'object' && value !== null) {
		const { uuid } = value as { readonly uuid?: unknown };
		const place = typeof uuid === 'string' ? places.get(uuid) : undefined;
		if (place !== undefined) {
			return `#${place}`;
		}
		return fieldsOf(value, places, uuids);
	}
	return value as Json;
}

function fieldsOf(value: object, places: ReadonlyMap<string, number>, uuids: (string | null)[]): Json {
	if ('raw' in value && 'offset' in value) {
		uuids.push('uuid' in value && isUuid(value.uuid) ? value.uuid : null);
	}
	if (Object.keys(value).toSorted().join(',') === TOKEN_KEYS) {
		const { raw, offset, line, col } = value as { raw: string; offset: number; line: number; col: number };
		return [raw, offset, line, col];
	}
	const fields: Record<string, Json> = {};
	for (const [key, item] of entriesInOrder(value)) {
		if (key === 'uuid' || item === undefined) {
			continue;
		}
		if (key.endsWith('Uuid') && typeof item === 'string') {
			const place = places.get(item);
			fields[key] = place === undefined ? 'not in the list' : `#${place}`;
			continue;
		}
		fields[key] = withoutUuids(item, places, uuids);
	}
	return fields;
}

/**
 * Records a tree: every field of every node of the list, in the order of the list, and after them what is said of the
 * document as a whole. That comes last so that the place of a node in the recording is its place in the list.
 *
 * @param input - The name of the input
 * @param source - The code that was parsed
 * @param document - What the parser gave
 * @returns The recording
 */
export function recordDocument(input: string, source: string, document: MLASTDocument): Recording {
	const { raw, nodeList, ...rest } = document;
	const places = new Map(
		nodeList.flatMap(({ uuid }, index): [string, number][] => (isUuid(uuid) ? [[uuid, index]] : [])),
	);
	const uuids: (string | null)[] = [];
	const items = nodeList.map(node => fieldsOf(node, places, uuids) as Item);
	const fields = withoutUuids(rest, places, uuids) as Item;
	const present = uuids.filter(uuid => uuid !== null);
	const whole = {
		type: 'document',
		...fields,
		rawIsSource: raw === source,
		// The core finds a node by its UUID, so one without is as much a fault as two with the same
		missingUuids: uuids.length - present.length,
		repeatedUuids: present.length - new Set(present).size,
	};
	return { input, of: 'mlast', items: [...items, whole] };
}

/**
 * Whether a field of an error is one that the error has by itself. JavaScriptCore (Bun) gives every error a `line`, which is
 * a place of the implementation, and it stays not enumerable when a parser error sets it to a line of the source. Only a
 * parser error has a `col` as well.
 */
function isOfTheImplementation(error: Error, key: string): boolean {
	return !Object.prototype.propertyIsEnumerable.call(error, key) && !(key === 'line' && 'col' in error);
}

/**
 * Records an error with every field that a rule or a reporter can read of it. The stack is left out: it names the
 * places of the implementation.
 *
 * @param error - What was thrown
 * @returns The fields
 */
export function recordError(error: unknown): Item {
	if (!(error instanceof Error)) {
		return { thrown: String(error) };
	}
	const fields = Object.fromEntries(
		Object.getOwnPropertyNames(error)
			// The message is added below, and comes last in the records
			.filter(key => !['stack', 'message'].includes(key) && !isOfTheImplementation(error, key))
			.map((key): [string, unknown] => [key, error[key as keyof Error]])
			.filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value)),
	) as Record<string, Json>;
	return { ...fields, name: error.name, message: error.message };
}

/**
 * Orders the fields of a value that is not a tree, at every depth, so that two implementations that set them in another
 * order give the same text.
 *
 * @param value - A value that JSON can hold; a field that is `undefined` is left out
 * @returns The same value
 */
export function inOrder(value: unknown): Json {
	return withoutUuids(value, new Map(), []);
}

/**
 * Writes recordings as text: a line with the input and what was recorded, then one line for each item, so that a change
 * is a changed line in a diff.
 *
 * @param recordings - The recordings
 * @returns The text, which {@link fromText} reads
 */
export function toText(recordings: readonly Recording[]): string {
	return recordings
		.flatMap(({ input, of, items, error }) => [
			{ input, of, ...(error ? { error } : {}) },
			...items.map(item => [item]),
		])
		.map(line => `${JSON.stringify(line)}\n`)
		.join('');
}

/**
 * Reads what {@link toText} wrote.
 *
 * @param text - The text
 * @returns The recordings
 */
export function fromText(text: string): Recording[] {
	const recordings: (Omit<Recording, 'items'> & { items: Item[] })[] = [];
	for (const line of text.split('\n')) {
		if (line === '') {
			continue;
		}
		const value = JSON.parse(line) as [Item] | Omit<Recording, 'items'>;
		if (Array.isArray(value)) {
			const last = recordings.at(-1);
			if (!last) {
				throw new Error('An item comes before the line that says what it is an item of');
			}
			last.items.push(value[0]);
		} else {
			recordings.push({ ...(value as Omit<Recording, 'items'>), items: [] });
		}
	}
	return recordings;
}
