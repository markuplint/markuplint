import { mkdir, mkdtemp, realpath, rename, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { waitForNextTimeStamp } from '@markuplint/test-tools/disk-clock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
	closeDiskRecord,
	currentDiskRecord,
	recordAbsence,
	recordMissingPackage,
	recordRead,
	recordWrite,
	startDiskRecord,
} from './disk-record.js';

let directory = '';

const at = (...segments: string[]) => path.join(directory, ...segments);

/**
 * The clock of the process is put forward, so that what the test has written is not recent. What it writes next has
 * another time stamp, as it has after so long.
 */
async function wait(seconds: number) {
	await waitForNextTimeStamp();
	vi.setSystemTime(Date.now() + seconds * 1000);
}

beforeEach(async () => {
	directory = await realpath(await mkdtemp(path.join(os.tmpdir(), 'disk-record-')));
	vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(async () => {
	vi.useRealTimers();
	await rm(directory, { recursive: true, force: true });
});

test('a record of nothing is current', () => {
	expect(startDiskRecord().isCurrent()).toBe(true);
});

describe('a file that was read', () => {
	const TIME = 1000;

	beforeEach(async () => {
		await writeFile(at('a.tsx'), 'a');
		await utimes(at('a.tsx'), TIME, TIME);
		await wait(10);
	});

	test('is the same', () => {
		const record = startDiskRecord();
		recordRead(at('a.tsx'));
		expect(record.isCurrent()).toBe(true);
	});

	test.each([
		['has another content', () => writeFile(at('a.tsx'), 'b')],
		[
			'has another content and its old time',
			async () => {
				await writeFile(at('a.tsx'), 'b');
				await utimes(at('a.tsx'), TIME, TIME);
			},
		],
		['is removed', () => rm(at('a.tsx'))],
		[
			'is replaced with an older one',
			async () => {
				await writeFile(at('older.tsx'), 'b');
				await utimes(at('older.tsx'), 0, 0);
				await rename(at('older.tsx'), at('a.tsx'));
			},
		],
	])('%s', async (_, change) => {
		const record = startDiskRecord();
		recordRead(at('a.tsx'));
		await change();
		expect(record.isCurrent()).toBe(false);
	});

	test('changes between two reads', async () => {
		const record = startDiskRecord();
		recordRead(at('a.tsx'));
		await writeFile(at('a.tsx'), 'b');
		recordRead(at('a.tsx'));
		expect(record.isCurrent()).toBe(false);
	});
});

test('a file that was not there when it was read, and is there now', async () => {
	const record = startDiskRecord();
	recordRead(at('a.tsx'));
	expect(record.isCurrent()).toBe(true);
	await writeFile(at('a.tsx'), 'a');
	expect(record.isCurrent()).toBe(false);
});

describe('a file that changed right before it was read', () => {
	// It can change again within the same time stamp
	test('is not relied on', async () => {
		await writeFile(at('a.tsx'), 'a');
		const record = startDiskRecord();
		recordRead(at('a.tsx'));
		expect(record.isCurrent()).toBe(false);
	});

	test('is relied on by a record of a later time', async () => {
		await writeFile(at('a.tsx'), 'a');
		await wait(3);
		const record = startDiskRecord();
		recordRead(at('a.tsx'));
		expect(record.isCurrent()).toBe(true);
	});
});

describe('the names in a directory that was read', () => {
	beforeEach(async () => {
		await writeFile(at('a.tsx'), 'a');
		await wait(10);
	});

	test.each([
		['are the same when a file in it has another content', true, () => writeFile(at('a.tsx'), 'b')],
		['have one more', false, () => writeFile(at('b.tsx'), 'b')],
		['have one less', false, () => rm(at('a.tsx'))],
	])('%s', async (_, isCurrent, change) => {
		const record = startDiskRecord();
		recordRead(directory);
		await change();
		expect(record.isCurrent()).toBe(isCurrent);
	});
});

describe('a file that was looked for in vain', () => {
	test.each([
		['is not there still', true, () => writeFile(at('b.tsx'), 'b')],
		['is made', false, () => writeFile(at('a.tsx'), 'a')],
	])('%s', async (_, isCurrent, change) => {
		await wait(10);
		const record = startDiskRecord();
		recordAbsence(at('a.tsx'), 'file');
		expect(record.isCurrent()).toBe(true);
		await change();
		expect(record.isCurrent()).toBe(isCurrent);
	});

	test('is made after another file in the directory', async () => {
		await wait(10);
		const record = startDiskRecord();
		recordAbsence(at('a.tsx'), 'file');
		await writeFile(at('b.tsx'), 'b');
		await wait(10);
		expect(record.isCurrent()).toBe(true);
		await writeFile(at('a.tsx'), 'a');
		expect(record.isCurrent()).toBe(false);
	});

	test('is made in a directory that changed right before', async () => {
		const record = startDiskRecord();
		recordAbsence(at('a.tsx'), 'file');
		expect(record.isCurrent()).toBe(true);
		await writeFile(at('a.tsx'), 'a');
		expect(record.isCurrent()).toBe(false);
	});

	test('a directory of the name is not the file', async () => {
		await mkdir(at('chart.js'));
		const record = startDiskRecord();
		recordAbsence(at('chart.js'), 'file');
		expect(record.isCurrent()).toBe(true);
	});

	test('is made after the directories that it is in', async () => {
		await wait(10);
		const record = startDiskRecord();
		recordAbsence(at('ui', 'card', 'index.tsx'), 'file');
		expect(record.isCurrent()).toBe(true);
		await mkdir(at('ui', 'card'), { recursive: true });
		await wait(10);
		expect(record.isCurrent()).toBe(true);
		await writeFile(at('ui', 'card', 'index.tsx'), 'a');
		expect(record.isCurrent()).toBe(false);
	});
});

test('a directory that was looked for in vain, and is made', async () => {
	await wait(10);
	const record = startDiskRecord();
	recordAbsence(at('node_modules'), 'directory');
	expect(record.isCurrent()).toBe(true);
	await mkdir(at('node_modules'));
	expect(record.isCurrent()).toBe(false);
});

test('a directory that was looked for in vain, and is made where a symbolic link of the name points to', async () => {
	await mkdir(at('other'));
	await symlink(at('other', 'target'), at('linked'), 'junction');
	await wait(10);
	const record = startDiskRecord();
	recordAbsence(at('linked'), 'directory');
	expect(record.isCurrent()).toBe(true);
	await mkdir(at('other', 'target'));
	expect(record.isCurrent()).toBe(false);
});

describe('what is installed', () => {
	test('is not looked at but for the package.json of a package', async () => {
		await mkdir(at('node_modules', 'a'), { recursive: true });
		await writeFile(at('node_modules', 'a', 'package.json'), '{}');
		await writeFile(at('node_modules', 'a', 'index.d.ts'), 'a');
		await wait(10);
		const record = startDiskRecord();
		recordRead(at('node_modules', 'a', 'package.json'));
		recordRead(at('node_modules', 'a', 'index.d.ts'));
		await writeFile(at('node_modules', 'a', 'index.d.ts'), 'b');
		expect(record.isCurrent()).toBe(true);
		await writeFile(at('node_modules', 'a', 'package.json'), '{ "version": "1.0.0" }');
		expect(record.isCurrent()).toBe(false);
	});
});

describe('a package that is not installed', () => {
	test.each([
		['is installed', false, ['node_modules', '@scope', 'a']],
		['is installed for the package that needs it', false, ['app', 'lib', 'node_modules', '@scope', 'a']],
		['is not installed along with another one', true, ['node_modules', '@scope', 'b']],
	])('%s', async (_, isCurrent, installed) => {
		await mkdir(at('app', 'lib'), { recursive: true });
		await wait(10);
		const record = startDiskRecord();
		recordMissingPackage('@scope/a', at('app', 'lib'));
		expect(record.isCurrent()).toBe(true);
		await mkdir(at(...installed), { recursive: true });
		expect(record.isCurrent()).toBe(isCurrent);
	});
});

describe('a record that has ended', () => {
	test('is not current, though the disk is the same', () => {
		const record = startDiskRecord();
		const next = startDiskRecord();
		expect(record.isCurrent()).toBe(false);
		expect(next.isCurrent()).toBe(true);
	});

	test('by what cannot be told from the disk', () => {
		const record = startDiskRecord();
		closeDiskRecord();
		expect(record.isCurrent()).toBe(false);
	});
});

describe('a file that has been written by the process', () => {
	beforeEach(async () => {
		await mkdir(at('ui'));
		await writeFile(at('ui', 'a.tsx'), 'a');
		await wait(10);
	});

	test('is a change when it was read', () => {
		const record = startDiskRecord();
		recordRead(at('ui', 'a.tsx'));
		expect([recordWrite(at('b.tsx')), record.isCurrent()]).toStrictEqual([false, true]);
		expect([recordWrite(at('ui', 'a.tsx')), record.isCurrent()]).toStrictEqual([true, false]);
	});

	test.each([
		['its real path, and written by a link', 'ui', 'linked'],
		['a link, and written by its real path', 'linked', 'ui'],
	])('is a change when it was read by %s', async (_, read, written) => {
		await symlink(at('ui'), at('linked'), 'junction');
		const record = startDiskRecord();
		recordRead(at(read, 'a.tsx'));
		expect([recordWrite(at(written, 'a.tsx')), record.isCurrent()]).toStrictEqual([true, false]);
	});
});

test('the record of now ends with the caches', () => {
	const record = startDiskRecord();
	recordRead(at('a.tsx'));
	expect([currentDiskRecord(), record.size, record.isClosed]).toStrictEqual([record, 1, false]);
	closeDiskRecord();
	expect(record.isClosed).toBe(true);
});
