use crate::{Case, check_bindings, check_exports};
use markuplint_module_index::Language;

#[test]
fn for_each_dynamic_import_call() {
    check_bindings(Language::Tsx, FOR_EACH_DYNAMIC_IMPORT_CALL);
}

const FOR_EACH_DYNAMIC_IMPORT_CALL: &[Case<'_>] = &[
    (
        "visits the dynamic imports of a function body, an arrow function and the top level",
        "const a = () => import('./a');
function f() { return import('./b'); }
import('./c');",
        &[
            "* = * of ./a (dynamic)",
            "* = * of ./b (dynamic)",
            "* = * of ./c (dynamic)",
        ],
    ),
    (
        "visits them in source order, an import in a callback after the one it follows",
        "foo(import('./a').then(() => import('./b')), import('./c'));",
        &[
            "* = * of ./a (dynamic)",
            "* = * of ./b (dynamic)",
            "* = * of ./c (dynamic)",
        ],
    ),
    (
        "visits an import whose specifier is not a string literal",
        "import(path);",
        &[],
    ),
    (
        "visits the node itself when it is a dynamic import",
        "import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "stops at the first truthy result, and returns it",
        "import('./a'); import('./b'); import('./c');",
        &[
            "* = * of ./a (dynamic)",
            "* = * of ./b (dynamic)",
            "* = * of ./c (dynamic)",
        ],
    ),
    (
        "visits every call and returns undefined for a callback that returns nothing",
        "import('./a'); import('./b');",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    (
        "does not stop at a falsy result",
        "import('./a'); import('./b');",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    ("does not visit `import.meta`", r#"const u = "";"#, &[]),
    (
        "does not visit a type-position `typeof import()`",
        "let t: typeof import('./a');",
        &[],
    ),
    (
        "does not visit a static import",
        "import a from './a';",
        &["a = default of ./a (default)"],
    ),
    ("does not visit a re-export", "export * from './a';", &[]),
    ("does not visit a `require` call", "const a = require('./a');", &[]),
];

#[test]
fn dynamic_import_names() {
    check_bindings(Language::Tsx, DYNAMIC_IMPORT_NAMES);
}

const DYNAMIC_IMPORT_NAMES: &[Case<'_>] = &[
    (
        "is the variable the loader is assigned to, for `satisfies` on the import",
        "const A = lazy(() => import('./a') satisfies Promise<never>);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the loader is assigned to, for a type assertion on the import",
        "const A = lazy(() => import('./a') as Promise<never>);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the loader is assigned to, for an options object with a `loader`",
        "const A = defineAsyncComponent({ loader: () => import('./a') });",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the variable the loader is assigned to, for a wrapper inside another call",
        "const A = memo(lazy(() => import('./a')));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is the string-literal key of a `components` option",
        "export default { components: { 'Item': defineAsyncComponent(() => import('./a')) } };",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is the export that the `.then` of a `loader` option reads",
        "const A = defineAsyncComponent({ loader: () => import('./a').then(m => m.B) });",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "is each variable a loader call that takes a loader function held by a name is assigned to",
        "const load = () => import('./a');
const A = lazy(load);
const B = lazy(load);",
        &["A = default of ./a (dynamic)", "B = default of ./a (dynamic)"],
    ),
    (
        "is the variable an awaited import is read into, as the export it takes",
        "const { B: X } = await import('./a');",
        &["X = B of ./a (dynamic)"],
    ),
    (
        "is the whole module for a variable that holds the awaited import",
        "const UI = await import('./a');",
        &["UI = * of ./a (namespace)"],
    ),
    (
        "is none for a call that is not a loader",
        "const A = useMemo(() => import('./a'), []);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a bare import",
        "import('./a');",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an `export default`",
        "export default lazy(() => import('./a'));",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `.then` that reads two things",
        "const A = lazy(() => import('./a').then(m => ({ default: m.B, o: 1 })));",
        &["* = * of ./a (dynamic)"],
    ),
];

#[test]
fn loaded_export() {
    check_exports(Language::Tsx, LOADED_EXPORT);
}

const LOADED_EXPORT: &[Case<'_>] = &[
    (
        "is the module and the export of a loader call",
        "export const L = lazy(() => import('./b/Item'));",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is the module and the export of a member loader call",
        "export const L = React.lazy(() => import('./b/Item'));",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is the module and the export of a loader call that another call holds",
        "export const L = memo(lazy(() => import('./b/Item')));",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is the module and the export of a loader call that a curried call holds",
        "export const L = connect(map)(lazy(() => import('./b/Item')));",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is the module and the export of a `.then` that reads one export",
        "export const L = lazy(() => import('./b/Item').then(m => m.X));",
        &["L: L wraps X of ./b/Item (import)"],
    ),
    (
        "is the module and the export of an options object with a `loader`",
        "export const L = defineAsyncComponent({ loader: () => import('./b/Item') });",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is the module and the export of a `satisfies` on the import",
        "export const L = lazy(() => import('./b/Item') satisfies Promise<never>);",
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "is null for an import whose specifier is not a string literal",
        "export const L = lazy(() => import(path));",
        &["L: L"],
    ),
    (
        "is null for a call that is not a loader",
        "export const L = foo(() => import('./b/Item'));",
        &["L: L"],
    ),
    (
        "is null for a loader that does more than return the import",
        "export const L = lazy(() => { init(); return import('./b/Item'); });",
        &["L: L"],
    ),
    (
        "is null for an expression that is not a call",
        "export const L = Item;",
        &["L: L"],
    ),
];

#[test]
fn the_dynamic_imports_that_the_two_readers_of_a_script_bind() {
    check_bindings(
        Language::TypeScript,
        THE_DYNAMIC_IMPORTS_THAT_THE_TWO_READERS_OF_A_SCRIPT_BIND,
    );
}

const THE_DYNAMIC_IMPORTS_THAT_THE_TWO_READERS_OF_A_SCRIPT_BIND: &[Case<'_>] = &[
    (
        "agree for a loader assigned to a variable",
        "const A = lazy(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "agree for an export read by `.then`",
        "const A = lazy(() => import('./a').then(m => m.B));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "agree for an awaited import destructured",
        "const { B } = await import('./b');",
        &["B = B of ./b (dynamic)"],
    ),
    (
        "agree for an awaited import held whole",
        "const UI = await import('./ui');",
        &["UI = * of ./ui (namespace)"],
    ),
    ("agree for a bare import", "import('./c');", &["* = * of ./c (dynamic)"]),
    (
        "agree for an import in a function body",
        "function f() { return import('./d'); }",
        &["* = * of ./d (dynamic)"],
    ),
    (
        "agree for a component of a `components` option",
        "export default { components: { Item: defineAsyncComponent(() => import('./i')) } };",
        &["Item = default of ./i (dynamic)"],
    ),
    (
        "agree for an import whose specifier is not a string literal",
        "const A = lazy(() => import(path));",
        &[],
    ),
    ("agree for an `import.meta` read", r#"const u = "";"#, &[]),
    (
        "agree for a type-position `typeof import()`",
        "let t: typeof import('./a');",
        &[],
    ),
    (
        "agree for a call next to a type-position import",
        "const A = lazy(() => import('./a'));
let t: typeof import('./b');",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "agree for two imports",
        "const A = lazy(() => import('./a'));
const B = lazy(() => import('./b'));",
        &["A = default of ./a (dynamic)", "B = default of ./b (dynamic)"],
    ),
    (
        "agree for a variable that a `.then` callback assigns",
        "let Item;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "agree for a `.then` with a second argument",
        "let Item;
import('./a').then(m => { Item = m.default }, onError);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "agree for a type import without `typeof`",
        "let t: import('./a').Foo;",
        &[],
    ),
    (
        "agree for an indexed type import",
        "let t: typeof import('./a')['default'];",
        &[],
    ),
    (
        "agree for a type import in a generic constraint",
        "function f<T extends typeof import('./a')>() {}",
        &[],
    ),
    (
        "agree for an import and a type import of one module",
        "const p = import('./a') as Promise<typeof import('./a')>;",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "agree for an `import(` in a comment",
        "// import('./a')
const A = 1;",
        &[],
    ),
    (
        "agree for an `import(` in a template literal",
        "const s = `import('./a')`;",
        &[],
    ),
];

#[test]
fn the_dynamic_imports_that_the_two_readers_of_a_script_bind_in_tsx() {
    check_bindings(
        Language::Tsx,
        THE_DYNAMIC_IMPORTS_THAT_THE_TWO_READERS_OF_A_SCRIPT_BIND_IN_TSX,
    );
}

const THE_DYNAMIC_IMPORTS_THAT_THE_TWO_READERS_OF_A_SCRIPT_BIND_IN_TSX: &[Case<'_>] = &[
    (
        "agree for a loader assigned to a variable",
        "const A = lazy(() => import('./a'));",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "agree for an export read by `.then`",
        "const A = lazy(() => import('./a').then(m => m.B));",
        &["A = B of ./a (dynamic)"],
    ),
    (
        "agree for an awaited import destructured",
        "const { B } = await import('./b');",
        &["B = B of ./b (dynamic)"],
    ),
    (
        "agree for an awaited import held whole",
        "const UI = await import('./ui');",
        &["UI = * of ./ui (namespace)"],
    ),
    ("agree for a bare import", "import('./c');", &["* = * of ./c (dynamic)"]),
    (
        "agree for an import in a function body",
        "function f() { return import('./d'); }",
        &["* = * of ./d (dynamic)"],
    ),
    (
        "agree for a component of a `components` option",
        "export default { components: { Item: defineAsyncComponent(() => import('./i')) } };",
        &["Item = default of ./i (dynamic)"],
    ),
    (
        "agree for an import whose specifier is not a string literal",
        "const A = lazy(() => import(path));",
        &[],
    ),
    ("agree for an `import.meta` read", r#"const u = "";"#, &[]),
    (
        "agree for a type-position `typeof import()`",
        "let t: typeof import('./a');",
        &[],
    ),
    (
        "agree for a call next to a type-position import",
        "const A = lazy(() => import('./a'));
let t: typeof import('./b');",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "agree for two imports",
        "const A = lazy(() => import('./a'));
const B = lazy(() => import('./b'));",
        &["A = default of ./a (dynamic)", "B = default of ./b (dynamic)"],
    ),
    (
        "agree for a variable that a `.then` callback assigns",
        "let Item;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "agree for a `.then` with a second argument",
        "let Item;
import('./a').then(m => { Item = m.default }, onError);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "agree for a type import without `typeof`",
        "let t: import('./a').Foo;",
        &[],
    ),
    (
        "agree for an indexed type import",
        "let t: typeof import('./a')['default'];",
        &[],
    ),
    (
        "agree for a type import in a generic constraint",
        "function f<T extends typeof import('./a')>() {}",
        &[],
    ),
    (
        "agree for an import and a type import of one module",
        "const p = import('./a') as Promise<typeof import('./a')>;",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "agree for an `import(` in a comment",
        "// import('./a')
const A = 1;",
        &[],
    ),
    (
        "agree for an `import(` in a template literal",
        "const s = `import('./a')`;",
        &[],
    ),
];

#[test]
fn a_variable_that_a_then_callback_assigns_the_module_to() {
    check_bindings(Language::Tsx, A_VARIABLE_THAT_A_THEN_CALLBACK_ASSIGNS_THE_MODULE_TO);
}

const A_VARIABLE_THAT_A_THEN_CALLBACK_ASSIGNS_THE_MODULE_TO: &[Case<'_>] = &[
    (
        "is that variable as the default export, for `let` without an initializer",
        "let Item;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `var` without an initializer",
        "var Item;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a type annotation",
        "let Item: Component | undefined;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `null` as the initializer",
        "let Item = null;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `undefined` as the initializer",
        "let Item = undefined;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `$state()` as the initializer",
        "let Item = $state();
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `$state(null)` as the initializer",
        "let Item = $state(null);
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `$state(undefined)` with a type argument",
        "let Item = $state<Component | undefined>(undefined);
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for `$state.raw(null)` as the initializer",
        "let Item = $state.raw(null);
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a function expression as the callback",
        "let Item;
import('./a').then(function (m) { Item = m.default; });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for an expression body that assigns",
        "let Item;
import('./a').then(m => (Item = m.default));",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a callback in a function",
        "let Item;
function load() { import('./a').then(m => { Item = m.default }); }",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a read into a variable",
        "let Item;
const x = Item;
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a read in an object literal",
        "let Item;
const o = { Item };
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a read in an array literal",
        "let Item;
use([Item]);
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a read in the source of a `for…of`",
        "let Item;
for (const a of [Item]) {}
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a read in a condition",
        "let Item;
if (Item) {}
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is that variable as the default export, for a `for…of` variable of the same name in its own scope",
        "let Item;
for (const Item of list) {}
import('./a').then(m => { Item = m.default });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is the export that the callback reads",
        "let Item;
import('./a').then(m => { Item = m.Y });",
        &["Item = Y of ./a (dynamic)"],
    ),
    (
        "is the export that a destructured parameter takes",
        "let Item;
import('./a').then(({ Y }) => { Item = Y });",
        &["Item = Y of ./a (dynamic)"],
    ),
    (
        "is the export that a destructured parameter takes (2)",
        "let Item;
import('./a').then(({ default: C }) => { Item = C });",
        &["Item = default of ./a (dynamic)"],
    ),
    (
        "is the whole module when the callback assigns the module itself",
        "let Item;
import('./a').then(m => { Item = m });",
        &["Item = * of ./a (namespace)"],
    ),
    (
        "is none for a second assignment",
        "let Item;
Item = Other;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a compound assignment",
        "let Item;
Item ||= Other;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an array destructuring assignment",
        "let Item;
[Item] = list;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an object destructuring assignment",
        "let Item;
({ Item } = obj);
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an increment",
        "let Item;
Item++;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `for…of` head",
        "let Item;
for (Item of list) {}
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for another statement in the callback",
        "let Item;
import('./a').then(m => { init(); Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an exported `let`, which a parent passes",
        "export let Item;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an exported `var`",
        "export var Item = null;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an export statement before the callback",
        "let Item;
export { Item };
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an export statement after the callback",
        "let Item;
import('./a').then(m => { Item = m.default });
export { Item };",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an export under another name",
        "let Item;
export { Item as Other };
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an export as the default",
        "let Item;
export default Item;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `for…in` head",
        "let Item;
for (Item in o) {}
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a rest element of a destructuring assignment",
        "let Item;
[...Item] = o;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a nested array destructuring assignment",
        "let Item;
[[Item]] = o;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a nested object destructuring assignment",
        "let Item;
({ a: [Item] } = o);
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a default value in an array destructuring assignment",
        "let Item;
[Item = 1] = l;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a default value in an object destructuring assignment",
        "let Item;
({ a: Item = 1 } = o);
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a destructuring assignment in a `for…of` head",
        "let Item;
for ([Item] of l) {}
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a logical assignment",
        "let Item;
Item &&= Other;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an assignment to a parenthesized target",
        "let Item;
(Item as any) = Other;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an assignment to a non-null target",
        "let Item;
Item! = Other;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a prefix decrement",
        "let Item;
--Item;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a postfix decrement",
        "let Item;
Item--;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an error callback as a second argument",
        "let Item;
import('./a').then(m => { Item = m.default }, onError);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for an initializer that is a component",
        "let Item = Fallback;
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a `$state` that holds a component",
        "let Item = $state(Fallback);
import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a value that is one of two",
        "let Item;
import('./a').then(m => { Item = cond ? m.default : Other });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a computed member",
        "let Item;
import('./a').then(m => { Item = m['default'] });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a member of an object",
        "const o = {};
import('./a').then(m => { o.Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a parameter of that name",
        "function f(Item) { import('./a').then(m => { Item = m.default }); }",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for a name that no scope declares",
        "import('./a').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is none for two callbacks that assign the same variable",
        "let Item;
import('./a').then(m => { Item = m.default });
import('./b').then(m => { Item = m.default });",
        &["* = * of ./a (dynamic)", "* = * of ./b (dynamic)"],
    ),
    (
        "is the export that a `.then` callback returns, for the variable the loader is assigned to",
        "const A = lazy(() => import('./a').then(m => { return m.B; }));",
        &["A = B of ./a (dynamic)"],
    ),
];

#[test]
fn a_loader_function_held_in_a_variable_that_is_written_after_its_declaration() {
    check_bindings(
        Language::Tsx,
        A_LOADER_FUNCTION_HELD_IN_A_VARIABLE_THAT_IS_WRITTEN_AFTER_ITS_DECLARATION,
    );
}

const A_LOADER_FUNCTION_HELD_IN_A_VARIABLE_THAT_IS_WRITTEN_AFTER_ITS_DECLARATION: &[Case<'_>] = &[
    (
        "is followed while nothing writes the variable",
        "let load = () => import('./a');

const A = lazy(load);",
        &["A = default of ./a (dynamic)"],
    ),
    (
        "is not followed after an assignment",
        "let load = () => import('./a');
load = other;
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not followed after an array destructuring assignment",
        "let load = () => import('./a');
[load] = x;
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not followed after an object destructuring assignment",
        "let load = () => import('./a');
({ load } = x);
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not followed after an increment",
        "let load = () => import('./a');
load++;
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not followed after a `for…of` head",
        "let load = () => import('./a');
for (load of list) {}
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
    (
        "is not followed after a compound assignment",
        "let load = () => import('./a');
load ||= other;
const A = lazy(load);",
        &["* = * of ./a (dynamic)"],
    ),
];
