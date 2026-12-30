import type { Case } from './cases.ts';

import path from 'node:path';

import { pnpmOverrides } from '../isolated-env/overrides.ts';

/** How the packages are installed: by npm, by pnpm, and by Yarn with each of its linkers that is strict. */
export const INSTALLERS = ['npm', 'pnpm', 'yarn-pnp', 'yarn-pnpm'] as const;

/** One of {@link INSTALLERS}. */
export type Installer = (typeof INSTALLERS)[number];

/** What of `package.json` names a package that is installed with it. */
interface Manifest {
	readonly name: string;
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
}

/**
 * The compiler, in JavaScript and in Go, and the parser that needs it. The native code reads TypeScript, so a project does
 * without the 24 MB of it, and is free to have the version of TypeScript that it wants.
 */
const TYPESCRIPT = ['typescript', '@typescript/native-preview', '@typescript-eslint/typescript-estree'];

const LOCK_FILES = {
	npm: 'package-lock.json',
	pnpm: 'pnpm-lock.yaml',
	'yarn-pnp': 'yarn.lock',
	'yarn-pnpm': 'yarn.lock',
} as const satisfies Record<Installer, string>;

/** Where the project is when it is a workspace. */
const WORKSPACE = 'packages/app';

/**
 * Where a project is in what is installed.
 *
 * @param given - The project
 * @returns The path from the root, which is empty when the project is that
 */
export function directoryOf(given: Case): string {
	return given.isWorkspace ? WORKSPACE : '';
}

/**
 * The file that says what an installer has installed.
 *
 * @param installer - The installer
 * @returns The name of the file
 */
export function lockFileOf(installer: Installer): string {
	return LOCK_FILES[installer];
}

/**
 * The files that make a project of a user, before it is installed.
 *
 * The project lists what a user does. That the packages of this repository are the packed ones and not those of the
 * registry is told apart from it, in the way that each installer has for it.
 *
 * @param given - The project
 * @param installer - The installer
 * @param tarballs - Where each package of this repository is packed, as `file:` and a path
 * @param yarn - What a project of Yarn has of this repository: the `packageManager`, and the text of `.yarnrc.yml`
 * @returns The texts of the files by their paths
 */
export function projectFiles(
	given: Case,
	installer: Installer,
	tarballs: Readonly<Record<string, string>>,
	yarn: { readonly packageManager: string; readonly config: string },
): Readonly<Record<string, string>> {
	const isYarn = installer === 'yarn-pnp' || installer === 'yarn-pnpm';
	const dependencies = {
		dependencies: Object.fromEntries(
			given.packages.map(name => {
				const tarball = tarballs[name];
				if (tarball === undefined) {
					throw new Error(`${name} is not packed`);
				}
				return [name, tarball];
			}),
		),
	};
	const manifest = {
		name: `consumer-${given.name}`,
		private: true,
		...(given.isWorkspace ? { workspaces: [WORKSPACE] } : dependencies),
		...(installer === 'npm' && { overrides: tarballs }),
		...(isYarn && { packageManager: yarn.packageManager, resolutions: tarballs }),
	};
	const age = /^npmMinimalAgeGate: (\d+)d$/m.exec(yarn.config)?.[1];
	if (age === undefined) {
		throw new Error('The configuration of Yarn has no age in days that a version has to have');
	}
	const files = {
		...given.files,
		...(given.isWorkspace && {
			'package.json': JSON.stringify({ name: 'app', private: true, ...dependencies }, null, '\t'),
		}),
		'scan.json': JSON.stringify({
			...given.config,
			...(given.components && { pretenders: { scan: [{ files: `./${given.components.files}` }] } }),
		}),
		'auto.json': JSON.stringify({ ...given.config, ...(given.components && { pretenders: { auto: true } }) }),
	};
	return {
		...Object.fromEntries(
			Object.entries(files).map(([name, text]) => [path.posix.join(directoryOf(given), name), text]),
		),
		'package.json': JSON.stringify(manifest, null, '\t'),
		// There is no lock file to hold the packages of others, so what guards this repository has to guard here as well: no
		// script of a package runs, which pnpm has by default, and a version of the last days is not taken
		...(installer === 'npm' && { '.npmrc': `ignore-scripts=true\nmin-release-age=${age}\n` }),
		...(installer === 'pnpm' && {
			'pnpm-workspace.yaml': [
				`minimumReleaseAge: ${Number(age) * 24 * 60}`,
				...(given.isWorkspace ? ['packages:', `  - ${WORKSPACE}`] : []),
				pnpmOverrides(tarballs),
			].join('\n'),
		}),
		...(isYarn && {
			// Without a lock file of its own, Yarn takes the project for a part of one above it
			'yarn.lock': '',
			'.yarnrc.yml': withSettings(yarn.config, {
				nodeLinker: installer.slice('yarn-'.length),
				// Yarn turns both on in a workflow, where the empty lock file would be an error
				enableHardenedMode: 'false',
				enableImmutableInstalls: 'false',
				// The packed packages have another path in each run, and each would stay in the cache of the machine
				globalFolder: '../yarn',
			}),
		}),
	};
}

function withSettings(config: string, settings: Readonly<Record<string, string>>): string {
	const rest = config.split('\n').filter(line => !Object.keys(settings).some(key => line.startsWith(`${key}:`)));
	return [...rest, ...Object.entries(settings).map(entry => entry.join(': ')), ''].join('\n');
}

/**
 * The names that a lock file has of the compiler of TypeScript, and of what needs it.
 *
 * @param lockFile - The text of the lock file of npm, pnpm or Yarn
 * @returns The names
 */
export function typescriptIn(lockFile: string): readonly string[] {
	// npm names a package by its folder, or by its name when the folder has another, and the others by the name and the version
	return TYPESCRIPT.filter(name =>
		new RegExp(String.raw`node_modules/${name}"|"name": "${name}"|^\s*(?:resolution: )?["']?${name}@`, 'm').test(
			lockFile,
		),
	);
}

/**
 * The packages of this repository that a lock file has from the registry: they are the published ones, and not those that
 * are tested.
 *
 * @param lockFile - The text of the lock file of npm, pnpm or Yarn
 * @returns The names
 */
export function publishedIn(lockFile: string): readonly string[] {
	const name = String.raw`(markuplint|@markuplint/[\w-]+)`;
	const found = lockFile.matchAll(
		new RegExp(
			// In turn the address that npm has, the version of pnpm, and the resolution of Yarn
			String.raw`"resolved": "https?://[^/"]+/${name}/-/|^\s*'?${name}@\d|^\s*resolution: "${name}@npm:`,
			'gm',
		),
	);
	return [...new Set([...found].map(([, npm, pnpm, yarn]) => npm ?? pnpm ?? yarn!))];
}

/**
 * The packages of this repository that installing some of them can bring, those for the other platforms included: an
 * installer looks for each of them before it leaves it out.
 *
 * @param names - The packages
 * @param manifests - What each package of this repository depends on
 * @returns The names
 */
export function packagesFor(names: readonly string[], manifests: ReadonlyMap<string, Manifest>): ReadonlySet<string> {
	const found = new Set<string>();
	const rest = [...names];
	for (let name = rest.pop(); name !== undefined; name = rest.pop()) {
		const manifest = manifests.get(name);
		if (manifest && !found.has(name)) {
			found.add(name);
			rest.push(...Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies }));
		}
	}
	return found;
}
