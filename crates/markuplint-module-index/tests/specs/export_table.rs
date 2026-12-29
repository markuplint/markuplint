use crate::{Case, check_exports};
use markuplint_module_index::Language;

#[test]
fn get_export_table() {
    check_exports(Language::Tsx, GET_EXPORT_TABLE);
}

const GET_EXPORT_TABLE: &[Case<'_>] = &[
    (
        "default export of a named function declaration",
        "export default function Item() { return null; }",
        &["default: Item"],
    ),
    (
        "default export of a previously declared identifier",
        "const Item = () => null;
export default Item;",
        &["default: Item"],
    ),
    (
        "named export via export keyword on a variable declaration",
        "export const Item = styled.button``;",
        &["Item: Item"],
    ),
    (
        "named export via export keyword on a function declaration",
        "export function Item() { return null; }",
        &["Item: Item"],
    ),
    (
        "local re-export with alias: export { Item as ListItem }",
        "const Item = () => null;
export { Item as ListItem };",
        &["ListItem: Item"],
    ),
    (
        "local re-export without alias: export { Item }",
        "const Item = () => null;
export { Item };",
        &["Item: Item"],
    ),
    (
        r#"re-export from another module: export { Item } from "./a""#,
        r#"export { Item } from "./a";"#,
        &["Item: Item of ./a"],
    ),
    (
        r#"re-export of a default export with alias: export { default as Item } from "./a""#,
        r#"export { default as Item } from "./a";"#,
        &["Item: default of ./a"],
    ),
    (
        r#"star re-export: export * from "./a""#,
        r#"export * from "./a";"#,
        &["* of ./a"],
    ),
    (
        r#"namespace re-export: export * as ns from "./a" is recorded under its name"#,
        r#"export * as ns from "./a";"#,
        &["ns: * of ./a"],
    ),
    (
        "multiple exports coexist in the same table",
        "export const A = () => null;
export const B = () => null;
export default A;",
        &["A: A", "B: B", "default: A"],
    ),
];

#[test]
fn a_default_export_without_a_local_name_is_recorded_under_the_local_name_default() {
    check_exports(
        Language::Tsx,
        A_DEFAULT_EXPORT_WITHOUT_A_LOCAL_NAME_IS_RECORDED_UNDER_THE_LOCAL_NAME_DEFAULT,
    );
}

const A_DEFAULT_EXPORT_WITHOUT_A_LOCAL_NAME_IS_RECORDED_UNDER_THE_LOCAL_NAME_DEFAULT: &[Case<'_>] = &[
    (
        "an arrow function",
        "export default () => <Item />;",
        &["default: default"],
    ),
    (
        "a function declaration without a name",
        "export default function () { return null; }",
        &["default: default"],
    ),
    (
        "`export default memo(Item)` wraps Item",
        "export default memo(Item);",
        &["default: default wraps Item"],
    ),
    (
        "`export default memo(Item as FC)` wraps Item",
        "export default memo(Item as FC);",
        &["default: default wraps Item"],
    ),
    (
        "`export default memo(Item, areEqual)` wraps Item",
        "export default memo(Item, areEqual);",
        &["default: default wraps Item"],
    ),
    (
        "`export default connect(mapState)(Item)` wraps Item",
        "export default connect(mapState)(Item);",
        &["default: default wraps Item"],
    ),
    (
        "`export default withStyles(theme => ({ root: theme }))(Item)` wraps Item",
        "export default withStyles(theme => ({ root: theme }))(Item);",
        &["default: default wraps Item"],
    ),
    (
        "`export default withLayout(Layout)(Page)` wraps Page",
        "export default withLayout(Layout)(Page);",
        &["default: default wraps Page"],
    ),
    (
        "`export default withRouter(memo(forwardRef(Item)))` wraps Item",
        "export default withRouter(memo(forwardRef(Item)));",
        &["default: default wraps Item"],
    ),
    (
        "`export default Object.assign(Root, { Item })` wraps Root",
        "export default Object.assign(Root, { Item });",
        &["default: default wraps Root"],
    ),
    (
        "`export default memo(() => <Item />)` wraps no binding",
        "export default memo(() => <Item />);",
        &["default: default"],
    ),
    (
        "`export default Object.assign(Item.Root, { Part: Item.Part })` wraps no binding",
        "export default Object.assign(Item.Root, { Part: Item.Part });",
        &["default: default"],
    ),
    (
        "`export default create()` wraps no binding",
        "export default create();",
        &["default: default"],
    ),
    (
        "a wrapped binding the file imports is a re-export of what it imports",
        "import Button from './Button';
export default withTheme(Button);",
        &["default: default wraps default of ./Button (import)"],
    ),
    (
        "a named export next to it stays its own entry",
        "export const Item = () => null;
export default () => null;",
        &["Item: Item", "default: default"],
    ),
    ("`export =` is not a default export", "export = () => null;", &[]),
];

