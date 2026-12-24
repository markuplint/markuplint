import path from 'node:path';

import { glob } from 'glob';
import Mocha from 'mocha';

/**
 * Runs the specs of this directory in the extension host. VS Code calls it, and ends with a failure when it rejects.
 *
 * A run without a test is a failure: Mocha takes it for one that passes, so a job whose specs are not found would be
 * green and say nothing. So would one with a `.only` left in it, of the tests that it leaves out.
 *
 * It rejects instead of ending the process, because the extension host sends what Mocha prints to the log of the job
 * asynchronously, and `process.exit()` loses the report of the tests that failed.
 */
export async function run() {
	// Neither an absolute pattern nor `absolute: true`. On Windows, `glob` reads the backslashes of a pattern as escapes,
	// and it returns the drive letter in upper case, while VS Code loads this file with a lower-case one: for the module
	// cache of Node.js the two are different files, and the specs would get a second Mocha.
	const testFiles = await glob('*.spec.js', { cwd: __dirname });

	if (testFiles.length === 0) {
		throw new Error(`No spec was found in ${__dirname}`);
	}

	const mocha = new Mocha({
		ui: 'tdd',
		color: true,
		failZero: true,
		forbidOnly: true,
	});

	for (const file of testFiles.toSorted()) {
		mocha.addFile(path.join(__dirname, file));
	}

	return new Promise<void>((resolve, reject) => {
		mocha.run(failures => {
			if (failures > 0) {
				reject(new Error(`The specs ended with ${failures} failure(s). A run without a test counts as one.`));
			} else {
				resolve();
			}
		});
	});
}
