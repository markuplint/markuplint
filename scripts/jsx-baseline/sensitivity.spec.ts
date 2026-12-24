/**
 * Breaks what the implementation gives, one value at a time, and checks that the records and the comparison notice: a
 * reference that nothing would fail against proves nothing by not failing. Each field that a tree, a violation or a
 * component has is found by walking the output, so that a field that is added later is covered without a change here.
 *
 * The implementation is that of `@markuplint/jsx-parser` and `@markuplint/pretenders`.
 */
import type { DifferenceClass } from './compare.ts';
import type { Implementation } from './implementation.ts';
import type { Json, Recording } from './recording.ts';
import type { MLASTDocument } from '@markuplint/ml-ast';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { compareRecordings } from './compare.ts';
import { compareImplementations } from './differential.ts';
import { EXPECTED, readSnippets } from './inputs.ts';
import { fromText, isTokenRecord, recordDocument, toText } from './recording.ts';
import { WORKSPACE } from './workspace.ts';

type Path = readonly (string | number)[];

/** The path without the indices: `nodeList[].attributes[].name.raw`. */
const patternOf = (path: Path) => path.map(key => (typeof key === 'number' ? '[]' : key)).join('.');

/** Every value that is not made of others, by the path to it. */
function* leavesOf(value: unknown, path: Path = []): Generator<Path> {
	if (typeof value === 'object' && value !== null) {
		for (const key of Object.keys(value)) {
			yield* leavesOf((value as Record<string, unknown>)[key], [
				...path,
				Array.isArray(value) ? Number(key) : key,
			]);
		}
	} else if (value !== undefined) {
		yield path;
	}
}

/** Changes the value at a path to another of its type. */
function breakAt(root: unknown, path: Path): void {
	const key = path.at(-1);
	let holder = root as Record<string | number, unknown>;
	for (const step of path.slice(0, -1)) {
		holder = holder[step] as Record<string | number, unknown>;
	}
	if (key === undefined) {
		throw new Error('The path is empty');
	}
	const value = holder[key];
	holder[key] =
		typeof value === 'number'
			? value + 1
			: typeof value === 'boolean'
				? !value
				: value === null
					? 'x'
					: `${String(value)}~`;
}

/** The first paths of each pattern. */
function samples(paths: Iterable<Path>, of: (path: Path) => string, count: number): Path[] {
	const seen = new Map<string, Path[]>();
	for (const path of paths) {
		const pattern = of(path);
		const found = seen.get(pattern) ?? [];
		if (found.length < count) {
			seen.set(pattern, [...found, path]);
		}
	}
	return [...seen.values()].flat();
}

