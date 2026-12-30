/**
 * @module disambiguate
 *
 * Decides, in a flat `Pretender[]` list, which candidates the file actually
 * being linted refers to: it resolves selector collisions — the same thing
 * {@link ./dependency-mapper.js} does while a scanner builds its output, but
 * applied here at lint time — and rules out the candidates of a name that the
 * file imports from a package. `MLElement.pretending()` matches by CSS selector
 * alone and has no file context, so this pass requires the lint target's
 * bindings (and language rules for self-reference) to agree with a candidate's
 * `filePath` / `localName` before that candidate is left for `pretending()`.
 *
 * Among several same-named candidates it keeps the one the file's import of
 * that name resolves to; when there is no such import, a candidate of the lint
 * target's own file wins only in languages where that name can refer to the
 * file itself without an import (Vue's filename self-reference; a JSX/TSX
 * declaration in the same module). In Svelte and Astro a tag is never the
 * file's own filename-derived name without an import (`<svelte:self>` /
 * `<Astro.self>` are the self forms), so that own-file candidate is dropped.
 * It leaves the list untouched whenever that can't be confirmed, with two
 * exceptions. A name that the file declares itself (`ownershipIn` of
 * {@link ./own-components.js}) is no component of another file that only has the
 * same name, so when what it is cannot be told, every candidate is dropped whose
 * path is absolute: one with a relative path can be the file's own. A name
 * confirmed to come from a package (installed or not, directly or through a
 * re-export) is none of the project's components, so
 * every candidate of that name is dropped, even a lone one. Left in,
 * `MLElement.pretending()` would take the first for the package's component.
 *
 * Only a selector the source text names is looked at, so a file that renders
 * none of the scanned components costs no import analysis.
 */

import type { Declaration } from './dependency-mapper.js';
import type { ImportBinding } from './import-resolver/types.js';
import type { OwnedNames, Ownership } from './own-components.js';
import type { GlobalComponentBinding, GlobalComponents } from './types.js';
import type { Pretender } from '@markuplint/ml-config';

import path from 'node:path';

import { parsePretenderFilePath } from '@markuplint/ml-config';
import { capitalize, pascalize } from '@markuplint/shared';

import {
	FROM_PACKAGE,
	declarationChain,
	isPackageFile,
	resolveDeclaration,
	resolveModule,
	unescapeSelectorIdent,
} from './dependency-mapper.js';
import { DEFAULT_LOCAL_NAME } from './export-table.js';
import { globalsNamedIn } from './global-components.js';
import {
	analyzeImports,
	isComponentBinding,
	isVueFile,
	kebabToPascalCase,
	resolveSelectorImport,
} from './import-resolver/index.js';
import { normalizePath } from './import-resolver/resolve-module-file.js';
import { ownershipIn } from './own-components.js';
import { isTemplateFile } from './scannable.js';

/**
 * A JavaScript identifier, kebab-case included: the name in the selector of a scanned component, the name
 * of a file (`componentNameOfFile`) among them. ZWNJ and ZWJ are `Join_Control`. It is the
 * identifier of `RE_COMPONENT_IDENTIFIER` in `template/derive-name`, kebab-case added: change
 * the two together.
 */
const RE_SIMPLE_COMPONENT_NAME = /^[\p{ID_Start}$_][\p{ID_Continue}\p{Join_Control}$-]*$/u;

/** A whole identifier, kebab-case included: what a selector of {@link RE_SIMPLE_COMPONENT_NAME} is made of. */
const RE_IDENTIFIER = /[\p{ID_Continue}\p{Join_Control}$-]+/gu;

/**
 * Identifies the file to disambiguate pretenders against.
 */
