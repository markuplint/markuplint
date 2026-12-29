use crate::{Case, check_bindings};
use markuplint_module_index::Language;

#[test]
fn collect_import_bindings() {
    check_bindings(Language::Tsx, COLLECT_IMPORT_BINDINGS);
}

const COLLECT_IMPORT_BINDINGS: &[Case<'_>] = &[
    (
        "default import",
        "import Item from './a';",
        &["Item = default of ./a (default)"],
    ),
    (
        "named import",
        "import { Item } from './a';",
        &["Item = Item of ./a (named)"],
    ),
    (
        "named import with alias",
        "import { Item as ListItem } from './a';",
        &["ListItem = Item of ./a (named)"],
    ),
    (
        "namespace import",
        "import * as NS from './a';",
        &["NS = * of ./a (namespace)"],
    ),
    (
        "default + named import",
        "import Item, { Other } from './a';",
        &["Item = default of ./a (default)", "Other = Other of ./a (named)"],
    ),
    (
        "type-only import declaration is skipped entirely",
        "import type { Item } from './a';",
        &[],
    ),
    (
        "inline type-only named specifier is skipped, siblings are kept",
        "import { type Item, Other } from './a';",
        &["Other = Other of ./a (named)"],
    ),
    ("side-effect import contributes no bindings", "import './a';", &[]),
    (
        "extracts imports correctly even when the file also contains JSX syntax",
        "import { Item } from './a';
export const A = () => <Item>x</Item>;",
        &["Item = Item of ./a (named)"],
    ),
    (
        "multiple import declarations are all collected",
        "import A from './a';
import { B } from './b';",
        &["A = default of ./a (default)", "B = B of ./b (named)"],
    ),
];

#[test]
fn dynamic_imports() {
    check_bindings(Language::Tsx, DYNAMIC_IMPORTS);
}

const DYNAMIC_IMPORTS: &[Case<'_>] = &[
    (
        "a string literal specifier inside `lazy(() => import(...))` is a dynamic binding",
        "const Item = lazy(() => import('./Item'));
export const W = () => <Item />;",
        &["Item = default of ./Item (dynamic)"],
    ),
    (
        "a dynamic import nested in a function body is collected",
        r#"export async function load() {
	const m = await import("./Item");
	return m;
}"#,
        &["m = * of ./Item (namespace)"],
    ),
    (
        "a template literal specifier is excluded",
        "const A = lazy(() => import(`./${name}`));",
        &[],
    ),
    (
        "a template literal specifier without substitutions is a string",
        "const A = lazy(() => import(`./Item`));",
        &["A = default of ./Item (dynamic)"],
    ),
    (
        "an `import(...).then(...)` chain is collected through the inner call",
        "const A = lazy(() => import('./a').then(m => ({ default: m.A })));",
        &["A = A of ./a (dynamic)"],
    ),
    (
        "a dynamic import inside a class method is collected",
        "class Loader {
	load() {
		return import('./a');
	}
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "a dynamic import with an import attributes argument is collected",
        "const A = import('./a.json', { with: { type: 'json' } });",
        &["* = * of ./a.json (dynamic)"],
    ),
    (
        "the same specifier imported twice yields one binding per call",
        "const A = import('./a');
const B = import('./a');",
        &["* = * of ./a (dynamic)", "* = * of ./a (dynamic)"],
    ),
    (
        "a static binding of the same name is kept next to the dynamic one",
        "import { Item } from './x';
const L = lazy(() => import('./Item'));",
        &["Item = Item of ./x (named)", "L = default of ./Item (dynamic)"],
    ),
    (
        "a dynamic import in a JSX attribute expression is collected",
        "export const A = () => <Suspense fallback={import('./Spinner')}>x</Suspense>;",
        &["* = * of ./Spinner (dynamic)"],
    ),
    (
        "a dynamic import in an `export default` expression is collected",
        "export default lazy(() => import('./Item'));",
        &["* = * of ./Item (dynamic)"],
    ),
    (
        "an `import()` without a string literal argument is excluded",
        "const A = import();",
        &[],
    ),
    (
        "an `import()` without a string literal argument is excluded (2)",
        "const A = import(1);",
        &[],
    ),
    (
        "a variable specifier is excluded",
        "const A = lazy(() => import(path));",
        &[],
    ),
    (
        "a concatenated specifier is excluded",
        "const A = lazy(() => import('./' + name));",
        &[],
    ),
    (
        "a type-position `typeof import()` is excluded",
        "type T = typeof import('./a');",
        &[],
    ),
    ("`import.meta` is excluded", r#"const url = "";"#, &[]),
    (
        "static and dynamic imports are collected in source order",
        "import A from './a';
const B = lazy(() => import('./b'));
import { C } from './c';",
        &[
            "A = default of ./a (default)",
            "B = default of ./b (dynamic)",
            "C = C of ./c (named)",
        ],
    ),
];

