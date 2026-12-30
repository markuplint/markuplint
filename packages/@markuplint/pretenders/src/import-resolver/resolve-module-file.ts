/**
 * @module resolve-module-file
 *
 * Resolves an import specifier used inside a component file to an absolute
 * file path. The native code does it (the crate `markuplint-module-resolver`), as the
 * TypeScript compiler does: relative specifiers, extension inference, `baseUrl`/`paths`
 * aliases, and `node_modules` all behave as they do for `tsc`, and the crate says
 * what it adds: the files that TypeScript does not know (`.vue`, `.svelte`, `.astro`),
 * and the `resolve.alias` of a Vite config, which it reads and does not run.
 *
 * The disk is asked here, so that what the result depends on is recorded. The native code keeps
 * the answers until {@link clearModuleResolutionCaches}.
 *
 * Known limitation: path mappings are trusted like `tsc` — a mapping that
 * resolves outside the project is followed. An alias of another bundler, or one that
 * only a run of the Vite config tells, is not known.
 */

import type { FileSystem } from '@markuplint/js-native';

import path from 'node:path';

import { clearResolver, isPackageSpecifier as isPackage, resolveModule } from '@markuplint/js-native';

import { createRecordedFileSystem } from '../file-system.js';

/** Made at the first use, as it looks at the disk. */
let fileSystem: FileSystem | undefined;

/**
 * Clears what is known of the project configs and of the modules. None of it
 * expires on its own, so a long-running host (a watch-mode lint run, an
 * editor extension) that keeps calling `resolveModuleFile()` across file
 * edits must call this whenever it re-resolves without cache (e.g. after a
 * file change) — otherwise an edited `tsconfig.json` or Vite config (a new
 * alias) or a newly created file that makes a previously-unresolvable specifier
 * resolvable keeps using the stale parsed config / resolution result for
 * the rest of the process's lifetime. An edit to one of these configs is one a
 * host can learn of from the `dependencies` of `resolveModuleFile()`; the
 * creation of a file is not (it is not there to be reported yet), so a host
 * that watches only the reported files sees it with its next full
 * re-resolution.
 */
export function clearModuleResolutionCaches() {
	// Nothing has been asked yet, and the native code is not to be loaded for this
	if (fileSystem) {
		clearResolver();
	}
}

/**
 * Converts backslashes to `/`, regardless of the current OS, so that a path is
 * the same as those that the native code gives, and as those that are emitted for
 * cross-platform-stable output. Using `path.sep` here would be a no-op on
 * POSIX systems even when the input path was produced on Windows.
 *
 * @param filePath - The path to normalize
 * @returns `filePath` with all backslashes replaced by forward slashes
 */
export function normalizePath(filePath: string): string {
	return filePath.split('\\').join('/');
}

/**
 * Adds `filePath` to `dependencies` (see `PretenderScanOptions#dependencies`),
 * unless it is under `node_modules`. A no-op without a sink.
 *
 * @param dependencies - The sink, if the caller wants one
 * @param filePath - The path of a file the result depends on
 */
export function recordDependency(dependencies: Set<string> | undefined, filePath: string): void {
	if (!dependencies) {
		return;
	}
	const normalized = normalizePath(filePath);
	if (!normalized.includes('/node_modules/')) {
		dependencies.add(normalized);
	}
}

/**
 * Resolves a static import specifier found in `importerAbsPath` to an
 * absolute file path.
 *
 * @param importerAbsPath - Absolute path of the file containing the import
 * @param specifier - The module specifier text (e.g. `./Button`, `@/components/Button`)
 * @param dependencies - A sink for the governing project config (tsconfig or
 *                       jsconfig), what it `extends`, referenced configs
 *                       consulted for solution-style projects, and the nearest
 *                       Vite config (see `PretenderScanOptions#dependencies`)
 * @returns The normalized (`/`-delimited) absolute path of the resolved file,
 *          or `null` when resolution fails (e.g. a bare npm specifier with no
 *          matching package, or a relative specifier with no matching file).
 */
export function resolveModuleFile(
	importerAbsPath: string,
	specifier: string,
	dependencies?: Set<string>,
): string | null {
	fileSystem ??= createRecordedFileSystem();
	const { file, configs } = resolveModule(absolute(importerAbsPath), specifier, fileSystem);
	recordConfigs(dependencies, configs);
	return file;
}

/**
 * Whether `specifier`, which {@link resolveModuleFile} could not resolve, can only be a package
 * that is not installed. A specifier is taken for one when nothing could stand for it but a
 * package: it has the form of a package name (so not `@/x`, `~/x`, `#x` or `node:x`), no `paths`
 * pattern of the governing project matches it, and that project has no `baseUrl` (which makes
 * any bare specifier a path below it). When no referenced project included the importer, each
 * referenced project's `paths` / `baseUrl` is still checked — only then is a clear package name
 * taken for a package. The name must be lower case, as npm requires of a new package: a
 * capitalized bare specifier is more likely a bundler alias than a legacy package.
 *
 * A specifier with an alias of the Vite config is judged by what the alias leads to. A bare alias
 * that is not known (that of another bundler) is not told from a package: it is taken for one, as
 * `tsc` reports such an import as unresolved too.
 *
 * @param importerAbsPath - Absolute path of the file containing the import
 * @param specifier - The module specifier text
 * @param dependencies - A sink for the config files the decision was made with (see {@link resolveModuleFile})
 * @returns `true` when the specifier can only be a package
 */
export function isPackageSpecifier(importerAbsPath: string, specifier: string, dependencies?: Set<string>): boolean {
	fileSystem ??= createRecordedFileSystem();
	const answer = isPackage(absolute(importerAbsPath), specifier, fileSystem);
	recordConfigs(dependencies, answer.configs);
	return answer.isPackage;
}

function absolute(filePath: string): string {
	return normalizePath(path.resolve(filePath));
}

function recordConfigs(dependencies: Set<string> | undefined, configs: readonly string[]): void {
	for (const config of configs) {
		recordDependency(dependencies, config);
	}
}
