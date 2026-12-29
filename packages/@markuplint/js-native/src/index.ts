/**
 * The parts of markuplint for JavaScript that are written in Rust (`crates/markuplint-js-bindings`), whatever they are
 * loaded as: native code, which is in a package for each platform, or WebAssembly.
 *
 * The import of this package loads nothing; the first call does. When an import fails, the user is told that the parser is
 * not installed, and not why (`generalImport()` of `@markuplint/file-resolver`). What a call throws reaches the user with
 * its own message, which says what to do.
 *
 * The code, this package and those that read the numbers (`@markuplint/jsx-parser`, `@markuplint/pretenders`) have to be of
 * one release: nothing in the numbers says which form they have. The versions are pinned for that, and `yarn release` makes
 * a new version of all of these packages each time.
 *
 * @module
 */
import type { ParseJsx, ScanComponents } from './types.js';

import { host } from './host.js';
import { lazy, loadBinding } from './load.js';

export { NativeCodeError } from './load.js';
export type * from './types.js';

const load = lazy(() => loadBinding(host));

/**
 * Parses a source as JSX with TypeScript.
 *
 * @param source - The source
 * @param elementTypeOf - Says what an element is by its name
 * @returns The nodes, or the first syntax error
 * @throws {NativeCodeError} When the code cannot be loaded
 * @see {@link ParseJsx}
 */
export const parseJsx: ParseJsx = (source, elementTypeOf) => load().parseJsx(source, elementTypeOf);

/**
 * Finds the components of a JavaScript or TypeScript module, and says what each renders.
 *
 * @param source - The source
 * @param hasJsx - Whether it can have JSX, which a `.ts` file cannot
 * @param withCalls - Whether to say which calls are in each component
 * @returns The components
 * @throws {NativeCodeError} When the code cannot be loaded
 * @see {@link ScanComponents}
 */
export const scanComponents: ScanComponents = (source, hasJsx, withCalls) =>
	load().scanComponents(source, hasJsx, withCalls);
