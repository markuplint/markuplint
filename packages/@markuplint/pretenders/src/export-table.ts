/**
 * @module export-table
 *
 * The per-file table of what a module exports, which resolves each exported
 * name back to either a local declaration or a re-export of another module.
 * This replaces name-guessing when linking an imported identifier to the
 * pretender entry for the declaration it actually refers to — including
 * `export default`, aliased named exports, and barrel-style re-exports
 * (`export { X } from './y'`), which are just a special case of the same
 * lookup instead of separate logic.
 *
 * A binding the file imports and exports again (`import Item from './Item';
 * export default Item`) is recorded as a re-export of what it imports, as the
 * file declares no component under that name.
 *
 * A default export or a top-level variable that a loader call initializes
 * (`export default lazy(() => import('./b/Item'))`) declares no component either: it is the
 * component of the module it loads. It is recorded as wrapping a re-export of that module, so that
 * another file importing it under any name is resolved to the component that is loaded, as it
 * would be for the static `import` of it.
 *
 * Only top-level export and import syntax, and the initializers of top-level variables, are
 * in it; nothing is resolved across files (that is `resolve-module-file`'s job), and
 * `export * from` chains are not followed — a star re-export is recorded as-is, and any
 * caller doing multi-file resolution must decide how far to follow it.
 *
 * Type-only exports (`export type { X } from`, `export type *`, an inline
 * `type` specifier) are left out: a type carries no component, and both the
 * declaration lookup and `autoScan`'s walk (through {@link getReExportSources})
 * read this one table, so they agree on which statements lead anywhere.
 */

/**
 * Where a single exported name resolves to: a declaration in the same file,
 * or a re-export of a name from another module.
 */
export type ExportEntry =
	| {
			readonly kind: 'local';
			readonly localName: string;
			/**
			 * For a default export that is no binding ({@link DEFAULT_LOCAL_NAME}), the binding
			 * it wraps (`memo(Item)` wraps `Item`), or for a
			 * binding that a loader call initializes, the export of the module the call loads
			 * (`lazy(() => import('./b/Item'))` wraps the default export of `./b/Item`, as a
			 * re-export). When the scanner finds no component of its own in the default
			 * export, it is the component of this binding, if that has one.
			 */
			readonly wraps?: ExportEntry;
	  }
	| {
			readonly kind: 're-export';
			readonly source: string;
			readonly importedName: string;
			/**
			 * The file exports a binding it imports (`import X from`, then `export default X`),
			 * or a loader call that loads the module (`lazy(() => import('./b/Item'))`). The
			 * import statement or the `import()` already leads `autoScan`'s walk there, so
			 * {@link getReExportSources} leaves it out.
			 */
			readonly viaImport?: true;
	  };

/**
 * The `localName` of a default export that has no local binding (`export default () => ...`,
 * `export default function () {...}`). No local binding can be named `default`, a reserved
 * word, so it never stands for another declaration of the file. The JSX scanner keys such a
 * component by the same name.
 */
export const DEFAULT_LOCAL_NAME = 'default';

/**
 * A file's export surface: `exports` of `SourceFile` (`source-file.ts`). It is made by the native code
 * (the crate `markuplint-module-index`).
 */
export interface ExportTable {
	/** Exported name (`'default'` for the default export) → where it comes from. */
	readonly byName: ReadonlyMap<string, ExportEntry>;
	/** Module specifiers of `export * from '...'` statements found in the file. */
	readonly starReExportSources: readonly string[];
}

/**
 * Lists the module specifiers a file re-exports from, named, namespace and
 * star re-exports alike (type-only ones are not in the table). A specifier
 * appears once per name re-exported from it, so callers that want each
 * module once deduplicate.
 *
 * @param table - The file's export table
 * @returns The re-exported module specifiers, named and namespace first, then star
 */
export function getReExportSources(table: ExportTable): string[] {
	const sources: string[] = [];
	for (const entry of table.byName.values()) {
		if (entry.kind === 're-export' && !entry.viaImport) {
			sources.push(entry.source);
		}
	}
	return [...sources, ...table.starReExportSources];
}
