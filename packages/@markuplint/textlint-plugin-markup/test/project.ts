import { mkdtemp, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** The dictionary of `textlint-rule-prh` that the specs use: it reports ウエブ. */
export const DICTIONARY = 'version: 1\nrules:\n  - expected: ウェブ\n    patterns:\n      - ウエブ\n';

/**
 * Makes a directory outside the repository, so that no configuration of the repository is found from it. The caller
 * removes it.
 *
 * @param files - The content of each file, by its name
 * @returns The absolute path of the directory, without a symbolic link in it (the one of macOS has one)
 */
export async function createProject(files: Readonly<Record<string, string>>): Promise<string> {
	const directory = await realpath(await mkdtemp(path.join(os.tmpdir(), 'textlint-plugin-markup-')));
	for (const [name, content] of Object.entries(files)) {
		await writeFile(path.join(directory, name), content);
	}
	return directory;
}
