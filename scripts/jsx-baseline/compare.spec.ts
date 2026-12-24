import type { Item, Json, Recording } from './recording.ts';

import { describe, expect, test } from 'vitest';

import { compareRecordings, countByClass, renderDifferences } from './compare.ts';

const mlast = (...items: Item[]): Recording => ({ input: 'x', of: 'mlast', items });

const node = (raw: string, offset: number, more: Item = {}): Item => ({
	type: 'starttag',
	nodeName: raw.replaceAll(/[</>]/g, ''),
	raw,
	offset,
	line: 1,
	col: offset + 1,
	...more,
});

const classes = (before: Recording[], after: Recording[]) =>
	compareRecordings(before, after).map(difference => difference.class);

const differences = (before: Recording, after: Recording) =>
	compareRecordings([before], [after]).map(({ class: name, field, before: old, after: now }) => ({
		class: name,
		...(field === undefined ? {} : { field }),
		...(old === undefined ? {} : { before: old }),
		...(now === undefined ? {} : { after: now }),
	}));

describe('no difference', () => {
	test('between two recordings that say the same', () => {
		expect(compareRecordings([mlast(node('<a>', 0))], [mlast(node('<a>', 0))])).toStrictEqual([]);
	});

	test('between two recordings with the same input in another order: each is compared with its own', () => {
		const a: Recording = { input: 'a', of: 'mlast', items: [node('<a>', 0)] };
		const b: Recording = { input: 'b', of: 'mlast', items: [node('<b>', 0)] };
		expect(compareRecordings([a, b], [b, a])).toStrictEqual([]);
	});
});

describe('lost and added', () => {
	test('an item that only the old one has is lost, and its place does not shift the ones after it', () => {
		const before = mlast(node('<a>', 0), node('<i/>', 3), node('<b>', 7));
		const after = mlast(node('<a>', 0), node('<b>', 7));
		expect(classes([before], [after])).toStrictEqual(['lost']);
		expect(classes([after], [before])).toStrictEqual(['added']);
	});

	test('one of two items that are the same is lost', () => {
		expect(classes([mlast(node('<a>', 0), node('<a>', 0))], [mlast(node('<a>', 0))])).toStrictEqual(['lost']);
	});

	test('a recording that only one side has is lost or added as a whole', () => {
		expect(classes([mlast(node('<a>', 0))], [])).toStrictEqual(['lost']);
		expect(classes([], [mlast(node('<a>', 0))])).toStrictEqual(['added']);
	});

	test('an attribute is lost by its name, and the others are compared with their own', () => {
		const attribute = (name: string, offset: number) => ({
			type: 'attr',
			nodeName: name,
			raw: name,
			offset,
			line: 1,
			col: offset + 1,
		});
		const before = mlast(node('<a>', 0, { attributes: [attribute('x', 3), attribute('y', 5)] }));
		const after = mlast(node('<a>', 0, { attributes: [attribute('y', 5)] }));
		expect(differences(before, after)).toStrictEqual([
			{ class: 'lost', field: 'attributes', before: attribute('x', 3) },
		]);
	});
});

describe('changed', () => {
	test('what the parser says of its language', () => {
		const flags = (value: Json): Recording => ({
			input: 'the parser',
			of: 'flags',
			items: [{ name: 'endTag', value }],
		});
		expect(differences(flags('jsx'), flags('xml'))).toStrictEqual([
			{ class: 'changed', field: 'value', before: 'jsx', after: 'xml' },
		]);
	});

	test('a field of an item that is at the same place', () => {
		expect(
			differences(mlast(node('<a>', 0, { isGhost: false })), mlast(node('<a>', 0, { isGhost: true }))),
		).toStrictEqual([{ class: 'changed', field: 'isGhost', before: false, after: true }]);
	});

	test('a field that only one side has', () => {
		expect(differences(mlast(node('<a>', 0, { data: 'x' })), mlast(node('<a>', 0)))).toStrictEqual([
			{ class: 'changed', field: 'data', before: 'x' },
		]);
	});

	test('the text of a token', () => {
		expect(
			differences(
				mlast(node('<a>', 0, { value: ['x', 3, 1, 4] })),
				mlast(node('<a>', 0, { value: ['y', 3, 1, 4] })),
			),
		).toStrictEqual([{ class: 'changed', field: 'value.raw', before: 'x', after: 'y' }]);
	});

	test('the raw of a node that starts at the same place', () => {
		expect(classes([mlast(node('<a>', 0))], [mlast({ ...node('<a>', 0), raw: '<a >' })])).toStrictEqual([
			'changed',
		]);
	});

	test('a type of value: null, false, 0 and an empty string are four values', () => {
		const values = [null, false, 0, ''] as const;
		for (const before of values) {
			for (const after of values) {
				expect(
					classes([mlast(node('<a>', 0, { x: before }))], [mlast(node('<a>', 0, { x: after }))]),
				).toStrictEqual(before === after ? [] : ['changed']);
			}
		}
	});
});

