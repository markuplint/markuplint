/**
 * @module disk-record
 *
 * What the disk was asked for the module-level caches of this package, and what it answered.
 *
 * Most of the caches are keyed by a path, so that they do not notice a change on the disk. A host that watches the
 * files clears them when one changes. A host that cannot watch, as it is called for one file after another (a plugin of
 * another tool), would have to clear them before each file, and what is read again then can be the whole project: a
 * `tsconfig.json` with `references` lists its files.
 *
 * The files that a scan has read (`dependencies`) do not tell such a host when to clear: a file that is made later is
 * none of them, though it can be the module that an import did not find, or a nearer `tsconfig.json`. So a record has
 * the answers "there is none" as well. As long as the disk gives the same answers, a new read gives the same result.
 *
 * A record lasts from one clear of the caches to the next. So what is asked for a cache is recorded where the disk is
 * asked, and not where the cache is used.
 */

import type ts from 'typescript';

import path from 'node:path';

import { isSymbolicLink, statOf } from './stat-of.js';

/**
 * The coarsest time stamp of a file system in use, in milliseconds: FAT counts in 2 seconds. What has changed within it
 * can change again and keep its time stamp.
 */
export const TIME_STAMP_PRECISION = 2000;

type Kind = 'directory' | 'file';

/** The names that were looked for in a directory in vain. The directory itself need not be there. */
type Absences = Record<Kind, Set<string>> & {
	/** That of the directory when the names were not in it. As long as it is the same, nothing has been made there */
	stamp: string | undefined;
};

/**
 * Tells a state of a file or a directory from another one: that of a directory changes with the names in it.
 *
 * @returns `undefined` for what has changed so recently that its time stamp does not tell
 */
function stampOf(filePath: string): string | undefined {
	const stats = statOf(filePath);
	if (!stats) {
		return 'none';
	}
	const { mtimeMs, ctimeMs, size, ino } = stats;
	const isSettled = Math.max(mtimeMs, ctimeMs) < Date.now() - TIME_STAMP_PRECISION;
	return isSettled ? [mtimeMs, ctimeMs, size, ino].join(' ') : undefined;
}

function isThere(filePath: string, kind: Kind): boolean {
	const stats = statOf(filePath);
	return (kind === 'file' ? stats?.isFile() : stats?.isDirectory()) ?? false;
}

/**
 * The answers of the disk from one clear of the caches to the next.
 */
export class DiskRecord {
	readonly #reads = new Map<string, string | undefined>();
	readonly #absences = new Map<string, Absences>();
	#isClosed = false;

	/**
	 * Whether the caches hold: they have not been cleared, and the disk gives the same answers. It is asked for the state
	 * of each file and directory of the record, and none is read.
	 *
	 * @returns `false` also when it is not known, as something changed right before it was read
	 */
	isCurrent(): boolean {
		if (this.#isClosed) {
			return false;
		}
		for (const [filePath, stamp] of this.#reads) {
			if (stamp === undefined || stampOf(filePath) !== stamp) {
				return false;
			}
		}
		for (const [directory, absences] of this.#absences) {
			const stamp = stampOf(directory);
			if (stamp !== undefined && stamp === absences.stamp) {
				continue;
			}
			for (const kind of ['directory', 'file'] as const) {
				for (const name of absences[kind]) {
					if (isThere(path.join(directory, name), kind)) {
						return false;
					}
				}
			}
			absences.stamp = stamp;
		}
		return true;
	}

	/**
	 * Records that a file is read, or the names in a directory. It is to be called before the read: what changes after
	 * the call has another state than the recorded one.
	 *
	 * @param filePath - The absolute path of the file or the directory
	 */
	recordRead(filePath: string): void {
		if (!this.#reads.has(filePath)) {
			this.#reads.set(filePath, stampOf(filePath));
		}
	}

	/**
	 * Records that nothing was found at a path.
	 *
	 * @param filePath - The absolute path that was looked at
	 * @param kind - What was looked for
	 */
	recordAbsence(filePath: string, kind: Kind): void {
		const directory = path.dirname(filePath);
		let absences = this.#absences.get(directory);
		if (!absences) {
			absences = { stamp: stampOf(directory), directory: new Set(), file: new Set() };
			this.#absences.set(directory, absences);
		}
		const name = path.basename(filePath);
		if (absences[kind].has(name)) {
			return;
		}
		if (isSymbolicLink(filePath)) {
			// What it points to can be made without a change of this directory
			this.recordRead(filePath);
		} else {
			absences[kind].add(name);
		}
	}

	/** Ends the record. It is not current from here on. */
	close(): void {
		this.#isClosed = true;
	}
}

let current = new DiskRecord();

/**
 * Starts a new record, for the caches that have been cleared. The one before it ends, whoever has it.
 *
 * @returns The record that the functions of this module write to from here on
 */
export function startDiskRecord(): DiskRecord {
	current.close();
	current = new DiskRecord();
	return current;
}

/**
 * Ends the record without a new one, for a cache with a result that can be another one though the disk is the same: the
 * failure of a load. The caches are used until they are cleared, and a host that asks clears them at its next file.
 */
export function closeDiskRecord(): void {
	current.close();
}

/**
 * {@link DiskRecord.recordRead} of the current record. What is installed is told by the `package.json` of its package,
 * which each install writes, so that the thousands of declaration files that the TypeScript program reads for an import
 * of a library are not looked at.
 *
 * @param filePath - The absolute path of the file or the directory
 */
export function recordRead(filePath: string): void {
	if (/[/\\]node_modules[/\\]/.test(filePath) && path.basename(filePath) !== 'package.json') {
		return;
	}
	current.recordRead(filePath);
}

/**
 * {@link DiskRecord.recordAbsence} of the current record.
 *
 * @param filePath - The absolute path that was looked at
 * @param kind - What was looked for
 */
export function recordAbsence(filePath: string, kind: Kind): void {
	current.recordAbsence(filePath, kind);
}

/**
 * Records that a package is not installed: in no `node_modules` that the runtime looks into.
 *
 * @param name - The name of the package
 * @param directory - The absolute path of the directory of the module that imports it
 */
export function recordMissingPackage(name: string, directory: string): void {
	const parent = path.dirname(directory);
	recordAbsence(path.join(directory, 'node_modules', name), 'directory');
	if (parent !== directory) {
		recordMissingPackage(name, parent);
	}
}

/** What asks the disk in a host of the TypeScript compiler. */
type LookupHost = Pick<ts.ModuleResolutionHost, 'directoryExists' | 'fileExists' | 'readFile'>;

/**
 * Makes the methods by which a host of the TypeScript compiler asks the disk record what they are asked: what the
 * compiler caches of a module resolution is made from the answers.
 *
 * @param host - What gives the answers
 * @returns The methods, to put in the place of those of the host
 */
export function recordLookups(host: LookupHost): Required<LookupHost> {
	return {
		fileExists(filePath) {
			const exists = host.fileExists(filePath);
			if (exists) {
				recordRead(filePath);
			} else {
				recordAbsence(filePath, 'file');
			}
			return exists;
		},
		directoryExists(directory) {
			const exists = host.directoryExists?.(directory) ?? true;
			if (!exists) {
				recordAbsence(directory, 'directory');
			}
			return exists;
		},
		readFile(filePath) {
			recordRead(filePath);
			return host.readFile(filePath);
		},
	};
}
