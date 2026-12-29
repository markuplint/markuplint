import { describe, test, expect } from 'vitest';

import { SourceFile } from '../source-file.js';

import { parseImports } from './parse-imports.js';

function bindingsOf(code: string) {
	return new SourceFile('test.tsx', code).module.bindings;
}

/** The specifiers of the dynamic imports, in the order of the bindings. */
function foundSpecifiers(code: string) {
	return bindingsOf(code).map(({ source }) => source);
}

/** The names that the dynamic imports of a module are bound to. */
function namesOf(code: string, module = './a') {
	return bindingsOf(code)
		.filter(({ source, localName }) => source === module && localName !== '*')
		.map(({ localName, importedName, type }) => ({
			localName,
			importedName,
			...(type === 'namespace' ? { type } : {}),
		}));
}

/** What the export of a `const L` is said to load. */
function loadedExport(code: string) {
	const entry = new SourceFile('test.tsx', `${code}\nexport { L };`).exports.byName.get('L');
	return (entry?.kind === 'local' && entry.wraps) || null;
}

describe('the dynamic imports of a file', () => {
	test('are those of a function body, an arrow function and the top level', () => {
		const code = [
			"const a = () => import('./a');",
			"function f() { return import('./b'); }",
			"import('./c');",
		].join('\n');
		expect(foundSpecifiers(code)).toStrictEqual(['./a', './b', './c']);
	});

	test('are in source order, an import in a callback after the one it follows', () => {
		const code = "foo(import('./a').then(() => import('./b')), import('./c'));";
		expect(foundSpecifiers(code)).toStrictEqual(['./a', './b', './c']);
	});

	test.each([
		['`import.meta`', 'const u = import.meta.url;'],
		['a type-position `typeof import()`', "let t: typeof import('./a');"],
		['a static import', "import a from './a';"],
		['a re-export', "export * from './a';"],
		['a `require` call', "const a = require('./a');"],
		['an import whose specifier is not a string literal', 'import(path);'],
	])('do not have %s', (_, code) => {
		expect(bindingsOf(code).filter(({ type }) => type === 'dynamic')).toStrictEqual([]);
	});
});

describe('the names of a dynamic import', () => {
	test.each([
		['`satisfies` on the import', "const A = lazy(() => import('./a') satisfies Promise<never>);"],
		['a type assertion on the import', "const A = lazy(() => import('./a') as Promise<never>);"],
		['an options object with a `loader`', "const A = defineAsyncComponent({ loader: () => import('./a') });"],
		['a wrapper inside another call', "const A = memo(lazy(() => import('./a')));"],
	])('is the variable the loader is assigned to, for %s', (_, code) => {
		expect(namesOf(code)).toStrictEqual([{ localName: 'A', importedName: 'default' }]);
	});

	test('is the string-literal key of a `components` option', () => {
		expect(
			namesOf("export default { components: { 'Item': defineAsyncComponent(() => import('./a')) } };"),
		).toStrictEqual([{ localName: 'Item', importedName: 'default' }]);
	});

	test('is the export that the `.then` of a `loader` option reads', () => {
		expect(
			namesOf("const A = defineAsyncComponent({ loader: () => import('./a').then(m => m.B) });"),
		).toStrictEqual([{ localName: 'A', importedName: 'B' }]);
	});

	test('is each variable a loader call that takes a loader function held by a name is assigned to', () => {
		const code = ["const load = () => import('./a');", 'const A = lazy(load);', 'const B = lazy(load);'].join('\n');
		expect(namesOf(code)).toStrictEqual([
			{ localName: 'A', importedName: 'default' },
			{ localName: 'B', importedName: 'default' },
		]);
	});

	test('is the variable an awaited import is read into, as the export it takes', () => {
		expect(namesOf("const { B: X } = await import('./a');")).toStrictEqual([{ localName: 'X', importedName: 'B' }]);
	});

	test('is the whole module for a variable that holds the awaited import', () => {
		expect(namesOf("const UI = await import('./a');")).toStrictEqual([
			{ localName: 'UI', importedName: '*', type: 'namespace' },
		]);
	});

	test.each([
		['a call that is not a loader', "const A = useMemo(() => import('./a'), []);"],
		['a bare import', "import('./a');"],
		['an `export default`', "export default lazy(() => import('./a'));"],
		['a `.then` that reads two things', "const A = lazy(() => import('./a').then(m => ({ default: m.B, o: 1 })));"],
	])('is none for %s', (_, code) => {
		expect(namesOf(code)).toStrictEqual([]);
	});
});