describe('the items that an item refers to', () => {
	const tree = (extra: boolean) =>
		mlast(
			node('<a>', 0, { childNodes: extra ? ['#1', '#2'] : ['#1'] }),
			...(extra ? [node('<i/>', 3, { parentNodeUuid: '#0' })] : []),
			node('<b/>', 7, { parentNodeUuid: '#0' }),
		);

	test('are followed to where they are in the other recording: a lost item is one difference', () => {
		expect(classes([tree(true)], [tree(false)])).toStrictEqual(['lost']);
		expect(classes([tree(false)], [tree(true)])).toStrictEqual(['added']);
	});

	test('are another item: the parent of a node has changed', () => {
		const items = (parent: string) =>
			mlast(node('<a>', 0), node('<b>', 3), node('<i/>', 6, { parentNodeUuid: parent }));
		expect(differences(items('#0'), items('#1'))).toStrictEqual([
			{ class: 'changed', field: 'parentNodeUuid', before: '#0', after: '#1' },
		]);
	});

	test('are not in the list: they are compared as they are written', () => {
		const items = (parentNodeUuid: string, child: Json) =>
			mlast(node('<a>', 0, { parentNodeUuid, childNodes: ['#1', child] }), node('<b/>', 3));
		const inline = (raw: string) => ({ type: 'text', nodeName: '#text', raw });
		const before = items('not in the list', inline('x'));
		expect(classes([before], [items('not in the list', inline('x'))])).toStrictEqual([]);
		expect(classes([before], [items('not in the list', inline('y'))])).toStrictEqual(['changed']);
		expect(classes([before], [items('#1', inline('x'))])).toStrictEqual(['changed']);
	});

	test('are none, where there was one, or the other way round', () => {
		const items = (parentNodeUuid: string | null) => mlast(node('<a>', 0), node('<b/>', 3, { parentNodeUuid }));
		expect(classes([items('#0')], [items(null)])).toStrictEqual(['changed']);
		expect(classes([items(null)], [items('#0')])).toStrictEqual(['changed']);
		expect(classes([items(null)], [items(null)])).toStrictEqual([]);
	});

	test('are in another order', () => {
		const items = (...childNodes: string[]) =>
			mlast(node('<a>', 0, { childNodes }), node('<b/>', 3), node('<i/>', 7));
		expect(classes([items('#1', '#2')], [items('#2', '#1')])).toStrictEqual(['ordering']);
	});
});

describe('location', () => {
	test('an item that is the same but for where it is', () => {
		expect(classes([mlast(node('<a>', 0))], [mlast(node('<a>', 1))])).toStrictEqual(['location', 'location']);
	});

	test('a token that is the same but for where it is', () => {
		expect(
			differences(
				mlast(node('<a>', 0, { value: ['x', 3, 1, 4] })),
				mlast(node('<a>', 0, { value: ['x', 3, 2, 0] })),
			),
		).toStrictEqual([{ class: 'location', field: 'value', before: [3, 1, 4], after: [3, 2, 0] }]);
	});

	test('a violation, and a component in the same file', () => {
		const violation = (line: number): Recording => ({
			input: 'x',
			of: 'lint',
			items: [{ ruleId: 'r', message: 'm', raw: '<a>', severity: 'error', line, col: 1 }],
		});
		expect(classes([violation(1)], [violation(2)])).toStrictEqual(['location']);
		const pretender = (line: number): Recording => ({
			input: 'x',
			of: 'scan',
			items: [{ selector: 'A', as: 'a', file: 'a.tsx', line, col: 1 }],
		});
		expect(classes([pretender(1)], [pretender(2)])).toStrictEqual(['location']);
	});
});

describe('the fix of a file', () => {
	const fix = (fixedCode: string, line: number): Recording => ({
		input: 'x',
		of: 'lint fix',
		items: [
			{
				name: 'fix',
				fixedCode,
				summary: { finalPassViolations: [{ ruleId: 'r', message: 'm', raw: '<a>', line, col: 1 }] },
			},
		],
	});

	test('other code is changed, and a violation that is left at another place is a location', () => {
		expect(differences(fix('a', 1), fix('b', 1))).toStrictEqual([
			{ class: 'changed', field: 'fixedCode', before: 'a', after: 'b' },
		]);
		expect(differences(fix('a', 1), fix('a', 2))).toStrictEqual([
			{ class: 'location', field: 'summary.finalPassViolations.line', before: 1, after: 2 },
		]);
	});
});

