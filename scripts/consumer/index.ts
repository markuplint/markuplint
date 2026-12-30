/**
 * Installs the packages of this repository as a user has them from the registry, and runs them:
 * `node --experimental-strip-types scripts/consumer/index.ts <npm|pnpm|yarn-pnp|yarn-pnpm> [the name of a case]...`
 *
 * In this repository every package is in reach of every other one, TypeScript included. The sandboxes of
 * `test/isolated-env/` list every package of this repository that they reach, which has the same effect. Here a project
 * lists only what a user writes (`cases.ts`), and is outside of the repository. So a package that is loaded and not declared
 * is not found by the linkers of Yarn that are strict. npm and pnpm put every package in reach of the others: they are here
 * for what they install. In the project of a monorepo, a workspace alone depends on the packages, so that Yarn has them neither in reach of
 * the root nor of Markuplint, which has to look for them from the configuration. No installer may bring the compiler of TypeScript, which the lock file tells.
 *
 * Not seen: a package that the project lists itself and another one loads without declaring it, as an optional peer. It is
 * in reach by the defaults of both linkers.
 * `@markuplint/textlint-plugin-markup`, `@markuplint/language-server` and
 * `@markuplint/create-rule` are in no project. `loaded-packages.spec.ts` of `@markuplint/test-tools` reads what every
 * package declares.
 *
 * It needs the build of the packages and the native code for this platform (`yarn build`, `yarn build:js-native`), and the
 * registry for the packages of others. The job `consumer` of `.github/workflows/nightly.yml` runs it.
 *
 * A project has no lock file, so a failure can come without a commit: from a release of `svelte`, `vue-eslint-parser` or
 * another package of others, or of pnpm, which is the latest one there. When the installation fails for the age of a version
 * (`npmMinimalAgeGate` in `.yarnrc.yml`), a range that we publish asks for a version of the last days, as after a security
 * update: it passes when the version is old enough. Run the one that failed again with its installer and its case.
 *
 * @module
 */
import type { Case } from './cases.ts';
import type { Installer } from './project.ts';

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { readWorkspaceManifests } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';

import { CASES } from './cases.ts';
import {
	directoryOf,
	INSTALLERS,
	lockFileOf,
	packagesFor,
	projectFiles,
	publishedIn,
	typescriptIn,
} from './project.ts';
import { compare, componentsIn, violationsIn } from './results.ts';

/** What runs a command of an installed package. `npx` looks for it in the registry when it is not installed, unless told */
const RUNNERS = {
	npm: ['npx', '--no-install'],
	pnpm: ['pnpm', 'exec'],
	'yarn-pnp': ['yarn', 'run'],
	'yarn-pnpm': ['yarn', 'run'],
} as const satisfies Record<Installer, readonly [string, ...string[]]>;

const root = path.resolve(import.meta.dirname, '../..');
const [installer, ...names] = process.argv.slice(2);
if (!isInstaller(installer)) {
	throw new Error(`Give one of ${INSTALLERS.join(', ')}`);
}
const cases = names.length === 0 ? CASES : CASES.filter(({ name }) => names.includes(name));
if (cases.length < names.length) {
	throw new Error(`The cases are ${CASES.map(({ name }) => name).join(', ')}`);
}

const directory = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'markuplint-consumer-')));
let failures = 0;
try {
	const tarballs = pack(path.join(directory, 'tarballs'));
	for (const given of cases) {
		const problems = run(given, installer, tarballs);
		process.stdout.write(`${problems.length === 0 ? 'ok' : 'FAILED'} ${installer} ${given.name}\n`);
		for (const problem of problems) {
			process.stdout.write(`${problem}\n`);
		}
		failures += problems.length;
	}
} finally {
	rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
}
process.exitCode = failures === 0 ? 0 : 1;

function isInstaller(name: string | undefined): name is Installer {
	return INSTALLERS.some(installer => installer === name);
}

/** Packs what the cases need, with the files that are published. */
function pack(to: string): Readonly<Record<string, string>> {
	mkdirSync(to);
	const manifests = new Map(readWorkspaceManifests().map(manifest => [manifest.name, manifest]));
	const packages = packagesFor(
		cases.flatMap(given => given.packages),
		manifests,
	);
	return Object.fromEntries(
		[...packages].map(name => {
			const file = path.join(to, `${name.replaceAll(/[@/]/g, '-')}.tgz`);
			execFileSync('yarn', ['workspace', name, 'pack', '--out', file], {
				cwd: root,
				stdio: ['ignore', 'ignore', 'inherit'],
			});
			return [name, `file:${file}`];
		}),
	);
}

/** Installs a project and runs markuplint in it, and gives what is not as it is to be. */
function run(given: Case, installer: Installer, tarballs: Readonly<Record<string, string>>): readonly string[] {
	const installed = path.join(directory, given.name);
	const project = path.join(installed, directoryOf(given));
	const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { packageManager: string };
	const files = projectFiles(given, installer, tarballs, {
		packageManager: manifest.packageManager,
		config: readFileSync(path.join(root, '.yarnrc.yml'), 'utf8'),
	});
	for (const [name, text] of Object.entries(files)) {
		const file = path.join(installed, name);
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, text);
	}

	const manager = installer === 'npm' ? 'npm' : RUNNERS[installer][0];
	const install = spawnSync(manager, ['install'], { cwd: installed, encoding: 'utf8' });
	if (install.error) {
		throw install.error;
	}
	if (install.status !== 0) {
		return [`The installation failed:\n${install.stdout}${install.stderr}`];
	}

	const lockFile = readFileSync(path.join(installed, lockFileOf(installer)), 'utf8');
	const problems = publishedIn(lockFile).map(name => `${name} is the published one, and not the packed one`);
	problems.push(...typescriptIn(lockFile).map(name => `${name} is installed`));
	for (const config of ['scan.json', 'auto.json']) {
		problems.push(
			...compare(`markuplint with ${config}`, given.violations, () =>
				violationsIn(
					execute(project, installer, 1, [
						'markuplint',
						...given.pages,
						'--config',
						config,
						'--format',
						'JSON',
					]),
				),
			),
		);
	}
	const { components } = given;
	if (components) {
		problems.push(
			...compare(
				'pretenders',
				Object.entries(components.elements).map(entry => entry.join(' ')),
				() => {
					execute(project, installer, 0, ['pretenders', `./${components.files}`, '--out', 'found.json']);
					return componentsIn(readFileSync(path.join(project, 'found.json'), 'utf8'));
				},
			),
		);
	}
	return problems;
}

/** Runs a command of an installed package that is to end with the status, and gives what it prints. */
function execute(project: string, installer: Installer, expected: number, command: readonly string[]): string {
	const [runner, ...options] = RUNNERS[installer];
	const { stdout, stderr, status, signal, error } = spawnSync(runner, [...options, ...command], {
		cwd: project,
		encoding: 'utf8',
	});
	if (error) {
		throw error;
	}
	// What markuplint prints when it does not get to the violations is there alone, and it ends with 1 as for a violation
	process.stderr.write(stderr);
	if (status !== expected) {
		throw new Error(`It ended with ${status ?? signal}, and not with ${expected}:\n${stdout}${stderr}`);
	}
	return stdout;
}
