/**
 * @module @markuplint/pretenders/jsx
 *
 * JSX/TSX scanner for discovering pretender mappings. What each component of a file
 * renders is read by the native code (`scanComponents` of `@markuplint/js-native`, the
 * crate `markuplint-component-scanner`), which knows nothing of the options: the patterns
 * are regular expressions of JavaScript. What they say (styled-components, HOC wrappers,
 * fragment providers), how the branches of a component become one pretender, and what
 * composes the components of several files is here, and shared with the scanner of the
 * templates. The TypeScript compiler API finds the files and the imports.
 */

import type { PretenderScanJSXOptions } from './types.js';
import type { Identity } from '../types.js';
import type { Pretender } from '@markuplint/ml-config';
import type { SourceFile } from 'typescript';

import path from 'node:path';

import { scanComponents } from '@markuplint/js-native';
import { getPosition } from '@markuplint/parser-utils/location';
import { regexParser } from '@markuplint/shared';
import ts from 'typescript';

import { createScanner } from '../create-scanner.js';
import { createIdentity } from '../draft.js';
import { DEFAULT_LOCAL_NAME } from '../export-table.js';
import { collectImportBindings } from '../import-resolver/analyze-jsx-imports.js';
import { normalizePath, recordDependency } from '../import-resolver/resolve-module-file.js';
import { PretenderDirector } from '../pretender-director.js';
import { componentNameOfFile } from '../template/derive-name.js';

import { createCachingCompilerHost } from './compiler-host.js';
import { createDescriber } from './describe.js';
import { readScan } from './read-scan.js';

const { createProgram, JsxEmit } = ts;

// `noLib`/`types: []` skip loading lib.d.ts and @types packages, which this scanner never needs: the program only
// finds the files that the others import.
const COMPILER_OPTIONS: ts.CompilerOptions = {
	jsx: JsxEmit.ReactJSX,
	allowJs: true,
	noLib: true,
	types: [],
};

// The names that `@markuplint/jsx-parser` takes for a fragment
const REACT_FRAGMENT = /^(?:React\.)?Fragment$/;

/** The files of TypeScript in which `<T>a` is a type assertion, and nothing is JSX. */
const NO_JSX = /\.[cm]?ts$/i;

// `sources`, `dependencies` and `entry` have no meaningful default (they are per-call
// inputs / sinks), so they're excluded from the Required<> defaults and read
// straight off `options`.
const defaultOptions: Required<Omit<PretenderScanJSXOptions, 'sources' | 'dependencies' | 'entry'>> = {
	cwd: process.cwd(),
	asFragment: [/(?:^|\.)provider$/i],
	ignoreComponentNames: [],
	taggedStylingComponent: [
		// PropertyAccessExpression: styled.button`css-prop: value;`
		/^styled\.(?<tagName>[a-z][\da-z]*)$/i,
		// CallExpression: styled(Button)`css-prop: value;`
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
 * (`componentNameOfFile`), unless the file name makes no component name. Its local
 * name is `default` (`Pretender.localName`), which no local binding can be named, so a
 * declaration in the same file whose name is the same as the file stays a component of its own.
 *
 * @param files - Absolute file paths to scan (relative paths cause a `ReferenceError`)
 * @param options - JSX scanner configuration (fragment patterns, styled-components, wrappers, etc.)
 * @returns Discovered pretender mappings for all components found in the given files and,
 *          unless `followImports` is `false`, in the files they import
 */
export const jsxScanner = createScanner<PretenderScanJSXOptions>(
	(files, options = defaultOptions): Promise<Pretender[]> => {
		const {
			cwd = defaultOptions.cwd,
			ignoreComponentNames = defaultOptions.ignoreComponentNames,
			asFragment = defaultOptions.asFragment,
			taggedStylingComponent = defaultOptions.taggedStylingComponent,
			extendingWrapper = defaultOptions.extendingWrapper,
			followImports = defaultOptions.followImports,
			sources,
			dependencies,
			entry,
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

		const compilerOptions = followImports ? COMPILER_OPTIONS : { ...COMPILER_OPTIONS, noResolve: true };
		const host = createCachingCompilerHost(compilerOptions, sources);
		const program = createProgram(files, compilerOptions, host);

		for (const sourceFile of program.getSourceFiles()) {
			if (!sourceFile.isDeclarationFile) {
				// The program reaches files beyond `files` through the imports that TypeScript
				// resolves without a `tsconfig.json`; a change to any of them can change what is
				// scanned.
				recordDependency(dependencies, sourceFile.fileName);
				const relFilePath = normalizePath(path.relative(cwd, sourceFile.fileName));
				director.addImports(relFilePath, collectImportBindings(sourceFile));
				addComponents(sourceFile, relFilePath);
			}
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

		function addComponents({ fileName, text }: Pick<SourceFile, 'fileName' | 'text'>, filePath: string) {
			const scanned = scanComponents(text, !NO_JSX.test(fileName), wrapperPatterns.length > 0);
			const { components, nodes } = readScan(scanned);
			const locate = (offset: number) => {
				const { line, column } = getPosition(text, offset);
				return `${filePath}:${line}:${column}`;
			};
			const describe = createDescriber(text, nodes, isFragmentTag, component =>
				locate(components[component]?.offset ?? 0),
			);

			for (const { name: declaredName, offset, rendered, templateTags, calls } of components) {
				const name = declaredName ?? componentNameOfFile(fileName);
				if (name == null || ignoreComponentNames.includes(name)) {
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
	},
);

/**
 * A string in the form of a regular expression literal is that regular expression
 * (`regexParser` of `@markuplint/shared`); any other string is the pattern as it is.
 */
function toRegexp(pattern: string) {
	return regexParser(pattern) ?? new RegExp(pattern);
}
