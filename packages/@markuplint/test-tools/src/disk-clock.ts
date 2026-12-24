import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

/**
 * Waits until what is written gets a later time stamp than all that has been written before the call.
 *
 * The clock of a disk is coarser than a test is quick: two changes within 16 ms can have the same time stamp on Windows,
 * and so can two within a millisecond under Deno, whose `Stats` have whole ones. A test that puts the clock of the
 * process forward (`vi.setSystemTime()`), so that a file is not a recent one, does not change that.
 *
 * It asks the file system of `os.tmpdir()`, where the files of the test have to be.
 */
export async function waitForNextTimeStamp(): Promise<void> {
	const directory = await mkdtemp(path.join(os.tmpdir(), 'time-stamp-'));
	const stampOfNewFile = (name: string) => {
		const file = path.join(directory, name);
		fs.writeFileSync(file, '');
		return fs.statSync(file).ctimeMs;
	};
	try {
		const first = stampOfNewFile('first');
		for (let i = 0; stampOfNewFile(`${i}`) <= first; i++) {
			await setTimeout(1);
		}
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}