#[test]
fn the_name_of_a_dynamic_import() {
    check_bindings(Language::Tsx, THE_NAME_OF_A_DYNAMIC_IMPORT);
}

const THE_NAME_OF_A_DYNAMIC_IMPORT: &[Case<'_>] = &[
    (
        "is the variable assigned to, for `React.lazy`",
        "const A = React.lazy(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a known loader, `dynamic`",
        "const A = dynamic(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for an `async` arrow",
        "const A = lazy(async () => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a parenthesized import",
        "const A = lazy(() => (import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a function expression",
        "const A = lazy(function () { return import('./a'); });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for an arrow with a block body",
        "const A = lazy(() => { return import('./a'); });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader of an options object",
        "const A = defineAsyncComponent({ loader: () => import('./a') });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for an argument after the loader",
        "const A = lazy(() => import('./a'), []);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for an awaited import",
        "const A = lazy(async () => await import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a type assertion on the import",
        "const A = lazy(() => import('./a') as Promise<never>);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a non-null assertion on the import",
        "const A = lazy(() => import('./a')!);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a type assertion on the wrapper call",
        "const A = lazy(() => import('./a')) as Component;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for `satisfies` on the import",
        "const A = lazy(() => import('./a') satisfies Promise<never>);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader option next to others",
        "const A = defineAsyncComponent({ delay: 200, loader: () => import('./a') });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a wrapper inside another call",
        "const A = memo(lazy(() => import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a `.then` that returns the module as it is",
        "const A = lazy(() => import('./a').then(m => m));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader that reads the module in a statement",
        "const A = lazy(async () => { const m = await import('./a'); return m.default; });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, in a function body too",
        "function f() {
	const A = lazy(() => import('./a'));
}",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, for `.then(m => ({ default: m.B }))`",
        "const A = lazy(() => import('./a').then(m => ({ default: m.B })));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, for `.then(m => m.B)`",
        "const A = lazy(() => import('./a').then(m => m.B));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, for `.then` with a block body",
        "const A = lazy(() => import('./a').then(m => { return { default: m.B }; }));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, for `.then` with a function expression",
        "const A = lazy(() => import('./a').then(function (m) { return m.B; }));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, for a destructured parameter",
        "const A = lazy(() => import('./a').then(({ B }) => ({ default: B })));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads, with a loader option",
        "const A = defineAsyncComponent({ loader: () => import('./a').then(m => m.B) });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the string-literal key of a component registered in a `components` option",
        "export default { components: { 'Item': defineAsyncComponent(() => import('./a')) } };",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is the key of a component registered in a `components` option",
        "export default { components: { Item: defineAsyncComponent(() => import('./a')) } };",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is none for an `export default`",
        "export default lazy(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a bare import",
        "const A = import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a destructuring declaration",
        "const { A } = lazy(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an object property that is not `components`",
        "const o = { A: lazy(() => import('./a')) };",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a loader that does more than return the import",
        "const A = lazy(() => { init(); return import('./a'); });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a loader that is not the first argument",
        "const A = lazy(false, () => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` that reads a computed member",
        "const A = lazy(() => import('./a').then(m => m['B']));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` with a default that is not a member",
        "const A = lazy(() => import('./a').then(m => ({ default: B })));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a call whose result is used, not returned",
        "const A = lazy(() => (use(import('./a')), null));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a loader that is a shorthand method",
        "const A = defineAsyncComponent({ loader() { return import('./a'); } });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` that reads two things",
        "const A = lazy(() => import('./a').then(m => ({ default: m.B, other: 1 })));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` callback with two parameters",
        "const A = lazy(() => import('./a').then((m, n) => m.B));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` without a callback",
        "const A = lazy(() => import('./a').then());",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` followed by a `.catch`",
        "const A = lazy(() => import('./a').then(m => m.B).catch(fallback));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a call that is not a loader",
        "const A = useMemo(() => import('./a'), []);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is the default export, for `lazy` imported under another name",
        "import { lazy as l } from 'react';
const A = l(() => import('./a'));",
        &["l = lazy of react (named)", "A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for `dynamic` of Next.js under any name",
        "import load from 'next/dynamic';
const A = load(() => import('./a'));",
        &[
            "load = default of next/dynamic (default)",
            "A = default of ./a (dynamic)",
        ],
    ),
    (
        "is the default export, for `loadable` under any name",
        "import l from '@loadable/component';
const A = l(() => import('./a'));",
        &[
            "l = default of @loadable/component (default)",
            "A = default of ./a (dynamic)",
        ],
    ),
    (
        "is the default export, for a loader the file declares a variable of the same name for",
        "const lazy = React.lazy;
const A = lazy(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is none for a default import of another module under any name",
        "import load from './load';
const A = load(() => import('./a'));",
        &["load = default of ./load (default)", "* = * of ./a (dynamic)"],
    ),
    (
        "is the default export, for `loadable`",
        "const A = loadable(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a wrapper inside two calls",
        "const A = memo(memo(lazy(() => import('./a'))));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a wrapper inside a call with more arguments",
        "const A = memo(lazy(() => import('./a')), areEqual);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a wrapper inside a call and a type assertion",
        "const A = memo(lazy(() => import('./a'))) as Component;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for an import passed through a call",
        "const A = lazy(() => delayForDemo(import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for an import passed through a call, in a block body",
        "const A = lazy(() => { return delayForDemo(import('./a')); });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for an import passed through two calls",
        "const A = lazy(() => wait(delayForDemo(import('./a'))));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for an import passed through a call with more arguments",
        "const A = lazy(() => delay(import('./a'), 300));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a loader that returns the module it awaited",
        "const A = lazy(async () => { const m = await import('./a'); return m; });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a loader that returns the module it awaited with a type assertion",
        "const A = lazy(async () => { const m = (await import('./a')) as Mod; return m; });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a `.then` that returns the destructured default",
        "const A = lazy(() => import('./a').then(({ default: C }) => C));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for `Loadable` of react-loadable",
        "const A = Loadable({ loader: () => import('./a'), loading: Spinner });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a call that holds the wrapper, not `memo`",
        "const A = forwardRef(lazy(() => import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a `.then` that reads `default`",
        "const A = lazy(() => import('./a').then(m => m.default));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a loader that returns the awaited module",
        "const A = lazy(async () => { const m = await import('./a'); return await m; });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for an import passed through `Promise.resolve`",
        "const A = lazy(() => Promise.resolve(import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a member call ending in a loader name",
        "const A = router.dynamic(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the default export, for a `.then` that destructures the default",
        "const A = lazy(() => import('./a').then(({ default: C }) => ({ default: C })));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a `.then` that destructures the export",
        "const A = lazy(() => import('./a').then(({ B }) => B));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a `.then` that destructures and renames the export",
        "const A = lazy(() => import('./a').then(({ B: C }) => ({ default: C })));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a loader that returns one export of the module it awaited",
        "const A = lazy(async () => { const m = await import('./a'); return m.B; });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a loader that returns one export as the default",
        "const A = lazy(async () => { const m = await import('./a'); return { default: m.B }; });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a loader that destructures the module it awaited",
        "const A = lazy(async () => { const { B } = await import('./a'); return { default: B }; });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the export the loader reads, for a loader that destructures and renames the export",
        "const A = lazy(async () => { const { B: C } = await import('./a'); return C; });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is none, for `useCallback`",
        "const A = useCallback(() => import('./a'), []);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a function the file declares under a loader name",
        "function dynamic(load) { return load(); }
const A = dynamic(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a function the file declares under a loader name, after its call",
        "const A = lazy(() => import('./a'));
function lazy(load) { return load(); }",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a type-only import of a loader",
        "import type { lazy as l } from 'react';
const A = l(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for an inline type-only import of a loader",
        "import { type lazy as l } from 'react';
const A = l(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a wrapper that is not the first argument of the outer call",
        "const A = foo(0, lazy(() => import('./a')));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader whose statement declares two variables",
        "const A = lazy(async () => { const m = await import('./a'), n = 1; return m; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader whose statement is a `let`",
        "const A = lazy(async () => { let m = await import('./a'); return m; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a project’s own helper",
        "const A = lazyWithRetry(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that comes after the import in a call",
        "const A = lazy(() => delayForDemo(0, import('./a')));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader with a statement before the import",
        "const A = lazy(async () => { init(); const m = await import('./a'); return m; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that uses the module in another statement",
        "const A = lazy(async () => { const m = await import('./a'); log(m); return m; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that returns something else than the module",
        "const A = lazy(async () => { const m = await import('./a'); return other; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that returns nothing",
        "const A = lazy(async () => { const m = await import('./a'); });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that returns the module with another key",
        "const A = lazy(async () => { const m = await import('./a'); return { default: m.B, other: 1 }; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a loader that destructures two exports",
        "const A = lazy(async () => { const { B, C } = await import('./a'); return B; });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a `.then` that destructures two exports",
        "const A = lazy(() => import('./a').then(({ B, C }) => B));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a `.then` that destructures a rest",
        "const A = lazy(() => import('./a').then(({ ...rest }) => rest));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a `.then` that destructures a computed key",
        "const A = lazy(() => import('./a').then(({ [k]: C }) => C));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a `.then` that destructures a nested pattern",
        "const A = lazy(() => import('./a').then(({ B: { C } }) => C));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none, for a `.then` that returns another name than the destructured one",
        "const A = lazy(() => import('./a').then(({ B }) => other));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for the default export read by a property",
        "const A = (await import('./a')).default;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for one export read by a property",
        "const A = (await import('./a')).B;",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for the default export destructured",
        "const { default: A } = await import('./a');",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for one export destructured and renamed",
        "const { B: A } = await import('./a');",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for one export destructured",
        "const { B } = await import('./a');",
        &["B = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for one export read by `.then`",
        "const A = await import('./a').then(m => m.B);",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for a destructuring in a function body",
        "async function f() {
	const { B: A } = await import('./a');
}",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for a type assertion on the module",
        "const { B: A } = (await import('./a')) as Mod;",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for `.then` that returns `default`",
        "const A = await import('./a').then(m => m.default);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for an optional chain on the module",
        "const A = (await import('./a'))?.default;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for a non-null assertion on the export",
        "const A = (await import('./a')).default!;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the awaited import is read into, for a default value in the pattern",
        "const { B: A = X } = await import('./a');",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into two exports destructured",
        "const { B, C } = await import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a rest destructured",
        "const { ...rest } = await import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a nested pattern",
        "const { B: { C } } = await import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a computed key",
        "const { [k]: A } = await import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into an import that is not awaited",
        "const { B } = import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into an array pattern",
        "const [A] = await import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a computed property read",
        "const A = (await import('./a'))['B'];",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a call on the module",
        "const A = (await import('./a')).B();",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a `.then` that returns an object with a default",
        "const A = await import('./a').then(m => ({ default: m.B }));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a `.then` that destructures into an object with a default",
        "const A = await import('./a').then(({ B }) => ({ default: B }));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a nullish fallback",
        "const A = (await import('./a')).default ?? X;",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into an assignment",
        "let A; A = (await import('./a')).default;",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an awaited import read into a member of the export",
        "const A = (await import('./a')).default.B;",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is the key of a component registered with a loader that reads the module in a statement",
        "export default { components: { A: defineAsyncComponent(async () => { const m = await import('./a'); return m; }) } };",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a member read of a loader",
        "const l = React.lazy;
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a destructured loader",
        "const { lazy: l } = React;
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a destructured loader of `require`",
        "const { lazy: l } = require('react');
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: `require` of `next/dynamic`",
        "const d = require('next/dynamic');
const A = d(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: the `default` of `require` of `next/dynamic`",
        "const d = require('next/dynamic').default;
const A = d(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: the destructured `default` of `require` of `@loadable/component`",
        "const { default: d } = require('@loadable/component');
const A = d(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an `import = require` of `next/dynamic`",
        "import d = require('next/dynamic');
const A = d(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: `Loadable` imported as the default of another module",
        "import Loadable from 'react-loadable';
const A = Loadable({ loader: () => import('./a') });",
        &[
            "Loadable = default of react-loadable (default)",
            "A = default of ./a (dynamic)",
        ],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: `Loadable` that `require` gives",
        "const Loadable = require('react-loadable');
const A = Loadable({ loader: () => import('./a') });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a loader name that is the default import of another module",
        "import lazy from 'other-lib';
const A = lazy(() => import('./a'));",
        &["lazy = default of other-lib (default)", "A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an `import = require` under a loader name",
        "import dynamic = require('./helper');
const A = dynamic(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a `var` of a `namespace` body, which is not the scope of the call",
        "namespace N {
	var lazy = 1;
}
const A = lazy(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an alias of an alias",
        "const l2 = React.lazy;
const l = l2;
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an alias of an imported loader",
        "import { lazy } from 'react';
const l = lazy;
const A = l(() => import('./a'));",
        &["lazy = lazy of react (named)", "A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: a `let` alias",
        "let l = React.lazy;
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an alias with a type assertion",
        "const l = React.lazy as Loader;
const A = l(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an alias declared in the function that calls it",
        "function f() {
	const l = React.lazy;
	const A = l(() => import('./a'));
}",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader aliased by an assignment: an alias of the file read in a function",
        "const l = React.lazy;
function f() {
	const A = l(() => import('./a'));
}",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is none for a variable that is not a loader",
        "const l = helper;
const A = l(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for `require` of another module",
        "const l = require('./load');
const A = l(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a destructured name that is not a loader",
        "const { x: l } = React;
const A = l(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an alias that a parameter shadows",
        "const l = React.lazy;
function f(l) {
	const A = l(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an alias that a variable of the function shadows",
        "const l = React.lazy;
function f() {
	const l = other;
	const A = l(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a loader name that a parameter shadows",
        "function f(lazy) {
	const A = lazy(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a function declared under a loader name in a function",
        "function f() {
	function dynamic(load) { return load(); }
	const A = dynamic(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a function written under a loader name",
        "const lazy = load => load();
const A = lazy(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for aliases that lead to each other",
        "const a = b;
const b = a;
const A = a(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a variable named after a loader that the result of a call initializes",
        "const dynamic = useDynamic();
const A = dynamic(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a class expression named after a loader, in its own body",
        "const K = class lazy {
	m() {
		const A = lazy(() => import('./a'));
	}
};",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `var` that is hoisted out of its block",
        "const l = React.lazy;
function f() {
	if (c) {
		var l = other;
	}
	const A = l(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `catch` variable named after a loader",
        "try {
	init();
} catch (lazy) {
	const A = lazy(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `for…of` variable named after a loader",
        "for (const dynamic of xs) {
	const A = dynamic(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `case` clause that declares the alias again",
        "const l = React.lazy;
switch (x) {
	case 1:
		const l = other;
		const A = l(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `namespace` that declares the alias again with `var`",
        "const l = React.lazy;
namespace N {
	var l = other;
	const A = l(() => import('./a'));
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` that reads an export and has a rejection handler",
        "const A = lazy(() => import('./a').then(m => m.B, () => fallback));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` that returns the module and has a rejection handler",
        "const UI = await import('./a').then(m => m, () => fallback);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is a namespace under the variable the awaited import is read into, for a `.then` that returns the module",
        "const UI = await import('./a').then(m => m);",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is a namespace under the variable the awaited import is read into, for the whole module",
        "const UI = await import('./a');",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is a namespace under the variable the awaited import is read into, for the whole module with a type assertion",
        "const UI = (await import('./a')) as Mod;",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is a namespace under the variable the awaited import is read into, for the whole module in parentheses",
        "const UI = (await import('./a'));",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is a namespace under the variable the awaited import is read into, for the whole module in a function body",
        "async function f() {
	const UI = await import('./a');
}",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is a namespace for an awaited import in the head of a `for` in the loader function",
        "const A = lazy(async () => {
	for (const m = await import('./a'); ; ) {}
});",
        &["m = * of ./a (namespace)"],
    ),
    (
        "names the loader variable A as the export B, not the awaited import B as B",
        "const A = lazy(async () => { const { B } = await import('./a'); return { default: B }; });",
        &["A = B of ./a (dynamic)"],
    ),
];

