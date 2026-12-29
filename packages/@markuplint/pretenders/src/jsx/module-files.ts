import type { SourceFile } from '../source-file.js';

import { normalizePath, recordDependency, resolveModuleFile } from '../import-resolver/resolve-module-file.js';
import { readSourceFile, sourceFileOf } from '../source-file.js';

const MODULE = /\.[cm]?[jt]sx?$/i;

/** A file that says what the types of others are, and has no component. */
const DECLARATION = /\.d\.(?:[cm]?ts|[^./\\]+\.ts)$/i;

/** A package has its components in these only as it was built, and nothing says what is in them. */
const BUILT_PACKAGE = /[/\\]node_modules[/\\].*\.[cm]?jsx?$/i;

/** How the files are found. */
interface ModuleFilesOptions {
	/** Whether to give the files that these import as well, and those that those import */
	readonly followImports: boolean;
	/** The texts to take in place of those on the disk, by the normalized path */
	readonly sources: ReadonlyMap<string, string> | undefined;
	/** A sink for the files that the result depends on */
	readonly dependencies: Set<string> | undefined;
}

/**
 * Finds the modules to look for components in.
 *
 * A file comes after those that it imports. Of two components with one name, a tag that no import tells about is the one
 * that comes first.
 *
 * @param filePaths - The absolute paths of the files to start from
 * @param options - How they are found
 * @returns The files that can be read, each once
 */
export function moduleFiles(filePaths: readonly string[], options: ModuleFilesOptions): readonly SourceFile[] {
	const { followImports, sources, dependencies } = options;
	const found = new Set<string>();
	const files: SourceFile[] = [];

	/** Gives the files that are to be found before it, or nothing when it is none, or is found already. */
	const open = (filePath: string) => {
		const key = normalizePath(filePath);
		if (found.has(key) || !MODULE.test(filePath) || DECLARATION.test(filePath)) {
			return;
		}
		found.add(key);
		// Before the read: a file that cannot be read now, but comes back, is a change
		recordDependency(dependencies, filePath);
		const text = sources?.get(key);
		const file = text === undefined ? readSourceFile(filePath) : sourceFileOf(filePath, text);
		return file && { file, specifiers: (followImports ? file.module.specifiers : []).values() };
	};

	// Not by recursion: a chain of imports can be longer than the stack
	const opened: NonNullable<ReturnType<typeof open>>[] = [];
	for (const filePath of filePaths) {
		let next = open(filePath);
		while (next || opened.length > 0) {
			if (next) {
				opened.push(next);
				next = undefined;
			}
			const { file, specifiers } = opened.at(-1)!;
			const { done, value: specifier } = specifiers.next();
			if (done) {
				files.push(file);
				opened.pop();
				continue;
			}
			const resolved = resolveModuleFile(file.filePath, specifier, dependencies);
			if (resolved && !BUILT_PACKAGE.test(resolved)) {
				next = open(resolved);
			}
		}
	}
	return files;
}
