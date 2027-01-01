import { existsSync, readFileSync } from 'node:fs';
import { createRequire, isBuiltin } from 'node:module';
import path from 'node:path';

import { globSync } from 'glob';
import type { Node, SourceFile } from 'typescript/ast';
import { API } from 'typescript/async';
import { isStringLiteralLikeNode, isTemplateHead } from 'typescript/ast';
import { describe, expect, test } from 'vitest';

import { isInternal, readWorkspaceManifests } from './workspace-manifests.js';

/**
 * Guards that every published package declares the packages that its code loads and its types import.
 *
 * One that is not declared is found only where the layout of `node_modules` happens to have it in reach: with npm, and
 * with pnpm by its hoisting. Yarn with `nodeLinker: pnp` or `nodeLinker: pnpm` finds only what the package, or the
 * project itself, declares. Neither the workspace nor the sandboxes of `test/isolated-env` show it, as every package is
 * in reach there. `scripts/consumer/` does for the packages that its projects have, a night after the merge.
 *
 * A package of this repository is often loaded by a name that no `import` has (`import(name)`, or a function that takes
 * the name), which a linter does not see. So each string of the code that is the name of one, with or without a path
 * after it, counts as well, and so does the start of a name that the code completes (`@markuplint/${name}-parser`): the
 * package has to declare every one that starts so. One that is there to be shown or compared only is in
 * {@link NAMED_ONLY}. `markuplint` is not looked for in this way, as it is the name of the product too.
 *
 * A type that is not found is an error (TS2307) in a project that checks types without `skipLibCheck`. The types of a
 * package that has none of its own are in the one of `@types`.
 *
 * A peer that a dependency of others requires is the same case one step further: no installer but npm and pnpm brings it
 * unless the package declares it, as a dependency or as a peer of its own.
 *
 * Not seen: a package of others that is loaded by a name in a string (`require.resolve('foo')`).
 *
 * The specs read built output, so `yarn build` must have run. It leaves the output of a source that is gone, which
 * counts here as well: delete it.
 */

const packagesDir = path.resolve(import.meta.dirname, '../../..');
const manifests = readWorkspaceManifests();
const scoped = new Set(manifests.map(({ name }) => name).filter(name => name.startsWith('@')));

/** The packages that a package names without loading them. */
const NAMED_ONLY: Readonly<Record<string, readonly string[]>> = {
	// `markuplint --init` writes them in the configuration, and installs them in the project
	markuplint: [
		'@markuplint/*',
		'@markuplint/alpine-spec',
		'@markuplint/react-spec',
		'@markuplint/svelte-spec',
		'@markuplint/vue-spec',
	],
	// The packages of rules that the configuration names, which the project installs, and the scope of those whose version is compared
	'@markuplint/file-resolver': ['@markuplint/*', '@markuplint/rule-*'],
	// It tells an error about the package from the others
	'@markuplint/language-server': ['@markuplint/pretenders'],
};

/** The peers that a dependency of others requires and that a package does without. */
const UNUSED_PEERS: Readonly<Record<string, readonly string[]>> = {
	// `vue-eslint-parser` loads it only for the rules of a plugin that hook into the template, which markuplint has not
	'@markuplint/vue-parser': ['eslint'],
};

/** The package that a specifier is of, or nothing for a file and for a module of the runtime. */
function packageOf(specifier: string) {
	if (/^[./]/.test(specifier) || isBuiltin(specifier)) {
		return null;
	}
	return specifier
		.split('/')
		.slice(0, specifier.startsWith('@') ? 2 : 1)
		.join('/');
}

/** The packages that have no code. */
const WITHOUT_CODE: ReadonlySet<string> = new Set(['@markuplint/config-presets']);

/** Whether a package has its code in another form than JavaScript, which loads no package. */
function isNative(main: string | undefined) {
	return main !== undefined && /\.(?:node|wasm)$/.test(main);
}

/** Whether a package is declared, or every one that has the start of the name (`@markuplint/js-native-*`). */
function isDeclared(name: string, declared: ReadonlySet<string>) {
	if (!name.endsWith('*')) {
		return declared.has(name);
	}
	const names = [...scoped].filter(pkg => pkg.startsWith(name.slice(0, -1)));
	return names.length > 0 && names.every(pkg => declared.has(pkg));
}

const compiler = new API();

/** TypeScript 7 parses in a process of its own. The tree is read on this side. */
async function parse(fileName: string, code: string): Promise<SourceFile> {
	const lease = await compiler.createSourceFile(fileName, code);
	await lease.dispose();
	return lease.sourceFile;
}

/** The modules that a file imports or requires: in a declaration file, those of its types too. */
async function importsOf(fileName: string, code: string): Promise<readonly string[]> {
	return (await parse(fileName, code)).imports.filter(isStringLiteralLikeNode).map(node => node.text);
}

/** The packages of the scope of this repository that a string of the code is the name of, or the start of the name. */
async function namedIn(fileName: string, code: string): Promise<readonly string[]> {
	const names: string[] = [];
	const visit = (node: Node) => {
		if ((isStringLiteralLikeNode(node) || isTemplateHead(node)) && /^[\w@./-]+$/.test(node.text)) {
			const name = packageOf(node.text);
			if (name !== null && scoped.has(name)) {
				names.push(name);
			} else if (/^@markuplint\/(?:[\w-]+-)?$/.test(node.text)) {
				names.push(`${node.text}*`);
			}
		}
		node.forEachChild(visit);
	};
	visit(await parse(fileName, code));
	return names;
}

