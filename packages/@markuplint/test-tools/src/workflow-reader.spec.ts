import { describe, test, expect } from 'vitest';

import {
	linesBelow,
	readEntries,
	readItems,
	readJob,
	readJobs,
	readList,
	readNeeds,
	readScalar,
	readTopLevel,
	readTriggers,
	readValue,
} from './workflow-reader.js';

const text = (...lines: readonly string[]) => lines.join('\n');

/** The lines of each job, by its name. */
const linesOfJobs = (source: string) =>
	Object.fromEntries([...readJobs(source)].map(([name, { lines }]) => [name, lines]));

describe('the jobs', () => {
	const source = text(
		'jobs:',
		'    isolated-env:',
		'        a: 1',
		'    js-native: # why',
		'        b: 2',
		'    c:',
		'        d: 3',
		'env:',
		'    X: 1',
	);
	const jobs = { 'isolated-env': ['        a: 1'], 'js-native': ['        b: 2'], c: ['        d: 3'] };

	test('end at the next job, with or without a comment after its key, and at the next top-level key', () => {
		expect(linesOfJobs(source)).toStrictEqual(jobs);
	});

	test('are the same in a file with CRLF', () => {
		expect(linesOfJobs(source.replaceAll('\n', '\r\n'))).toStrictEqual(jobs);
	});

	test('are the same in another indentation', () => {
		expect(linesOfJobs(source.replaceAll('    ', '  '))).toStrictEqual({
			'isolated-env': ['    a: 1'],
			'js-native': ['    b: 2'],
			c: ['    d: 3'],
		});
	});

	test('do not end at a comment or a blank line, and do not have those that stand before the next job', () => {
		expect(
			linesOfJobs(
				text(
					'# the workflow',
					'jobs: # why',
					'# at the margin',
					'    a:',
					'        b: 1',
					'# at the margin',
					'',
					'    # at the key',
					'        c: 2',
					'        # in the job',
					'',
					'    # of the next job',
					'    "d":',
					'        e: 3',
					'',
				),
			),
		).toStrictEqual({
			a: ['        b: 1', '# at the margin', '', '    # at the key', '        c: 2', '        # in the job'],
			d: ['        e: 3'],
		});
	});

	test('have the number of the line of their key', () => {
		expect([...readJobs(source)].map(([name, { line }]) => [name, line])).toStrictEqual([
			['isolated-env', 2],
			['js-native', 4],
			['c', 6],
		]);
	});

	test('are found by name', () => {
		expect(readJob(source, 'c')).toStrictEqual({ line: 6, value: '', lines: ['        d: 3'] });
		expect(() => readJob(source, 'missing')).toThrow('no job `missing` in the workflow');
		expect(() => readJob('on: push', 'c')).toThrow('no `jobs:` in the workflow');
	});

	test.each(['{ runs-on: x }', '*a', '{}'])('throw on one that is not written as a block: %s', value => {
		expect(() => readJobs(`jobs:\n    a:\n        b: 1\n    c: ${value}`)).toThrow(
			`4: \`${value}\` is not written as a block`,
		);
	});
});

describe('the lines below a key', () => {
	test.each<[string, readonly string[], readonly string[]]>([
		['a value of one line', ['a: 1', 'b: 2'], []],
		['a mapping', ['a:', '    b: 1', 'c: 2'], ['    b: 1']],
		['a list', ['a:', '    - b', 'c: 2'], ['    - b']],
		['a list at the indentation of the key', ['a:', '- b', '# why', '- c', 'd: 2'], ['- b', '# why', '- c']],
		['a script', ['a: |', '    # b', '', '    c', 'd: 2'], ['    # b', '', '    c']],
		['the first key of an item', ['- a: 1', '  b: 2'], []],
		['the first key of an item, and the next item', ['- a:', '    b: 1', '- c: 2'], ['    b: 1']],
		['the last key', ['a:', '    b: 1', ''], ['    b: 1']],
		['a key before a line of spaces', ['a:', '    b: 1', '        ', 'c: 2'], ['    b: 1']],
	])('are read of %s', (_, lines, expected) => {
		expect(linesBelow(lines, 0)).toStrictEqual(expected);
	});
});

