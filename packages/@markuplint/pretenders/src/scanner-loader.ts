import type { ComponentScanner } from './component-scanner.js';
import type { MLASTDocument } from '@markuplint/ml-ast';

import { isFatalError, missingPackageOf } from '@markuplint/shared';

import { closeDiskRecord, recordMissingPackage } from './disk-record.js';

const SCANNER_PACKAGES: Record<string, string> = {
	'.vue': '@markuplint/vue-parser/component-scanner',
	'.svelte': '@markuplint/svelte-parser/component-scanner',
	'.astro': '@markuplint/astro-parser/component-scanner',
};

const scannerCache = new Map<string, ComponentScanner | null>();

/**
 * The package of the parser of the language of a file, by its extension. Unlike {@link SCANNER_PACKAGES}
 * it holds the languages that have no scanner (JSX, MDX), as the name of a component is the rule of the
 * parser (`Parser#isComponentName` of `@markuplint/parser-utils`). The parser packages are optional
 * `peerDependencies` of this package (`peerDependenciesMeta`), so that installing markuplint does not
 * install them and the frameworks they depend on, and are loaded dynamically, as the scanners are: this
 * package must not import them statically, so that one that is not installed only leaves its language
 * to the default rule, and an MDX file to what `extractMdxEsm` finds without it.
 */
const PARSER_PACKAGES: Record<string, string> = {
	'.vue': '@markuplint/vue-parser',
	'.svelte': '@markuplint/svelte-parser',
	'.astro': '@markuplint/astro-parser',
	'.mdx': '@markuplint/mdx-parser',
	'.js': '@markuplint/jsx-parser',
	'.jsx': '@markuplint/jsx-parser',
	'.ts': '@markuplint/jsx-parser',
	'.tsx': '@markuplint/jsx-parser',
	'.mjs': '@markuplint/jsx-parser',
	'.cjs': '@markuplint/jsx-parser',
	'.mts': '@markuplint/jsx-parser',
	'.cts': '@markuplint/jsx-parser',
};

type NameRule = (name: string) => boolean;

/**
 * What this package asks of a parser: `Parser#isComponentName` of every one, `isNativeTag` of
 * the parser of a language whose templates resolve a tag to a component unless it is a native one (Vue), and the
 * tree of a file of a language that has no scanner to ask for its script (MDX).
 */
export type LoadedParser = {
	readonly parse: (source: string) => MLASTDocument;
	readonly isComponentName: NameRule;
	readonly isNativeTag?: NameRule;
};

/**
 * The load of the parser for each extension, kept as a promise so that the files analysed at the same
 * time share one import. It settles to `null` for an extension that has no parser, or whose parser
 * is not installed. A load that failed otherwise is dropped, so that it is tried again.
 */
const parserLoads = new Map<string, Promise<LoadedParser | null>>();

/** What the loads settled to: the sync reader of {@link getLoadedComponentNameRule}. */
const loadedParsers = new Map<string, LoadedParser>();

/** The extensions whose parser failed to load for a reason other than not being installed, and was warned of. */
const warnedFaults = new Set<string>();

async function importParser(ext: string): Promise<LoadedParser | null> {
	const pkg = PARSER_PACKAGES[ext];
	if (!pkg) {
		return null;
	}
	try {
		const mod: {
			parser: {
				parse(source: string): MLASTDocument;
				isComponentName(name: string): boolean;
				isNativeTag?(name: string): boolean;
			};
		} = await import(pkg);
		const { parser } = mod;
		return {
			parse: source => parser.parse(source),
			isComponentName: name => parser.isComponentName(name),
			...(typeof parser.isNativeTag === 'function' ? { isNativeTag: name => parser.isNativeTag!(name) } : {}),
		};
	} catch (error: unknown) {
		if (isFatalError(error)) {
			throw error;
		}
		// A parser that is not installed is for the caller to do without: the scanner of the same package
		// has said so (`getScanner`), and a file of a language with no scanner is not linted without its parser.
		// Only the parser package itself missing is that: a module the parser needs that is missing is a fault.
		if (missingPackageOf(error) === pkg) {
			recordMissingPackage(pkg, import.meta.dirname);
			return null;
		}
		// A fault may pass (a build that was not done yet), so it is not kept: the next call tries again, and
		// the warning is given once.
		parserLoads.delete(ext);
		closeDiskRecord();
		if (!warnedFaults.has(ext)) {
			warnedFaults.add(ext);
			// eslint-disable-next-line no-console
			console.warn(`Failed to load the parser for ${ext}:`, error instanceof Error ? error.message : error);
		}
		return null;
	}
}

