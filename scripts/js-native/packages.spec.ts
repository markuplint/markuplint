/** Holds what names the platforms to `targets.ts`: an entry that is missing in one place is a platform without its code. */
import type { Target } from './targets.ts';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { readJob } from '../../packages/@markuplint/test-tools/src/workflow-reader.ts';

import { codeOf, NOTICES, packageOf, TARGETS } from './targets.ts';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const readWorkflow = (name: string) => read(`.github/workflows/${name}`).replaceAll('\r\n', '\n');

interface Manifest {
	readonly name: string;
	readonly version: string;
	readonly description: string;
	readonly private?: boolean;
	readonly engines?: { readonly node?: string };
	readonly main?: string;
	readonly files?: readonly string[];
	readonly os?: readonly string[];
	readonly cpu?: readonly string[];
	readonly libc?: readonly string[];
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
	readonly devDependencies?: Readonly<Record<string, string>>;
	readonly peerDependencies?: Readonly<Record<string, string>>;
	readonly peerDependenciesMeta?: Readonly<Record<string, { readonly optional?: boolean }>>;
}

const manifestOf = (directory: string) => JSON.parse(read(`${directory}/package.json`)) as Manifest;

const loader = manifestOf('packages/@markuplint/js-native');
const targets = Object.keys(TARGETS) as Target[];
const WASM = 'wasm32-unknown-unknown';
const native = targets.filter(target => target !== WASM);

describe('the packages', () => {
	test('are one for each target', () => {
		const directories = readdirSync(path.join(root, 'packages/@markuplint'))
			.filter(name => name.startsWith('js-native-'))
			.map(name => `packages/@markuplint/${name}`)
			.filter(directory => existsSync(path.join(root, directory, 'package.json')));
		expect(directories.toSorted()).toStrictEqual(targets.map(target => packageOf(target)).toSorted());
	});

	test.each(targets)('that of %s is named as its directory, and has the code and the licences', target => {
		const manifest = manifestOf(packageOf(target));
		expect(manifest.name).toBe(`@markuplint/js-native-${TARGETS[target]}`);
		expect(manifest.version).toBe(loader.version);
		expect(manifest.private).toBeUndefined();
		expect(manifest.dependencies).toBeUndefined();
		expect(manifest.main).toBe(codeOf(target));
		expect(manifest.files).toStrictEqual([codeOf(target), NOTICES]);
	});

	test.each(native)('that of %s is installed there alone', target => {
		const { os, cpu, libc } = manifestOf(packageOf(target));
		const [platform, arch, abi] = TARGETS[target].split('-');
		expect(os).toStrictEqual([platform]);
		expect(cpu).toStrictEqual([arch]);
		// The names that npm has for the C libraries
		expect(libc).toStrictEqual({ gnu: ['glibc'], musl: ['musl'] }[abi ?? '']);
	});

	test('that of WebAssembly can be installed anywhere', () => {
		const { os, cpu, libc } = manifestOf(packageOf(WASM));
		expect([os, cpu, libc]).toStrictEqual([undefined, undefined, undefined]);
	});
});

describe('the loader', () => {
	test('brings the native code of the platform, of its own version', () => {
		expect(loader.optionalDependencies).toStrictEqual(
			Object.fromEntries(native.map(target => [`@markuplint/js-native-${TARGETS[target]}`, loader.version])),
		);
		expect(loader.dependencies).toBeUndefined();
	});

	// Yarn (`pnp`) and pnpm give a peer only to what asks for it: the user installs the package beside the parser, and the
	// parser has to pass it on
	test.each(['js-native', 'jsx-parser', 'tagged-template-literal-parser'])(
		'leaves the module of WebAssembly to who needs it: %s',
		directory => {
			const { peerDependencies, peerDependenciesMeta } = manifestOf(`packages/@markuplint/${directory}`);
			const name = `@markuplint/js-native-${TARGETS[WASM]}`;
			expect(Object.keys(peerDependencies ?? {})).toStrictEqual([name]);
			expect(peerDependenciesMeta).toStrictEqual({ [name]: { optional: true } });
		},
	);
});

