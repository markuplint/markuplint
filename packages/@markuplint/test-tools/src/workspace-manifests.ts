import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The fields of a `package.json` that the dependency policy specs read, and `scripts/release/`. Node.js runs this file
 * there with the types stripped, so it imports no other file of the package: the `.js` of such an import is not there.
 */
export interface WorkspaceManifest {
	readonly name: string;
	readonly version: string;
	readonly private?: boolean;
	readonly main?: string;
	readonly os?: readonly string[];
	readonly cpu?: readonly string[];
	readonly libc?: readonly string[];
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
	readonly devDependencies?: Readonly<Record<string, string>>;
	readonly peerDependencies?: Readonly<Record<string, string>>;
	readonly peerDependenciesMeta?: Readonly<Record<string, { readonly optional?: boolean }>>;
	readonly publishConfig?: Readonly<Record<string, unknown>>;
	readonly repository?: string | { readonly url?: string };
}

const packagesDir = path.resolve(import.meta.dirname, '../../..');
const rootDir = path.dirname(packagesDir);

/**
 * Whether a package name is one of this repository's own packages.
 *
 * @param name - The name of a dependency
 * @returns `true` for `markuplint` and the `@markuplint/*` packages
 */
export function isInternal(name: string): boolean {
	return name === 'markuplint' || name.startsWith('@markuplint/');
}

/**
 * Reads the `package.json` of `markuplint` and of every package under `packages/@markuplint`, the
 * private ones included.
 *
 * @returns The manifests
 */
export function readWorkspaceManifests(): readonly WorkspaceManifest[] {
	return [
		path.join(packagesDir, 'markuplint', 'package.json'),
		...readdirSync(path.join(packagesDir, '@markuplint')).map(dir =>
			path.join(packagesDir, '@markuplint', dir, 'package.json'),
		),
	]
		.filter(p => existsSync(p))
		.map(p => JSON.parse(readFileSync(p, 'utf8')) as WorkspaceManifest);
}

/**
 * Reads the `package.json` of every package that Lerna publishes: those of the `packages` of `lerna.json` that are not
 * private. Unlike {@link readWorkspaceManifests}, it has the packages outside `packages/@markuplint` too.
 *
 * @returns The manifests
 */
export function readPublishedManifests(): readonly WorkspaceManifest[] {
	const { packages } = JSON.parse(readFileSync(path.join(rootDir, 'lerna.json'), 'utf8')) as {
		readonly packages: readonly string[];
	};
	return globSync(
		packages.map(pattern => `${pattern}/package.json`),
		{ cwd: rootDir },
	)
		.map(file => JSON.parse(readFileSync(path.join(rootDir, file), 'utf8')) as WorkspaceManifest)
		.filter(manifest => manifest.private !== true);
}

/**
 * Every package of this repository that installing `name` reaches, and the third-party packages they
 * list directly. The dependencies of a third-party package are not followed: they are not this
 * repository's to declare.
 *
 * @param name - The package to install
 * @param manifests - The manifests of this repository's packages by name
 * @returns The names of the packages installed with it, itself included
 */
export function installedWith(name: string, manifests: ReadonlyMap<string, WorkspaceManifest>): ReadonlySet<string> {
	const installed = new Set<string>();
	const queue = [name];
	for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
		if (installed.has(current)) {
			continue;
		}
		installed.add(current);
		const manifest = manifests.get(current);
		if (isInternal(current) && manifest) {
			queue.push(...Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies }));
		}
	}
	return installed;
}
