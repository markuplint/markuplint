/**
 * @module @markuplint/pretenders/jsx
 *
 * JSX/TSX scanner for discovering pretender mappings. What each component of a file
 * renders is read by the native code (`scanComponents` of `@markuplint/js-native`, the
 * crate `markuplint-component-scanner`), which knows nothing of the options: the patterns
 * are regular expressions of JavaScript. What they say (styled-components, HOC wrappers,
 * fragment providers), how the branches of a component become one pretender, and what
 * composes the components of several files is here, and shared with the scanner of the
 * templates.
 */

import type { PretenderScanJSXOptions } from './types.js';
import type { SourceFile } from '../source-file.js';
import type { Identity } from '../types.js';
import type { Pretender } from '@markuplint/ml-config';

import path from 'node:path';

import { getPosition } from '@markuplint/parser-utils/location';
import { regexParser } from '@markuplint/shared';

import { createScanner } from '../create-scanner.js';
import { createIdentity } from '../draft.js';
import { DEFAULT_LOCAL_NAME } from '../export-table.js';
import { normalizePath } from '../import-resolver/resolve-module-file.js';
import { PretenderDirector } from '../pretender-director.js';
import { componentNameOfFile } from '../template/derive-name.js';

import { createDescriber } from './describe.js';
import { moduleFiles } from './module-files.js';
import { readScan } from './read-scan.js';

// The names that `@markuplint/jsx-parser` takes for a fragment
const REACT_FRAGMENT = /^(?:React\.)?Fragment$/;

// `sources`, `dependencies`, `entry` and `filesForGlobals` have no meaningful
// default (they are per-call inputs / sinks), so they're excluded from the Required<> defaults and read
// straight off `options`. The working directory can change after this is loaded.
const defaultOptions: Required<
	Omit<PretenderScanJSXOptions, 'cwd' | 'sources' | 'dependencies' | 'entry' | 'filesForGlobals'>
> = {
	asFragment: [/(?:^|\.)provider$/i],
	ignoreComponentNames: [],
	taggedStylingComponent: [
		// A member: styled.button`css-prop: value;`
		/^styled\.(?<tagName>[a-z][\da-z]*)$/i,
		// A call: styled(Button)`css-prop: value;`
		/^styled\s*\(\s*(?<tagName>[a-z][\da-z]*)\s*\)$/i,
	],
	extendingWrapper: [],
	followImports: true,
};

/**
 * A scanner function that analyzes JSX/TSX source files to discover pretender mappings.
 *
 * Which element a component is decided by the values its own `return` points can
 * produce, followed through its variables, its objects and the functions of the same file. A
 * result that is not statically known (`return children`) is ignored rather than
 * guessed. Branches rendering different elements produce no pretender, because any
 * single choice would be a false positive for the other branch. Branches rendering the
 * same element keep only what all of them agree on, and the rest makes the attributes
 * unknown (`dynamicAttrs`), as a spread of an unknown object does.
 *
 * What the component renders is recorded as `contents` (its elements, its texts and the place of
 * `{children}`) and `slots` (the element that directly wraps `{children}`), so that the children
 * given at the usage site are evaluated as the component renders them. A component that
 * renders another component is described by the element the latter renders, with its own
 * `slots` / `contents` and attributes composed in (see `composeIdentity`).
 *
 * An attribute whose value is just a prop of the component (`aria-label={label}`,
 * `aria-label={props.label}`) is `{ fromAttr: 'label', omitIfMissing: true }`: the attribute
 * the usage site writes, absent when it does not write it.
 * That is why the scanner never writes `aria`: `aria-label` and the like are attributes, and
 * the accessible name algorithm computes the name from them, `aria-labelledby` included.
 *
 * Known limitation: a prop with a default value, an expression that does more than name
 * the prop, and a prop of a component that is not the first parameter of the function stay
 * `{ expression }` (the code as it is written), so they are not validated.
 *
 * Supports:
 * - Function components (function declarations and arrow functions)
 * - Class components: a class that extends `Component` or `PureComponent` (`React.Component` too)
 *   and has an instance `render`, a method or a property that holds a function. The base class is
 *   recognized by its name alone, as a loader is; a class that extends any other name is none, as
 *   the scanner decides by syntax and cannot tell what it is. The props are
 *   `this.props.x` and `const { x } = this.props` in `render`.
 * - Styled-components (`styled.element` tagged templates)
 * - HOC / wrapper function patterns
 * - Fragment and provider component transparency
 * - `@pretends null` JSDoc tag to opt out a component
 *
 * A default export without a name of its own (`export default () => ...`,
 * `export default function () {...}`, `export default memo(() => ...)`) can be imported
 * under any name, so it is named after its file as a Vue/Svelte/Astro component is
 * (`componentNameOfFile`). When the file name makes no component name, it has only those that another file
 * gives it. Its local
 * name is `default` (`Pretender.localName`), which no local binding can be named, so a
 * declaration in the same file whose name is the same as the file stays a component of its own.
 *
 * @param files - Absolute file paths to scan (relative paths cause a `ReferenceError`)
 * @param options - JSX scanner configuration (fragment patterns, styled-components, wrappers, etc.)
 * @returns Discovered pretender mappings for all components found in the given files and,
 *          unless `followImports` is `false`, in the files they import
 */