describe('the record of a tree', () => {
	// Those that the record says are parsed: one that is not fails here
	const sources = fromText(readFileSync(join(EXPECTED, 'boundaries.parse.ndjson'), 'utf8'))
		.filter(({ error }) => !error)
		.map(({ input }) => ({ code: input, document: WORKSPACE.parse(input) }));

	test('is that of nearly every snippet', () => {
		expect(sources.length).toBeGreaterThan(readSnippets('boundaries').length * 0.9);
	});

	test('changes with every value of the tree but a UUID', () => {
		const patterns = new Set<string>();
		const missed: string[] = [];
		for (const { code, document } of sources) {
			const before = toText([recordDocument(code, code, document)]);
			const paths = [...leavesOf(document)].filter(path => path.at(-1) !== 'uuid');
			for (const path of samples(paths, patternOf, 1)) {
				const broken = structuredClone(document);
				breakAt(broken, path);
				patterns.add(patternOf(path));
				if (toText([recordDocument(code, code, broken)]) === before) {
					missed.push(`${patternOf(path)} of ${code}`);
				}
			}
		}
		expect(missed).toStrictEqual([]);
		// The walk went into the nodes, the attributes and their tokens
		expect(patterns).toContain('nodeList.[].renderedRawText');
		expect(patterns).toContain('nodeList.[].attributes.[].value.offset');
		expect(patterns).toContain('nodeList.[].parentNodeUuid');
		expect(patterns.size).toBeGreaterThan(60);
	});

	test('is the same for the same tree with other UUIDs', () => {
		for (const { code, document } of sources) {
			const again = WORKSPACE.parse(code);
			expect(again.nodeList[0]?.uuid === undefined || again.nodeList[0].uuid !== document.nodeList[0]?.uuid).toBe(
				true,
			);
			expect(toText([recordDocument(code, code, again)])).toBe(toText([recordDocument(code, code, document)]));
		}
	});

	test('changes when a node or an attribute has no UUID', () => {
		const code = '<a b="c"/>';
		const before = recordDocument(code, code, WORKSPACE.parse(code)).items.at(-1);
		expect(before?.missingUuids).toBe(0);
		for (const uuid of [undefined, '']) {
			const document = structuredClone(WORKSPACE.parse(code));
			const [node] = document.nodeList;
			if (node?.type !== 'starttag') {
				throw new Error('The first node is no element');
			}
			Object.assign(node, { uuid });
			for (const attribute of node.attributes) {
				Object.assign(attribute, { uuid });
			}
			expect(recordDocument(code, code, document).items.at(-1)?.missingUuids).toBe(1 + node.attributes.length);
		}
	});

	test('changes when two nodes have the same UUID', () => {
		const code = '<a/>';
		const document = structuredClone(WORKSPACE.parse('<a><b/></a>')) as unknown as { nodeList: { uuid: string }[] };
		const [first, second] = document.nodeList;
		if (!first || !second) {
			throw new Error('The tree has less than two nodes');
		}
		second.uuid = first.uuid;
		const { items } = recordDocument(code, code, document as unknown as MLASTDocument);
		expect(items.at(-1)?.repeatedUuids).toBe(1);
	});
});

describe('the comparison of the records', () => {
	const files = readdirSync(EXPECTED).filter(file => file.endsWith('.ndjson'));

	/** The class that a change of a field has to have; `null` for a field that tells which item it is. */
	const classOf = (path: Path, recording: Recording): DifferenceClass | null => {
		const key = String(path.findLast(step => typeof step === 'string'));
		const last = path.at(-1);
		let holder: Json | undefined = recording.items;
		for (const step of path.slice(0, -1)) {
			holder = (holder as Readonly<Record<string | number, Json>> | undefined)?.[step];
		}
		if (isTokenRecord(holder)) {
			return last === 0 ? 'changed' : 'location';
		}
		if (['offset', 'line', 'col'].includes(key)) {
			return 'location';
		}
		if (key === 'isInOrder') {
			return 'ordering';
		}
		return ['file', 'source', 'result'].includes(key) ? 'resolution' : null;
	};

	test.each(files)('notices every value of %s, and says what kind of difference it is', file => {
		const recordings = fromText(readFileSync(join(EXPECTED, file), 'utf8')).filter(({ items }) => items.length > 0);
		expect(recordings.length).toBeGreaterThan(0);
		const paths = recordings.flatMap(({ items }, index) => [...leavesOf(items)].map(path => [index, ...path]));
		const missed: string[] = [];
		for (const path of samples(
			paths,
			([index, ...rest]) => `${recordings[Number(index)]?.of} ${patternOf(rest)}`,
			2,
		)) {
			const [index, ...rest] = path;
			const recording = recordings[Number(index)];
			if (!recording) {
				throw new Error('The path leads to no recording');
			}
			const broken = structuredClone(recording);
			breakAt(broken.items, rest);
			const classes = compareRecordings([recording], [broken]).map(difference => difference.class);
			const expected = classOf(rest, recording);
			if (classes.length === 0 || (expected !== null && !classes.includes(expected))) {
				missed.push(`${recording.of} ${patternOf(rest)}: ${classes.join(',') || 'nothing'}, not ${expected}`);
			}
		}
		expect(missed).toStrictEqual([]);
	});

	test.each(files)('notices an item of %s that is gone, that is there twice, and that has moved', file => {
		const recordings = fromText(readFileSync(join(EXPECTED, file), 'utf8')).filter(({ items }) => items.length > 1);
		for (const recording of recordings.slice(0, 200)) {
			const { items } = recording;
			const last = items.at(-1);
			if (!last) {
				throw new Error('The recording has no item');
			}
			const classes = (changed: Recording['items']) =>
				compareRecordings([recording], [{ ...recording, items: changed }]).map(difference => difference.class);
			expect(classes(items.slice(0, -1))).toContain('lost');
			expect(classes([...items, last])).toContain('added');
		}
		// The first and the last have to be two things, for a move to be one
		const movable = recordings.filter(({ items }) => JSON.stringify(items[0]) !== JSON.stringify(items.at(-1)));
		expect(movable.length).toBeGreaterThan(0);
		for (const recording of movable.slice(0, 200)) {
			const items = [...recording.items.slice(1), ...recording.items.slice(0, 1)];
			const classes = compareRecordings([recording], [{ ...recording, items }]).map(({ class: name }) => name);
			expect(classes).toContain('ordering');
		}
	});
});

