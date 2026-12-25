/**
 * The licences of what the standard library of Rust links into a build, by what comes with the compiler.
 *
 * cargo knows nothing of it: the library is there when it starts. It is made of code of the Rust project and of some
 * crates, and the compiler has two lists of licences beside it (`share/doc/rust`): `COPYRIGHT-library.html` for the
 * library, and `COPYRIGHT.html` for the compiler as well. The first leaves out some that the library does link
 * (`addr2line`, `object`), so which crates there are is taken from the files that are linked, and only the text from the
 * lists.
 *
 * @module
 */
import { chooseLicenses, LICENSES } from './notices.ts';

/** What the Rust project has in the library, or beside it for tests alone. Its licence is that of the project. */
const OWN =
	/^(?:alloc|compiler_builtins|core|getopts|panic_(?:abort|unwind)|proc_macro|profiler_builtins|rustc_std_workspace_\w+|std|std_detect|sysroot|test|unwind|windows_(?:link|targets))$/;

/** What the compiler has beside the library. */
export interface Toolchain {
	/** The names of the files in `lib/rustlib/<target>/lib`. */
	readonly libraries: readonly string[];
	/** `COPYRIGHT-library.html`, then `COPYRIGHT.html`. */
	readonly lists: readonly string[];
	/** The text of the licence of the tables of Unicode, which are in the library: `licenses/Unicode-3.0.txt`. */
	readonly unicode: string;
}

/**
 * Collects the texts.
 *
 * @param toolchain - What the compiler has
 * @returns Each name, and a text that has to be kept for it
 * @throws {Error} When the text for a crate is not found
 */
export function standardLibrary({ libraries, lists, unicode }: Toolchain): readonly (readonly [string, string])[] {
	const crates = libraries.flatMap(file => /^lib(\w+)-[\da-f]+\.rlib$/.exec(file)?.[1] ?? []);
	if (!crates.includes('std')) {
		throw new Error('The standard library is not installed for the target');
	}
	return [
		['The standard library of Rust, the copyrights in it', copyrights(lists[0] ?? '')],
		['The standard library of Rust, the tables of Unicode', unicode],
		...crates
			.filter(crate => !OWN.test(crate))
			.toSorted()
			.flatMap(crate =>
				textsOf(crate, lists).map(text => [`${crate}, in the standard library of Rust`, text] as const),
			),
	];
}

/** What the list says of the files of the project. */
function copyrights(list: string): string {
	const [, section] = /<h2 id="in-tree-files">.*?<\/h2>(.*?)<h2 /s.exec(list) ?? [];
	if (section === undefined) {
		throw new Error('COPYRIGHT-library.html has no list of the files');
	}
	return textOf(section.replaceAll(/<[^>]+>/g, ''))
		.split('\n')
		.map(line => line.trim())
		.filter(line => line !== '')
		.join('\n');
}

/** The texts of the versions of a crate, as nothing says which one is linked. Most of them have the same. */
function textsOf(crate: string, lists: readonly string[]): readonly string[] {
	for (const list of lists) {
		const texts = [...list.matchAll(/<h3>\S+ ([\w-]+)-\d+\.\d+\.[^<]*<\/h3>(.*?)(?=<h3>|$)/gs)].flatMap(
			([, name = '', entry = '']) => (name.replaceAll('-', '_') === crate ? textsOfEntry(name, entry) : []),
		);
		if (texts.length > 0) {
			return [...new Set(texts)];
		}
	}
	throw new Error(
		`The standard library links ${crate}, and the lists of the compiler do not have it. If it is a crate of the Rust project, add it to \`OWN\` in scripts/js-native/standard-library.ts`,
	);
}

function textsOfEntry(name: string, entry: string): readonly string[] {
	const [, license = ''] = /<b>License:<\/b>([^<]*)/.exec(entry) ?? [];
	const files = [...entry.matchAll(/<pre>(.*?)<\/pre>/gs)].map(([, text = '']) => textOf(text).trim());
	return chooseLicenses(license.trim()).map(chosen => {
		const text = files.find(file => LICENSES[chosen].test(file));
		if (text === undefined) {
			throw new Error(`${name} is ${license.trim()}, and none of its files is the text of ${chosen}`);
		}
		return text;
	});
}

/** The lists have no other references than those of numbers, and these. */
function textOf(html: string): string {
	return html
		.replaceAll(/&#(\d+);/g, (_, number: string) => String.fromCodePoint(Number(number)))
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&amp;', '&');
}
