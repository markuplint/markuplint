/**
 * The licences of what is linked into the code of `@markuplint/js-native`, which has to come with it: each of them asks
 * for its text in every copy, in binary form too.
 *
 * The text is made when the code is built, for the crates that cargo says are linked for that target. It is not in the
 * repository, where it would be out of date after an update of `Cargo.lock`.
 *
 * A crate has the text among its files. Those of Oxc and of napi do not, and the standard library is no crate, so theirs
 * are taken from their repositories into `crates/vendor`, as other sources are (`scripts/vendored-crates/vendored.ts`).
 * What the standard library links itself is in `standard-library.ts`.
 *
 * @module
 */

/** The parts of what `cargo metadata` gives that are read here. */
export interface CargoMetadata {
	readonly packages: readonly {
		readonly id: string;
		readonly name: string;
		readonly version: string;
		readonly license: string | null;
		readonly repository: string | null;
		readonly manifest_path: string;
		/** `null` for a crate that is in this repository. */
		readonly source: string | null;
		readonly targets: readonly { readonly kind: readonly string[] }[];
	}[];
	readonly resolve: {
		readonly nodes: readonly {
			readonly id: string;
			readonly deps: readonly {
				readonly pkg: string;
				/** `null` for what is linked, `build` and `dev` for what is not. */
				readonly dep_kinds: readonly { readonly kind: string | null }[];
			}[];
		}[];
	};
}

/** Reads the texts of a directory that can be a licence, by the name of the file. */
export type ReadTexts = (directory: string) => ReadonlyMap<string, string>;

/**
 * What the text of each licence has in it, in the order in which one is taken when a crate gives the choice. The name of a
 * file does not tell: `LICENSE` can be any.
 */
export const LICENSES = {
	MIT: /permission is hereby granted, free of charge/i,
	ISC: /permission to use, copy, modify, and(?:\/or)? distribute/i,
	'Unicode-3.0': /unicode license v3/i,
	'Apache-2.0': /apache license\s+version 2\.0/i,
} as const;

/** The directories of `crates/vendor` that have the texts of a repository whose crates have none. */
const VENDORED: Readonly<Record<string, string>> = {
	'https://github.com/napi-rs/napi-rs': 'napi',
	'https://github.com/oxc-project/oxc': 'oxc',
};

/** What a file is named that has to be kept beside the licence. */
const COPYRIGHT = /^(?:copyright|notice)/i;

type Crate = CargoMetadata['packages'][number];

/**
 * The crates that are linked into another one. A procedural macro runs in the compiler, and nothing of it is linked, nor
 * of what it depends on.
 *
 * @param metadata - What `cargo metadata --filter-platform` gives for the target
 * @param root - The name of the crate that is built
 * @returns The crates, without those of this repository, in the order of their names
 */
export function linkedCrates({ packages, resolve }: CargoMetadata, root: string): readonly Crate[] {
	const crates = new Map(packages.map(crate => [crate.id, crate]));
	const dependencies = new Map(resolve.nodes.map(({ id, deps }) => [id, deps]));
	const linked = new Set<Crate>();
	const queue = packages.filter(({ name }) => name === root);
	if (queue.length !== 1) {
		throw new Error(`cargo knows ${queue.length} crates of the name ${root}`);
	}
	for (const crate of queue) {
		if (linked.has(crate) || crate.targets.some(({ kind }) => kind.includes('proc-macro'))) {
			continue;
		}
		linked.add(crate);
		for (const { pkg, dep_kinds } of dependencies.get(crate.id) ?? []) {
			if (dep_kinds.some(({ kind }) => kind === null)) {
				queue.push(crates.get(pkg)!);
			}
		}
	}
	return [...linked]
		.filter(({ source }) => source !== null)
		.toSorted((a, b) => (`${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1));
}

/**
 * Chooses the licences to take a crate under.
 *
 * @param expression - What the crate says of its licence, in the form of SPDX. `/` is an old way to write `OR`.
 * @returns Every licence that has to be kept
 * @throws {Error} When it needs one that is not known here
 */
export function chooseLicenses(expression: string): readonly (keyof typeof LICENSES)[] {
	const groups = expression.split(/\s+AND\s+/);
	return groups.map(group => {
		const inner = /^\(([^()]+)\)$/.exec(group)?.[1];
		const choices = (inner ?? group).split(/\s*\/\s*|\s+OR\s+/);
		// `A OR B AND C` is not split where it should be
		const isRead = groups.length === 1 || choices.length === 1 || inner !== undefined;
		const chosen = (Object.keys(LICENSES) as (keyof typeof LICENSES)[]).find(name => choices.includes(name));
		if (!isRead || !chosen) {
			throw new Error(`The licence is not known: ${expression}`);
		}
		return chosen;
	});
}

/**
 * Writes the text for a build.
 *
 * @param crates - The crates that are linked ({@link linkedCrates})
 * @param readTexts - Reads the licences of a directory
 * @param vendor - The path of `crates/vendor`
 * @param library - The texts for the standard library, each with a name (`standardLibrary()`)
 * @returns The text, with each licence once and before it the crates that have it
 * @throws {Error} When the licence of a crate is not found
 */
export function writeNotices(
	crates: readonly Crate[],
	readTexts: ReadTexts,
	vendor: string,
	library: readonly (readonly [name: string, text: string])[],
): string {
	/** The names, by the text. */
	const notices = new Map<string, string[]>();
	const add = (name: string, text: string) => {
		const normalized = text.replaceAll('\r\n', '\n').trim();
		notices.set(normalized, [...(notices.get(normalized) ?? []), name]);
	};
	const addAll = (name: string, directory: string) => {
		const texts = [...readTexts(directory).values()];
		if (texts.length === 0) {
			throw new Error(`${directory} has no licence`);
		}
		for (const text of texts) {
			add(name, text);
		}
	};

	addAll('The standard library of Rust', `${vendor}/rust`);
	for (const [name, text] of library) {
		add(name, text);
	}
	for (const { name, version, license, repository, manifest_path } of crates) {
		const label = `${name} ${version}`;
		const texts = readTexts(manifest_path.replace(/[/\\]Cargo\.toml$/, ''));
		const vendored = VENDORED[repository ?? ''];
		if (texts.size === 0 && vendored) {
			addAll(label, `${vendor}/${vendored}`);
			continue;
		}
		if (license === null) {
			throw new Error(`${label} does not say its licence`);
		}
		for (const chosen of chooseLicenses(license)) {
			const text = [...texts.values()].find(candidate => LICENSES[chosen].test(candidate));
			if (text === undefined) {
				throw new Error(`${label} is ${license}, and none of its files is the text of ${chosen}`);
			}
			add(label, text);
		}
		for (const [file, text] of texts) {
			if (COPYRIGHT.test(file)) {
				add(label, text);
			}
		}
	}

	const line = '-'.repeat(80);
	return [
		'markuplint is made with the following software, under the licences below.\n',
		...[...notices].map(([text, names]) => `${line}\n${names.join('\n')}\n${line}\n\n${text}\n`),
	].join('\n');
}
