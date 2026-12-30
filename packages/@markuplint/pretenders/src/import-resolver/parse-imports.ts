import type { ImportBinding } from './types.js';

import { sourceFileOf } from '../source-file.js';

/**
 * Reads the import bindings of a script block, as those of a file of JavaScript are read, with the variables that hold what is
 * imported or required (`SourceFile#bindingsOfTemplate`). `import.meta` has none, nor has a
 * source-phase import, which binds no export, nor a dynamic import of anything but a string. A template literal without
 * substitutions is a string too.
 *
 * A script is broken in most of the moments while it is edited, and the components of its template are not to be lost at
 * each of them: the statements without a syntax error are read all the same.
 *
 * @param source - The script
 * @param hasJsx - Whether it can have JSX, as the ESM of MDX can
 * @returns The bindings
 */
export function parseImports(source: string, hasJsx = false): readonly ImportBinding[] {
	return sourceFileOf(hasJsx ? 'script.tsx' : 'script.ts', source).bindingsOfTemplate;
}
