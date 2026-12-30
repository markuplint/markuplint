import { realpathSync } from 'node:fs';
import module, { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { resolve } from 'import-meta-resolve';

import { log } from './debug.js';
import { fromFileURL, isRelativePath, toFileURL } from './path-utils.js';
import { fileExists, isFile } from './utils.js';

const rLog = log.extend('resolve-module');

const SELF = fromFileURL(import.meta.url);

const OFFICIAL_SCOPE = '@markuplint/';

/**
 * The names that {@link findModule} has found a file for, by the file. It is never cleared: a name is for what the user reads, and for
 * telling two versions of one plugin, and nothing is loaded in another way for being here.
 */
const names = new Map<string, string>();

/** The part of the API of Plug'n'Play that is used here (https://yarnpkg.com/advanced/pnpapi). */
interface PnpApi {
	resolveRequest(
		request: string,
		issuer: string,
		options: { readonly conditions: ReadonlySet<string> },
	): string | null;
	resolveToUnqualified(request: string, issuer: string): string | null;
}

/**
 * Finds a package that a configuration names from the directory of that configuration, as the project has it. An installer
 * need not put it in reach of this file: Yarn and pnpm do not when a workspace of a monorepo is what depends on it.
 *
 * It returns `null` when Markuplint itself reaches the same file. The name is enough then, and errors and `--show-config` go on
 * showing the name.
 *
 * It returns `null` too for a package of Markuplint of another major version, such as a parser that a workspace has not updated yet:
 * the AST of a parser of v4 makes v5 fail with a `TypeError`.
 *
 * @param name - What a configuration has for a module: a package, with a subpath or not, or a `#name` of the `imports` of the
 *   `package.json` that is in effect in the directory
 * @param dir - The directory of the configuration
 * @returns The absolute path of the file, or `null` for what is no package, is not found, or is in reach by its name
 */
export function findModule(name: string, dir: string): string | null {
	const found = locateModule(name, path.resolve(dir, 'index.js'));
	if (found === null || isSame(found, locateModule(name)) || isOfOtherMajor(name, dir)) {
		return null;
	}
	rLog('Found "%s" from "%s": %s', name, dir, found);
	names.set(found, name);
	return found;
}

/**
 * Finds the directory of a package as {@link findModule} finds a file, for the files in it that are read by their names.
 *
 * @param name - The name of a package, with a subpath or not
 * @param dir - The directory of the configuration
 * @returns The absolute path, or `null` as {@link findModule} gives it
 */
export function findPackageDirectory(name: string, dir: string): string | null {
	const given = splitSpecifier(name);
	const found = given && locatePackage(given.packageName, path.resolve(dir, 'index.js'));
	return !found || isSame(found, locatePackage(given.packageName)) || isOfOtherMajor(name, dir)
		? null
		: path.join(found, given.subpath);
}

/**
 * The name that a configuration has for a file that {@link findModule} has given.
 *
 * @param filePath - An absolute path
 * @returns The name, or `undefined` for any other file
 */
export function nameOfModule(filePath: string): string | undefined {
	return names.get(filePath);
}

/**
 * Finds the file of a package as `import` does it from another file, and a file in it that its `exports` do not have.
 *
 * @param name - A bare specifier
 * @param parent - The file that it is resolved from: this one unless it is given
 * @returns The absolute path, or `null` for what is no package or is not found
 */
export function locateModule(name: string, parent = SELF): string | null {
	const given = splitSpecifier(name);
	if (!given) {
		return null;
	}
	const found = resolveFrom(name, parent);
	// A package without `exports` gives a path for whatever is asked of it
	if (found !== null && isFile(found)) {
		return found;
	}
	if (!given.subpath) {
		return null;
	}
	const directory = locatePackage(given.packageName, parent);
	const file = directory && path.join(directory, given.subpath);
	return file && isFile(file) ? file : null;
}

/**
 * @param packageName - The name of a package without a subpath
 * @param parent - The file that it is resolved from
 * @returns The directory of the package, or `null` when it is not found
 */
export function locatePackage(packageName: string, parent = SELF): string | null {
	const installed = locateInstalled(packageName, parent);
	if (installed !== null) {
		return installed;
	}
	// The name of the package that has the file is resolved by its `exports`
	const entry = resolveFrom(packageName, parent);
	let dir = entry && path.dirname(entry);
	while (dir) {
		if (fileExists(path.join(dir, 'package.json'))) {
			return dir;
		}
		const above = path.dirname(dir);
		dir = above === dir ? null : above;
	}
	return null;
}

/**
 * The directories to look in are those of `require.resolve`, but not its result: where no `node_modules` is above the file, that of
 * Bun gives the package in its global cache, or downloads it (https://bun.com/docs/runtime/auto-install).
 */
function locateInstalled(packageName: string, parent: string): string | null {
	const pnp = findPnp(parent);
	if (pnp) {
		return orNotFound(packageName, parent, () => pnp.resolveToUnqualified(packageName, parent));
	}
	const directories = createRequire(parent).resolve.paths(`${packageName}/package.json`) ?? [];
	const directory = directories
		.map(nodeModules => path.join(nodeModules, packageName))
		.find(dir => isFile(path.join(dir, 'package.json')));
	return directory ? realpathSync(directory) : null;
}

/**
 * @param name - What a configuration has for a module
 * @returns The name of the package and the path in it, or `null` for a path
 */
export function splitSpecifier(name: string): { readonly packageName: string; readonly subpath: string } | null {
	if (name === '' || path.isAbsolute(name) || isRelativePath(name)) {
		return null;
	}
	const segments = name.split('/');
	const packageName = segments.splice(0, name.startsWith('@') ? 2 : 1).join('/');
	return { packageName, subpath: segments.join('/') };
}

/** Resolves a specifier to a path, which need not exist. */
function resolveFrom(name: string, parent: string): string | null {
	const pnp = findPnp(parent);
	const found = orNotFound(name, parent, () =>
		pnp
			? pnp.resolveRequest(name, parent, { conditions: new Set(['node', 'import', 'default']) })
			: fromURL(resolve(name, urlOf(parent))),
	);
	// A module of the runtime has no file
	return found && path.isAbsolute(found) ? path.normalize(found) : null;
}

/** The packages of Plug'n'Play are in archives and not in `node_modules`, and `import-meta-resolve` knows only the latter. */
function findPnp(parent: string): PnpApi | null {
	return (module as { findPnpApi?: (path: string) => PnpApi | null }).findPnpApi?.(parent) ?? null;
}

/**
 * The `catch` is not guarded by `isFatalError()`: a name that is no specifier (`a%2Fb`) is reported with a `TypeError`. An error
 * without a `code` does not come from a resolver, and is thrown.
 */
function orNotFound(name: string, parent: string, find: () => string | null): string | null {
	try {
		return find();
	} catch (error) {
		if (error instanceof Error && 'code' in error) {
			rLog('Not found "%s" from "%s": %s', name, parent, error.message);
			return null;
		}
		throw error;
	}
}

function urlOf(filePath: string): string {
	if (filePath === SELF) {
		return import.meta.url;
	}
	const url = toFileURL(filePath);
	// A path of a network (`\\server\share`), which is there on Windows alone
	return url === filePath ? pathToFileURL(filePath).href : url;
}

function isOfOtherMajor(name: string, dir: string): boolean {
	if (!name.startsWith(OFFICIAL_SCOPE)) {
		return false;
	}
	const given = splitSpecifier(name);
	const directory = given && locatePackage(given.packageName, path.resolve(dir, 'index.js'));
	const major = directory && majorOf(directory);
	const isOther = !!major && major !== majorOf(path.resolve(path.dirname(SELF), '..'));
	if (isOther) {
		rLog('"%s" from "%s" is of another major version: %s', name, dir, directory);
	}
	return isOther;
}

function majorOf(directory: string): string | undefined {
	const { version } = createRequire(SELF)(path.join(directory, 'package.json')) as { version?: string };
	return version?.split('.', 1)[0];
}

/** An editor can write the letter of a drive in lower case. */
function isSame(a: string, b: string | null): boolean {
	const normalize = (filePath: string) => filePath.replace(/^[a-z]:/i, drive => drive.toLowerCase());
	return b !== null && normalize(a) === normalize(b);
}

function fromURL(url: string): string | null {
	return url.startsWith('file:') ? fromFileURL(url) : null;
}
