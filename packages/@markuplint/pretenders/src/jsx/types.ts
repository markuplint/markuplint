import type { PretenderScanEntry } from '../types.js';
import type { PretenderScanOptions } from '@markuplint/ml-config';

/**
 * Configuration options for the JSX pretender scanner.
 * Extends the base scan options with JSX-specific settings for handling
 * fragments, styled-components, and wrapper patterns.
 */
export interface PretenderScanJSXOptions extends PretenderScanOptions {
	/**
	 * Whether to scan the files that the given files import as well, and those
	 * that those import. Defaults to `true`. `false` scans exactly the given
	 * files, for callers that collect the files themselves and need their own
	 * limit to hold — see `autoScan`.
	 *
	 * It does not change how a reference to a component in another file is
	 * resolved: that reads the target file through the export table.
	 */
	followImports?: boolean;
	/**
	 * The file being linted, whose names for the components it imports are added as pretenders.
	 * Only `autoScan` has one.
	 */
	entry?: PretenderScanEntry;
	/**
	 * Files that are read only for what a component of the app renders. No pretender is given for what they declare,
	 * as nothing imports it, but for the names that {@link entry} has for it.
	 */
	filesForGlobals?: readonly string[];
	/** Patterns matching component names to treat as transparent fragments (children are scanned instead) */
	asFragment?: readonly (Readonly<RegExp> | string)[];
	/** Patterns matching tagged template expressions for CSS-in-JS libraries (e.g., styled.button) */
	taggedStylingComponent?: readonly (Readonly<RegExp> | string)[];
	/** Patterns matching HOC or wrapper function calls that extend another component */
	extendingWrapper?: readonly (string | Readonly<RegExp> | ExtendingWrapperCallerOptions)[];
}

/**
 * Configuration for identifying a wrapper/HOC function call and which
 * argument position contains the wrapped component reference.
 */
export type ExtendingWrapperCallerOptions = {
	/** Pattern to match the wrapper function identifier */
	readonly identifier: string | Readonly<RegExp>;
	/** The 1-based argument position that contains the wrapped component */
	readonly numberOfArgument: number;
};