export interface DisambiguateOptions {
	/** Absolute path of the file being linted. */
	readonly filePath: string;
	/** Full source text of the file being linted. */
	readonly sourceCode: string;
	/**
	 * A sink for the governing project config (and what it `extends` / referenced
	 * configs consulted) the target's imports were resolved with, and for the
	 * files read to follow a barrel's re-exports (see
	 * `PretenderScanOptions#dependencies`). The target file itself is not
	 * recorded: the caller already holds it.
	 */
	readonly dependencies?: Set<string>;
	/**
	 * The project root, the base directory the pretenders' paths were scanned under.
	 * Without it, a file is judged to be a package's by its whole path, so in a project
	 * that itself sits under `node_modules` a star re-export chain is not followed.
	 */
	readonly cwd?: string;
	/**
	 * The components that are registered for the whole app, by `readGlobalComponents`: what a tag of a Vue file refers to
	 * when the file has no component of that name itself.
	 */
	readonly globalComponents?: GlobalComponents;
}

/**
 * @param pretenders - The resolved pretender list a lint run would otherwise
 *   use as-is. Entries without a `filePath`, or whose `selector` isn't a
 *   plain identifier, are never touched.
 * @param options - The file being linted, used to resolve which same-selector
 *   candidate it actually refers to. A name it imports from a package, or
 *   declares itself without a value that leads to one, drops every candidate of
 *   that name, a lone one included.
 * @returns The disambiguated pretender list, or `pretenders` itself (same
 *   reference) when there was nothing to resolve or nothing could be confirmed.
 */
export async function disambiguatePretenders(
	pretenders: readonly Pretender[],
	options: DisambiguateOptions,
): Promise<readonly Pretender[]> {
	const groups = groupCandidates(pretenders, options.sourceCode, options.filePath);
	if (groups.size === 0) {
		// Fast path: no file-backed candidate's selector appears in the source,
		// so there's nothing to resolve — skip import analysis entirely.
		return pretenders;
	}

	const importResult = await analyzeImports(options.filePath, options.sourceCode);
	const bindings = importResult?.bindings ?? [];
	const { filePath, sourceCode: source, dependencies } = options;
	const file = { filePath, source, bindings, dependencies };
	const globals = await globalsNamedIn(file, options.globalComponents);
	let owned: OwnedNames | undefined;

	const losers = new Set<Pretender>();

	for (const group of groups.values()) {
		// A tag never names a default export of its own file that has no name: in that file the
		// name is another binding or none, and only an import gives the default export a name.
		const candidates = group.filter(c => {
			const own = c.localName === DEFAULT_LOCAL_NAME && matchesFile(c.filePath!, options.filePath);
			if (own) {
				losers.add(c);
			}
			return !own;
		});
		if (candidates.length === 0) {
			continue;
		}
		const name = unescapeSelectorIdent(candidates[0]!.selector);
		// The file has a tag of each of these, and none that the selector matches is its own (`globalsNamedIn`).
		const global = resolveSelectorImport(name, globals, filePath);
		let ownership: Ownership | undefined;
		if (!global) {
			owned ??= await ownershipIn(file);
			ownership = owned.ofSelector(name);
		}
		const winner = resolveWinner(candidates, options, bindings, global, ownership);
		if (!winner) {
			continue;
		}
		if (typeof winner === 'object' && 'exclude' in winner) {
			for (const candidate of winner.exclude) {
				losers.add(candidate);
			}
			continue;
		}
		for (const candidate of candidates) {
			if (candidate !== winner) {
				losers.add(candidate);
			}
		}
	}

	if (losers.size === 0) {
		return pretenders;
	}

	return pretenders.filter(p => !losers.has(p));
}

/**
 * Whether the source names the selector as a whole identifier: the selector itself, or the
 * PascalCase name a Vue-style script imports a kebab-case one as (the one
 * {@link resolveSelectorImport} looks for). A selector the source does not name has no
 * binding in the file, so nothing could be resolved for it.
 *
 * In a Vue file the names are the ones of `vueTagNameMatches`, which is for the selector to be named
 * as a tag (`<foo-bar>`, `<fooBar>`) or as a binding (`fooBar`) of any spelling: `names` holds each
 * identifier of the source as it is, capitalized and in PascalCase, and the selector is looked up as
 * it is and in PascalCase. It is a wide filter, as `resolveWinner` decides on the binding.
 */
