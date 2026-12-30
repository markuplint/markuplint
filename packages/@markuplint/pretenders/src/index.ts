/**
 * @module @markuplint/pretenders
 *
 * Provides scanning utilities for detecting component-to-element mappings (pretenders)
 * in source files. Pretenders allow markuplint to understand which native HTML
 * elements a component renders, enabling accurate linting of component-based code.
 *
 * ## Scanning
 *
 * - {@link scan} — Unified entry point that dispatches to the appropriate scanner by file extension
 * - {@link jsxScanner} — Scans JSX/TSX files using the native code of `@markuplint/js-native`
 * - {@link templateScanner} — Scans Vue, Svelte, and Astro SFC files using markuplint's parsers
 *
 * ## Import resolution
 *
 * - {@link analyzeImports} — Extracts import bindings from component script blocks
 *   (Vue `<script setup>`, Vue Options API, Svelte, Astro, MDX)
 * - {@link resolveComponentImport} — Resolves a component name to its import binding. In a Vue
 *   file (pass its path) a tag is looked up as Vue does: as written, camelized, then capitalized
 *   (`<foo-bar>` and `<fooBar>` are `import FooBar`); elsewhere a kebab-case name is looked up as its PascalCase
 * - {@link resolveBarrelExport} — Resolves barrel file (`index.ts`/`index.js`) re-exports
 *   to original source modules. Call this separately after `analyzeImports` when an import
 *   source points to a directory with a barrel index.
 *
 * Dynamic imports (`import('./path')`) are included in bindings with `type: 'dynamic'`.
 * One that is assigned to a name (`const Item = lazy(() => import('./Item'))`) or read into
 * a variable (`const { Item } = await import('./Item')`) is bound under that name; otherwise
 * `localName` is the sentinel `'*'`. Check `type === 'dynamic'`
 * to distinguish from namespace imports. The whole module read into a variable
 * (`const UI = await import('./ui')`) is a `type: 'namespace'` binding, as `import * as UI` is.
 * Its members are the member tags `UI.Item`, and `UI.default` for a default export. A namespace of a
 * template component file (`import * as m from './Item.svelte'`, `{#await import('./Item.svelte') then m}`)
 * has one member, `m.default`, the file's own component: a tag with a dot is a component, and the file
 * has no export table to name another.
 *
 * ## Lint-time disambiguation
 *
 * - {@link disambiguatePretenders} — Given a flat pretender list and the file currently
 *   being linted, keeps the candidate whose `filePath` / `localName` agree with that
 *   file's binding of the name (import first; own-file only where the language allows),
 *   so `pretending()`'s selector-only match does not pick whichever same-named component
 *   was scanned first.
 *
 * ## On-demand resolution
 *
 * - {@link autoScan} — Resolves pretenders for a single lint target by walking its own
 *   import graph (breadth-first, extension-agnostic) instead of requiring pre-configured
 *   `files`/`scan` glob patterns, up to a configurable number of import hops. Backs the
 *   `pretenders: { auto: true }` config option.
 *
 * ## Components of an app of Vue
 *
 * - {@link readGlobalComponents} — Reads which components are registered for the whole app, from the files that do so
 *   (`app.component('Item', Item)`) or that declare them to the type checker (`interface GlobalComponents`). A template has
 *   them without an import. {@link scan}, {@link autoScan} and {@link disambiguatePretenders} take the result
 * - {@link scanGlobalComponents} — Resolves the pretenders of those that a single lint target has, and no others. Backs the
 *   `pretenders: { globalComponents: './src/main.ts' }` config option
 *
 * ## Caching
 *
 * - {@link clearPretenderCaches} — Clears the module-level caches that back import/export
 *   resolution (module resolution, tsconfig and Vite config parsing, export tables, what was found in
 *   the source files, auto-scan results) and what was settled about the parsers: one that
 *   was not installed is looked for again, as the parsers are the user's to install while
 *   the host runs. A long-running host (watch mode, an editor
 *   extension) that re-resolves pretenders across file edits must call this after each
 *   edit. Some of these caches do notice a file's content changing on their own, but the
 *   ones keyed by path alone — module resolution, tsconfig and Vite config parsing, disk-backed export
 *   tables, and auto-scan results (keyed on the ENTRY file only, so an edit to a
 *   dependency is invisible to them) — do not, and keep resolving as they did before the
 *   change for the rest of the process's lifetime. Which cache covers which case is an
 *   implementation detail that has shifted before: treat "call it after every edit" as
 *   the contract rather than reasoning about the exceptions.
 *
 *   Which files an edit matters for is what {@link ScanOptions.dependencies} (and
 *   {@link AutoScanOptions.dependencies}, {@link DisambiguateOptions.dependencies}) report: a host
 *   watches those, and calls this when one of them changes. Edits to the entry file itself need
 *   no watching — {@link autoScan} keys its cache on that file's text.
 *
 *   A host that cannot watch, as it is called for one file after another, would have to clear the
 *   caches before each file. Instead it asks the {@link DiskRecord} that {@link clearPretenderCaches}
 *   gives: whether the disk still answers as it did when the caches were made. That covers a file that
 *   is made later, which no list of the files that were read can. A second host of the process reads
 *   with the same caches ({@link getPretenderDiskRecord}): it would take them from the first one if it
 *   cleared them. A host that knows what changes, as nothing but itself writes the files, says so
 *   ({@link notePretenderFileWritten}) and need not ask the disk. Of a file that is linted nothing is
 *   kept, the last one excepted, but for where its imports lead.
 *
 *   Content that has no on-disk representation yet (an editor's unsaved buffer) is handled
 *   separately, by passing it as `sources` to {@link scan} / {@link autoScan} rather than
 *   by invalidating caches.
 */

