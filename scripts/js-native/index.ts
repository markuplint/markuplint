/**
 * Builds the code of `@markuplint/js-native` into the package of each platform.
 *
 * ```shell
 * yarn build:js-native                                    # for this machine, which the specs need
 * yarn build:js-native --target wasm32-unknown-unknown    # for the targets of `targets.ts`
 * yarn build:js-native --target <target> --built          # takes the library that cargo has built already, in a container
 * yarn build:js-native --from <directory>                 # builds nothing: takes what `js-native.yml` has built
 * yarn build:js-native --from <directory> --partial       # the same, and leaves out a package of which nothing was built
 * yarn build:js-native --check                            # builds nothing: fails unless every package has its code
 * ```
 *
 * `yarn build` does not run it, as it takes Rust, and most changes do not need it.
 *
 * @module
 */
import type { CargoMetadata } from './notices.ts';
import type { Toolchain } from './standard-library.ts';
import type { Target } from './targets.ts';

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { check } from './check.ts';
import { linkedCrates, writeNotices } from './notices.ts';
import { standardLibrary } from './standard-library.ts';
import { take } from './take.ts';
import { codeOf, isTarget, NOTICES, packageOf, TARGETS } from './targets.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const WORKSPACE = path.join(ROOT, 'crates');
const CRATE = 'markuplint-js-bindings';

const { values } = parseArgs({
	options: {
		target: { type: 'string', multiple: true, default: [] },
		built: { type: 'boolean', default: false },
		from: { type: 'string' },
		partial: { type: 'boolean', default: false },
		check: { type: 'boolean', default: false },
	},
});

const asked = [
	...(values.target.length > 0 || values.built ? ['--target'] : []),
	...(values.from === undefined ? [] : ['--from']),
	...(values.check ? ['--check'] : []),
];
if (asked.length > 1) {
	throw new Error(`Give one of them at a time: ${asked.join(', ')}`);
}

if (values.partial && values.from === undefined) {
	throw new Error('`--partial` is for `--from`');
}

if (values.check) {
	check(ROOT);
} else if (values.from === undefined) {
	for (const target of values.target.length > 0 ? values.target : [host()]) {
		if (!isTarget(target)) {
			const others = Object.keys(TARGETS).filter(other => other !== 'wasm32-unknown-unknown');
			throw new Error(
				`There is no package for ${target}. Build \`wasm32-unknown-unknown\` for it, or one of: ${others.join(', ')}`,
			);
		}
		build(target);
	}
} else {
	take(path.resolve(values.from), ROOT, { partial: values.partial });
}

function build(target: Target) {
	if (!values.built) {
		run('cargo', ['build', '--release', '--locked', '--package', CRATE, '--target', target], 'inherit');
	}
	const metadata = JSON.parse(
		run('cargo', ['metadata', '--locked', '--format-version', '1', '--filter-platform', target]),
	) as CargoMetadata & { readonly target_directory: string };

	const directory = path.join(ROOT, packageOf(target));
	const code = path.join(directory, codeOf(target));
	// The old file is removed and not overwritten: macOS remembers the signature of a file that it has loaded, and kills a
	// process that loads the same file with another content
	rmSync(code, { force: true });
	copyFileSync(path.join(metadata.target_directory, target, 'release', libraryOf(target)), code);
	writeFileSync(
		path.join(directory, NOTICES),
		writeNotices(
			linkedCrates(metadata, CRATE),
			readTexts,
			path.join(WORKSPACE, 'vendor'),
			standardLibrary(toolchain(target)),
		),
	);
	process.stdout.write(`${path.relative(ROOT, code)}\n`);
}

/** What cargo names the library. */
function libraryOf(target: Target): string {
	const name = CRATE.replaceAll('-', '_');
	if (target.includes('-apple-')) {
		return `lib${name}.dylib`;
	}
	if (target.includes('-windows-')) {
		return `${name}.dll`;
	}
	return target.includes('-linux-') ? `lib${name}.so` : `${name}.wasm`;
}

function host(): string {
	const [, triple = ''] = /^host: (.+)$/m.exec(run('rustc', ['-vV'])) ?? [];
	return triple;
}

/** Runs a command of Rust, and gives what it writes unless that is inherited. */
function run(command: string, args: readonly string[], stdout: 'inherit' | 'pipe' = 'pipe'): string {
	try {
		// `null` when it is inherited
		return (
			execFileSync(command, args, {
				cwd: WORKSPACE,
				encoding: 'utf8',
				maxBuffer: Number.POSITIVE_INFINITY,
				stdio: ['ignore', stdout, 'inherit'],
			}) ?? ''
		);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			throw new Error(
				`\`${command}\` is not found. The native code of markuplint is built with Rust: https://rustup.rs`,
				{
					cause: error,
				},
			);
		}
		throw error;
	}
}

function toolchain(target: Target): Toolchain {
	const root = run('rustc', ['--print', 'sysroot']).trim();
	const libraries = path.join(root, 'lib/rustlib', target, 'lib');
	if (!existsSync(libraries)) {
		throw new Error(`Rust has no standard library for ${target}: \`rustup target add ${target}\``);
	}
	const document = (file: string) => readFileSync(path.join(root, 'share/doc/rust', file), 'utf8');
	return {
		libraries: readdirSync(libraries),
		lists: [document('COPYRIGHT-library.html'), document('COPYRIGHT.html')],
		unicode: document('licenses/Unicode-3.0.txt'),
	};
}

function readTexts(directory: string): ReadonlyMap<string, string> {
	return new Map(
		readdirSync(directory)
			.filter(name => /^(?:licen[cs]e|copying|copyright|notice|unlicense|third-party-license)/i.test(name))
			.toSorted()
			.map(name => [name, readFileSync(path.join(directory, name), 'utf8')]),
	);
}