function namesSelector(
	identifiers: ReadonlySet<string>,
	selector: string,
	getVueNames?: () => ReadonlySet<string>,
): boolean {
	if (identifiers.has(selector) || identifiers.has(kebabToPascalCase(selector))) {
		return true;
	}
	if (!getVueNames) {
		return false;
	}
	const vueNames = getVueNames();
	return vueNames.has(selector) || vueNames.has(pascalize(selector));
}

/**
 * Groups the file-backed candidates by selector, for the selectors the source text names.
 * A lone candidate is a group too: it may be a package's component that shares the name.
 */
function groupCandidates(
	pretenders: readonly Pretender[],
	sourceCode: string,
	filePath: string,
): Map<string, Pretender[]> {
	const bySelector = new Map<string, Pretender[]>();
	// Tokenized once: a scan can hold thousands of candidates, and this runs for every linted file.
	const identifiers = new Set<string>(sourceCode.match(RE_IDENTIFIER));
	// Built when a selector is not named as it is, and then once: most files name what they use as they write it.
	let vueNames: ReadonlySet<string> | undefined;
	const getVueNames = isVueFile(filePath)
		? () =>
				(vueNames ??= new Set(
					[...identifiers].flatMap(identifier => [identifier, capitalize(identifier), pascalize(identifier)]),
				))
		: undefined;

	for (const pretender of pretenders) {
		// The source has the name, not the selector: `$Btn`, where that is `\$Btn`
		const name = unescapeSelectorIdent(pretender.selector);
		if (!pretender.filePath || !RE_SIMPLE_COMPONENT_NAME.test(name)) {
			continue;
		}
		if (!namesSelector(identifiers, name, getVueNames)) {
			continue;
		}
		const list = bySelector.get(name);
		if (list) {
			list.push(pretender);
		} else {
			bySelector.set(name, [pretender]);
		}
	}

	return bySelector;
}

/**
 * Picks the one candidate `filePath` actually refers to: first an import
 * binding resolved via {@link resolveModuleFile} — and, when the imported
 * module is a barrel that declares none of the candidates, through its
 * re-exports to the declaring file — then, only when the language allows it,
 * a same-file candidate (Vue filename self-reference; a JSX declaration in
 * the lint target). Import wins over same-file where both could apply (Vue),
 * and so does a component that is registered for the whole app, which comes
 * after an import. A name that the file declares itself is none of the
 * candidates of other files, unless its value leads to an import.
 * Returns `FROM_PACKAGE` when the name is confirmed to come from a package,
 * directly or through a re-export: the caller drops the whole group, since
 * none of the candidates is what the file renders, and `{ exclude }` of the
 * whole group when it leads to a declaration that has no candidate (see
 * {@link pickDeclared}) — or `{ exclude }` when it confirms only that some of
 * them are not it: a default export named after its file is the component of
 * no import but one that leads to it, and a Svelte/Astro lint target's own
 * filename-derived candidate when the file has no binding of that name.
 * Returns `null` when nothing confirms a candidate, so the caller leaves the
 * whole group untouched.
 */
