import { setImmediate } from 'node:timers/promises';

import { beforeEach, describe, expect, test, vi } from 'vitest';

import { createPretenderStore } from './pretender-store.js';

const pretenders = vi.hoisted(() => ({
	autoScan: vi.fn(),
	disambiguatePretenders: vi.fn(),
	clearPretenderCaches: vi.fn(),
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