#[test]
fn the_name_of_a_dynamic_import_in_a_loader_function_that_is_held_by_a_name() {
    check_bindings(
        Language::Tsx,
        THE_NAME_OF_A_DYNAMIC_IMPORT_IN_A_LOADER_FUNCTION_THAT_IS_HELD_BY_A_NAME,
    );
}

const THE_NAME_OF_A_DYNAMIC_IMPORT_IN_A_LOADER_FUNCTION_THAT_IS_HELD_BY_A_NAME: &[Case<'_>] = &[
    (
        "is the variable assigned to, for a variable of an arrow",
        "const load = () => import('./a');
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable of a function expression",
        "const load = function () { return import('./a'); };
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable of an `async` arrow",
        "const load = async () => import('./a');
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a function declaration",
        "function load() { return import('./a'); }
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for an `async` function declaration",
        "async function load() { return await import('./a'); }
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable used before it is declared by a function",
        "const A = lazy(load);
function load() { return import('./a'); }",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable typed with an annotation",
        "const load: () => Promise<never> = () => import('./a');
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader of an options object",
        "const load = () => import('./a');
const A = defineAsyncComponent({ loader: load });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader inside another call",
        "const load = () => import('./a');
const A = memo(lazy(load));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a member loader",
        "const load = () => import('./a');
const A = React.lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable in parentheses",
        "const load = () => import('./a');
const A = lazy((load));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a reference in a function body",
        "const load = () => import('./a');
function f() {
	const A = lazy(load);
}",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a variable that is an alias of another",
        "const load = () => import('./a');
const again = load;
const A = lazy(again);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable assigned to, for a loader that reads the module in a statement",
        "const load = async () => { const m = await import('./a'); return m.default; };
const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the key of a component registered in a `components` option",
        "const load = () => import('./a');
export default { components: { Item: defineAsyncComponent(load) } };",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is the export `.then` reads",
        "const load = () => import('./a').then(m => m.B);
const A = lazy(load);",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "names the import once under each variable of the loader calls that take the function",
        "const load = () => import('./a');
const A = lazy(load);
const B = lazy(load);",
        &["A = default of ./a (dynamic)", "B = default of ./a (dynamic)"],
    ),
    (
        "names the import under the variable of a wrapped loader call too, for a function declaration",
        "function load() { return import('./a'); }
const A = lazy(load);
const B = memo(lazy(load));",
        &["A = default of ./a (dynamic)", "B = default of ./a (dynamic)"],
    ),
    (
        "names the import under the call that takes the function, and leaves another use of it",
        "const load = () => import('./a');
const A = lazy(load);
const p = load();",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "names neither import for a `let` that is assigned another function",
        "let load = () => import('./a');
load = () => import('./b');
const A = lazy(load);",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    (
        "names neither import for a `var` that is assigned with an operator",
        "var load = () => import('./a');
load ||= () => import('./b');
const A = lazy(load);",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    (
        "names neither import for a function declaration that is assigned another function",
        "function load() { return import('./a'); }
load = () => import('./b');
const A = lazy(load);",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    (
        "names the import of a `let` that is declared with the function and never assigned again",
        "let load = () => import('./a');
const A = lazy(load);
const other = 1;",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is not named for a call that is not a loader",
        "const load = () => import('./a');
const A = useMemo(load, []);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a function that is not taken by any call",
        "const load = () => import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a call of the function",
        "const load = () => import('./a');
const A = lazy(load());",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a call that is not the initializer of a variable",
        "const load = () => import('./a');
render(lazy(load));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a function that is not the first argument",
        "const load = () => import('./a');
const A = lazy(false, load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a name that is assigned later (it is not followed)",
        "let load;
load = () => import('./a');
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a function that does more than return the import",
        "const load = () => { init(); return import('./a'); };
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a name that a function of the same name declares inside",
        "const load = () => import('./a');
function f(load) {
	const A = lazy(load);
}",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not named for a name that a block of the same name declares inside",
        "const load = () => import('./a');
{
	const load = other;
	const A = lazy(load);
}",
        &["* = * of ./a (dynamic)"],
    ),
];