describe('the entries of a mapping', () => {
	test('have the text after the key, without a comment', () => {
		const entries = readTopLevel(
			text('a: 1 # why', "b: 'x # y' # why", 'c: x#y', '"d": |', '    text', "'e' :", 'f: ${{ a }}', 'g: # why'),
		);
		expect(Object.fromEntries([...entries].map(([name, { value }]) => [name, value]))).toStrictEqual({
			a: '1',
			b: "'x # y'",
			c: 'x#y',
			d: '|',
			e: '',
			f: '${{ a }}',
			g: '',
		});
	});

	test('keep the numbers of the lines of the file at any depth', () => {
		const [job] = readJobs(
			text('on: push', 'jobs:', '    a:', '        # why', '        b:', '            c: 1'),
		).values();
		const b = readEntries(job!).get('b')!;
		expect([b.line, readEntries(b).get('c')!.line]).toStrictEqual([5, 6]);
	});

	test.each(['a:\nb: 1', 'a: {} # why', 'a: null', 'a: ~'])('are none of %j', source => {
		expect(readEntries(readTopLevel(source).get('a')!)).toStrictEqual(new Map());
	});

	test('are read of a mapping with an anchor', () => {
		expect([...readEntries(readTopLevel('a: &b # why\n    c: 1').get('a')!).keys()]).toStrictEqual(['c']);
	});

	test.each([
		['a merge key', 'a: 1\n<<: *b', '2: '],
		['a list', '- a', '1: '],
		['a colon without a space', 'a:b', '1: '],
		['a flow mapping', '{ a: 1 }', '1: '],
		['a value that goes on at the margin', 'a: [\n    b\n]', '3: '],
		['a line that is less indented than the first', '    a: 1\nb: 2', '2: '],
		['a key that is there twice', 'a: 1\na: 2', '2: '],
	])('throw on %s', (_, source, line) => {
		expect(() => readTopLevel(source)).toThrow(line);
	});

	test.each(['a: { b: 1 }', 'a: *b', 'a: |\n    b: 1', 'a: 1'])(
		'throw on a value that is not a block: %j',
		source => {
			expect(() => readEntries(readTopLevel(source).get('a')!)).toThrow('1: ');
		},
	);
});

describe('the items of a list', () => {
	test('are read as mappings, with the numbers of the lines of the file', () => {
		const steps = readTopLevel(
			text('steps:', '    - name: A', '      run: |', '          - b', '', '    # why', '    - uses: c'),
		).get('steps')!;
		const items = readItems(steps);
		expect(items.map(({ lines }) => lines)).toStrictEqual([
			['      name: A', '      run: |', '          - b'],
			['      uses: c'],
		]);
		expect(items.map(item => [...readEntries(item)].map(([name, { line }]) => [name, line]))).toStrictEqual([
			[
				['name', 2],
				['run', 3],
			],
			[['uses', 7]],
		]);
	});

	test('have the comments of a script, and not those before the next item', () => {
		const steps = readTopLevel(
			text('steps:', '    - run: |', '          a', '          # b', '    # why', '    - run: c'),
		).get('steps')!;
		expect(readItems(steps).map(({ lines }) => lines)).toStrictEqual([
			['      run: |', '          a', '          # b'],
			['      run: c'],
		]);
	});

	test.each([
		['a mapping', 'a:\n    b: 1', '2: `b: 1` is not an item'],
		['the flow form', 'a: [{ b: 1 }]', '1: `[{ b: 1 }]` is not written as a block'],
		['an item that is less indented than the first', 'a:\n        - b\n    - c', '3: `- c` is not an item'],
	])('throw on %s', (_, source, message) => {
		expect(() => readItems(readTopLevel(source).get('a')!)).toThrow(message);
	});
});

describe('the values of a list', () => {
	test.each<[string, string, readonly string[]]>([
		['one value', 'a: b # why', ['b']],
		['the flow form', 'a: [b, \'c\', "d",] # why', ['b', 'c', 'd']],
		['the flow form without a value', 'a: []', []],
		[
			'the block form',
			text('a:', '    - b', '', '    # why', "    - 'c # d' # why", '    - "e"'),
			['b', 'c # d', 'e'],
		],
		['the block form at the indentation of the key', text('a:', '- b', '- c', 'd: 1'), ['b', 'c']],
		['a list with an anchor', 'a: &b\n    - c', ['c']],
		['an item below its dash', 'a:\n    -\n        b', ['b']],
		['nothing', 'a:', []],
	])('are read of %s', (_, source, expected) => {
		expect(readList(readTopLevel(source).get('a')!)).toStrictEqual(expected);
	});

	test.each([
		['a flow form over several lines', 'a: [\n    b\n    ]', '1: `[` goes on below'],
		['a comma in quotes', "a: ['b,c']", 'not a scalar'],
		['a list in a list', 'a: [[b]]', 'not a scalar'],
		['an alias', 'a: *b', 'not a scalar'],
		['an item that is a mapping', 'a:\n    - b: 1', 'not a scalar'],
		['an item over several lines', 'a:\n    - b\n    - c\n      d', '3: the item is not a scalar'],
		['a mapping', 'a:\n    b: 1', '2: `b: 1` is not an item'],
		['a value that goes on below', 'a: b\n    c', '1: `b` goes on below'],
	])('throw on %s', (_, source, message) => {
		expect(() => readList(readTopLevel(source).get('a')!)).toThrow(message);
	});
});

