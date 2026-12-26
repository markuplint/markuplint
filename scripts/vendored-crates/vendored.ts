/**
 * The Rust sources and the licences that are taken into `crates/vendor/` from other repositories, and what keeps them
 * honest.
 *
 * Markuplint runs passes of the React Compiler (its HIR, control flow graph, SSA form and constant propagation) on the
 * functions of a source. They are private modules of a crate whose public functions compile and lint, so they cannot be
 * called as a dependency: the source is taken in and changed. Only the files that our crates need are: what memoizes,
 * checks the rules of React and writes code is left out, and a file that is needed later is added to the paths then. The
 * inputs of upstream's tests come along, as they find a graph that a change of ours breaks.
 *
 * The passes work on the AST of Oxc, which is an ordinary dependency: nothing in it has to be changed, and most of it is
 * not used, which is no concern of ours as long as it is not in our repository. Its version is exact, since it has
 * breaking changes in many of its weekly releases and the passes are written against one of them. When a crate of Oxc
 * does have to be changed, take in that one alone and name it under `[patch.crates-io]`.
 *
 * The other sources are texts of licences alone. The binaries that we publish have to come with the licence of everything
 * that is linked into them, which `scripts/js-native/notices.ts` collects, and the crates of Oxc and of napi do not have
 * theirs among their files. The standard library of Rust is no crate at all.
 *
 * What is taken in is described by two files:
 *
 * - `crates/vendor/upstream.json` is written by hand: the repository, the commit and the paths of each source, and every
 *   file that differs from upstream, with the reason and the version of upstream that ours was made from.
 * - `crates/vendor/upstream.lock` is written by `sync`: the git blob hash of each file at that commit, so that a file can
 *   be compared with upstream without a network (`vendored.spec.ts`).
 *
 * A change to a file and to its line of the lock at once passes that comparison, so CI also compares the lock with the
 * trees of the commits on GitHub (`yarn vendored-crates check --upstream`, in `cargo-deny.yml`).
 *
 * There is no schedule for a move to another commit, and nothing says that there is one: Renovate leaves Oxc alone, as
 * an update without the passes does not compile. It is time for it when the parser refuses syntax that somebody writes,
 * when upstream has fixed a fault that shows in our results, or when an advisory names a crate that upstream has left
 * behind. To do it:
 *
 * 1. Choose the commit of the React Compiler. It builds against a commit of Oxc and not a release, but each release of
 *    Oxc publishes a copy of it, the package `oxc_react_compiler`: take the commit whose `src` is that of the package, and
 *    pin that release.
 * 2. Write the commit in `upstream.json`, and that of the release of Oxc for the source `oxc`, whose texts change with it:
 *    Oxc adds what it takes from others to `THIRD-PARTY-LICENSE`. Then run `yarn vendored-crates sync --from <directory>`
 *    for a directory that has a checkout of every source, of those that do not move as well, named as the source is.
 * 3. `sync` does not overwrite a file that `upstream.json` lists as changed: it says which ones upstream changed too.
 *    Bring those together: `git cat-file blob <from>` gives the version of upstream that ours was made from, and with it as
 *    the base, `git merge-file <ours> <base> <the new one>` does most of that. Then write the hash that `upstream.lock` now
 *    has for the file into its `from`. Until then `sync` and `check` go on naming it.
 * 4. Write the release of Oxc in `crates/vendor/Cargo.toml` and in the manifests of our crates, compare the rest of the
 *    first one with the `[workspace.*]` tables of the root manifest of the React Compiler, and run the checks of
 *    `crates/CLAUDE.md`. The fixtures of the React Compiler are among them.
 * 5. Compare `src/diagnostics.rs` of `oxc_parser` between the two releases. What is new there, and what the parser goes on
 *    after for a source that `typescript-estree` reads, belongs in `ACCEPTED_CODES` or `ACCEPTED_MESSAGES` of
 *    `crates/markuplint-jsx-parser/src/syntax_error.rs`: until then a file that has it is not linted. The tests there
 *    only find a diagnostic that is gone or worded in another way.
 *
 * The licences of napi and of Rust are one text that has not changed for years. Their commits are moved when the year or
 * the holder in it has.
 *
 * Commit the files as upstream has them first and our changes after, so that the second commit is the whole difference.
 *
 * @module
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** A repository that files are taken from. */
export interface VendoredSource {
	/** The directory under `crates/vendor/` that mirrors the repository. */
	readonly name: string;
	readonly repository: string;
	readonly commit: string;
	/** The files, and the directories with all that is in them, relative to the root of the repository. */
	readonly paths: readonly string[];
}

