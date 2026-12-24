/**
 * What installing packages of this repository puts on the disk: each package that they reach, and its size.
 *
 * The closure is read from what is installed and not from the manifests alone, because the most of it is not ours:
 * `installedWith` of `@markuplint/test-tools` stops at the packages that ours list, and TypeScript comes in behind one of those.
 *
 * @module
 */
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface Manifest {
	readonly name: string;
	readonly version: string;
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
	readonly peerDependencies?: Readonly<Record<string, string>>;
	readonly peerDependenciesMeta?: Readonly<Record<string, { readonly optional?: boolean }>>;
}

/** A package of the closure. */
export interface InstalledPackage {
	readonly name: string;
	readonly version: string;
	readonly bytes: number;
	/** The packages that lead to it, from the one that was asked for. */
	readonly path: readonly string[];
}

/** The files that a publish takes of each package of a repository, relative to it, by its directory. */
export type PublishedFiles = ReadonlyMap<string, readonly string[]>;

/**
 * Lists what a publish of each package of a repository takes. Yarn is asked, because `files` and `.npmignore` decide it:
 * a list of names here would leave out what it does not know of, such as a native addon. It is asked for all of them at
 * once, because its start takes longer than its answer.
 *
 * @param root - The directory of a checkout that is installed and built
 * @returns The files of every package that is not private
 */
export function publishedFiles(root: string): PublishedFiles {
	const output = execFileSync(
		'yarn',
		['workspaces', 'foreach', '--all', '--no-private', 'pack', '--dry-run', '--json'],
		// On Windows `yarn` is a script, which only a shell starts
		{ cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' },
	);
	const published = new Map<string, string[]>();
	let files: string[] = [];
	// Each package is an object with its `base`, then one with the `location` of each file. The last line is no JSON
	for (const line of output.split('\n').filter(text => text.startsWith('{'))) {
		const { base, location } = JSON.parse(line) as { readonly base?: string; readonly location?: string };
		if (base !== undefined) {
			files = [];
			published.set(realpathSync(base), files);
		} else if (location !== undefined) {
			files.push(location);
		}
	}
	return published;
}

function sizeOf(path: string): number {
	const stat = lstatSync(path);
	if (!stat.isDirectory()) {
		return stat.isFile() ? stat.size : 0;
	}
	return readdirSync(path)
		.filter(name => name !== 'node_modules')
		.reduce((sum, name) => sum + sizeOf(join(path, name)), 0);
}

function sizeOfPackage(directory: string, published: () => PublishedFiles): number {
	if (directory.split(/[/\\]/).includes('node_modules')) {
		return sizeOf(directory);
	}
	const files = published().get(directory);
	if (files === undefined) {
		throw new Error(`${directory} is not published, and something that is installed needs it`);
	}
	return files.reduce((sum, file) => sum + sizeOf(join(directory, file)), 0);
}

/** Looks a package up as Node.js does: in the `node_modules` of each directory from the one that asks. */
function locate(name: string, from: string): string | null {
	for (let directory = from; ; directory = dirname(directory)) {
		const candidate = join(directory, 'node_modules', ...name.split('/'));
		if (existsSync(join(candidate, 'package.json'))) {
			return realpathSync(candidate);
		}
		if (dirname(directory) === directory) {
			return null;
		}
	}
}

/**
 * Reads what installing packages brings.
 *
 * A peer dependency that is not optional is followed too, as npm installs it. An optional dependency that is not there
 * (a binary for another platform) is left out: what is counted is what this platform has.
 *
 * @param root - The directory of a checkout that is installed and built
 * @param names - The packages to install
 * @param readPublished - Lists the files of the packages that are not installed but of the repository itself
 * @returns Each package once, those that take the most first
 */
export function installedClosure(
	root: string,
	names: readonly string[],
	readPublished: typeof publishedFiles = publishedFiles,
): InstalledPackage[] {
	let read: PublishedFiles | undefined;
	const published = () => (read ??= readPublished(root));
	const found = new Map<string, InstalledPackage>();
	const queue = names.map(name => ({ name, from: root, path: [] as readonly string[], isOptional: false }));
	for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
		const directory = locate(next.name, next.from);
		if (directory === null) {
			if (next.isOptional) {
				continue;
			}
			throw new Error(`${next.name} is not installed, and ${next.path.at(-1) ?? 'the command'} needs it`);
		}
		if (found.has(directory)) {
			continue;
		}
		const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as Manifest;
		const path = [...next.path, next.name];
		found.set(directory, {
			name: manifest.name,
			version: manifest.version,
			bytes: sizeOfPackage(directory, published),
			path,
		});
		const optional = Object.keys(manifest.optionalDependencies ?? {});
		const needed = [
			...Object.keys(manifest.dependencies ?? {}).filter(name => !optional.includes(name)),
			...Object.keys(manifest.peerDependencies ?? {}).filter(
				name => manifest.peerDependenciesMeta?.[name]?.optional !== true,
			),
		];
		queue.push(
			...needed.map(name => ({ name, from: directory, path, isOptional: false })),
			...optional.map(name => ({ name, from: directory, path, isOptional: true })),
		);
	}
	return [...found.values()].toSorted((a, b) => b.bytes - a.bytes);
}