describe('an implementation with a fault', () => {
	const base = join(import.meta.dirname, 'fixtures', 'components');
	const { parse, pretenders } = WORKSPACE;
	const faulty = (changes: Partial<Implementation>): Implementation => ({ ...WORKSPACE, ...changes });
	const withScan = (scan: Implementation['pretenders']['scan']) => faulty({ pretenders: { ...pretenders, scan } });

	type MutableNode = {
		-readonly [Key in keyof MLASTDocument['nodeList'][number]]: MLASTDocument['nodeList'][number][Key];
	};
	const withNodes = (change: (nodes: MutableNode[]) => MutableNode[]) =>
		faulty({
			parse: source => {
				const document = parse(source);
				return { ...document, nodeList: change([...document.nodeList]) as MLASTDocument['nodeList'] };
			},
		});

	const faults: readonly [string, DifferenceClass, 'parse' | 'pretenders', Implementation][] = [
		[
			'the parser leaves out the comments',
			'lost',
			'parse',
			withNodes(nodes => nodes.filter(node => node.type !== 'comment')),
		],
		[
			'the parser counts the characters of a line from zero',
			'location',
			'parse',
			withNodes(nodes => nodes.map(node => ({ ...node, col: node.col - 1 }))),
		],
		[
			'the parser takes every element for a fragment',
			'changed',
			'parse',
			withNodes(nodes => nodes.map(node => (node.type === 'starttag' ? { ...node, isFragment: true } : node))),
		],
		['the parser gives the end tags first', 'ordering', 'parse', withNodes(nodes => nodes.toReversed())],
		[
			'the parser refuses a class',
			'error',
			'parse',
			faulty({
				parse: source => {
					if (source.includes('class ')) {
						throw new SyntaxError('Unexpected token');
					}
					return parse(source);
				},
			}),
		],
		[
			'the scanner takes the first component of a name',
			'resolution',
			'pretenders',
			withScan(async (...args) => {
				const found = await pretenders.scan(...args);
				return found.map(pretender => ({
					...pretender,
					filePath: found.find(({ selector }) => selector === pretender.selector)?.filePath,
				}));
			}),
		],
		[
			'the scanner forgets the attributes that a component passes on',
			'changed',
			'pretenders',
			withScan(async (...args) =>
				(await pretenders.scan(...args)).map(pretender => ({
					...pretender,
					as: typeof pretender.as === 'string' ? pretender.as : { ...pretender.as, inheritAttrs: false },
				})),
			),
		],
		[
			'the scanner finds a component in every file',
			'added',
			'pretenders',
			withScan(async (...args) => [...(await pretenders.scan(...args)), { selector: 'Ghost', as: 'div' }]),
		],
	];

	test.each(faults)('%s: %s', { timeout: 60_000 }, async (_name, expected, part, broken) => {
		const differences = await compareImplementations(WORKSPACE, broken, { base, parts: [part] });
		expect(new Set(differences.map(difference => difference.class))).toContain(expected);
	});

	test('no fault, no difference', { timeout: 60_000 }, async () => {
		const parts = ['parse', 'pretenders', 'lint'] as const;
		expect(await compareImplementations(WORKSPACE, faulty({}), { base, parts })).toStrictEqual([]);
	});
});