/** What `upstream.json` says of a file that differs from upstream. */
export interface VendoredChange {
	readonly reason: string;
	/** The git hash of the file of upstream that ours was made from. */
	readonly from: string;
}

/** The content of `upstream.json`. */
export interface VendoredManifest {
	readonly sources: readonly VendoredSource[];
	/** Each file that differs from upstream, relative to the vendor directory. */
	readonly changed: Readonly<Record<string, VendoredChange>>;
}

/** What {@link checkVendored} finds. Every list is empty when the directory is what the two files say. */
export interface VendoredProblems {
	/** Files that differ from upstream and are not listed as changed. */
	readonly undeclared: readonly string[];
	/** Files listed as changed that are the same as upstream, or that are not taken in. */
	readonly stale: readonly string[];
	/** Files listed as changed whose change was made from another version of upstream than the one in the lock. */
	readonly outdated: readonly string[];
	/** Files that upstream has and the directory does not. */
	readonly missing: readonly string[];
	/** Files that upstream does not have and that are not ours: under a source, or in a directory that is none. */
	readonly unknown: readonly string[];
}

const MANIFEST = 'upstream.json';
const LOCK = 'upstream.lock';

/** What is in the vendor directory and is no source. */
const OURS: ReadonlySet<string> = new Set([MANIFEST, LOCK, 'Cargo.toml', 'CLAUDE.md']);

/** What the system leaves in a directory that somebody looked into. */
const IGNORED: ReadonlySet<string> = new Set(['.DS_Store']);

/**
 * @param content - The bytes of a file
 * @returns The name that git gives a blob with these bytes
 */
export function blobHash(content: Buffer): string {
	return createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
}

/**
 * @param vendorDir - The path of `crates/vendor`
 * @returns The content of `upstream.json`
 */
export function readManifest(vendorDir: string): VendoredManifest {
	return JSON.parse(readFileSync(path.join(vendorDir, MANIFEST), 'utf8')) as VendoredManifest;
}

/**
 * @param vendorDir - The path of `crates/vendor`
 * @returns The hash of each file at the commit it was taken from, by its path relative to the vendor directory
 */
export function readLock(vendorDir: string): ReadonlyMap<string, string> {
	const lines = readFileSync(path.join(vendorDir, LOCK), 'utf8').split('\n').filter(Boolean);
	return new Map(lines.map(line => [line.slice(41), line.slice(0, 40)] as const));
}

/**
 * Compares the sources with what upstream has.
 *
 * @param vendorDir - The path of `crates/vendor`
 * @returns What differs from `upstream.json` and `upstream.lock`
 */
export function checkVendored(vendorDir: string): VendoredProblems {
	const { changed } = readManifest(vendorDir);
	const lock = readLock(vendorDir);
	const present = new Set(
		readdirSync(vendorDir)
			.filter(name => !OURS.has(name) && !IGNORED.has(name))
			.flatMap(name => listFiles(vendorDir, name)),
	);

	const undeclared: string[] = [];
	const stale = Object.keys(changed).filter(file => !lock.has(file));
	const missing: string[] = [];
	for (const [file, hash] of lock) {
		if (!present.has(file)) {
			missing.push(file);
			continue;
		}
		const same =
			isRegular(path.join(vendorDir, file)) && blobHash(readFileSync(path.join(vendorDir, file))) === hash;
		if (same && file in changed) {
			stale.push(file);
		} else if (!same && !(file in changed)) {
			undeclared.push(file);
		}
	}
	return {
		undeclared,
		stale,
		outdated: Object.entries(changed)
			.filter(([file, { from }]) => lock.has(file) && lock.get(file) !== from)
			.map(([file]) => file),
		missing,
		unknown: [...present].filter(file => !lock.has(file)),
	};
}

/** What GitHub says of a directory (`GET /repos/{owner}/{repo}/git/trees/{sha}`). */
export interface TreeListing {
	readonly tree: readonly {
		/** Relative to the directory. */
		readonly path: string;
		/** `blob` for a file, `tree` for a directory. */
		readonly type: string;
		readonly sha: string;
	}[];
	/** Whether the directory has more than GitHub lists at once. */
	readonly truncated: boolean;
}

/** Lists a directory by its git hash, or the root of a commit by that of the commit. */
export type ListTree = (repository: string, sha: string, isRecursive: boolean) => TreeListing;

