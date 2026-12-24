import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import { waitForNextTimeStamp } from './disk-clock.js';

let directory = '';

beforeEach(async () => {
	directory = await mkdtemp(path.join(os.tmpdir(), 'disk-clock-'));
});

afterEach(async () => {
	await rm(directory, { recursive: true, force: true });
});

test('a directory has another time stamp after each change', async () => {
	const stamps: number[] = [];
	for (const name of ['a', 'b', 'c', 'd', 'e']) {
		fs.writeFileSync(path.join(directory, name), '');
		stamps.push(fs.statSync(directory).mtimeMs);
		await waitForNextTimeStamp();
	}
	expect(stamps).toStrictEqual([...new Set(stamps)].toSorted((a, b) => a - b));
});