#[test]
fn a_loader_call_wraps_the_export_of_the_module_it_loads() {
    check_exports(Language::Tsx, A_LOADER_CALL_WRAPS_THE_EXPORT_OF_THE_MODULE_IT_LOADS);
}

const A_LOADER_CALL_WRAPS_THE_EXPORT_OF_THE_MODULE_IT_LOADS: &[Case<'_>] = &[
    (
        r#"`export default lazy(() => import("./b/Item"))`"#,
        r#"export default lazy(() => import("./b/Item"));"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        r#"`export default React.lazy(() => import("./b/Item"))`"#,
        r#"export default React.lazy(() => import("./b/Item"));"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        r#"`export default memo(lazy(() => import("./b/Item")))`"#,
        r#"export default memo(lazy(() => import("./b/Item")));"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        r#"`export default lazy(() => import("./b/Item").then(m => m.X))`"#,
        r#"export default lazy(() => import("./b/Item").then(m => m.X));"#,
        &["default: default wraps X of ./b/Item (import)"],
    ),
    (
        r#"`export default lazy(() => import("./b/Item").then(m => ({ default: m.X })))`"#,
        r#"export default lazy(() => import("./b/Item").then(m => ({ default: m.X })));"#,
        &["default: default wraps X of ./b/Item (import)"],
    ),
    (
        r#"`export default lazy(async () => { const m = await import("./b/Item"); return m; })`"#,
        r#"export default lazy(async () => { const m = await import("./b/Item"); return m; });"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        r#"`export default defineAsyncComponent({ loader: () => import("./b/Item") })`"#,
        r#"export default defineAsyncComponent({ loader: () => import("./b/Item") });"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        r#"`export default useMemo(() => import("./b/Item"), [])` loads no module"#,
        r#"export default useMemo(() => import("./b/Item"), []);"#,
        &["default: default"],
    ),
    (
        "`export default lazy(() => import(path))` loads no module",
        "export default lazy(() => import(path));",
        &["default: default"],
    ),
    (
        r#"`export default lazy(() => { init(); return import("./b/Item"); })` loads no module"#,
        r#"export default lazy(() => { init(); return import("./b/Item"); });"#,
        &["default: default"],
    ),
    (
        r#"`export default lazy(() => import("./b/Item").then(m => m["X"]))` loads no module"#,
        r#"export default lazy(() => import("./b/Item").then(m => m["X"]));"#,
        &["default: default"],
    ),
    (
        "a variable of a loader call that is exported as the default",
        r#"const L = lazy(() => import("./b/Item"));
export default L;"#,
        &["default: L wraps default of ./b/Item (import)"],
    ),
    (
        "a variable of a loader call that is exported by its declaration",
        r#"export const L = lazy(() => import("./b/Item"));"#,
        &["L: L wraps default of ./b/Item (import)"],
    ),
    (
        "a variable of a loader call that is exported by name and under another name",
        r#"const L = lazy(() => import("./b/Item"));
export { L, L as Item };"#,
        &[
            "L: L wraps default of ./b/Item (import)",
            "Item: L wraps default of ./b/Item (import)",
        ],
    ),
    (
        "a variable of a loader call that is exported as the default by name",
        r#"const L = lazy(() => import("./b/Item"));
export { L as default };"#,
        &["default: L wraps default of ./b/Item (import)"],
    ),
    (
        "a variable of a loader call that a wrapper call exports as the default wraps it through the wrapper",
        r#"const L = lazy(() => import("./b/Item"));
export default memo(L);"#,
        &["default: default wraps L wraps default of ./b/Item (import)"],
    ),
    (
        "a variable of a call that is not a loader wraps nothing",
        r#"export const L = useMemo(() => import("./b/Item"), []);"#,
        &["L: L"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a variable of an arrow",
        r#"const load = () => import("./b/Item");
export default lazy(load);"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a function declaration",
        r#"function load() { return import("./b/Item"); }
export default lazy(load);"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a variable of another variable",
        r#"const load = () => import("./b/Item");
const again = load;
export default lazy(again);"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a loader of an options object",
        r#"const load = () => import("./b/Item");
export default defineAsyncComponent({ loader: load });"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a shorthand loader of an options object",
        r#"const loader = () => import("./b/Item");
export default defineAsyncComponent({ loader });"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "`export default` of a loader call that takes the function held by a name: a function declared after the call",
        r#"export default memo(lazy(load));
function load() { return import("./b/Item"); }"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "a variable of a loader call that takes a function held by a name",
        r#"const load = () => import("./b/Item").then(m => m.X);
export const L = lazy(load);"#,
        &["L: L wraps X of ./b/Item (import)"],
    ),
    (
        "a loader call that takes a name that holds no function loads no module",
        "function f(load) {}
const load = other;
export default lazy(load);",
        &["default: default wraps load"],
    ),
    (
        "a name that is assigned another function loads no module",
        r#"let load = () => import("./b/Item");
load = () => import("./b/Other");
export default lazy(load);"#,
        &["default: default wraps load"],
    ),
    (
        "names that initialize each other end the lookup of the function",
        "const a = b;
const b = a;
export default lazy(a);",
        &["default: default wraps a"],
    ),
    (
        "an alias of a loader is a loader",
        r#"const l = React.lazy;
export default l(() => import("./b/Item"));"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
];

#[test]
fn a_binding_the_file_imports_and_exports_again_is_a_re_export_of_what_it_imports() {
    check_exports(
        Language::Tsx,
        A_BINDING_THE_FILE_IMPORTS_AND_EXPORTS_AGAIN_IS_A_RE_EXPORT_OF_WHAT_IT_IMPORTS,
    );
}

const A_BINDING_THE_FILE_IMPORTS_AND_EXPORTS_AGAIN_IS_A_RE_EXPORT_OF_WHAT_IT_IMPORTS: &[Case<'_>] = &[
    (
        "export default of a default import",
        "import Item from './Item';
export default Item;",
        &["default: default of ./Item (import)"],
    ),
    (
        "export { X } of a named import under another name",
        "import { Base as Item } from './Base';
export { Item };",
        &["Item: Base of ./Base (import)"],
    ),
    (
        "export { X } of a namespace import is a namespace re-export",
        "import * as Base from './Base';
export { Base };",
        &["Base: * of ./Base (import)"],
    ),
    (
        "a namespace import next to a default import is a namespace re-export",
        "import Base, * as NS from './Base';
export { NS };",
        &["NS: * of ./Base (import)"],
    ),
    (
        "export { X as default } of a namespace import is no re-export",
        "import * as Base from './Base';
export { Base as default };",
        &["default: Base"],
    ),
    (
        "a type-only namespace import is not followed",
        "import type * as NS from './Base';
export { NS };",
        &["NS: NS"],
    ),
    (
        "export default of a namespace import is no re-export",
        "import * as Base from './Base';
export default Base;",
        &["default: Base"],
    ),
    (
        "a type-only import is not followed",
        "import type { Item } from './Item';
export { Item };",
        &["Item: Item"],
    ),
];

#[test]
fn type_only_exports_carry_no_component_and_are_not_recorded() {
    check_exports(Language::Tsx, TYPE_ONLY_EXPORTS_CARRY_NO_COMPONENT_AND_ARE_NOT_RECORDED);
}

const TYPE_ONLY_EXPORTS_CARRY_NO_COMPONENT_AND_ARE_NOT_RECORDED: &[Case<'_>] = &[
    ("export type { X } from", "export type { Props } from './a';", &[]),
    (
        "export { type X } from, next to a value specifier",
        "export { type Props, Item } from './a';",
        &["Item: Item of ./a"],
    ),
    ("export type * from", "export type * from './a';", &[]),
    ("export type * as ns from", "export type * as NS from './a';", &[]),
    (
        "export type { X } of a local binding",
        "type Props = {};
export type { Props };",
        &[],
    ),
];

#[test]
fn get_re_export_sources() {
    check_exports(Language::Tsx, GET_RE_EXPORT_SOURCES);
}

const GET_RE_EXPORT_SOURCES: &[Case<'_>] = &[
    (
        "named re-export",
        "export { Link, IconButton } from './Base';",
        &["Link: Link of ./Base", "IconButton: IconButton of ./Base"],
    ),
    (
        "aliased and default re-exports",
        "export { default as Button } from './Button';
export { Item as ListItem } from './Item';",
        &["Button: default of ./Button", "ListItem: Item of ./Item"],
    ),
    ("star re-export", "export * from './a';", &["* of ./a"]),
    ("namespace re-export", "export * as NS from './a';", &["NS: * of ./a"]),
    (
        "type-only re-exports are skipped",
        "export type { Props } from './a';
export type * from './b';
export { type Props2 } from './c';",
        &[],
    ),
    (
        "the module a loader call loads is not a re-export source, as the dynamic import already leads there",
        r#"export default lazy(() => import("./b/Item"));"#,
        &["default: default wraps default of ./b/Item (import)"],
    ),
    (
        "local exports and imports contribute nothing",
        "import { A } from './a';
const B = () => <b />;
export { A, B };
export const C = () => <i />;",
        &["A: A of ./a (import)", "B: B", "C: C"],
    ),
];