describe('the export that a loader call loads', () => {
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
		expect(loadedExport(code)).toStrictEqual({
			kind: 're-export',
			source: './b/Item',
			importedName,
			viaImport: true,
		});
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
		expect(loadedExport(code)).toBeNull();
	});
});

describe('the dynamic imports that the two readers of a script bind', () => {
	// `parseImports` reads a script block, and the other a file; a block without a syntax error is read as a file is.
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
		['a type-position `typeof import()`', "let t: typeof import('./a');"],
		['a call next to a type-position import', "const A = lazy(() => import('./a'));\nlet t: typeof import('./b');"],
		['two imports', "const A = lazy(() => import('./a'));\nconst B = lazy(() => import('./b'));"],
		['a variable that a `.then` callback assigns', "let Item;\nimport('./a').then(m => { Item = m.default });"],
		['a `.then` with a second argument', "let Item;\nimport('./a').then(m => { Item = m.default }, onError);"],
		['a type import without `typeof`', "let t: import('./a').Foo;"],
		['an indexed type import', "let t: typeof import('./a')['default'];"],
		['a type import in a generic constraint', "function f<T extends typeof import('./a')>() {}"],
		['an import and a type import of one module', "const p = import('./a') as Promise<typeof import('./a')>;"],
		['an `import(` in a comment', "// import('./a')\nconst A = 1;"],
		['an `import(` in a template literal', "const s = `import('./a')`;"],
	])('agree for %s', (_, code) => {
		expect(parseImports(code)).toStrictEqual(bindingsOf(code));
	});

	test('agree for a block with a syntax error', () => {
		const code = "let t: typeof import('./a');\nconst B = lazy(() => import('./b'));\nconst = ;";
		expect(parseImports(code)).toMatchObject([{ localName: 'B', source: './b', type: 'dynamic' }]);
		expect(bindingsOf(code)).toStrictEqual(parseImports(code));
	});
});

