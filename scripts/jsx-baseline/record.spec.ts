import type { Implementation } from './implementation.ts';

import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { EXPECTED, readFiles } from './inputs.ts';
import { recordPretenders } from './record.ts';
import { RECORDS } from './records.ts';
import { WORKSPACE } from './workspace.ts';

let base = '';

beforeEach(() => {
	base = mkdtempSync(join(tmpdir(), 'jsx-baseline-'));
});

afterEach(() => {
	rmSync(base, { recursive: true, force: true });
});

describe('readFiles', () => {
	test('has the files of every language, and each extension of a script', () => {
		const taken = ['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro', 'mdx'].map(
			extension => `a.${extension}`,
		);
		for (const name of [...taken, 'a.d.ts', 'a.d.mts', 'a.d.cts', 'a.json', 'a.txt']) {
			writeFileSync(join(base, name), '');
		}
		expect(readFiles(base).map(file => file.name)).toStrictEqual(taken.toSorted());
	});

	test('leaves out what is installed', () => {
		mkdirSync(join(base, 'node_modules', 'a'), { recursive: true });
		writeFileSync(join(base, 'node_modules', 'a', 'a.js'), '');
		writeFileSync(join(base, 'b.js'), '');
		expect(readFiles(base).map(file => file.name)).toStrictEqual(['b.js']);
	});
});

describe('fixtures/expected', () => {
	test('has a file for each record, and none that nothing reads any more', () => {
		expect(readdirSync(EXPECTED).toSorted()).toStrictEqual(RECORDS.map(({ file }) => file).toSorted());
	});
});

describe('recordPretenders', () => {
	const write = (name: string, source: string) => writeFileSync(join(base, name), source);

	test('records the scan of the whole project, in which a component takes what one of another file renders', async () => {
		write('a.tsx', "import { B } from './b';\nexport const A = () => <B />;\n");
		write('b.tsx', 'export const B = () => <button />;\n');
		const [whole] = await recordPretenders(WORKSPACE, readFiles(base), base);
		expect(whole).toMatchObject({ input: 'the project', of: 'scan of every file' });
		expect(whole?.items.map(item => [item.selector, item.file])).toStrictEqual([
			['A', 'a.tsx'],
			['B', 'b.tsx'],
		]);
	});

	describe('of disambiguatePretenders', () => {
		const { pretenders } = WORKSPACE;
		type Disambiguate = typeof pretenders.disambiguatePretenders;

		const recordOf = async (disambiguatePretenders: Disambiguate) => {
			write('a.tsx', 'export const A = () => <button />;\n');
			write('b.tsx', 'export const B = () => <i />;\n');
			const implementation = { ...WORKSPACE, pretenders: { ...pretenders, disambiguatePretenders } };
			const recordings = await recordPretenders(implementation, readFiles(base), base);
			return recordings.find(({ of }) => of === 'disambiguatePretenders')?.items;
		};

		test('says nothing was dropped when equal pretenders come back, as from behind a native addon', async () => {
			const kept = { name: 'kept', isInOrder: true };
			expect(await recordOf(all => Promise.resolve(all))).toStrictEqual([kept]);
			expect(await recordOf(all => Promise.resolve(structuredClone(all) as typeof all))).toStrictEqual([kept]);
		});

		test('has what is dropped, what is new, and whether the rest is in its order', async () => {
			const dropped = await recordOf(all => Promise.resolve(all.slice(1)));
			expect(dropped).toMatchObject([
				{ name: 'kept', isInOrder: true },
				{ selector: 'A', kind: 'dropped' },
			]);
			const reversed = await recordOf(all => Promise.resolve(all.toReversed()));
			expect(reversed).toStrictEqual([{ name: 'kept', isInOrder: false }]);
			const added = await recordOf(all => Promise.resolve([...all, { selector: 'New', as: 'p' }]));
			expect(added).toMatchObject([
				{ name: 'kept', isInOrder: true },
				{ selector: 'New', kind: 'new' },
			]);
		});
	});

	test('records an implementation that fails on the project, and goes on with each file', async () => {
		write('a.tsx', 'export const A = () => <button />;\n');
		const { pretenders } = WORKSPACE;
		const files = readFiles(base);
		write('b.tsx', 'export const B = () => <i />;\n');
		const all = readFiles(base);
		const failing: Implementation = {
			...WORKSPACE,
			pretenders: {
				...pretenders,
				scan: (paths, options) =>
					paths.length > files.length
						? Promise.reject(new TypeError('cannot read this'))
						: pretenders.scan(paths, options),
			},
		};
		const recordings = await recordPretenders(failing, all, base);
		expect(recordings[0]).toStrictEqual({
			input: 'the project',
			of: 'scan of every file',
			items: [],
			error: { name: 'TypeError', message: 'cannot read this' },
		});
		const scans = recordings.filter(recording => recording.of === 'scan');
		expect(scans.map(({ input, items }) => [input, items.length])).toStrictEqual([
			['a.tsx', 1],
			['b.tsx', 1],
		]);
	});
});
