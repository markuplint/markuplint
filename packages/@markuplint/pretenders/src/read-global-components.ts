import type { ImportBinding } from './import-resolver/types.js';
import type { GlobalComponentBinding, GlobalComponents } from './types.js';

import { pascalize } from '@markuplint/shared';

import { isPackageFile, resolveDeclaration, resolveModule } from './dependency-mapper.js';
import { isVueFile } from './import-resolver/index.js';
import { recordDependency } from './import-resolver/resolve-module-file.js';
import { readSourceFile } from './source-file.js';

const SCRIPT = /\.[cm]?[jt]sx?$/i;

/** Options of {@link readGlobalComponents}. */
export interface ReadGlobalComponentsOptions {
	/** The project root, as `ScanOptions` has it. Defaults to the working directory. */
	readonly cwd?: string;
	/** A sink for the files that the result depends on (see `PretenderScanOptions#dependencies`). */
	readonly dependencies?: Set<string>;
}

/**
 * Reads which components are registered for all the templates of an app of Vue, and by which names. The files are read and
 * not run: a name or a component that the source does not say, as in a loop over a list, is left out without a word.
 *
 * What can be read is `app.component('Item', Item)`, wherever the app comes from, and the members of the interface
 * `GlobalComponents` that a tool writes for the type checker. A name that is registered for two components is known to be of
 * the app and no more (`isAmbiguous`): the files do not say which of the two is there where a template is rendered, and they
 * can be of two apps.
 *
 * Only a module of JavaScript or TypeScript is read. Any other file, a `.vue` file too, registers nothing here.
 *
 * @param files - The absolute paths of the files that register or declare them
 * @param options - The project root, and where to report the files that the result depends on
 * @returns The components
 */
export function readGlobalComponents(
	files: readonly string[],
	options: ReadGlobalComponentsOptions = {},
): GlobalComponents {
	const { cwd = process.cwd(), dependencies } = options;
	const found = new Map<string, { readonly identity: string; readonly binding: GlobalComponentBinding } | null>();

	for (const file of new Set(files)) {
		if (!SCRIPT.test(file)) {
			continue;
		}
		// Before the read: a file that cannot be read now, but comes back, is a change
		recordDependency(dependencies, file);
		const read = readSourceFile(file);
		if (!read) {
			continue;
		}
		const { globals } = read.module;
		const sources = new Map(globals.map(global => [global.name, global]));
		for (const global of globals) {
			const key = pascalize(global.name);
			const { source, importedName } = componentOfLazy(global, sources);
			const resolved =
				source === undefined || importedName === undefined
					? null
					: resolve({ localName: global.name, importedName, source, importer: file }, cwd, dependencies);
			const known = found.get(key);
			const one = known ?? resolved;
			if (known !== undefined && one && known?.identity !== resolved?.identity) {
				const localName = global.name === key ? key : one.binding.localName;
				// As no component is without an identity, it stays so whatever comes
				found.set(key, {
					identity: '',
					binding: { ...one.binding, localName, componentFile: null, isAmbiguous: true },
				});
			} else if (!known || global.name === key) {
				// Of two names for one component, `Item` is that of the tags `<item>` and `<Item>`, and `item` only of the first
				found.set(key, resolved);
			}
		}
	}
	return { byName: new Map([...found].flatMap(([name, it]) => (it ? [[name, it.binding]] : []))) };
}

type Global = { readonly name: string; readonly source?: string; readonly importedName?: string };

/**
 * Nuxt gives each component a second time, by its name after `Lazy`
 * (https://nuxt.com/docs/4.x/directory-structure/app/components#dynamic-imports), and declares that one as what a function of
 * another generated file returns, which says nothing of where the component is.
 *
 * What it writes is told by its source alone, and changes from one version to another.
 *
 * @see https://github.com/nuxt/nuxt/blob/main/packages/nuxt/src/components/templates.ts
 * @see https://github.com/unplugin/unplugin-vue-components/blob/main/src/core/declaration.ts
 */
function componentOfLazy(global: Global, globals: ReadonlyMap<string, Global>): Global {
	const [, name] = /^Lazy(.+)$/.exec(global.name) ?? [];
	const isGenerated = global.importedName === global.name && global.source?.endsWith('/components');
	return (name !== undefined && isGenerated && globals.get(name)) || global;
}

/**
 * Finds what a registration is of.
 *
 * @returns The binding, and what tells its component from another one; `null` when that is not known
 */
function resolve(
	{ localName, importedName, source, importer }: Omit<GlobalComponentBinding, 'type' | 'componentFile'>,
	cwd: string,
	dependencies: Set<string> | undefined,
) {
	const moduleFile = resolveModule(importer, source, { sources: undefined, dependencies, cwd });
	if (!moduleFile) {
		return null;
	}
	const binding = (
		type: ImportBinding['type'],
		componentFile: string | null,
		name = importedName,
	): GlobalComponentBinding => ({
		localName,
		importedName: name,
		source,
		type,
		importer,
		componentFile,
	});
	if (isPackageFile(moduleFile, cwd)) {
		// Not the component, but which one it is: that no component of the project is it is known by this
		return { identity: `${moduleFile}#${importedName}`, binding: binding('named', null) };
	}
	if (isVueFile(moduleFile)) {
		// `require('./Item.vue')` is the component too, by the loaders of webpack that have no other export
		return { identity: moduleFile, binding: binding('default', moduleFile, 'default') };
	}
	const declaration =
		importedName === '*' ? null : resolveDeclaration(moduleFile, importedName, { dependencies, cwd });
	return (
		declaration && {
			// A Vue file has one component, as above
			identity: isVueFile(declaration.fileAbs)
				? declaration.fileAbs
				: `${declaration.fileAbs}#${declaration.localName ?? ''}`,
			binding: binding(
				importedName === 'default' ? 'default' : 'named',
				isPackageFile(declaration.fileAbs, cwd) ? null : declaration.fileAbs,
			),
		}
	);
}