/**
 * Reads the hash of each file that a source takes. Only the directories that it takes are listed with all that is in them,
 * as GitHub cuts a listing that is too large.
 */
function filesOfUpstream({ name, repository, commit, paths }: VendoredSource, list: ListTree): [string, string][] {
	const listed = new Map<string, TreeListing['tree']>();
	const read = (sha: string, isRecursive: boolean) => {
		const { tree, truncated } = list(repository, sha, isRecursive);
		if (truncated) {
			throw new Error(`GitHub does not list all of ${sha} of ${repository} at once`);
		}
		return tree;
	};
	const levelOf = (sha: string) => {
		const level = listed.get(sha) ?? read(sha, false);
		listed.set(sha, level);
		return level;
	};
	return paths.flatMap((taken): [string, string][] => {
		let entry: TreeListing['tree'][number] | undefined = { path: '', type: 'tree', sha: commit };
		for (const segment of taken.split('/')) {
			entry = entry?.type === 'tree' ? levelOf(entry.sha).find(({ path: at }) => at === segment) : undefined;
		}
		if (entry?.type !== 'tree') {
			return entry ? [[path.posix.join(name, taken), entry.sha]] : [];
		}
		return read(entry.sha, true)
			.filter(({ type }) => type === 'blob')
			.map(file => [path.posix.join(name, taken, file.path), file.sha]);
	});
}

/**
 * Compares `upstream.lock` with the repositories that it was written from.
 *
 * @param vendorDir - The path of `crates/vendor`
 * @param list - Asks GitHub for a directory
 * @returns Every file whose hash is not that of upstream, that upstream does not have, or that the lock leaves out
 */
export function checkUpstream(vendorDir: string, list: ListTree): string[] {
	const lock = readLock(vendorDir);
	const upstream = new Map(readManifest(vendorDir).sources.flatMap(source => filesOfUpstream(source, list)));
	return [...new Set([...lock.keys(), ...upstream.keys()])].filter(file => lock.get(file) !== upstream.get(file));
}

/**
 * Takes the files of `upstream.json` in from checkouts, and writes `upstream.lock`. A file listed as changed is left as
 * it is when it exists, also when upstream has it no more.
 *
 * @param vendorDir - The path of `crates/vendor`
 * @param from - A directory that has a checkout for each source, named as the source is
 * @returns The files listed as changed that upstream has changed too since ours was made from it, or removed, to be
 *   brought together by hand
 */
export function syncVendored(vendorDir: string, from: string): string[] {
	const { sources, changed } = readManifest(vendorDir);
	const lock = new Map<string, string>();

	for (const { name, paths } of sources) {
		const files = paths.flatMap(entry => listFiles(path.join(from, name), entry));
		const kept = new Set(files.map(file => path.posix.join(name, file)));
		for (const file of existsSync(path.join(vendorDir, name)) ? listFiles(vendorDir, name) : []) {
			if (!kept.has(file) && !(file in changed)) {
				rmSync(path.join(vendorDir, file));
			}
		}
		for (const file of files) {
			const id = path.posix.join(name, file);
			const target = path.join(vendorDir, id);
			if (!isRegular(path.join(from, name, file))) {
				throw new Error(`${id} is not a file, and git has another hash for it than that of its content`);
			}
			const hash = blobHash(readFileSync(path.join(from, name, file)));
			lock.set(id, hash);
			if (id in changed && existsSync(target)) {
				continue;
			}
			mkdirSync(path.dirname(target), { recursive: true });
			cpSync(path.join(from, name, file), target);
		}
	}

	const lines = [...lock].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([file, hash]) => `${hash} ${file}\n`);
	writeFileSync(path.join(vendorDir, LOCK), lines.join(''));
	return Object.entries(changed)
		.filter(([file, { from: made }]) => lock.get(file) !== made)
		.map(([file]) => file);
}

/** Tells a file from a symbolic link to one. */
function isRegular(file: string): boolean {
	return lstatSync(file).isFile();
}

/**
 * @param root - The directory that the result is relative to
 * @param entry - A file or a directory in it
 * @returns The files, and whatever else is no directory (a symbolic link), with `/` separators
 */
function listFiles(root: string, entry: string): string[] {
	// Not `readdirSync` with `recursive`, which also lists what is behind a link to a directory
	if (!lstatSync(path.join(root, entry)).isDirectory()) {
		return [entry];
	}
	return readdirSync(path.join(root, entry))
		.filter(name => !IGNORED.has(name))
		.flatMap(name => listFiles(root, path.posix.join(entry, name)));
}
