/**
 * @module @markuplint/pretenders/jsx
 *
 * JSX/TSX scanner for discovering pretender mappings. Analyzes component source
 * files using the TypeScript compiler API to determine which native HTML elements
 * each component renders, including support for styled-components, HOC wrappers,
 * and fragment providers.
 */

import type { Root } from './collect-roots.js';
import type { Draft } from './create-identify.js';
import type { PropResolver, PropsBindings } from './resolve-prop.js';
import type { PretenderScanJSXOptions } from './types.js';
import type { Pretender } from '@markuplint/ml-config';
import type {
	ClassDeclaration,
	ExportAssignment,
	FunctionDeclaration,
	JSDoc,
	Node,
	SourceFile,
	VariableDeclaration,
} from 'typescript/ast';
import type { RawCompilerOptions } from 'typescript/proto';

import path from 'node:path';

import { getPosition } from '@markuplint/parser-utils/location';
import { regexParser } from '@markuplint/shared';
import * as ts from 'typescript/ast';
import { JsxEmit } from 'typescript/sync';

import { forEachChild } from '../ts-ast.js';

import { createScanner } from '../create-scanner.js';
import { DEFAULT_LOCAL_NAME, wrappedIdentifier } from '../export-table.js';
import { collectImportBindings } from '../import-resolver/analyze-jsx-imports.js';
import { normalizePath, recordDependency } from '../import-resolver/resolve-module-file.js';
import { PretenderDirector } from '../pretender-director.js';
import { componentNameOfFile } from '../template/derive-name.js';

import { collectReturnExpressions, findClassRender, findComponentFunction, resolveRoots } from './collect-roots.js';
import { createIdentity, mergeDrafts } from './create-identify.js';
import { finder } from './finder.js';
import { getAttributes, toPretenderAttrs } from './get-attributes.js';
import { getSlotInfo } from './get-contents.js';
import { readScanSourceFiles } from './scan-source-files.js';
import { createPropResolver, findPropsBindings } from './resolve-prop.js';

const {
	isCallExpression,
	isClassDeclaration,
	isExportAssignment,
	isFunctionDeclaration,
	isTaggedTemplateExpression,
	isVariableDeclaration,
} = ts;