import type { DiskRecord } from './disk-record.js';

import { clearAutoScanCache } from './auto-scan.js';
import { clearExportTableCache } from './dependency-mapper.js';
import { currentDiskRecord, recordWrite, startDiskRecord } from './disk-record.js';
import { clearModuleResolutionCaches } from './import-resolver/resolve-module-file.js';
import { clearScannerLoaderCaches } from './scanner-loader.js';
import { clearSourceFiles } from './source-file.js';

export type { AutoScanOptions } from './auto-scan.js';
export { autoScan, scanGlobalComponents } from './auto-scan.js';
export type { DiskRecord } from './disk-record.js';
export type { DisambiguateOptions } from './disambiguate.js';
export { disambiguatePretenders } from './disambiguate.js';
export { jsxScanner } from './jsx/index.js';
export { templateScanner } from './template/index.js';
export type { ReadGlobalComponentsOptions } from './read-global-components.js';
export { readGlobalComponents } from './read-global-components.js';
export { scan } from './scan.js';
export type { ScanOptions } from './scan.js';
export { analyzeImports, resolveComponentImport, resolveBarrelExport } from './import-resolver/index.js';
export type { ImportBinding, ImportAnalysisResult } from './import-resolver/types.js';
export type * from './types.js';

/**
 * Clears the module-level caches that back import/export resolution (see the
 * module-level "Caching" section above for why a long-running host must call this).
 *
 * @returns The record of what is read from the disk from here on. A host that cannot watch
 *   the files asks it whether the caches still hold, and calls this again when they do not
 */
export function clearPretenderCaches(): DiskRecord {
	clearExportTableCache();
	clearModuleResolutionCaches();
	clearSourceFiles();
	clearAutoScanCache();
	clearScannerLoaderCaches();
	return startDiskRecord();
}

/**
 * Gives the record since the module-level caches were cleared the last time, for a host that starts while the caches are
 * those of another one.
 *
 * @returns The record. The host can read with the caches as they are when it is current, and clears them when not
 */
export function getPretenderDiskRecord(): DiskRecord {
	return currentDiskRecord();
}

/**
 * Takes in that the host has written a file: what the module-level caches have of its content is cleared. Where the imports
 * lead is kept, unless the file can decide it: any `.json` file, or a Vite config. The names of the latter are
 * those of `NAMES` in `crates/markuplint-module-resolver/src/vite.rs`.
 *
 * @param filePath - The absolute path of the file, which was there before
 * @returns Whether it was read for the pretenders, so that those the host keeps can be other ones now
 */
export function notePretenderFileWritten(filePath: string): boolean {
	if (!recordWrite(filePath)) {
		return false;
	}
	if (/\.json$|[/\\]vite\.config\.[cm]?[jt]s$/i.test(filePath)) {
		clearPretenderCaches();
	} else {
		clearExportTableCache();
		clearAutoScanCache();
	}
	return true;
}

// Companion Module pattern types
export type {
	ComponentScanner,
	ComponentScanResult,
	ComponentScanAttr,
	ComponentScanScriptSource,
	ComponentScanTemplateImport,
} from './component-scanner.js';