/**
 * Loads the parser of the language of a file.
 *
 * @param ext - The extension of the file, with the dot
 * @returns The parser, or `null` for an extension that no parser reads, or whose parser is not installed or fails to load
 */
export async function loadParser(ext: string): Promise<LoadedParser | null> {
	let load = parserLoads.get(ext);
	if (!load) {
		load = importParser(ext);
		parserLoads.set(ext, load);
	}
	return await load;
}

/**
 * Loads the rule that tells the name of a component from that of an element in the language of a file,
 * which is the parser's own. Without a parser to ask (an extension no parser reads, or a parser package
 * that is not installed) there is no rule, and {@link getLoadedComponentNameRule} says so.
 *
 * It is async, as the package is loaded dynamically; what reads the rule is sync, so
 * `analyzeImports`, which every binding comes from, calls it first.
 *
 * @param ext - The extension of the file, with the dot
 */
export async function loadComponentNameRule(ext: string): Promise<void> {
	const parser = await loadParser(ext);
	if (parser) {
		loadedParsers.set(ext, parser);
	}
}

/**
 * The rule that {@link loadComponentNameRule} loaded for an extension, or `undefined` when it has not
 * been loaded or there is none.
 *
 * @param ext - The extension of the file, with the dot
 * @returns The rule, or `undefined`
 */
export function getLoadedComponentNameRule(ext: string): NameRule | undefined {
	return loadedParsers.get(ext)?.isComponentName;
}

/**
 * The `isNativeTag` of the parser that {@link loadComponentNameRule} loaded for an extension: whether a tag
 * name is a native element to the language, so that the template does not resolve it to a component. `undefined`
 * when it has not been loaded, or the parser has none.
 *
 * @param ext - The extension of the file, with the dot
 * @returns The rule, or `undefined`
 */
export function getLoadedNativeTagRule(ext: string): NameRule | undefined {
	return loadedParsers.get(ext)?.isNativeTag;
}

/**
 * Forgets what the loads of the scanners and the parsers settled to, so that the next call looks again.
 *
 * The parsers are the user's to install, so one can be installed while a long-running host (watch mode, an
 * editor) runs, and what was settled as "not installed" would otherwise be kept until the process ends. A
 * module that loaded stays in the module cache of the runtime, so what is loaded again is only what had failed.
 * A load in flight when this is called settles to what it found, and the next call looks again: loads that
 * overlap a clear may import the same module twice, which costs nothing, and never keep a stale answer.
 * Called by `clearPretenderCaches`.
 */
export function clearScannerLoaderCaches(): void {
	scannerCache.clear();
	parserLoads.clear();
	loadedParsers.clear();
	warnedFaults.clear();
}

/**
 * Loads the component scanner of the parser that reads the files of an extension (`.vue`, `.svelte`,
 * `.astro`), once per extension: the result, `null` included, is kept for the life of the process.
 *
 * The parser package is an optional peer of this package, so it may not be installed. Without it, or when
 * its scanner fails to load, the language is skipped with a warning and the result is `null`.
 *
 * @param ext - The extension of the file, with the dot
 * @returns The scanner, or `null` for an extension that has none, or whose parser is not installed or fails to load
 */
export async function getScanner(ext: string): Promise<ComponentScanner | null> {
	const cached = scannerCache.get(ext);
	if (cached !== undefined) {
		return cached;
	}

	const pkg = SCANNER_PACKAGES[ext];
	if (!pkg) {
		scannerCache.set(ext, null);
		return null;
	}

	try {
		const mod: { componentScanner: ComponentScanner } = await import(pkg);
		scannerCache.set(ext, mod.componentScanner);
		return mod.componentScanner;
	} catch (error: unknown) {
		// Deliberately guard-less (see the module JSDoc of `errors/index.ts` in `@markuplint/shared`): the parser
		// is installed by the user, and importing its scanner runs the code of its libraries, so a
		// Tier-1-shaped error here may come from a broken installation and not from markuplint. The
		// language is skipped with a warning rather than ending the run.
		//
		// Only the parser package itself missing is "not installed": a module the scanner needs that is
		// missing is a fault, as in `importParser`.
		const parserPkg = pkg.replace('/component-scanner', '');
		if (missingPackageOf(error) === parserPkg) {
			recordMissingPackage(parserPkg, import.meta.dirname);
			// eslint-disable-next-line no-console
			console.warn(`Parser package "${parserPkg}" is not installed. Skipping ${ext} files.`);
		} else {
			closeDiskRecord();
			// eslint-disable-next-line no-console
			console.warn(
				`Failed to load component scanner for ${ext}:`,
				error instanceof Error ? error.message : error,
			);
		}
		scannerCache.set(ext, null);
		return null;
	}
}
