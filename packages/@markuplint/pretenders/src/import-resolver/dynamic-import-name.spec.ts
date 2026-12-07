import { describe, test, expect } from 'vitest';

import ts from 'typescript';

import { collectImportBindings } from './analyze-jsx-imports.js';
import { dynamicImportNames, forEachDynamicImportCall, loadedExport } from './dynamic-import-name.js';
import { parseImports } from './parse-imports.js';

function sourceFile(code: string) {
	return ts.createSourceFile('test.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

/** The specifier of every dynamic import `forEachDynamicImportCall` visits, in the order it visits them. */
function visitedSpecifiers(node: ts.Node) {
	const specifiers: string[] = [];
	forEachDynamicImportCall(node, call => {
		const [specifier] = call.arguments;
		specifiers.push(specifier && ts.isStringLiteral(specifier) ? specifier.text : '<not a string literal>');
		return;
	});
	return specifiers;
}

/** The first dynamic import call of the source. */
function firstCall(code: string) {
	const call = forEachDynamicImportCall(sourceFile(code), found => found);
	if (!call) {
		throw new Error(`no dynamic import in: ${code}`);
	}
	return call;
}

/** The initializer of the first `const` of the source. */
function initializerOf(code: string) {
	const [statement] = sourceFile(code).statements;
	if (!statement || !ts.isVariableStatement(statement)) {
		throw new Error(`not a variable statement: ${code}`);
	}
	const initializer = statement.declarationList.declarations[0]?.initializer;
	if (!initializer) {
		throw new Error(`no initializer in: ${code}`);
	}
	return initializer;
}

describe('forEachDynamicImportCall', () => {
	test('visits the dynamic imports of a function body, an arrow function and the top level', () => {
		const code = [
			"const a = () => import('./a');",
			"function f() { return import('./b'); }",
			"import('./c');",
		].join('\n');
		expect(visitedSpecifiers(sourceFile(code))).toStrictEqual(['./a', './b', './c']);
	});

	test('visits them in source order, an import in a callback after the one it follows', () => {
		const code = "foo(import('./a').then(() => import('./b')), import('./c'));";
		expect(visitedSpecifiers(sourceFile(code))).toStrictEqual(['./a', './b', './c']);
	});

	test('visits an import whose specifier is not a string literal', () => {
		expect(visitedSpecifiers(sourceFile('import(path);'))).toStrictEqual(['<not a string literal>']);
	});

	test('visits the node itself when it is a dynamic import', () => {
		const call = firstCall("import('./a');");
		expect(visitedSpecifiers(call)).toStrictEqual(['./a']);
	});

	test('stops at the first result that is not undefined, and returns it', () => {
		const seen: string[] = [];
		const found = forEachDynamicImportCall(sourceFile("import('./a'); import('./b'); import('./c');"), call => {
			const [specifier] = call.arguments;
			const text = specifier && ts.isStringLiteral(specifier) ? specifier.text : '';
			seen.push(text);
			return text === './b' ? text : undefined;
		});
		expect(found).toBe('./b');
		expect(seen).toStrictEqual(['./a', './b']);
	});

	test('returns undefined when no callback result is given', () => {
		expect(forEachDynamicImportCall(sourceFile("import('./a');"), () => {})).toBeUndefined();
	});

	test.each([
		['`import.meta`', 'const u = import.meta.url;'],
		['a type-position `typeof import()`', "let t: typeof import('./a');"],
		['a static import', "import a from './a';"],
		['a re-export', "export * from './a';"],
		['a `require` call', "const a = require('./a');"],
	])('does not visit %s', (_, code) => {
		expect(visitedSpecifiers(sourceFile(code))).toStrictEqual([]);
	});
});

describe('dynamicImportNames', () => {
	const names = (code: string) => dynamicImportNames(firstCall(code));

	test.each([
		['`satisfies` on the import', "const A = lazy(() => import('./a') satisfies Promise<never>);"],
		['a type assertion on the import', "const A = lazy(() => import('./a') as Promise<never>);"],
		['an options object with a `loader`', "const A = defineAsyncComponent({ loader: () => import('./a') });"],
		['a wrapper inside another call', "const A = memo(lazy(() => import('./a')));"],
	])('is the variable the loader is assigned to, for %s', (_, code) => {
		expect(names(code)).toStrictEqual([{ localName: 'A', importedName: 'default' }]);
	});

	test('is the string-literal key of a `components` option', () => {
		expect(
			names("export default { components: { 'Item': defineAsyncComponent(() => import('./a')) } };"),
		).toStrictEqual([{ localName: 'Item', importedName: 'default' }]);
	});

	test('is the export that the `.then` of a `loader` option reads', () => {
		expect(names("const A = defineAsyncComponent({ loader: () => import('./a').then(m => m.B) });")).toStrictEqual([
			{ localName: 'A', importedName: 'B' },
		]);
	});

	test('is each variable a loader call that takes a loader function held by a name is assigned to', () => {
		const code = ["const load = () => import('./a');", 'const A = lazy(load);', 'const B = lazy(load);'].join('\n');
		expect(names(code)).toStrictEqual([
			{ localName: 'A', importedName: 'default' },
			{ localName: 'B', importedName: 'default' },
		]);
	});

	test('is the variable an awaited import is read into, as the export it takes', () => {
		expect(names("const { B: X } = await import('./a');")).toStrictEqual([{ localName: 'X', importedName: 'B' }]);
	});

	test('is the whole module for a variable that holds the awaited import', () => {
		expect(names("const UI = await import('./a');")).toStrictEqual([
			{ localName: 'UI', importedName: '*', type: 'namespace' },
		]);
	});

	test.each([
		['a call that is not a loader', "const A = useMemo(() => import('./a'), []);"],
		['a bare import', "import('./a');"],
		['an `export default`', "export default lazy(() => import('./a'));"],
		['a `.then` that reads two things', "const A = lazy(() => import('./a').then(m => ({ default: m.B, o: 1 })));"],
	])('is none for %s', (_, code) => {
		expect(names(code)).toStrictEqual([]);
	});
});

describe('loadedExport', () => {
	const loaded = (code: string) => loadedExport(initializerOf(code));

	test.each([
		['a loader call', "const L = lazy(() => import('./b/Item'));", 'default'],
		['a member loader call', "const L = React.lazy(() => import('./b/Item'));", 'default'],
		['a loader call that another call holds', "const L = memo(lazy(() => import('./b/Item')));", 'default'],
		[
			'a loader call that a curried call holds',
			"const L = connect(map)(lazy(() => import('./b/Item')));",
			'default',
		],
		['a `.then` that reads one export', "const L = lazy(() => import('./b/Item').then(m => m.X));", 'X'],
		[
			'an options object with a `loader`',
			"const L = defineAsyncComponent({ loader: () => import('./b/Item') });",
			'default',
		],
		[
			'a `satisfies` on the import',
			"const L = lazy(() => import('./b/Item') satisfies Promise<never>);",
			'default',
		],
	])('is the module and the export of %s', (_, code, importedName) => {
		expect(loaded(code)).toStrictEqual({ source: './b/Item', importedName });
	});

	test.each([
		['an import whose specifier is not a string literal', 'const L = lazy(() => import(path));'],
		['a call that is not a loader', "const L = foo(() => import('./b/Item'));"],
		[
			'a loader that does more than return the import',
			"const L = lazy(() => { init(); return import('./b/Item'); });",
		],
		['an expression that is not a call', 'const L = Item;'],
	])('is null for %s', (_, code) => {
		expect(loaded(code)).toBeNull();
	});
});

describe('the dynamic imports that the two readers of a script bind', () => {
	// `collectImportBindings` reads the syntax tree; `parseImports` reads the positions that
	// es-module-lexer reports and names them with the syntax tree. They decide separately which calls
	// are dynamic imports, so the bindings they give a source must agree.
	test.each([
		['a loader assigned to a variable', "const A = lazy(() => import('./a'));"],
		['an export read by `.then`', "const A = lazy(() => import('./a').then(m => m.B));"],
		['an awaited import destructured', "const { B } = await import('./b');"],
		['an awaited import held whole', "const UI = await import('./ui');"],
		['a bare import', "import('./c');"],
		['an import in a function body', "function f() { return import('./d'); }"],
		[
			'a component of a `components` option',
			"export default { components: { Item: defineAsyncComponent(() => import('./i')) } };",
		],
		['an import whose specifier is not a string literal', 'const A = lazy(() => import(path));'],
		['an `import.meta` read', 'const u = import.meta.url;'],
		['two imports', "const A = lazy(() => import('./a'));\nconst B = lazy(() => import('./b'));"],
	])('agree for %s', async (_, code) => {
		expect(await parseImports(code)).toStrictEqual(collectImportBindings(sourceFile(code)));
	});
});