describe('ordering', () => {
	test('the same items in another order', () => {
		const before = mlast(node('<a>', 0), node('<b>', 3), node('<i>', 6));
		const after = mlast(node('<b>', 3), node('<i>', 6), node('<a>', 0));
		expect(classes([before], [after])).toStrictEqual(['ordering']);
	});

	test('the pretenders that a function keeps, of which only the ones that it drops are listed', () => {
		const kept = (isInOrder: boolean): Recording => ({
			input: 'x',
			of: 'disambiguatePretenders',
			items: [{ name: 'kept', isInOrder }],
		});
		expect(classes([kept(true)], [kept(false)])).toStrictEqual(['ordering']);
	});

	test('the attributes of an element, where the last of two wins', () => {
		const attrs = (...names: string[]): Recording => ({
			input: 'x',
			of: 'scan',
			items: [
				{
					selector: 'A',
					as: { element: 'a', attrs: names.map(name => ({ name })) },
					file: 'a',
					line: 1,
					col: 1,
				},
			],
		});
		expect(differences(attrs('x', 'y'), attrs('y', 'x'))).toMatchObject([{ class: 'ordering', field: 'as.attrs' }]);
	});
});

describe('resolution', () => {
	test('a component of the same name that is in another file', () => {
		const pretender = (file: string): Recording => ({
			input: 'x',
			of: 'autoScan',
			items: [{ selector: 'A', as: 'a', file, line: 1, col: 1 }],
		});
		expect(differences(pretender('a.tsx'), pretender('b.tsx'))).toStrictEqual([
			{ class: 'resolution', field: 'file', before: 'a.tsx', after: 'b.tsx' },
		]);
	});

	test('the module that an import, a name or a re-export leads to', () => {
		for (const [of, key, field] of [
			['analyzeImports', 'localName', 'source'],
			['resolveComponentImport', 'name', 'source'],
			['resolveBarrelExport', 'importedName', 'result'],
		] as const) {
			const recording = (to: string): Recording => ({ input: 'x', of, items: [{ [key]: 'A', [field]: to }] });
			expect(classes([recording('./a')], [recording('./b')]), of).toStrictEqual(['resolution']);
		}
	});

	test('a name that is no longer resolved', () => {
		const recording = (of: string, key: string, result: Json): Recording => ({
			input: 'x',
			of,
			items: [{ [key]: 'A', result }],
		});
		for (const [of, key, result] of [
			['resolveBarrelExport', 'importedName', './a'],
			['resolveComponentImport', 'name', { localName: 'A', importedName: 'A', source: './a', type: 'named' }],
		] as const) {
			expect(classes([recording(of, key, result)], [recording(of, key, null)]), of).toStrictEqual(['resolution']);
			expect(classes([recording(of, key, null)], [recording(of, key, result)]), of).toStrictEqual(['resolution']);
		}
	});
});

describe('error', () => {
	const failed = (message: string, line = 1): Recording => ({
		input: 'x',
		of: 'mlast',
		items: [],
		error: { name: 'ParserError', message, line, col: 1 },
	});

	test('only one of the two failed: the items of the other are not reported one by one', () => {
		expect(classes([mlast(node('<a>', 0), node('<b>', 3))], [failed('m')])).toStrictEqual(['error']);
		expect(classes([failed('m')], [mlast(node('<a>', 0), node('<b>', 3))])).toStrictEqual(['error']);
	});

	test('both failed, with another message or at another place', () => {
		expect(classes([failed('m')], [failed('m')])).toStrictEqual([]);
		expect(classes([failed('m')], [failed('n')])).toStrictEqual(['error']);
		expect(classes([failed('m')], [failed('m', 2)])).toStrictEqual(['error']);
	});
});

describe('the report', () => {
	const found = compareRecordings(
		[mlast(node('<a>', 0), node('<b>', 3, { isGhost: false }))],
		[mlast(node('<b>', 3, { isGhost: true }))],
	);

	test('counts every class, those with no difference too', () => {
		expect(countByClass(found)).toStrictEqual({
			lost: 1,
			added: 0,
			changed: 1,
			location: 0,
			ordering: 0,
			resolution: 0,
			error: 0,
			performance: 0,
		});
	});

	test('names the input, the recording, the item and the field', () => {
		const text = renderDifferences(found);
		expect(text).toContain('[lost] x — mlast — starttag a "<a>" at 1:1');
		expect(text).toContain('[changed] x — mlast — starttag b "<b>" at 1:4 — isGhost: false → true');
	});
});
