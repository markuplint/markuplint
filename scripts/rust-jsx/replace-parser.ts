import type { Plugin } from 'vite';

import path from 'node:path';

const PACKAGE = path.resolve(import.meta.dirname, '../../packages/@markuplint/jsx-parser');

/**
 * The modules that give the parser: the source for the specs of the package, and the build for all others.
 *
 * `lib/parser.js` is not one of them: `differences.rust.ts` takes the exported parser from it, to compare the two.
 */
const PARSER_MODULES = new Set(['src/index.ts', 'src/parser.ts', 'lib/index.js'].map(file => path.join(PACKAGE, file)));

/**
 * Gives the parser on the Rust parser to whatever imports the one of `@markuplint/jsx-parser`, by its name or by a path.
 *
 * @returns The plugin, for `plugins` of a vitest config
 */
export function replaceJSXParser(): Plugin {
	return {
		name: 'markuplint:rust-jsx-parser',
		enforce: 'pre',
		async resolveId(id, importer, options) {
			const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
			return resolved && PARSER_MODULES.has(path.normalize(resolved.id))
				? path.join(import.meta.dirname, 'parser.ts')
				: resolved;
		},
	};
}
