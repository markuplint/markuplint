import { setImmediate } from 'node:timers/promises';

import { beforeEach, describe, expect, test, vi } from 'vitest';

import { createPretenderStore } from './pretender-store.js';

const pretenders = vi.hoisted(() => ({
	autoScan: vi.fn(),
	disambiguatePretenders: vi.fn(),
	clearPretenderCaches: vi.fn(),
	getPretenderDiskRecord: vi.fn(),
	notePretenderFileWritten: vi.fn(),
}));

vi.mock('@markuplint/pretenders', () => pretenders);

const file = { filePath: '/project/page.tsx', sourceCode: '' };
const found = [{ selector: 'A', as: 'p' }];

beforeEach(() => {
	vi.resetAllMocks();
	pretenders.autoScan.mockResolvedValue(found);
});

describe('the caches of @markuplint/pretenders', () => {
	test.each([
		['are cleared once for the files that are read while they hold', { isCurrent: () => true }, 1],
		['are cleared for each file once the disk has changed', { isCurrent: () => false }, 3],
		// A version of the package without a record, which the range of the peer dependency allows
		['are cleared for each file when it is not told whether they hold', undefined, 3],
	])('%s', async (_, record, times) => {
		pretenders.clearPretenderCaches.mockReturnValue(record);
		const store = createPretenderStore();
		for (let i = 0; i < 3; i++) {
			expect(await store.resolve({ auto: true }, file)).toStrictEqual(found);
		}
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(times);
	});

	test('are those of another store as long as they hold', async () => {
		let holds = true;
		const record = { isCurrent: () => holds };
		pretenders.clearPretenderCaches.mockReturnValue(record);
		await createPretenderStore().resolve({ auto: true }, file);
		pretenders.getPretenderDiskRecord.mockReturnValue(record);
		await createPretenderStore().resolve({ auto: true }, file);
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(1);
		holds = false;
		await createPretenderStore().resolve({ auto: true }, file);
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(2);
	});

	test('are taken anew when another host has cleared them', async () => {
		const records = [{ isClosed: false }, { isClosed: false }];
		for (const record of records) {
			pretenders.clearPretenderCaches.mockReturnValueOnce({ isCurrent: () => true, ...record });
		}
		const closed = { isCurrent: () => true, isClosed: false };
		pretenders.clearPretenderCaches.mockReset().mockReturnValueOnce(closed).mockReturnValue(records[1]);
		const store = createPretenderStore({ isOneRun: true });
		await store.resolve({ auto: true }, file);
		closed.isClosed = true;
		await store.resolve({ auto: true }, file);
		await store.resolve({ auto: true }, file);
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(2);
	});

	test('are asked before each file whether they hold, but not in one run, nor all the time for a large project', async () => {
		const isCurrent = vi.fn(() => true);
		const timesOf = async (size: number, options = {}) => {
			isCurrent.mockClear();
			pretenders.clearPretenderCaches.mockReturnValue({ isCurrent, size });
			const store = createPretenderStore(options);
			for (let i = 0; i < 21; i++) {
				await store.resolve({ auto: true }, file);
			}
			return isCurrent.mock.calls.length;
		};
		expect(await timesOf(500)).toBe(20);
		expect(await timesOf(100_000, { isOneRun: true })).toBe(0);
		// Each time the disk is asked, that takes 10 ms
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => (now += 10));
		expect(await timesOf(100_000)).toBeLessThan(10);
	});

	test('are not cleared for a file while another one is read with them', async () => {
		const { promise, resolve } = Promise.withResolvers<typeof found>();
		pretenders.clearPretenderCaches.mockReturnValue({ isCurrent: () => false });
		pretenders.autoScan.mockReturnValueOnce(promise);
		const store = createPretenderStore();
		const files = [store.resolve({ auto: true }, file), store.resolve({ auto: true }, file)];
		await vi.waitFor(() => expect(pretenders.autoScan).toHaveBeenCalled());
		await setImmediate();
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(1);
		resolve(found);
		await Promise.all(files);
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(2);
	});

	test('are not touched for a configuration that names no component of a file', async () => {
		const data = [{ selector: 'A', as: 'p' }];
		const store = createPretenderStore();
		expect(await store.resolve({ data }, file)).toStrictEqual(data);
		expect(pretenders.clearPretenderCaches).not.toHaveBeenCalled();
	});
});

describe('a file whose components cannot be read', () => {
	const error = new Error('EMFILE');

	beforeEach(() => {
		pretenders.clearPretenderCaches.mockReturnValue({ isCurrent: () => true });
		pretenders.autoScan.mockRejectedValueOnce(error);
	});

	test('fails, and the next one is read from the start', async () => {
		const store = createPretenderStore();
		await expect(store.resolve({ auto: true }, file)).rejects.toBe(error);
		expect(await store.resolve({ auto: true }, file)).toStrictEqual(found);
		expect(pretenders.clearPretenderCaches).toHaveBeenCalledTimes(2);
	});

	test('fails alone among the files that are read at the same time', async () => {
		const store = createPretenderStore();
		const results = await Promise.allSettled([
			store.resolve({ auto: true }, file),
			store.resolve({ auto: true }, file),
		]);
		expect(results).toStrictEqual([
			{ status: 'rejected', reason: error },
			{ status: 'fulfilled', value: found },
		]);
	});
});