/** The files of a package that have the code that is published. */
function codeOf(name: string): readonly string[] {
	return globSync(['index.js', '{bin,cjs,esm,lib}/**/*.{cjs,js,mjs}'], {
		cwd: path.join(packagesDir, name),
		absolute: true,
	});
}

/** The packages that the code of a package imports, requires or names, each once. */
async function packagesIn(name: string): Promise<readonly string[]> {
	const found = codeOf(name).map(async file => {
		const code = readFileSync(file, 'utf8');
		const imported = (await importsOf(file, code)).map(packageOf);
		return [...imported, ...(await namedIn(file, code))];
	});
	const packages = (await Promise.all(found)).flat();
	return [...new Set(packages.filter(pkg => pkg !== null))].toSorted();
}

/** The packages that the declaration files of a package import, each once. */
async function packagesInTypes(name: string): Promise<readonly string[]> {
	const files = globSync(['index.d.ts', '{cjs,esm,lib}/**/*.d.{cts,mts,ts}'], {
		cwd: path.join(packagesDir, name),
		absolute: true,
	});
	const imports = files.map(async file => (await importsOf(file, readFileSync(file, 'utf8'))).map(packageOf));
	const packages = (await Promise.all(imports)).flat();
	return [...new Set(packages.filter(pkg => pkg !== null))].toSorted();
}

/** The package that has the types of another one. */
function typesOf(name: string) {
	return `@types/${name.replace(/^@/, '').replace('/', '__')}`;
}

const published = await Promise.all(
	manifests
		.filter(pkg => pkg.private !== true)
		.map(async pkg => ({
			name: pkg.name,
			main: pkg.main,
			packages: await packagesIn(pkg.name),
			packagesInTypes: await packagesInTypes(pkg.name),
			declared: new Set([
				pkg.name,
				...Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies }),
			]),
		})),
);

/** The peers that the dependencies of a package require, each once, those of the packages of this repository left out. */
function requiredPeersOf({ name, dependencies, optionalDependencies }: (typeof manifests)[number]): readonly string[] {
	const require = createRequire(path.join(packagesDir, name, 'package.json'));
	const peers = Object.keys({ ...dependencies, ...optionalDependencies })
		.filter(dependency => !isInternal(dependency))
		.flatMap(dependency => {
			// Not by its `package.json`, which `exports` can hide
			const directory = (require.resolve.paths(dependency) ?? [])
				.map(modules => path.join(modules, dependency))
				.find(candidate => existsSync(candidate));
			if (directory === undefined) {
				throw new Error(`${dependency} is not installed`);
			}
			const { peerDependencies = {}, peerDependenciesMeta = {} } = JSON.parse(
				readFileSync(path.join(directory, 'package.json'), 'utf8'),
			) as Pick<(typeof manifests)[number], 'peerDependencies' | 'peerDependenciesMeta'>;
			return Object.keys(peerDependencies).filter(peer => peerDependenciesMeta[peer]?.optional !== true);
		});
	return [...new Set(peers)].toSorted();
}

describe('the peers that the dependencies of a published package require', () => {
	const required = manifests
		.filter(pkg => pkg.private !== true)
		.map(pkg => ({
			name: pkg.name,
			missing: requiredPeersOf(pkg).filter(peer => !pkg.dependencies?.[peer] && !pkg.peerDependencies?.[peer]),
		}));

	test.each(required)('$name declares them', ({ name, missing }) => {
		// The exceptions are compared as well: one that is no longer needed has to go
		expect(missing).toStrictEqual(UNUSED_PEERS[name] ?? []);
	});
});

describe('the packages that a published package loads', () => {
	test('are found in an import, in a string, and in the start of a template', () => {
		const packages = Object.fromEntries(published.map(pkg => [pkg.name, pkg.packages]));
		expect(packages['@markuplint/file-resolver']).toStrictEqual(
			expect.arrayContaining([
				'cosmiconfig',
				'@markuplint/ml-core',
				'@markuplint/html-spec',
				'@markuplint/rules',
				'@markuplint/config-presets',
			]),
		);
	});

	test('are looked for in every package that has code', () => {
		const unread = published
			.filter(({ name, main }) => !isNative(main) && codeOf(name).length === 0)
			.map(({ name }) => name);
		expect(unread).toStrictEqual([...WITHOUT_CODE]);
	});

	test.each(published)('$name declares them', ({ name, packages, declared }) => {
		const namedOnly = NAMED_ONLY[name] ?? [];
		expect(packages.filter(pkg => !isDeclared(pkg, declared) && !namedOnly.includes(pkg))).toStrictEqual([]);
	});

	test.each(published)('$name declares those that its types import', ({ packagesInTypes, declared }) => {
		expect(packagesInTypes.filter(pkg => !declared.has(pkg) && !declared.has(typesOf(pkg)))).toStrictEqual([]);
	});

	test.each(Object.entries(NAMED_ONLY))('the exceptions for %s are still in use', (name, exceptions) => {
		const pkg = published.find(pkg => pkg.name === name);
		expect(pkg?.packages).toStrictEqual(expect.arrayContaining([...exceptions]));
		expect(exceptions.filter(exception => pkg && isDeclared(exception, pkg.declared))).toStrictEqual([]);
	});
});
