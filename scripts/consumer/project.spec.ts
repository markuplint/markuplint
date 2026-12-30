import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { readEntries, readJob, readValue } from '../../packages/@markuplint/test-tools/src/workflow-reader.ts';
import { readWorkspaceManifests } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';

import { CASES } from './cases.ts';
import { INSTALLERS, packagesFor, projectFiles, publishedIn, typescriptIn } from './project.ts';

const root = path.resolve(import.meta.dirname, '../..');
const manifests = new Map(readWorkspaceManifests().map(manifest => [manifest.name, manifest]));
const tarballs = { markuplint: 'file:/t/markuplint.tgz', '@markuplint/rules': 'file:/t/rules.tgz' };
const yarn = {
	packageManager: 'yarn@4.0.0',
	config: 'enableScripts: false\nnodeLinker: node-modules\nnpmMinimalAgeGate: 7d\n',
};
const html = CASES.find(({ name }) => name === 'html')!;

function filesOf(installer: (typeof INSTALLERS)[number]) {
	const files = projectFiles(html, installer, tarballs, yarn);
	return { files, manifest: JSON.parse(files['package.json']!) as Record<string, unknown> };
}

describe('the project of a user', () => {
	test.each(INSTALLERS)('lists what the user installs alone, with %s', installer => {
		expect(filesOf(installer).manifest['dependencies']).toStrictEqual({ markuplint: tarballs.markuplint });
	});

	test('tells npm of the other packed packages in `overrides`', () => {
		const { manifest } = filesOf('npm');
		expect(manifest['overrides']).toStrictEqual(tarballs);
		expect(manifest).not.toHaveProperty('resolutions');
	});

	test('tells pnpm of them in the file of the workspace', () => {
		const { files, manifest } = filesOf('pnpm');
		expect(files['pnpm-workspace.yaml']).toContain("'@markuplint/rules': 'file:/t/rules.tgz'");
		expect(manifest).not.toHaveProperty('overrides');
	});

	test.each([
		['yarn-pnp', 'pnp'],
		['yarn-pnpm', 'pnpm'],
	] as const)('tells Yarn of them in `resolutions`, and of the linker with %s', (installer, linker) => {
		const { files, manifest } = filesOf(installer);
		expect(manifest['resolutions']).toStrictEqual(tarballs);
		expect(manifest['packageManager']).toBe(yarn.packageManager);
		const config = files['.yarnrc.yml']?.split('\n');
		expect(config).toContain(`nodeLinker: ${linker}`);
		// The rest is that of this repository
		expect(config).toContain('npmMinimalAgeGate: 7d');
	});

	test('no script of a package runs, and no version of the last days is taken, as in this repository', () => {
		expect(filesOf('npm').files['.npmrc']).toBe('ignore-scripts=true\nmin-release-age=7\n');
		expect(filesOf('pnpm').files['pnpm-workspace.yaml']).toMatch(/^minimumReleaseAge: 10080\n/);
		expect(filesOf('yarn-pnp').files['.yarnrc.yml']).toMatch(/^enableScripts: false\n/);
	});

	test('a setting of this repository that the project has otherwise is there once', () => {
		const { '.yarnrc.yml': config = '' } = filesOf('yarn-pnp').files;
		const keys = config.split('\n').flatMap(line => /^(\w+):/.exec(line)?.[1] ?? []);
		expect(keys).toStrictEqual([...new Set(keys)]);
	});

	test('the configuration of this repository has the age that they are made from', () => {
		const config = readFileSync(path.join(root, '.yarnrc.yml'), 'utf8');
		expect(() => projectFiles(html, 'npm', tarballs, { ...yarn, config })).not.toThrow();
		expect(() => projectFiles(html, 'npm', tarballs, { ...yarn, config: '' })).toThrow('no age in days');
	});

	test('a workspace of a monorepo has what the user installs, and the root has none of it', () => {
		const monorepo = CASES.find(({ isWorkspace }) => isWorkspace)!;
		const packed = Object.fromEntries(monorepo.packages.map(name => [name, `file:/t/${name}.tgz`]));
		for (const installer of INSTALLERS) {
			const files = projectFiles(monorepo, installer, packed, yarn);
			const manifest = JSON.parse(files['package.json']!) as Record<string, unknown>;
			expect(manifest['workspaces']).toStrictEqual(['packages/app']);
			expect(manifest).not.toHaveProperty('dependencies');
			expect(JSON.parse(files['packages/app/package.json']!)).toMatchObject({ dependencies: packed });
			expect(files).toHaveProperty(['packages/app/scan.json']);
			expect(files).not.toHaveProperty(['scan.json']);
		}
		expect(projectFiles(monorepo, 'pnpm', packed, yarn)['pnpm-workspace.yaml']).toContain(
			'\npackages:\n  - packages/app\n',
		);
	});

	test('a package that is not packed is an error, as it would come from the registry', () => {
		expect(() => projectFiles(html, 'npm', {}, yarn)).toThrow('markuplint is not packed');
	});
});

