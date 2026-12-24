/**
 * An implementation of the JSX parser and of Pretenders to record: the built packages of a checkout.
 *
 * The packages are loaded by the path of the checkout and not by their names, because the reference of a comparison is
 * another checkout (`pinned.ts`): `markuplint` of that checkout then loads the parser, the specs, the rules and
 * Pretenders of its own `node_modules`, and nothing of the two is mixed.
 *
 * @module
 */
import type { MLASTDocument, MLParser } from '@markuplint/ml-ast';
import type * as PretendersExports from '@markuplint/pretenders';
import type * as MarkuplintExports from 'markuplint';

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The directory of this checkout. */
export const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/, '');

/** The functions of `@markuplint/pretenders` that are recorded. */
export type PretendersModule = Pick<
	typeof PretendersExports,
	| 'analyzeImports'
	| 'autoScan'
	| 'clearPretenderCaches'
	| 'disambiguatePretenders'
	| 'jsxScanner'
	| 'resolveBarrelExport'
	| 'resolveComponentImport'
	| 'scan'
>;

/** The packages of a checkout. */
export interface Implementation {
	/** The directory of the checkout. */
	readonly root: string;
	readonly parser: MLParser;
	readonly parse: (source: string) => MLASTDocument;
	readonly pretenders: PretendersModule;
	readonly markuplint: Pick<typeof MarkuplintExports, 'MLEngine'>;
	/** The names of the rules of `@markuplint/rules`. */
	readonly ruleNames: readonly string[];
}

/**
 * The path of the entry of a built package.
 *
 * @param root - The directory of a checkout
 * @param name - The name of the package
 * @returns The absolute path of its `lib/index.js`
 */
export function entryOf(root: string, name: string): string {
	return join(root, 'packages', ...name.split('/'), 'lib', 'index.js');
}

/**
 * Loads a built package of a checkout.
 *
 * @param root - The directory of the checkout
 * @param name - The name of the package
 * @returns Its exports
 */
export async function loadPackage<T>(root: string, name: string): Promise<T> {
	const entry = entryOf(root, name);
	if (!existsSync(entry)) {
		throw new Error(`There is no ${entry}: the checkout has to be built`);
	}
	return (await import(/* @vite-ignore */ pathToFileURL(entry).href)) as T;
}

/**
 * Loads the packages of a checkout.
 *
 * @param root - The directory of a checkout that is built
 * @returns The implementation
 */
export async function loadImplementation(root: string): Promise<Implementation> {
	const { parser } = await loadPackage<{ parser: MLParser }>(root, '@markuplint/jsx-parser');
	const pretenders = await loadPackage<PretendersModule>(root, '@markuplint/pretenders');
	const markuplint = await loadPackage<Implementation['markuplint']>(root, 'markuplint');
	const { default: rules } = await loadPackage<{ default: Readonly<Record<string, unknown>> }>(
		root,
		'@markuplint/rules',
	);
	return {
		root,
		parser,
		parse: source => parser.parse(source),
		pretenders,
		markuplint,
		ruleNames: Object.keys(rules).toSorted(),
	};
}
