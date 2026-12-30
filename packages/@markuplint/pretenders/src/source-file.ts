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
import type { ImportBinding } from './import-resolver/types.js';
import type {
	ComponentNodes,
	DeclaredName,
	Module,
	ModuleLanguage,
	NamedComponent,
	TagName,
} from '@markuplint/js-native';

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
	#bindings: readonly ImportBinding[] | undefined;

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

	/**
	 * The names that its tags of JSX have and that lead to another module: those of its imports, and of the variables that hold
	 * what one gives (`const Item = ui.Item`, `const Item = require('./item').Item`).
	 */
	get bindings(): readonly ImportBinding[] {
		this.#bindings ??= [...this.module.bindings, ...this.names.flatMap(it => toBinding(it) ?? [])];
		return this.#bindings;
	}

	/** The names that it gives to something itself, each as the tags of JSX have it. */
	get names(): readonly (DeclaredName | TagName)[] {
		const { declared, tags } = this.module;
		const inner = new Set(tags.map(it => it.name));
		return [...tags, ...declared.filter(it => !inner.has(it.name))];
	}

	/**
	 * Those of {@link bindings} that a template sees of the file as its script. A variable that it, or what uses the component,
	 * can set to something else is not one of them (`let Item = ui.Item`).
	 */
	get bindingsOfTemplate(): readonly ImportBinding[] {
		const { bindings, declared } = this.module;
		return [...bindings, ...declared.flatMap(it => (it.isWritable ? [] : (toBinding(it) ?? [])))];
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

/**
 * Reads a component that is known to come from another module as an import of it.
 *
 * @param component - The component
 * @returns The binding, `null` when it is not known where the component comes from
 */
export function toBinding({ name, source, importedName }: NamedComponent): ImportBinding | null {
	return source === undefined || importedName === undefined
		? null
		: { localName: name, importedName, source, type: 'dynamic', isValue: true };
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
