import path from 'node:path';

import { normalizePath } from './import-resolver/resolve-module-file.js';

/**
 * How many imports in a row are followed.
 *
 * It bounds runaway traversal (a deep or wrongly resolved chain) rather than expressing a real limit on legitimate component
 * nesting; the value itself was picked without a measured basis, which is why `pretenders.auto` lets a config override it for
 * what the linted file imports. The limit holds for every file type because the `scan()` of `autoScan` is told not to follow
 * imports (`followImports: false`): otherwise the JSX scanner would pull in whatever the collected files import, past this
 * depth.
 */
export const DEFAULT_DEPTH = 8;

const SCANNABLE_EXTENSIONS = new Set([
	'.js',
	'.jsx',
	'.ts',
	'.tsx',
	'.mjs',
	'.cjs',
	'.mts',
	'.cts',
	'.vue',
	'.svelte',
	'.astro',
]);

const DECLARATION_SUFFIXES = ['.d.ts', '.d.mts', '.d.cts'];

/**
 * @param filePath - The path of a file
 * @returns Whether components can be in it, by its name
 */
export function isScannable(filePath: string): boolean {
	return SCANNABLE_EXTENSIONS.has(path.extname(filePath).toLowerCase()) && !isDeclarationFile(filePath);
}

/**
 * @param filePath - The path of a file
 * @returns Whether it is one of the declarations of TypeScript, which has no component
 */
export function isDeclarationFile(filePath: string): boolean {
	const lower = filePath.toLowerCase();
	return DECLARATION_SUFFIXES.some(suffix => lower.endsWith(suffix));
}

/**
 * @param filePath - The path of a file
 * @returns Whether it is that of an installed package, which the walks of the imports do not enter
 */
export function isPackagePath(filePath: string): boolean {
	return normalizePath(filePath).includes('/node_modules/');
}

/**
 * @param filePath - The path of a file
 * @returns Whether it is of a language of templates, with one component in each file
 */
export function isTemplateFile(filePath: string): boolean {
	return /\.(?:vue|svelte|astro)$/i.test(filePath);
}

/**
 * @param filePath - The path of a file
 * @returns Whether it is a module of JavaScript or TypeScript
 */
export function isModuleFile(filePath: string): boolean {
	return /\.(?:[cm]?[jt]s|[jt]sx)$/i.test(filePath);
}