describe('a variable that a `.then` callback assigns the module to', () => {
	const item = (importedName = 'default') => [{ localName: 'Item', importedName }];
	const assign = (declaration: string, callback = 'm => { Item = m.default }') =>
		`${declaration}\nimport('./a').then(${callback});`;

	test.each([
		['`let` without an initializer', assign('let Item;')],
		['`var` without an initializer', assign('var Item;')],
		['a type annotation', assign('let Item: Component | undefined;')],
		['`null` as the initializer', assign('let Item = null;')],
		['`undefined` as the initializer', assign('let Item = undefined;')],
		['`$state()` as the initializer', assign('let Item = $state();')],
		['`$state(null)` as the initializer', assign('let Item = $state(null);')],
		['`$state(undefined)` with a type argument', assign('let Item = $state<Component | undefined>(undefined);')],
		['`$state.raw(null)` as the initializer', assign('let Item = $state.raw(null);')],
		['a function expression as the callback', assign('let Item;', 'function (m) { Item = m.default; }')],
		['an expression body that assigns', assign('let Item;', 'm => (Item = m.default)')],
		['a callback in a function', "let Item;\nfunction load() { import('./a').then(m => { Item = m.default }); }"],
		['a read into a variable', assign('let Item;\nconst x = Item;')],
		['a read in an object literal', assign('let Item;\nconst o = { Item };')],
		['a read in an array literal', assign('let Item;\nuse([Item]);')],
		['a read in the source of a `for…of`', assign('let Item;\nfor (const a of [Item]) {}')],
		['a read in a condition', assign('let Item;\nif (Item) {}')],
		['a `for…of` variable of the same name in its own scope', assign('let Item;\nfor (const Item of list) {}')],
	])('is that variable as the default export, for %s', (_, code) => {
		expect(namesOf(code)).toStrictEqual(item());
	});

	test('is the export that the callback reads', () => {
		expect(namesOf(assign('let Item;', 'm => { Item = m.Y }'))).toStrictEqual(item('Y'));
	});

	test('is the export that a destructured parameter takes', () => {
		expect(namesOf(assign('let Item;', '({ Y }) => { Item = Y }'))).toStrictEqual(item('Y'));
		expect(namesOf(assign('let Item;', '({ default: C }) => { Item = C }'))).toStrictEqual(item());
	});

	test('is the whole module when the callback assigns the module itself', () => {
		expect(namesOf(assign('let Item;', 'm => { Item = m }'))).toStrictEqual([
			{ localName: 'Item', importedName: '*', type: 'namespace' },
		]);
	});

	test.each([
		['a second assignment', assign('let Item;\nItem = Other;')],
		['a compound assignment', assign('let Item;\nItem ||= Other;')],
		['an array destructuring assignment', assign('let Item;\n[Item] = list;')],
		['an object destructuring assignment', assign('let Item;\n({ Item } = obj);')],
		['an increment', assign('let Item;\nItem++;')],
		['a `for…of` head', assign('let Item;\nfor (Item of list) {}')],
		['another statement in the callback', assign('let Item;', 'm => { init(); Item = m.default }')],
		['an exported `let`, which a parent passes', assign('export let Item;')],
		['an exported `var`', assign('export var Item = null;')],
		['an export statement before the callback', assign('let Item;\nexport { Item };')],
		[
			'an export statement after the callback',
			"let Item;\nimport('./a').then(m => { Item = m.default });\nexport { Item };",
		],
		['an export under another name', assign('let Item;\nexport { Item as Other };')],
		['an export as the default', assign('let Item;\nexport default Item;')],
		['a `for…in` head', assign('let Item;\nfor (Item in o) {}')],
		['a rest element of a destructuring assignment', assign('let Item;\n[...Item] = o;')],
		['a nested array destructuring assignment', assign('let Item;\n[[Item]] = o;')],
		['a nested object destructuring assignment', assign('let Item;\n({ a: [Item] } = o);')],
		['a default value in an array destructuring assignment', assign('let Item;\n[Item = 1] = l;')],
		['a default value in an object destructuring assignment', assign('let Item;\n({ a: Item = 1 } = o);')],
		['a destructuring assignment in a `for…of` head', assign('let Item;\nfor ([Item] of l) {}')],
		['a logical assignment', assign('let Item;\nItem &&= Other;')],
		['an assignment to a parenthesized target', assign('let Item;\n(Item as any) = Other;')],
		['an assignment to a non-null target', assign('let Item;\nItem! = Other;')],
		['a prefix decrement', assign('let Item;\n--Item;')],
		['a postfix decrement', assign('let Item;\nItem--;')],
		['an error callback as a second argument', assign('let Item;', 'm => { Item = m.default }, onError')],
		['an initializer that is a component', assign('let Item = Fallback;')],
		['a `$state` that holds a component', assign('let Item = $state(Fallback);')],
		['a value that is one of two', assign('let Item;', 'm => { Item = cond ? m.default : Other }')],
		['a computed member', assign('let Item;', "m => { Item = m['default'] }")],
		['a member of an object', assign('const o = {};', 'm => { o.Item = m.default }')],
		['a parameter of that name', "function f(Item) { import('./a').then(m => { Item = m.default }); }"],
		['a name that no scope declares', "import('./a').then(m => { Item = m.default });"],
	])('is none for %s', (_, code) => {
		expect(namesOf(code)).toStrictEqual([]);
	});

	test('is none for two callbacks that assign the same variable', () => {
		const code = [
			'let Item;',
			"import('./a').then(m => { Item = m.default });",
			"import('./b').then(m => { Item = m.default });",
		].join('\n');
		expect(namesOf(code)).toStrictEqual([]);
		expect(namesOf(code, './b')).toStrictEqual([]);
	});

	test('is the export that a `.then` callback returns, for the variable the loader is assigned to', () => {
		expect(namesOf("const A = lazy(() => import('./a').then(m => { return m.B; }));")).toStrictEqual([
			{ localName: 'A', importedName: 'B' },
		]);
	});
});

describe('a loader function held in a variable that is written after its declaration', () => {
	const declare = (write: string) => `let load = () => import('./a');\n${write}\nconst A = lazy(load);`;

	test('is followed while nothing writes the variable', () => {
		expect(namesOf(declare(''))).toStrictEqual([{ localName: 'A', importedName: 'default' }]);
	});

	test.each([
		['an assignment', 'load = other;'],
		['an array destructuring assignment', '[load] = x;'],
		['an object destructuring assignment', '({ load } = x);'],
		['an increment', 'load++;'],
		['a `for…of` head', 'for (load of list) {}'],
		['a compound assignment', 'load ||= other;'],
	])('is not followed after %s', (_, write) => {
		expect(namesOf(declare(write))).toStrictEqual([]);
	});
});
