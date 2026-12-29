/**
 * @module source-file
 *
 * The files that the components are looked for in, each of which is parsed once for all that is asked of it: by the native
 * code for JavaScript and TypeScript, and by the scanner of its language for a template.
 *
 * What is kept is that of the files on the disk, which other files import, so there are only as many as the project has
 * components. The file that is linted comes as text and is not kept: a run lints one after another, and nobody asks for
 * them again. Only the last one is, as several parts of this package ask for it while it is linted.
 *
 * A file is read from the disk each time it is asked for, and what was found in it is used again if its text is the same.
 * So an edit is seen without a clear of the caches.
 */

import type { ExportTable } from './export-table.js';
import type { ComponentNodes, Module, ModuleLanguage } from '@markuplint/js-native';

import fs from 'node:fs';

import { readModule, scanComponents } from '@markuplint/js-native';
import { isFatalError } from '@markuplint/shared';

import { recordRead } from './disk-record.js';
import { normalizePath } from './import-resolver/resolve-module-file.js';

function languageOf(filePath: string): ModuleLanguage {
	if (/\.[cm]?ts$/i.test(filePath)) {
		return 'ts';
	}
	return /\.tsx$/i.test(filePath) ? 'tsx' : 'js';
}

/** A file, and what is in it. */
export class SourceFile {
	readonly filePath: string;
	readonly text: string;
	readonly #scans: (ComponentNodes | undefined)[] = [];
	#module: Module | undefined;
	#exports: ExportTable | undefined;

	/**
	 * @param filePath - Its path, whose extension tells the language
	 * @param text - Its text
	 */
	constructor(filePath: string, text: string) {
		this.filePath = filePath;
		this.text = text;
	}

	/** What it imports, among other things. */
	get module(): Module {
		this.#module ??= readModule(this.text, languageOf(this.filePath));
		return this.#module;
	}

	/** What it exports. */
	get exports(): ExportTable {
		const { byName, starReExportSources } = this.module.exports;
		this.#exports ??= { byName: new Map(byName), starReExportSources };
		return this.#exports;
	}

	/**
	 * Finds the components in it.
	 *
	 * @param withCalls - Whether to say which calls are in each of them
	 * @returns The components
	 */
	scan(withCalls: boolean): ComponentNodes {
		return (this.#scans[Number(withCalls)] ??= scanComponents(
			this.text,
			languageOf(this.filePath) !== 'ts',
			withCalls,
		));
	}
}

const files = new Map<string, SourceFile>();
let latest: SourceFile | undefined;

/** Releases what is kept. No clear is needed for an edit of a file. */
export function clearSourceFiles(): void {
	files.clear();
	latest = undefined;
}

/**
 * Gives the file of a text that the caller has.
 *
 * @param filePath - Its path
 * @param text - Its text, which can be another one than that on the disk
 * @returns The file
 */
export function sourceFileOf(filePath: string, text: string): SourceFile {
	const kept = files.get(normalizePath(filePath));
	if (kept?.text === text) {
		return kept;
	}
	if (latest?.filePath !== filePath || latest.text !== text) {
		latest = new SourceFile(filePath, text);
	}
	return latest;
}

/**
 * Reads a file from the disk.
 *
 * @param filePath - Its absolute path
 * @param onError - Is told why it cannot be read
 * @returns The file, or `null` when it cannot be read
 */
export function readSourceFile(filePath: string, onError?: (error: unknown) => void): SourceFile | null {
	recordRead(filePath);
	let text: string;
	try {
		// Without a byte order mark, which is no part of the first line
		text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		onError?.(error);
		return null;
	}
	const key = normalizePath(filePath);
	const kept = files.get(key);
	if (kept?.text === text) {
		return kept;
	}
	const file = new SourceFile(filePath, text);
	files.set(key, file);
	return file;
}
