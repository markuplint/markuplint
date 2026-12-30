/**
 * The parts of markuplint for JavaScript that are written in Rust (`crates/markuplint-js-bindings`), whatever they are
 * loaded as: native code, which is in a package for each platform, or WebAssembly.
 *
 * The import of this package loads nothing; the first call does. When an import fails, the user is told that the parser is
 * not installed, and not why (`generalImport()` of `@markuplint/file-resolver`). What a call throws reaches the user with
 * its own message, which says what to do.
 *
 * The code, this package and those that read what it gives (`@markuplint/jsx-parser`, `@markuplint/tagged-template-literal-parser`,
 * `@markuplint/pretenders`) have to be of one release: nothing in the numbers says which form they have, nor in the
 * questions of `readCode` and `resolve` and the JSON that answers them. The versions are pinned for that, and
 * `yarn release` makes a new version of all of these packages each time.
 *
 * @module
 */
import type {
	Ask,
	CalledName,
	CodeNode,
	ComponentLanguage,
	FileSystem,
	JsxSyntaxError,
	Module,
	ModuleLanguage,
	ParseJsx,
	ScanComponents,
	ScriptProps,
	TaggedTemplate,
	TemplateExpression,
} from './types.js';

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

const LANGUAGES = { js: 0, tsx: 1, ts: 2 } as const satisfies Record<ModuleLanguage, number>;
const COMPONENT_LANGUAGES = { vue: 0, svelte: 1, astro: 2 } as const satisfies Record<ComponentLanguage, number>;

/** Puts several texts in one: each after its length, which is in two code units. */
function join(pieces: readonly string[]): string {
	// eslint-disable-next-line unicorn/prefer-code-point -- these are units of UTF-16
	return pieces.map(piece => String.fromCharCode(piece.length % 65_536, piece.length >>> 16) + piece).join('');
}

/**
 * Reads what a module imports and exports.
 *
 * @param source - The source
 * @param language - How it is read
 * @returns What it imports and exports
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readModule(source: string, language: ModuleLanguage): Module {
	return JSON.parse(load().readCode(0, source, LANGUAGES[language]));
}

/**
 * Reads what the script of a component says of its props.
 *
 * @param source - The script
 * @param language - The language of the component
 * @param hasJsx - Whether the script can have JSX
 * @returns The props
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readScript(source: string, language: ComponentLanguage, hasJsx: boolean): ScriptProps {
	return JSON.parse(load().readCode(1, source, COMPONENT_LANGUAGES[language] * 2 + Number(hasJsx)));
}

/**
 * Reads an expression in a template that can have markup in it.
 *
 * @param pieces - Its code, in the pieces that the markup leaves
 * @returns What it renders
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readExpression(pieces: readonly string[]): TemplateExpression {
	return JSON.parse(load().readCode(2, join(pieces), 0));
}

/**
 * Reads the code of a text in a template (`{{ code }}`).
 *
 * @param code - The code
 * @param language - The language of the component
 * @returns What it renders
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readInterpolation(code: string, language: ComponentLanguage): readonly CodeNode[] {
	return JSON.parse(load().readCode(3, code, COMPONENT_LANGUAGES[language]));
}

/**
 * Reads what a call in a template calls (`{@render children?.()}`).
 *
 * @param code - The code of the call
 * @returns What it calls, in each of the alternatives that the code has
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readCalled(code: string): readonly CalledName[] {
	return JSON.parse(load().readCode(4, code, 0));
}

/**
 * Finds the tagged template literals of a source, which is TypeScript or JavaScript without JSX.
 *
 * @param source - The source
 * @returns Those with a tag that has a name, in the order that they start in, or the first syntax error
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function readTaggedTemplates(source: string): readonly TaggedTemplate[] | JsxSyntaxError {
	return JSON.parse(load().readCode(5, source, 0));
}

/** Answers what the native code asks: `crates/markuplint-js-bindings/src/files.rs`. */
function askerOf(files: FileSystem): Ask {
	return (question, path) => {
		switch (question) {
			case 0: {
				return files.isFile(path) ? '' : null;
			}
			case 1: {
				return files.isDirectory(path) ? '' : null;
			}
			case 2: {
				return files.readFile(path);
			}
			case 3: {
				return files.realPath(path);
			}
			case 5: {
				return replace(...(JSON.parse(path) as [string, string, string, string]));
			}
			default: {
				const end = path.lastIndexOf('\n');
				const found = files.findPackage(path.slice(end + 1), path.slice(0, end));
				return found === undefined ? null : (found ?? '');
			}
		}
	};
}

/**
 * What a regular expression of a config makes of a text, or `null` when the text does not match, or when the
 * pattern is not a valid regular expression.
 */
function replace(pattern: string, flags: string, text: string, replacement: string): string | null {
	let regExp;
	try {
		regExp = new RegExp(pattern, flags);
	} catch (error) {
		if (!(error instanceof SyntaxError)) {
			throw error;
		}
		return null;
	}
	return regExp.test(text) ? text.replace(regExp, replacement) : null;
}

/**
 * Finds the file that an import names, as the TypeScript compiler does. The aliases of a Vite config are followed too.
 *
 * What the file system says is kept until {@link clearResolver}, so it is asked once for each thing.
 *
 * @param importer - The file that has the import: an absolute path with `/`
 * @param specifier - What it names
 * @param files - The file system
 * @returns The file, or `null` when there is none, and the config files that say where to look
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function resolveModule(
	importer: string,
	specifier: string,
	files: FileSystem,
): { readonly file: string | null; readonly configs: readonly string[] } {
	return JSON.parse(load().resolve(0, join([importer, specifier]), files.isCaseSensitive, askerOf(files)));
}

/**
 * Says whether an import names a package, and neither a file nor what a config has a path for.
 *
 * @param importer - The file that has the import: an absolute path with `/`
 * @param specifier - What it names
 * @param files - The file system
 * @returns Whether it does, and the config files that say so
 * @throws {NativeCodeError} When the code cannot be loaded
 */
export function isPackageSpecifier(
	importer: string,
	specifier: string,
	files: FileSystem,
): { readonly isPackage: boolean; readonly configs: readonly string[] } {
	return JSON.parse(load().resolve(1, join([importer, specifier]), files.isCaseSensitive, askerOf(files)));
}

/** Forgets what {@link resolveModule} and {@link isPackageSpecifier} have learned of the file system. */
export function clearResolver(): void {
	load().clearResolver();
}