function resolveWinner(
	candidates: readonly Pretender[],
	{ filePath, sourceCode, dependencies, cwd }: DisambiguateOptions,
	bindings: readonly ImportBinding[],
	global: GlobalComponentBinding | undefined,
	ownership: Ownership | undefined,
): Pretender | typeof FROM_PACKAGE | { readonly exclude: readonly Pretender[] } | null {
	if (global?.isAmbiguous) {
		return { exclude: candidates };
	}
	const local = candidates.find(c => matchesFile(c.filePath!, filePath));
	const isOwn = ownership?.kind === 'declared' || ownership?.kind === 'followed';
	if (isOwn && local && !ownership.isHidden && !isTemplateFile(filePath)) {
		// The scan describes the declared component itself, which tells more than what its value leads to
		return local;
	}
	if (ownership?.kind === 'declared' || (ownership?.kind === 'self' && !local)) {
		// What the file has of that name itself is none of the candidates. The component of a template file is the file, so
		// once its script gives the name to something else, a tag with the name is not the file
		return { exclude: candidates.filter(c => path.isAbsolute(pathOf(c.filePath!))) };
	}
	const name = unescapeSelectorIdent(candidates[0]!.selector);
	// A binding that a tag cannot refer to in the language of the file is not looked at (`isComponentBinding`), nor a
	// variable that no tag of the file is.
	const usable = bindings.filter(b => isComponentBinding(b, filePath));
	const values = usable.filter(b => b.isValue);
	const imports = usable.filter(b => !b.isValue);
	const ofValue = ownership?.kind === 'followed' ? resolveSelectorImport(name, values, filePath) : undefined;
	const binding = global ?? ofValue ?? resolveSelectorImport(name, imports, filePath);
	// A dynamic binding found by name is one that `lazy(() => import('./X'))` assigned the name to,
	// or that `const { X } = await import('./X')` declared, so it
	// resolves like the static import of the export it names; one without a name is `'*'` and
	// found by none.
	if (!binding || binding.type === 'namespace') {
		if (local && ownFileMayBindSelector(filePath)) {
			return local;
		}
		if (local) {
			return { exclude: [local] };
		}
		return null;
	}

	const resolvedAbs = resolveModule(global?.importer ?? filePath, binding.source, {
		sources: undefined,
		dependencies,
		cwd,
	});
	if (!resolvedAbs) {
		return null;
	}

	// No import names a default export without a name of its own file but a default import:
	// `export { default as X }` without `from` is no valid syntax.
	const direct = candidates.filter(
		c =>
			matchesFile(c.filePath!, resolvedAbs) &&
			(binding.importedName === 'default' || c.localName !== DEFAULT_LOCAL_NAME),
	);
	// Without a local name there is nothing for the export table to tell apart: a template
	// component is its file, and a list scanned before `localName` names none. The only
	// candidate declared under the imported name (or the default export, for a default import)
	// is it, as it was before `localName`.
	if (
		direct.length === 1 &&
		(direct[0]!.localName == null ||
			direct[0]!.localName === (binding.importedName === 'default' ? DEFAULT_LOCAL_NAME : binding.importedName))
	) {
		return direct[0]!;
	}
	// Before the export table: a package's own is not built (see `resolveDeclaration`). A
	// candidate of the package itself (a scan that reached into `node_modules`) is matched by
	// its file, as before `localName`.
	if (isPackageFile(resolvedAbs, cwd)) {
		return preferDefaultExport(direct, binding.importedName) ?? fromPackage(candidates, cwd);
	}

	// The lint target can be part of a re-export chain, so its unsaved text
	// stands in for what is on disk — and it stays out of `dependencies`, as the
	// option promises.
	const targetKey = normalizePath(filePath);
	const sources = new Map([[targetKey, sourceCode]]);
	const read = new Set<string>();
	const declaration = resolveDeclaration(resolvedAbs, binding.importedName, {
		sources,
		dependencies: read,
		cwd,
	});
	for (const file of read) {
		if (file !== targetKey) {
			dependencies?.add(file);
		}
	}
	if (!declaration) {
		// Nothing confirmed: the file is matched as before, without the default exports a named
		// import cannot lead to (`direct` leaves them out). When none is left, the group is left
		// as it is but for those default exports.
		return preferDefaultExport(direct, binding.importedName) ?? excludeOwnDefaultExports(candidates, resolvedAbs);
	}
	const chain = declarationChain(declaration);
	if (
		isPackageFile(declaration.fileAbs, cwd) &&
		!candidates.some(c => matchesFile(c.filePath!, declaration.fileAbs))
	) {
		return fromPackage(candidates, cwd);
	}
	// The import is confirmed to lead to `declaration`: none of the group is what it names
	// unless one is the component of the declaration, or of what it wraps.
	return pickDeclared(candidates, chain) ?? { exclude: candidates };
}