describe('a scalar', () => {
	test.each([
		['a', 'a'],
		[' a b # why', 'a b'],
		['a#b', 'a#b'],
		['# why', ''],
		["'it''s # b' # why", "it's # b"],
		['"a # b"', 'a # b'],
		['a:b', 'a:b'],
	])('%j is %j', (source, expected) => {
		expect(readScalar(source)).toBe(expected);
	});

	test.each([
		"'a",
		"'a' b",
		'"a\\n"',
		'{ a: 1 }',
		'[a]',
		'*a',
		'&a b',
		'|',
		'>-',
		'a: b',
		'- a',
		'a:',
		',a',
		'%a',
		'@a',
		'`a',
	])('throws on %j', source => {
		expect(() => readScalar(source)).toThrow('not a scalar');
	});
});

describe('the value of a key', () => {
	test('is that of its line', () => {
		expect(readValue(readTopLevel("a: 'b' # why\n    # why").get('a')!)).toBe('b');
	});

	test.each([
		['goes on below', 'a: ${{ b }}\n    || true', '1: `${{ b }}` goes on below'],
		['is a text of several lines', 'a: |\n    b', '1: `|` goes on below'],
	])('throws when it %s', (_, source, message) => {
		expect(() => readValue(readTopLevel(source).get('a')!)).toThrow(message);
	});
});

describe('the triggers', () => {
	test.each<[string, string, Readonly<Record<string, readonly string[]>>]>([
		['one name', 'on: push # why', { push: [] }],
		['the flow form', "on: [push, 'pull_request']", { push: [], pull_request: [] }],
		['the block form', text('on:', '    - push', '    - pull_request'), { push: [], pull_request: [] }],
		['the block form at the margin', text('on:', '- push', 'jobs:'), { push: [] }],
		[
			'a mapping',
			text('"on":', '    push:', '        branches:', '            - dev', '    workflow_call:', 'jobs:'),
			{ push: ['        branches:', '            - dev'], workflow_call: [] },
		],
		['nothing', text('on:', 'jobs:'), {}],
	])('are read of %s', (_, source, expected) => {
		const triggers = [...readTriggers(source)].map(([name, { lines }]) => [name, lines]);
		expect(Object.fromEntries(triggers)).toStrictEqual(expected);
	});

	test('have the number of their line', () => {
		const lines = (source: string) => [...readTriggers(source).values()].map(({ line }) => line);
		expect(lines('name: a\non: [push, pull_request]')).toStrictEqual([2, 2]);
		expect(lines('name: a\non:\n    push:\n    pull_request:')).toStrictEqual([3, 4]);
	});

	test('throw on a line that ends with a carriage return alone', () => {
		expect(() => readTriggers('on:\n    push:\r    workflow_run:\njobs:')).toThrow('carriage return');
	});

	test('throw without the key', () => {
		expect(() => readTriggers('jobs:')).toThrow('no `on:` in the workflow');
	});
});

describe('the needs of a job', () => {
	test.each<[string, readonly string[], readonly string[]]>([
		['one name', ['        needs: a'], ['a']],
		['the flow form', ['        needs: [a, b]'], ['a', 'b']],
		[
			'the block form',
			['        needs:', '            - a', '            # why', '            - b # why'],
			['a', 'b'],
		],
		['a job without them', ['        steps:', '            - needs: a'], []],
	])('are read of %s', (_, lines, expected) => {
		const source = text('jobs:', '    x:', ...lines, '        runs-on: y', '    z:', '        needs: x');
		expect(readNeeds(readJob(source, 'x'))).toStrictEqual(expected);
	});
});