describe('TypeScript in a lock file', () => {
	test.each([
		['npm', '{ "packages": { "node_modules/typescript": {} } }'],
		['npm, below a package', '{ "packages": { "node_modules/a/node_modules/typescript": {} } }'],
		['npm, by another name', '{ "packages": { "node_modules/tsc6": { "name": "typescript" } } }'],
		['Yarn, by another name', '"tsc6@npm:typescript@6":\n  resolution: "typescript@npm:6.0.3"\n'],
		['pnpm', 'packages:\n\n  typescript@6.0.3:\n    resolution: {}\n'],
		['Yarn', '"typescript@npm:~6.0.3":\n  version: 6.0.3\n'],
		['Yarn, with its patch', '"typescript@patch:typescript@npm%3A~6.0.3#optional!builtin<compat/typescript>":\n'],
	])('is found in that of %s', (_, text) => {
		expect(typescriptIn(text)).toStrictEqual(['typescript']);
	});

	test.each([
		['npm', '{ "packages": { "node_modules/@typescript-eslint/typescript-estree": {} } }'],
		['pnpm', "packages:\n\n  '@typescript-eslint/typescript-estree@8.0.0':\n"],
		['Yarn', '"@typescript-eslint/typescript-estree@npm:8.0.0":\n'],
	])('the parser that needs it is found in that of %s', (_, text) => {
		expect(typescriptIn(text)).toStrictEqual(['@typescript-eslint/typescript-estree']);
	});

	test('is not taken from another name, or from a peer that is not installed', () => {
		expect(
			typescriptIn(
				'"@sveltejs/acorn-typescript@npm:^1.0.13":\n  peerDependencies:\n    typescript: ">=5"\n"node_modules/acorn-typescript": {}\n',
			),
		).toStrictEqual([]);
	});
});

describe('a package of this repository from the registry', () => {
	test.each([
		['npm', '"resolved": "https://registry.npmjs.org/@markuplint/rules/-/rules-5.11.0.tgz"'],
		['pnpm', "packages:\n\n  '@markuplint/rules@5.11.0':\n    resolution: {}\n"],
		['Yarn', '"@markuplint/rules@npm:5.11.0":\n  version: 5.11.0\n  resolution: "@markuplint/rules@npm:5.11.0"\n'],
	])('is found in the lock file of %s', (_, text) => {
		expect(publishedIn(text)).toStrictEqual(['@markuplint/rules']);
	});

	test.each([
		[
			'npm',
			'"resolved": "file:../tarballs/-markuplint-rules.tgz"\n"resolved": "https://registry.npmjs.org/svelte/-/svelte-5.0.0.tgz"',
		],
		[
			'pnpm',
			"  '@markuplint/rules@file:../tarballs/-markuplint-rules.tgz':\n    peerDependencies:\n      '@markuplint/jsx-parser': ^5.0.0\n",
		],
		['Yarn', '  resolution: "@markuplint/rules@file:/t/-markuplint-rules.tgz#/t/-markuplint-rules.tgz::hash=0"\n'],
	])('is not one that is packed, or of others, with %s', (_, text) => {
		expect(publishedIn(text)).toStrictEqual([]);
	});
});

describe('the packages that are packed', () => {
	const chain: Parameters<typeof packagesFor>[1] = new Map(
		Object.entries<{
			readonly dependencies?: Readonly<Record<string, string>>;
			readonly optionalDependencies?: Readonly<Record<string, string>>;
		}>({
			a: { dependencies: { b: '1', other: '1' } },
			b: { optionalDependencies: { c: '1' } },
			c: { dependencies: { a: '1' } },
			d: {},
		}).map(([name, manifest]) => [name, { name, ...manifest }]),
	);

	test('are those that one reaches, also in a circle, and none of others', () => {
		expect([...packagesFor(['a'], chain)].toSorted()).toStrictEqual(['a', 'b', 'c']);
	});
});

describe('the cases', () => {
	test('have every parser that is published', () => {
		const packages = new Set(CASES.flatMap(given => given.packages));
		const parsers = [...manifests.values()]
			.filter(pkg => pkg.name.endsWith('-parser') && !pkg.private)
			.map(({ name }) => name);
		// `markuplint` itself brings it
		expect(parsers.filter(name => !packages.has(name))).toStrictEqual(['@markuplint/html-parser']);
	});

	test.each(CASES)('$name lists packages that are published', ({ packages }) => {
		for (const name of packages) {
			expect(manifests.get(name)?.private ?? false, name).toBe(false);
			expect(manifests.has(name), name).toBe(true);
		}
	});

	test('those that are packed for one have the ones for every platform', () => {
		const packed = packagesFor(['@markuplint/pretenders'], manifests);
		const forOnePlatform = [...manifests.values()].filter(({ os }) => os !== undefined).map(({ name }) => name);
		expect(forOnePlatform.length).toBeGreaterThan(0);
		expect([...packed]).toStrictEqual(expect.arrayContaining(forOnePlatform));
		expect(packed).not.toContain('glob');
	});

	test('the nightly tests run them with each installer', () => {
		const job = readJob(readFileSync(path.join(root, '.github/workflows/nightly.yml'), 'utf8'), 'consumer');
		const text = job.lines.join('\n');
		expect(text).toContain(`installer: [${INSTALLERS.join(', ')}]`);
		// Every case, and a failure counts
		expect(text).toMatch(
			/run: node --experimental-strip-types scripts\/consumer\/index\.ts \$\{\{ matrix\.installer \}\}$/m,
		);
		expect(text).not.toContain('continue-on-error');
		expect(readValue(readEntries(job).get('if')!)).toContain('needs.prepare.outputs.run');
	});
});
