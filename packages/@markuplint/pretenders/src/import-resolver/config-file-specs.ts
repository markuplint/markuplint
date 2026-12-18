/**
 * @module config-file-specs
 *
 * Whether a file belongs to a project by the `files`, `include` and `exclude` of its config. The
 * compiler reports the files of a project (`fileNames` of a parsed config), but the API takes no extra
 * file extensions, so a `.vue`, `.svelte` or `.astro` file is never among them. This matches a path
 * against the specs the way the compiler does for the extensions it knows, so that a template file can
 * be told to belong to a referenced project too.
 *
 * The patterns are TypeScript's: `getSubPatternFromSpec` and its wildcard matchers in
 * https://github.com/microsoft/TypeScript/blob/v6.0.3/src/compiler/utilities.ts, which the compiler of
 * 7.x keeps in
 * https://github.com/microsoft/typescript-go/blob/ff5823b15f8e54e7606ec5c10cacd4f46e8ca2ed/internal/vfs/vfsmatch/vfsmatch.go
 * (its `MATCHING_ALGORITHM.md` beside it describes them). When the `typescript` dependency is updated,
 * compare that file's history since this commit with the rules below; `config-file-specs.spec.ts` pins
 * them:
 * - `*` matches any part of a name and `?` one character, neither of them a `/`; `**` matches any
 *   number of directories.
 * - In `include`, a wildcard matches no name that starts with a `.`, and does not walk into
 *   `node_modules`, `bower_components` or `jspm_packages`; a name written out does. A pattern that ends
 *   in `**` matches nothing.
 * - A last segment with no `.`, `*` or `?` names a directory, and stands for every file below it.
 * - `exclude` matches a file or anything below a matched directory; a file listed in `files` is
 *   included whatever `exclude` says (https://www.typescriptlang.org/tsconfig/#exclude).
 */

/**
 * The specs of a config, each one an absolute, `/`-delimited pattern, as they apply after `extends`.
 */
export type ConfigFileSpecs = {
	readonly files: readonly string[] | undefined;
	readonly include: readonly string[];
	readonly exclude: readonly string[];
};

const COMMON_PACKAGE_FOLDERS = ['node_modules', 'bower_components', 'jspm_packages'];
const IMPLICIT_EXCLUDE = `(?!(${COMMON_PACKAGE_FOLDERS.join('|')})(/|$))`;
const RESERVED_CHARACTER = /[^\w\s/]/g;

type Usage = 'include' | 'exclude';

const MATCHERS: Record<Usage, { readonly single: string; readonly double: string }> = {
	include: { single: String.raw`([^./]|(\.(?!min\.js$))?)*`, double: `(/${IMPLICIT_EXCLUDE}[^/.][^/]*)*?` },
	exclude: { single: '[^/]*', double: '(/.+?)?' },
};

function replaceWildcard(match: string, single: string): string {
	if (match === '*') {
		return single;
	}
	if (match === '?') {
		return '[^/]';
	}
	return `\\${match}`;
}

function subPattern(spec: string, usage: Usage): string | undefined {
	const { single, double } = MATCHERS[usage];
	const components = spec.split('/');
	const last = components.at(-1) ?? '';
	if (usage === 'include' && last === '**') {
		return undefined;
	}
	if (!/[.*?]/.test(last)) {
		components.push('**', '*');
	}
	let pattern = '';
	let written = false;
	for (const original of components) {
		if (original === '**') {
			pattern += double;
		} else {
			if (written) {
				pattern += '/';
			}
			if (usage === 'include') {
				let component = original;
				let componentPattern = '';
				if (component.startsWith('*')) {
					componentPattern += `([^./]${single})?`;
					component = component.slice(1);
				}
				componentPattern += component.replaceAll(RESERVED_CHARACTER, match => replaceWildcard(match, single));
				if (componentPattern !== component) {
					pattern += IMPLICIT_EXCLUDE;
				}
				pattern += componentPattern;
			} else {
				pattern += original.replaceAll(RESERVED_CHARACTER, match => replaceWildcard(match, single));
			}
		}
		written = true;
	}
	return pattern;
}

function toRegExp(specs: readonly string[], usage: Usage, caseSensitive: boolean): RegExp | null {
	const patterns = specs.map(spec => subPattern(spec, usage)).filter(pattern => pattern !== undefined);
	if (patterns.length === 0) {
		return null;
	}
	const tail = usage === 'exclude' ? '($|/)' : '$';
	return new RegExp(`^(${patterns.map(pattern => `(${pattern})`).join('|')})${tail}`, caseSensitive ? '' : 'i');
}

/**
 * Whether the project whose config has `specs` includes `filePath`, whatever its extension.
 *
 * @param filePath - An absolute, `/`-delimited path
 * @param specs - The specs of the config, absolute and `/`-delimited
 * @param caseSensitive - Whether the file system tells names apart by case
 * @returns `true` when the file is listed in `files`, or matches `include` and no `exclude`
 */
export function matchesConfigFileSpecs(filePath: string, specs: ConfigFileSpecs, caseSensitive: boolean): boolean {
	const key = (value: string) => (caseSensitive ? value : value.toLowerCase());
	if (specs.files?.some(file => key(file) === key(filePath))) {
		return true;
	}
	const include = toRegExp(specs.include, 'include', caseSensitive);
	if (!include?.test(filePath)) {
		return false;
	}
	const exclude = toRegExp(specs.exclude, 'exclude', caseSensitive);
	return !exclude?.test(filePath);
}
