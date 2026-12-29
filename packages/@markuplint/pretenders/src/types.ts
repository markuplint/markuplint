import type { ImportBinding } from './import-resolver/types.js';
import type { PretenderScanOptions, Pretender } from '@markuplint/ml-config';

/**
 * A scan method function signature used by pretender scanners.
 * Accepts a list of absolute file paths and optional scan options,
 * and returns a promise resolving to an array of discovered pretender mappings.
 *
 * @template O - The scan options type, extending PretenderScanOptions
 */
export type PretenderScannerScanMethod<O extends PretenderScanOptions = PretenderScanOptions> =
	/**
	 * @param files Absolute file paths. If it includes a relative path, throw an error.
	 * @param options - Optional scan configuration
	 */
	(files: readonly string[], options?: Readonly<O>) => Promise<Pretender[]>;

/**
 * The CSS selector string that identifies a component (e.g., the component name).
 * Derived from the `selector` property of a Pretender.
 */
export type Identifier = Pretender['selector'];

/**
 * The native HTML element identity that a component pretends to be.
 * Can be a simple element name string or an object with detailed mapping.
 * Derived from the `as` property of a Pretender.
 */
export type Identity = Pretender['as'];

/**
 * An import path string used to uniquely identify a component across files.
 * When provided, this is used as the map key instead of the component name,
 * enabling disambiguation of identically named components from different locations
 * (e.g., `../A/Button.vue` vs `../B/Button.vue`).
 */
export type ImportPath = string;

/**
 * The file being linted, as far as the names it gives its imports go. A component is
 * referenced by the name the importing file chooses (`import { Named as A }`, a default
 * import under any name), which the file that declares it does not know. So only a scan
 * that has an entry file can resolve a component under that name. `autoScan` has one and
 * passes it; a `scan` of a fixed set of files (the `scan` option of the config) has none.
 */
export interface PretenderScanEntry {
	/** Absolute path of the entry file. */
	readonly filePath: string;
	/** The import bindings of the entry file, as `analyzeImports` reports them. */
	readonly bindings: readonly ImportBinding[];
}

/**
 * Represents an attribute found on a JSX element during scanning.
 *
 * @deprecated Nothing of this package takes or gives it. It will be removed in the next major version.
 */
export type Attr = {
	/**
	 * The kind of attribute: static string, boolean, an expression (reported as the code it is
	 * written as, whether or not it is a literal), a prop of the component passed as it is
	 * (`aria-label={label}`), an expression whose code is not known (`dynamic`), or spread
	 */
	readonly nodeType: 'static' | 'boolean' | 'expression' | 'dynamic' | 'prop' | 'spread';
	/** The attribute name */
	readonly name: string;
	/**
	 * The attribute value (empty string for boolean, the code for `expression`, the name of the prop
	 * for `prop`, the code of the expression for spread)
	 */
	readonly value: string;
	/** Optional type annotation for the attribute */
	readonly type?: string;
};
