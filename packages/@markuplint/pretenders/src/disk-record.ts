/**
 * @module disk-record
 *
 * What the disk was asked for the module-level caches of this package, and what it answered.
 *
 * Most of the caches are keyed by a path, so that they do not notice a change on the disk. A host that watches the
 * files clears them when one changes. A host that cannot watch, as it is called for one file after another (a plugin of
 * another tool), would have to clear them before each file, and what is read again then can be the whole project.
 *
 * The files that a scan has read (`dependencies`) do not tell such a host when to clear: a file that is made later is
 * none of them, though it can be the module that an import did not find, or a nearer `tsconfig.json` or Vite config. So a record has
 * the answers "there is none" as well. As long as the disk gives the same answers, a new read gives the same result.
 *
 * A record lasts from one clear of the caches to the next. So what is asked for a cache is recorded where the disk is
 * asked, and not where the cache is used.
 */

import fs from 'node:fs';
import path from 'node:path';

import { isFatalError } from '@markuplint/shared';

import { isSymbolicLink, statOf } from './stat-of.js';

/**
 * The coarsest time stamp of a file system in use, in milliseconds: FAT counts in 2 seconds. What has changed within it
 * can change again and keep its time stamp.
 */
const TIME_STAMP_PRECISION = 2000;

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

/** The path without links, or the path itself when nothing is there. */
function realPathOf(filePath: string): string {
	try {
		return fs.realpathSync.native(filePath);
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		return filePath;
	}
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
	/** The paths of {@link #reads} by the real ones, but for those that are still to be resolved. */
	readonly #keysOfRealPaths = new Map<string, string>();
	#unresolved: string[] = [];
	#isClosed = false;

	/** Whether the caches have been cleared since, or a load has failed. */
	get isClosed(): boolean {
		return this.#isClosed;
	}

	/** How many files and directories {@link isCurrent} asks the disk for, which is what it takes its time for. */
	get size(): number {
		return this.#reads.size + this.#absences.size;
	}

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
		const key = path.normalize(filePath);
		if (!this.#reads.has(key)) {
			this.#reads.set(key, stampOf(key));
			this.#unresolved.push(key);
		}
	}

	/**
	 * Takes in that a file has been written. {@link isCurrent} is `false` from then on, for a host that has read it before.
	 * It is the same file by whichever path it was read and written, as links in a workspace lead to files of the project.
	 *
	 * @param filePath - The absolute path of the file
	 * @returns Whether it is one of those that were read
	 */
	recordWrite(filePath: string): boolean {
		for (const key of this.#unresolved) {
			this.#keysOfRealPaths.set(realPathOf(key), key);
		}
		this.#unresolved = [];
		const key = this.#keysOfRealPaths.get(realPathOf(path.normalize(filePath)));
		if (key === undefined) {
			return false;
		}
		this.#reads.set(key, undefined);
		return true;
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
 * Gives the record that is written to now, for one more host that reads with the caches as they are.
 *
 * @returns The record since the caches were cleared the last time
 */
export function currentDiskRecord(): DiskRecord {
	return current;
}

/**
 * {@link DiskRecord.recordWrite} of the current record.
 *
 * @param filePath - The absolute path of the file that has been written
 * @returns Whether it is one of those that were read
 */
export function recordWrite(filePath: string): boolean {
	return current.recordWrite(filePath);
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
 * which each install writes, so that the declaration files that an import of a library leads to are not looked at.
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
