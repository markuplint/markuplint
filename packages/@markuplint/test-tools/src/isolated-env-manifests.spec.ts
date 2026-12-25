import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { installedWith, isInternal, readWorkspaceManifests } from './workspace-manifests.js';

/**
 * Guards the configuration of the `test/isolated-env/*` sandboxes
 * (`test/isolated-env/CLAUDE.md`): the local packages are listed once per
 * sandbox, in `dependencies` and `optionalDependencies`, and the `isolated-env` job of
 * `.github/workflows/nightly.yml` writes the pnpm `overrides`
 * (`scripts/isolated-env/overrides.ts`, which gives the reason and has its
 * own spec) and the Yarn `resolutions` from that list.
 *
 * So the committed files must carry no second copy of the list (`overrides`,
 * `resolutions`, `catalog`, and the `pnpm` block that current pnpm ignores),
 * every local dependency must be a `file:` path (the workflow copies the value
 * verbatim), and the two steps must still exist. Without them the sandboxes
 * resolve from the registry, which only the nightly tests report, a day late.
 * The steps are checked as literal text, so reformatting one of them fails
 * here on purpose; what the pnpm step writes is checked where it is made.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');
const sandboxesDir = path.join(rootDir, 'test/isolated-env');

interface Manifest {
	readonly dependencies?: Readonly<Record<string, string>>;
	/** The packages that are for one platform. In `dependencies`, npm refuses those that are for another. */
	readonly optionalDependencies?: Readonly<Record<string, string>>;
	readonly pnpm?: unknown;
	readonly resolutions?: unknown;
	readonly overrides?: unknown;
}

const manifests = new Map(readWorkspaceManifests().map(manifest => [manifest.name, manifest]));

const sandboxes = readdirSync(sandboxesDir, { withFileTypes: true })
	.filter(entry => entry.isDirectory() && existsSync(path.join(sandboxesDir, entry.name, 'package.json')))
	.map(entry => entry.name)
	.toSorted();

describe('test/isolated-env sandboxes', () => {
	test('there are sandboxes to check', () => {
		expect(sandboxes.length).toBeGreaterThan(0);
	});

	describe.each(sandboxes)('%s', sandbox => {
		const dir = path.join(sandboxesDir, sandbox);
		const manifest = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as Manifest;
		const listed = { ...manifest.dependencies, ...manifest.optionalDependencies };
		const workspaceYamlPath = path.join(dir, 'pnpm-workspace.yaml');

		test('package.json has no pnpm block (pnpm does not read it)', () => {
			expect(manifest).not.toHaveProperty('pnpm');
		});

		test('package.json has no overrides (npm and Bun read it, and it would be a second copy)', () => {
			expect(manifest).not.toHaveProperty('overrides');
		});

		test('package.json has no resolutions (the Yarn leg of CI derives them from dependencies)', () => {
			expect(manifest).not.toHaveProperty('resolutions');
		});

		test('pnpm-workspace.yaml has no overrides or catalog (the pnpm leg of CI derives the overrides from dependencies)', () => {
			const yamlText = existsSync(workspaceYamlPath) ? readFileSync(workspaceYamlPath, 'utf8') : '';
			expect(yamlText).not.toMatch(/^['"]?(?:overrides|catalogs?)['"]?:/m);
		});

		test('every local dependency is a file: path to a package of this repository, which CI copies verbatim into the overrides', () => {
			const local = Object.entries(listed).filter(([name]) => isInternal(name));
			expect(local.length).toBeGreaterThan(0);
			// The sandbox is copied next to the repository (`../sandbox/test/isolated-env/<name>`), so
			// `../../../../markuplint/` is the repository root.
			for (const [name, value] of local) {
				expect(value, name).toMatch(/^file:\.\.\/\.\.\/\.\.\/\.\.\/markuplint\//);
				const target = path.join(rootDir, value.replace(/^file:\.\.\/\.\.\/\.\.\/\.\.\/markuplint\//, ''));
				expect(existsSync(path.join(target, 'package.json')), `${name}: ${value}`).toBe(true);
			}
		});

		test('every package that installing the listed ones reaches is listed (the overrides are made from this list)', () => {
			const reached = new Set(
				['markuplint', ...Object.keys(listed).filter(name => isInternal(name))].flatMap(name => [
					...installedWith(name, manifests),
				]),
			);
			expect([...reached].filter(name => isInternal(name) && !Object.hasOwn(listed, name))).toStrictEqual([]);
		});

		test('a package for one platform is an optional dependency, and no other is', () => {
			const forOnePlatform = [...manifests.values()].filter(({ os }) => os !== undefined).map(({ name }) => name);
			expect(Object.keys(manifest.optionalDependencies ?? {}).toSorted()).toStrictEqual(
				forOnePlatform.toSorted(),
			);
		});

		test('a sandbox that runs esbuild (through tsx) allows its build script in pnpm-workspace.yaml', () => {
			const names = Object.keys(manifest.dependencies ?? {});
			if (!names.includes('tsx')) {
				return;
			}
			const yamlText = existsSync(workspaceYamlPath) ? readFileSync(workspaceYamlPath, 'utf8') : '';
			expect(yamlText).toMatch(/^allowBuilds:\n(?: {2}\S.*\n)*? {2}esbuild: true$/m);
		});
	});

	/**
	 * The text of the `isolated-env` job of `nightly.yml`, from its key up to the next job's.
	 *
	 * @returns The job's text
	 */
	function readJob(): string {
		const workflow = readFileSync(path.join(rootDir, '.github/workflows/nightly.yml'), 'utf8').replaceAll(
			'\r\n',
			'\n',
		);
		const start = workflow.indexOf('\n    isolated-env:\n');
		expect(start, 'nightly.yml has an `isolated-env` job').toBeGreaterThanOrEqual(0);
		const next = workflow.slice(start + 1).search(/\n {4}[\w-]+:\n/);
		return workflow.slice(start, next === -1 ? undefined : start + 1 + next);
	}

	/**
	 * The text of one step of the `isolated-env` job, from its `- name:` line up to the next step's.
	 *
	 * @param name - The `name` of the step
	 * @returns The step's text, or `undefined` when the job has no step of that name
	 */
	function readStep(name: string): string | undefined {
		return readJob()
			.split(/^ +- name: /m)
			.find(step => step.startsWith(`${name}\n`));
	}

	test('the isolated-env job of nightly.yml writes the pnpm overrides from dependencies', () => {
		const step = readStep('Setup pnpm overrides for sandbox');
		expect(step).toBeDefined();
		expect(step).toContain("if: matrix.pm == 'pnpm'");
		expect(step).toContain('node --experimental-strip-types ${{ github.workspace }}/scripts/isolated-env/index.ts');
	});

	test('the pnpm overrides are written after pnpm is installed and before the sandbox installs', () => {
		const job = readJob();
		const installed = job.indexOf('- name: Install pnpm');
		const written = job.indexOf('- name: Setup pnpm overrides for sandbox');
		// The last `Install dependencies` is the sandbox's: the first one installs the workspace.
		const sandboxInstall = job.lastIndexOf('- name: Install dependencies');
		expect(installed).toBeGreaterThanOrEqual(0);
		expect(installed).toBeLessThan(written);
		expect(written).toBeLessThan(sandboxInstall);
	});

	test('the isolated-env job of nightly.yml writes the Yarn resolutions from dependencies', () => {
		const step = readStep('Setup Yarn v4 for sandbox');
		expect(step).toBeDefined();
		expect(step).toContain("if: matrix.pm == 'yarn'");
		expect(step).toContain('{"resolutions": (.dependencies + .optionalDependencies)}');
	});
});