export const jsxScanner = createScanner<PretenderScanJSXOptions>((files, options = {}): Promise<Pretender[]> => {
	const {
		cwd = process.cwd(),
		ignoreComponentNames = defaultOptions.ignoreComponentNames,
		asFragment = defaultOptions.asFragment,
		taggedStylingComponent = defaultOptions.taggedStylingComponent,
		extendingWrapper = defaultOptions.extendingWrapper,
		followImports = defaultOptions.followImports,
		sources,
		dependencies,
		entry,
		filesForGlobals = [],
	} = options;

	const director = new PretenderDirector();

	// Every pattern is a copy of its own: `test()` / `exec()` of a `g` / `y` pattern moves `lastIndex`,
	// which must not reach the `RegExp` that the caller gave, and a copy is shared by the scanner
	// only. Each use resets `lastIndex`, so the results do not depend on how many names were
	// tested before.
	const compile = (pattern: string | Readonly<RegExp>) =>
		typeof pattern === 'string' ? toRegexp(pattern) : new RegExp(pattern.source, pattern.flags);
	const fragmentPatterns = asFragment.map(frag => compile(frag));
	const taggedStylingPatterns = taggedStylingComponent.map(frag => compile(frag));
	const wrapperPatterns = extendingWrapper.map(wrapper => {
		if (typeof wrapper === 'string') {
			return { pattern: compile(wrapper), numberOfArgument: 1 };
		}
		if ('identifier' in wrapper) {
			return { pattern: compile(wrapper.identifier), numberOfArgument: wrapper.numberOfArgument };
		}
		return { pattern: compile(wrapper), numberOfArgument: 1 };
	});

	const scanned = moduleFiles(files, { followImports, sources, dependencies });
	const isScanned = new Set(scanned);
	const others = moduleFiles(filesForGlobals, { followImports: false, sources, dependencies });
	for (const file of [...scanned, ...others.filter(file => !isScanned.has(file))]) {
		const relFilePath = normalizePath(path.relative(cwd, file.filePath));
		director.addImports(relFilePath, file.module.bindings);
		if (!isScanned.has(file)) {
			director.addFileForGlobals(relFilePath);
		}
		addComponents(file, relFilePath);
	}

	function isFragmentTag(tag: string) {
		return (
			REACT_FRAGMENT.test(tag) ||
			fragmentPatterns.some(pattern => {
				pattern.lastIndex = 0;
				return pattern.test(tag);
			})
		);
	}

	function addComponents(file: SourceFile, filePath: string) {
		const { text } = file;
		const { components, nodes } = readScan(file.scan(wrapperPatterns.length > 0));
		const locate = (offset: number) => {
			const { line, column } = getPosition(text, offset);
			return `${filePath}:${line}:${column}`;
		};
		const describe = createDescriber(text, nodes, isFragmentTag, component =>
			locate(components[component]?.offset ?? 0),
		);

		for (const { name: declaredName, offset, rendered, templateTags, calls } of components) {
			const name = declaredName ?? componentNameOfFile(file.filePath);
			if (name != null && ignoreComponentNames.includes(name)) {
				continue;
			}
			const localName = declaredName ?? DEFAULT_LOCAL_NAME;
			const { line, column } = getPosition(text, offset);
			// The same key as `dependency-mapper` builds from the export table.
			const key = `${filePath}#${localName}`;
			const add = (identity: Identity) => {
				director.add(name, identity, filePath, line, column, key, localName);
			};

			const draft = rendered === undefined ? undefined : describe(rendered);
			if (draft) {
				add(createIdentity(draft, 'foreign-object'));
			}

			/**
			 * ```
			 * styled.button`
			 * -------^
			 *  margin: ${margin};
			 *  padding: ${padding};
			 * `
			 * ```
			 */
			for (const range of templateTags) {
				const tag = text.slice(...range);
				for (const pattern of taggedStylingPatterns) {
					pattern.lastIndex = 0;
					const element = pattern.exec(tag)?.groups?.tagName;
					if (element) {
						add({ element, slots: true, inheritAttrs: true });
					}
				}
			}

			/**
			 * ```
			 * functionCaller(Button)
			 * ---------------^
			 * ```
			 *
			 * Options: `{ numberOfArgument: 2 }`
			 * ```
			 * namespace.functionCaller(true, Button)
			 * -------------------------------^
			 * ```
			 */
			for (const { callee, arguments: args } of calls) {
				const caller = text.slice(...callee);
				for (const { pattern, numberOfArgument } of wrapperPatterns) {
					pattern.lastIndex = 0;
					const range = args[numberOfArgument - 1];
					const element = range && pattern.test(caller) ? text.slice(...range) : '';
					if (element) {
						add({ element, slots: true, inheritAttrs: true });
					}
				}
			}
		}
	}

	return Promise.resolve(director.getPretenders(cwd, sources, dependencies, entry));
});

/**
 * A string in the form of a regular expression literal is that regular expression
 * (`regexParser` of `@markuplint/shared`); any other string is the pattern as it is.
 */
function toRegexp(pattern: string) {
	return regexParser(pattern) ?? new RegExp(pattern);
}
