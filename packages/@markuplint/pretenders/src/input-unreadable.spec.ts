import type * as FileSystem from 'node:fs/promises';

import { expect, test, vi } from 'vitest';

import { getFileList } from './input.js';

vi.mock('node:fs/promises', async importOriginal => ({
	...(await importOriginal<typeof FileSystem>()),
	stat: () => Promise.reject(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })),
}));

test('a file that cannot be read is not told as one that is not found', async () => {
	await expect(getFileList(['a.tsx'], import.meta.dirname)).rejects.toThrow('EACCES: permission denied');
});
