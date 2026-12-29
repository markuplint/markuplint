import type { FileSystem } from '@markuplint/js-native';

import fs from 'node:fs';
import module from 'node:module';

import { isFatalError } from '@markuplint/shared';

import { recordAbsence, recordRead } from './disk-record.js';
import { statOf } from './stat-of.js';

/** What Yarn Plug'n'Play has in the runtime (https://yarnpkg.com/advanced/pnpapi). */
interface PnpApi {
	resolveToUnqualified(
		request: string,
		issuer: string,
		options: { readonly considerBuiltins: boolean },
	): string | null;
}

/**
 * Makes the file system that modules are resolved in: that of Node.js, which is the archives of Yarn Plug'n'Play too. The
 * disk record has what it is asked, as the resolution of a module is made from the answers.
 *
 * @returns The file system
 */
export function createRecordedFileSystem(): FileSystem {
	return {
		isCaseSensitive: isCaseSensitive(),
		isFile(filePath) {
			const isThere = statOf(filePath)?.isFile() ?? false;
			if (isThere) {
				recordRead(filePath);
			} else {
				recordAbsence(filePath, 'file');
			}
			return isThere;
		},
		isDirectory(directory) {
			const isThere = statOf(directory)?.isDirectory() ?? false;
			if (!isThere) {
				recordAbsence(directory, 'directory');
			}
			return isThere;
		},
		readFile(filePath) {
			recordRead(filePath);
			return tryTo(() => decode(fs.readFileSync(filePath)));
		},
		realPath: filePath => tryTo(() => fs.realpathSync.native(filePath)),
		findPackage(name, directory) {
			const { findPnpApi } = module as { readonly findPnpApi?: (path: string) => PnpApi | null };
			const issuer = `${directory}/`;
			const api = findPnpApi?.(issuer);
			return api ? tryTo(() => api.resolveToUnqualified(name, issuer, { considerBuiltins: false })) : undefined;
		},
	};
}

/** What cannot be read is not there, for what asks. */
function tryTo<T>(read: () => T): T | null {
	try {
		return read();
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		return null;
	}
}

/** The encodings that a byte order mark tells, in hexadecimal digits. Without one of these, a text is UTF-8. */
const ENCODINGS: Readonly<Record<string, string>> = { fffe: 'utf-16le', feff: 'utf-16be' };

/** A text by its byte order mark, which is no part of it, as TypeScript reads a config. */
function decode(bytes: Buffer): string {
	return new TextDecoder(ENCODINGS[bytes.toString('hex', 0, 2)]).decode(bytes);
}

/** Whether another case in the name of a file is another file. This one is there, so its name in the other case tells. */
function isCaseSensitive(): boolean {
	const other = import.meta.filename.replaceAll(/\p{L}/gu, letter =>
		letter === letter.toUpperCase() ? letter.toLowerCase() : letter.toUpperCase(),
	);
	return process.platform !== 'win32' && !statOf(other);
}
