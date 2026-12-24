import path from 'node:path';

import { glob } from 'glob';
import Mocha from 'mocha';

/**
 * Runs the specs of this directory in the extension host. VS Code calls it, and ends with a failure when it rejects.
 *
 * A run that has tested nothing is a failure: Mocha takes no test for a pass, so a job whose specs are not found would
 * be green and say nothing.
 *
 * It rejects instead of ending the process, because the extension host sends what Mocha prints to the log of the job
 * asynchronously, and `process.exit()` loses the report of the tests that failed.
 */
export async function run() {
	const testFiles = await glob(path.resolve(__dirname, '*.spec.js'));

	if (testFiles.length === 0) {
		throw new Error(`No spec was found in ${__dirname}`);
	}

	const mocha = new Mocha({
		ui: 'tdd',
		color: true,
		failZero: true,
		forbidOnly: true,
	});

	for (const file of testFiles) {
		mocha.addFile(file);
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