describe('js-native.yml', () => {
	const workflow = readWorkflow('js-native.yml');
	const textOf = (job: string) => readJob(workflow, job).lines.join('\n');
	const run = textOf('run');
	/** The two lists that an expression chooses from: that for a pull request, then that for all others. */
	const choicesOf = (text: string) =>
		[...text.matchAll(/'(\[[^']+\])'/g)].map(([, list = '']) => JSON.parse(list) as unknown);
	const [buildsOnPullRequest = [], builds = []] = choicesOf(textOf('build')) as {
		readonly target: Target;
		readonly package: string;
		readonly os: string;
	}[][];
	const [runsOnPullRequest = [], runs = []] = choicesOf(run) as string[][];

	test('builds every target, and takes each file from its package', () => {
		expect(builds.map(({ target, package: name }) => [target, `packages/@markuplint/${name}`])).toStrictEqual(
			targets.map(target => [target, packageOf(target)]),
		);
	});

	test('fails when anything in it does', () => {
		expect(workflow).not.toContain('continue-on-error');
	});

	test('runs the code on every platform that it is for', () => {
		const PLATFORMS: Readonly<Record<string, string>> = {
			'macos-latest': 'darwin-arm64',
			'macos-26-intel': 'darwin-x64',
			'ubuntu-24.04-arm': 'linux-arm64',
			'ubuntu-latest': 'linux-x64',
			'windows-11-arm': 'win32-arm64',
			'windows-latest': 'win32-x64',
		};
		const found = runs.map(name => PLATFORMS[name]);
		const platforms = new Set(native.map(target => TARGETS[target].split('-').slice(0, 2).join('-')));
		expect(found.toSorted()).toStrictEqual([...platforms].toSorted());
	});

	test('has Linux on x64 and WebAssembly alone when it is asked to, which a pull request alone does', () => {
		expect(buildsOnPullRequest).toStrictEqual(
			builds.filter(({ target }) => target === WASM || target.startsWith('x86_64-unknown-linux-')),
		);
		expect(buildsOnPullRequest).toHaveLength(3);
		expect(runsOnPullRequest).toStrictEqual(['ubuntu-latest']);
		expect(workflow.match(/fromJSON\(.+? && '/g)).toStrictEqual([
			"fromJSON(inputs.linux-x64-only && '",
			"fromJSON(inputs.linux-x64-only && '",
		]);
		const asked = readdirSync(path.join(root, '.github/workflows')).flatMap(name =>
			[...readWorkflow(name).matchAll(/^ +linux-x64-only: (.+)$/gm)].map(([, when]) => [name, when]),
		);
		expect(asked).toStrictEqual([
			['test.yml', "${{ github.event_name == 'pull_request' && github.base_ref == 'dev' }}"],
		]);
	});

	test('lets a package be without its code on a pull request alone', () => {
		const steps = [...workflow.matchAll(/^ +if: (.+)\n +run: (yarn .+)$/gm)].map(([, when, command]) => [
			when,
			command,
		]);
		expect(steps).toStrictEqual([
			['${{ !inputs.linux-x64-only }}', 'yarn build:js-native --from "$RUNNER_TEMP/js-native"'],
			['${{ inputs.linux-x64-only }}', 'yarn build:js-native --from "$RUNNER_TEMP/js-native" --partial'],
			['${{ !inputs.linux-x64-only }}', 'yarn run prepublishOnly'],
		]);
	});

	test('leaves a platform out when it is asked to, which the merge queue alone does', () => {
		expect(/^ +exclude:\n(?: +#.+\n)*((?: +- .+\n)+)/m.exec(run)?.[1]?.trim()).toBe(
			"- os: ${{ inputs.without-macos-arm64 && 'macos-latest' }}",
		);
		const asked = readdirSync(path.join(root, '.github/workflows')).flatMap(name =>
			[...readWorkflow(name).matchAll(/^ +without-macos-arm64: (.+)$/gm)].map(([, when]) => [name, when]),
		);
		expect(asked).toStrictEqual([['test.yml', "${{ github.event_name == 'merge_group' }}"]]);
	});

	test('runs all of it there, and on Linux with either C library', () => {
		expect(
			[...run.matchAll(/^ +(?:\/node\/bin\/)?node \S+\/((?:smoke|compare)\.mjs .+)$/gm)].map(
				([, command]) => command,
			),
		).toMatchInlineSnapshot(`
				[
				  "smoke.mjs "$RUNNER_TEMP/native"",
				  "smoke.mjs "$RUNNER_TEMP/wasm" --wasm",
				  "compare.mjs "$RUNNER_TEMP/native" "$RUNNER_TEMP/wasm"",
				  "smoke.mjs /native",
				  "smoke.mjs /tmp/native",
				]
			`);
		expect([...run.matchAll(/^ +if: (.+)$/gm)].map(([, condition]) => condition)).toStrictEqual([
			"runner.os == 'Linux'",
			"runner.os == 'Linux'",
		]);
		expect(run).toMatch(/^ +IMAGE: node:\$\{\{ matrix\.node \}\}-alpine$/m);
		expect(workflow).toMatch(/^ {4}GLIBC_IMAGE: \S+manylinux_2_28@sha256:/m);
	});

	test('runs it with the releases of Node.js that all of the tests run with', () => {
		const releasesOf = (text: string) => /^ +node: \[(.+)\]$/m.exec(text)?.[1]?.split(', ');
		expect(releasesOf(run)).toStrictEqual(releasesOf(readWorkflow('nightly.yml')));
		expect(`>=${releasesOf(run)?.[0]}`).toBe(loader.engines?.node);
	});
});

test('publish.yml takes the code of js-native.yml by the steps that have been run there', () => {
	const stepsOf = (workflow: string) =>
		/^ +- name: Take the native code\n +uses: actions\/download-artifact@.+\n +with:\n( +pattern: .+\n +path: .+)\n\n +- name: .+\n(?: +if: .+\n)? +run: (yarn .+)$/m
			.exec(workflow)
			?.slice(1);
	const publish = readWorkflow('publish.yml');
	// Whatever has built it
	expect(publish).toMatch(/^ +- name: Put it into the packages\n +run: yarn build:js-native --from /m);
	expect(stepsOf(publish)).toStrictEqual(stepsOf(readWorkflow('js-native.yml')));
	// Out of the checkout, for the reason that `take.ts` has
	expect(stepsOf(publish)?.map(step => step.replaceAll(/^ +/gm, ''))).toStrictEqual([
		'pattern: js-native-*\npath: ${{ runner.temp }}/js-native',
		'yarn build:js-native --from "$RUNNER_TEMP/js-native"',
	]);
	expect(publish).toMatch(/^ {4}publish:\n {8}needs: js-native$/m);
});

test('Renovate finds the image that the native code for musl is made in, by its tag and its digest', () => {
	const { customManagers } = JSON.parse(read('.github/renovate.json')) as {
		readonly customManagers: readonly {
			readonly managerFilePatterns: readonly string[];
			readonly matchStrings: readonly string[];
		}[];
	};
	const file = '.github/workflows/js-native.yml';
	const found = customManagers
		.filter(manager => manager.managerFilePatterns.some(pattern => new RegExp(pattern.slice(1, -1)).test(file)))
		.flatMap(manager => manager.matchStrings.flatMap(text => [...read(file).matchAll(new RegExp(text, 'g'))]));
	expect(found.map(({ groups }) => ({ ...groups }))).toStrictEqual([
		{
			datasource: 'docker',
			depName: 'rust',
			currentValue: expect.stringMatching(/^\d+\.\d+\.\d+-alpine$/),
			currentDigest: expect.stringMatching(/^sha256:[\da-f]{64}$/),
		},
	]);
});

test('cargo-deny looks at the crates of every target', () => {
	const [, list = ''] = /^targets = \[\n([^\]]+)\]/m.exec(read('crates/deny.toml').replaceAll('\r\n', '\n')) ?? [];
	expect([...list.matchAll(/"([^"]+)"/g)].map(([, target]) => target)).toStrictEqual(targets);
});

test('git ignores what is built', () => {
	const lines = read('.gitignore').split(/\r?\n/);
	for (const file of new Set([...targets.map(target => codeOf(target)), NOTICES])) {
		expect(lines).toContain(`packages/@markuplint/js-native-*/${file}`);
	}
});