/**
 * The candidate of the imported file that the import names, for a match by its file: its
 * default export for a default import, otherwise the first.
 */
function preferDefaultExport(direct: readonly Pretender[], importedName: string): Pretender | undefined {
	return (importedName === 'default' ? direct.find(c => c.localName === DEFAULT_LOCAL_NAME) : undefined) ?? direct[0];
}

/**
 * Rules out the default exports without a name of their own of the imported module (a named
 * import cannot lead to them, `direct` leaves them out), and leaves the rest of the group as
 * it is.
 */
function excludeOwnDefaultExports(
	candidates: readonly Pretender[],
	resolvedAbs: string,
): { readonly exclude: readonly Pretender[] } | null {
	const exclude = candidates.filter(c => c.localName === DEFAULT_LOCAL_NAME && matchesFile(c.filePath!, resolvedAbs));
	return exclude.length > 0 ? { exclude } : null;
}

/**
 * Picks the candidate of the declaration, or else of what it wraps (`export default memo(Named)`,
 * see `ExportEntry` of `export-table`): a component declared under a name and a default export
 * named after the file can share a selector, and `localName` tells them apart. A candidate
 * without `localName` (a template component, or a list scanned before it was added) is matched
 * by its file, as before.
 *
 * `undefined` when none is: the declaration has no component (`@pretends null`, or one the scanner
 * cannot describe), or one whose file name makes no component name, which only `autoScan` gives one.
 */
function pickDeclared(candidates: readonly Pretender[], chain: readonly Declaration[]): Pretender | undefined {
	for (const declaration of chain) {
		const declared = candidates.filter(c => matchesFile(c.filePath!, declaration.fileAbs));
		const match =
			declared.find(c => c.localName == null) ??
			(declaration.localName == null ? declared[0] : declared.find(c => c.localName === declaration.localName));
		if (match) {
			return match;
		}
	}
	return undefined;
}

/**
 * What {@link resolveWinner} returns once the name is known to lead into a package. A candidate
 * that is itself declared in a package (a scan that reached into `node_modules`) is the component
 * the file renders, so nothing is ruled out then: `null`, as when nothing could be confirmed.
 */
function fromPackage(candidates: readonly Pretender[], cwd: string | undefined): typeof FROM_PACKAGE | null {
	const declaredInPackage = candidates.some(c => isPackageFile(pathOf(c.filePath!), cwd));
	return declaredInPackage ? null : FROM_PACKAGE;
}

/**
 * Whether a pretender whose `filePath` is the lint target itself may be what a
 * tag of that name refers to when the file has no import binding for it.
 * Allowed only where the language has that meaning: Vue filename self-reference
 * (https://vuejs.org/api/sfc-script-setup.html#recursive-components) and a
 * JSX/TSX/JS/MDX declaration in the same module. Svelte and Astro use
 * `<svelte:self>` / self-import or `<Astro.self>` instead
 * (https://svelte.dev/docs/svelte/legacy-svelte-self,
 * https://docs.astro.build/en/reference/astro-syntax/#astroself).
 *
 * @param filePath - Absolute path of the file being linted
 * @returns Whether the own-file candidate may bind the selector
 */
function ownFileMayBindSelector(filePath: string): boolean {
	const ext = path.extname(filePath).toLowerCase();
	return (
		ext === '.vue' ||
		ext === '.jsx' ||
		ext === '.tsx' ||
		ext === '.js' ||
		ext === '.ts' ||
		ext === '.mjs' ||
		ext === '.cjs' ||
		ext === '.mts' ||
		ext === '.cts' ||
		ext === '.mdx'
	);
}

function matchesFile(pretenderFilePath: string, targetAbsPath: string): boolean {
	return normalizePath(pathOf(pretenderFilePath)) === normalizePath(targetAbsPath);
}

/** The path in the `filePath` of a pretender, without the line and the column. */
function pathOf(pretenderFilePath: string): string {
	return parsePretenderFilePath(pretenderFilePath)?.path ?? pretenderFilePath;
}