// `noLib`/`types: []` skip loading lib.d.ts and @types packages, which this
// scanner never needs (it only walks JSX syntax, never type-checks).
const COMPILER_OPTIONS: RawCompilerOptions = {
	jsx: JsxEmit.ReactJSX,
	allowJs: true,
	noLib: true,
	types: [],
};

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
 * Uses the TypeScript compiler API to parse and traverse the AST, identifying component
 * definitions and the native HTML elements they render.
 *
 * Which element a component is decided by the values its own `return` points can
 * produce. A nested function such as `items.map(i => <li />)` is not one of them, and
 * a result that is not statically known (`return children`) is ignored rather than
 * guessed. Branches rendering different elements produce no pretender, because any
 * single choice would be a false positive for the other branch. Branches rendering the
 * same element keep only what all of them agree on.
 *
 * What surrounds the children is recorded as `slots` (the element that directly wraps
 * `{children}`) and `contents` (the static children of that element), so that the children
 * given at the usage site are evaluated as the component renders them. A component that
 * renders another component is described by the element the latter renders, with its own
 * `slots` / `contents` and attributes composed in (see `composeIdentity`).
 *
 * An attribute whose value is just a prop of the component (`aria-label={label}`,
 * `aria-label={props.label}`) is `{ fromAttr: 'label', omitIfMissing: true }`: the attribute
 * the usage site writes, absent when it does not write it (see `createPropResolver`).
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
 *   the scanner decides by syntax and cannot tell what it is (see `findClassRender`). The props are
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

		for (const sourceFile of readScanSourceFiles(files, compilerOptions, sources)) {
			if (!sourceFile.isDeclarationFile) {
				// The program reaches files beyond `files` through relative imports; a
				// change to any of them can change what is scanned.
				recordDependency(dependencies, sourceFile.fileName);
				const relFilePath = normalizePath(path.relative(cwd, sourceFile.fileName));
				director.addImports(relFilePath, collectImportBindings(sourceFile));
				forEachChild(sourceFile, node => visit(node, sourceFile));
			}
		}

		function isFragmentTag(tag: string) {
			return fragmentPatterns.some(pattern => {
				pattern.lastIndex = 0;
				return pattern.test(tag);
			});
		}

		/**
		 * Describes what a component renders in one branch, or `undefined` when a
		 * pretender cannot express it.
		 */
		function toDraft(
			root: Root,
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			sourceFile: SourceFile,
			resolveProp: PropResolver,
			bindings: PropsBindings,
		): Draft | undefined {
			const info = getSlotInfo(root, sourceFile, isFragmentTag, resolveProp);
			if (!info) {
				return undefined;
			}

			/**
			 * ```
			 * return <><Foo /><Bar /></>
			 * -------^
			 * ```
			 */
			if (root.type === 'fragment') {
				return { element: '#fragment', attrs: [], hasSpread: false, ...info };
			}

			const attrs = getAttributes(root.element, sourceFile, resolveProp);
			const spreads = attrs.filter(attr => attr.nodeType === 'spread');
			const tag = root.element.tagName.getText(sourceFile);
			// The tag that the component takes from a prop (`<Tag>` of `{ as: Tag = 'p' }`) is the element that the
			// usage site writes, and the default when it does not. Without a default the component renders no element
			// then, and stays the name of the tag (a component that is not resolved) until the usage site writes one.
			// A tag that begins with a lower-case letter is an intrinsic element, never a variable (`<label>` is not the `label` prop)
			const tagBinding = /^[a-z]/.test(tag) ? undefined : bindings.tags.get(tag);
			// What a spread passes on is the props but those that the component takes for itself, and that holds
			// for the spread of the rest binding only: any other spread (`{...props}`) passes on all of them.
			const consumedBySpreads = spreads.map(spread => bindings.rest.get(spread.value));
			let omitInheritedAttrs: readonly string[] = [];
			if (consumedBySpreads.every(consumed => consumed !== undefined)) {
				omitInheritedAttrs = consumedBySpreads[0] ?? [];
				for (const consumed of consumedBySpreads) {
					omitInheritedAttrs = omitInheritedAttrs.filter(name => consumed?.includes(name));
				}
			}
			return {
				element: tagBinding?.defaultElement || tag,
				attrs: toPretenderAttrs(attrs),
				hasSpread: spreads.length > 0,
				...(tagBinding ? { elementFromAttr: tagBinding.prop } : {}),
				...(spreads.length > 0 && omitInheritedAttrs.length > 0 ? { omitInheritedAttrs } : {}),
				...info,
			};
		}

		function visit(
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			root: Node,
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			sourceFile: SourceFile,
		) {
			const find = finder(sourceFile);

			/**
			 * ```
			 * const Component = ...
			 * ------^
			 * ```
			 */
			find(root, isVariableDeclaration, define);

			/**
			 * ```
			 * function Component (...) {...}
			 * ---------^
			 * ```
			 */
			find(root, isFunctionDeclaration, define);

			/**
			 * ```
			 * class Component extends React.Component {...}
			 * ------^
			 * ```
			 */
			find(root, isClassDeclaration, define);

			/**
			 * ```
			 * export default () => ...
			 * ^
			 * ```
			 */
			find(root, isExportAssignment, defineDefault);
		}

		function define(
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			dec: VariableDeclaration | FunctionDeclaration | ClassDeclaration,
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			sourceFile: SourceFile,
		) {
			// A class that is no React class component is not read at all, `styled` templates
			// in it included (see `findClassRender`).
			if (isClassDeclaration(dec) && !findClassRender(dec)) {
				return;
			}
			if (!dec.name) {
				/**
				 * ```
				 * export default function () {...}
				 * ^
				 * ```
				 */
				if (isFunctionDeclaration(dec) || isClassDeclaration(dec)) {
					defineDefault(dec, sourceFile);
				}
				return;
			}
			const variableName = dec.name.getText(sourceFile);

			if (ignoreComponentNames.includes(variableName) || optsOut(dec)) {
				return;
			}

			const { line, column } = getPosition(sourceFile.text, dec.name.pos);

			/**
			 * ```
			 * const Component = ...
			 * ------------------^
			 *
			 * function Component (...) {...}
			 * --------------------------^
			 * ```
			 */
			findBody(dec, variableName, sourceFile, line, column);
		}

		function defineDefault(
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			dec: ExportAssignment | FunctionDeclaration | ClassDeclaration,
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			sourceFile: SourceFile,
		) {
			// `export = ...` is not a default export, and `export default Component` or
			// `export default memo(Component)` stands for a declaration that `define` takes
			// (see `wrappedIdentifier`).
			if (isExportAssignment(dec) && (dec.isExportEquals || wrappedIdentifier(dec.expression) != null)) {
				return;
			}

			const name = componentNameOfFile(sourceFile.fileName);
			if (name == null || ignoreComponentNames.includes(name) || optsOut(dec)) {
				return;
			}

			const { line, column } = getPosition(sourceFile.text, dec.getStart(sourceFile));
			findBody(dec, name, sourceFile, line, column, DEFAULT_LOCAL_NAME);
		}

		function findBody(
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			root: Node,
			name: string,
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			sourceFile: SourceFile,
			line: number,
			col: number,
			localName = name,
		) {
			const filePath = normalizePath(path.relative(cwd, sourceFile.fileName));
			// The same key as `dependency-mapper` builds from the export table.
			const key = `${filePath}#${localName}`;
			const find = finder(sourceFile);

			/**
			 * ```
			 * const Component = () => <Foo />
			 * ---------------------------^
			 * ```
			 *
			 * Only the component's own return points decide which element it is, so
			 * a nested function (`items.map(i => <li />)`) is not one of them.
			 */
			const fn = findComponentFunction(
				isVariableDeclaration(root) ? root.initializer : isExportAssignment(root) ? root.expression : root,
			);
			if (fn) {
				const drafts: Draft[] = [];
				let representable = true;
				const resolveProp = createPropResolver(fn);
				const bindings = findPropsBindings(fn);

				for (const expression of collectReturnExpressions(fn)) {
					for (const branch of resolveRoots(expression, sourceFile, isFragmentTag)) {
						const draft = toDraft(branch, sourceFile, resolveProp, bindings);
						if (draft) {
							drafts.push(draft);
						} else {
							representable = false;
						}
					}
				}

				const merged = representable ? mergeDrafts(drafts) : undefined;
				if (merged) {
					director.add(name, createIdentity(merged), filePath, line, col, key, localName);
				}
			}

			find(root, isTaggedTemplateExpression, tagged => {
				const tag = tagged.tag.getText(sourceFile);

				/**
				 * ```
				 * styled.button`
				 * -------^
				 *  margin: ${margin};
				 *  padding: ${padding};
				 * `
				 * ```
				 */
				for (const pattern of taggedStylingPatterns) {
					pattern.lastIndex = 0;
					const tagName = pattern.exec(tag)?.groups?.tagName;
					if (!tagName) {
						continue;
					}
					director.add(
						name,
						{
							element: tagName,
							slots: true,
							inheritAttrs: true,
						},
						filePath,
						line,
						col,
						key,
						localName,
					);
				}
			});

			find(root, isCallExpression, method => {
				const caller = method.expression.getText(sourceFile);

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
				for (const { pattern, numberOfArgument } of wrapperPatterns) {
					pattern.lastIndex = 0;
					if (!pattern.test(caller)) {
						continue;
					}

					const arg = method.arguments[numberOfArgument - 1];
					const tagName = arg?.getText(sourceFile);

					if (!tagName) {
						continue;
					}

					director.add(
						name,
						{
							element: tagName,
							slots: true,
							inheritAttrs: true,
						},
						filePath,
						line,
						col,
						key,
						localName,
					);
				}
			});
		}

		return Promise.resolve(director.getPretenders(cwd, sources, dependencies, entry));
	},
);

/**
 * Whether the JSDoc of the declaration carries `@pretends null`.
 */
function optsOut(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	dec: Node,
) {
	if (!dec.jsDoc) {
		return false;
	}
	const pretendsTag = (dec.jsDoc as JSDoc[])
		.flatMap(doc => doc.tags ?? [])
		.find(doc => doc.tagName.text.toLowerCase() === 'pretends');
	// The comment of a tag is a list of nodes (text and `{@link}`s), not a string. It opts out only when
	// it is exactly one text node, `null`: `@pretends null for now` and `@pretends {@link X}` do not.
	const comment = pretendsTag?.comment ?? [];
	return comment.length === 1 && comment[0]?.kind === ts.SyntaxKind.JSDocText && comment[0].text === 'null';
}

/**
 * A string in the form of a regular expression literal is that regular expression
 * (`regexParser` of `@markuplint/shared`); any other string is the pattern as it is.
 */
function toRegexp(pattern: string) {
	return regexParser(pattern) ?? new RegExp(pattern);
}
