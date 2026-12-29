use crate::{Case, check_bindings};
use markuplint_module_index::Language;

#[test]
fn default_imports() {
    check_bindings(Language::TypeScript, DEFAULT_IMPORTS);
}

const DEFAULT_IMPORTS: &[Case<'_>] = &[
    (
        "basic default import",
        "import Button from './Button.vue'",
        &["Button = default of ./Button.vue (default)"],
    ),
    (
        "default import with different local name",
        "import MyBtn from '../components/Button.vue'",
        &["MyBtn = default of ../components/Button.vue (default)"],
    ),
];

#[test]
fn named_imports() {
    check_bindings(Language::TypeScript, NAMED_IMPORTS);
}

const NAMED_IMPORTS: &[Case<'_>] = &[
    (
        "single named import",
        "import { Button } from './components'",
        &["Button = Button of ./components (named)"],
    ),
    (
        "multiple named imports",
        "import { Button, Card, Input } from './components'",
        &[
            "Button = Button of ./components (named)",
            "Card = Card of ./components (named)",
            "Input = Input of ./components (named)",
        ],
    ),
    (
        "named import with alias",
        "import { Button as MyButton } from './components'",
        &["MyButton = Button of ./components (named)"],
    ),
    (
        "mixed named imports with and without aliases",
        "import { Button, Card as MyCard } from './ui'",
        &["Button = Button of ./ui (named)", "MyCard = Card of ./ui (named)"],
    ),
];

#[test]
fn namespace_imports() {
    check_bindings(Language::TypeScript, NAMESPACE_IMPORTS);
}

const NAMESPACE_IMPORTS: &[Case<'_>] = &[(
    "namespace import",
    "import * as Icons from './icons'",
    &["Icons = * of ./icons (namespace)"],
)];

#[test]
fn combined_imports() {
    check_bindings(Language::TypeScript, COMBINED_IMPORTS);
}

const COMBINED_IMPORTS: &[Case<'_>] = &[
    (
        "default + named imports",
        "import Button, { Card } from './components'",
        &[
            "Button = default of ./components (default)",
            "Card = Card of ./components (named)",
        ],
    ),
    (
        "default + namespace imports",
        "import React, * as ReactAll from 'react'",
        &[
            "React = default of react (default)",
            "ReactAll = * of react (namespace)",
        ],
    ),
];

#[test]
fn multiple_import_statements() {
    check_bindings(Language::TypeScript, MULTIPLE_IMPORT_STATEMENTS);
}

const MULTIPLE_IMPORT_STATEMENTS: &[Case<'_>] = &[(
    "multiple imports from different sources",
    "import Button from './Button.vue'
import { ref, computed } from 'vue'
import * as utils from './utils'",
    &[
        "Button = default of ./Button.vue (default)",
        "ref = ref of vue (named)",
        "computed = computed of vue (named)",
        "utils = * of ./utils (namespace)",
    ],
)];

#[test]
fn side_effect_imports() {
    check_bindings(Language::TypeScript, SIDE_EFFECT_IMPORTS);
}

const SIDE_EFFECT_IMPORTS: &[Case<'_>] = &[("side-effect import produces no bindings", "import './styles.css'", &[])];

#[test]
fn dynamic_imports() {
    check_bindings(Language::TypeScript, DYNAMIC_IMPORTS);
}

const DYNAMIC_IMPORTS: &[Case<'_>] = &[
    (
        "dynamic import with string literal is resolved",
        "import Button from './Button.vue'
const Lazy = import('./Lazy.vue')",
        &[
            "Button = default of ./Button.vue (default)",
            "* = * of ./Lazy.vue (dynamic)",
        ],
    ),
    (
        "dynamic import with double-quoted string literal",
        r#"const Lazy = import("./Lazy.vue")"#,
        &["* = * of ./Lazy.vue (dynamic)"],
    ),
    (
        "import.meta is still ignored",
        "import Button from './B.vue'
const url = import.meta.env.BASE_URL",
        &["Button = default of ./B.vue (default)"],
    ),
    (
        "dynamic import with template literal is excluded",
        "const Lazy = import(`./components/${name}.vue`)",
        &[],
    ),
    (
        "dynamic import whose whole argument is a template literal is excluded even when the glob looks like a path",
        "const Lazy = import(`./Lazy${suffix}.vue`)",
        &[],
    ),
    (
        "type-position dynamic import is excluded",
        "import Button from './Button.vue'
type Heavy = typeof import('./Heavy.vue')",
        &["Button = default of ./Button.vue (default)"],
    ),
    (
        "dynamic import used only through a member access in a type is excluded",
        "import Button from './Button.vue'
type Heavy = import('./Heavy.vue').Props",
        &["Button = default of ./Button.vue (default)"],
    ),
    (
        "dynamic import with concatenated specifier is excluded",
        "const Lazy = import('./components/' + name + '.vue')",
        &[],
    ),
    (
        "export-star re-export produces no bindings",
        "import Button from './Button.vue'
export * from './utils'",
        &["Button = default of ./Button.vue (default)"],
    ),
    (
        "a dynamic import assigned by `defineAsyncComponent` is named after the variable",
        "import { defineAsyncComponent } from 'vue'
const Item = defineAsyncComponent(() => import('./Item.vue'))
const Other = defineAsyncComponent({ loader: () => import('./Other.vue'), delay: 200 })
const bare = import('./Bare.vue')",
        &[
            "defineAsyncComponent = defineAsyncComponent of vue (named)",
            "Item = default of ./Item.vue (dynamic)",
            "Other = default of ./Other.vue (dynamic)",
            "* = * of ./Bare.vue (dynamic)",
        ],
    ),
    (
        "a `.then` that reads one export names the binding after that export",
        "const Item = defineAsyncComponent(() => import('./Item.vue').then(m => m.Named))",
        &["Item = Named of ./Item.vue (dynamic)"],
    ),
    (
        "an awaited import destructured into a variable names the binding after the export",
        "const { default: Item } = await import('./Item.vue')
const { Named: Other } = await import('./Other.vue')
const Whole = await import('./Whole.vue')",
        &[
            "Item = default of ./Item.vue (dynamic)",
            "Other = Named of ./Other.vue (dynamic)",
            "Whole = * of ./Whole.vue (namespace)",
        ],
    ),
    (
        "a loader aliased by an assignment names the import after the variable",
        "import { lazy } from 'react'
const l = lazy
const A = l(() => import('./A'))
const { defineAsyncComponent: define } = Vue
const B = define(() => import('./B.vue'))
const d = require('next/dynamic')
const C = d(() => import('./C'))",
        &[
            "lazy = lazy of react (named)",
            "A = default of ./A (dynamic)",
            "B = default of ./B.vue (dynamic)",
            "C = default of ./C (dynamic)",
        ],
    ),
    (
        "an alias that a parameter shadows names nothing",
        "const l = React.lazy
function f(l) { return l(() => import('./A')) }",
        &["* = * of ./A (dynamic)"],
    ),
    (
        "an awaited import read into a variable as a whole is a namespace",
        "const UI = await import('./ui')
const Other = await import('./other').then(m => m)",
        &["UI = * of ./ui (namespace)", "Other = * of ./other (namespace)"],
    ),
    (
        "a call that is not a component loader does not name the import",
        "const Item = useMemo(() => import('./Item.vue'), [])",
        &["* = * of ./Item.vue (dynamic)"],
    ),
    (
        "names are matched to the imports by position, whatever precedes them",
        r#"import A from './A.vue'
const text = "import('./Fake.vue')"
const B = defineAsyncComponent(() => import('./B.vue'))
const C = defineAsyncComponent(() => import('./C.vue'))"#,
        &[
            "A = default of ./A.vue (default)",
            "B = default of ./B.vue (dynamic)",
            "C = default of ./C.vue (dynamic)",
        ],
    ),
    (
        "names are matched when a comment precedes the import and two share a line",
        "const A = lazy(() => /* c */ import('./A.vue')), B = lazy(() => import('./B.vue')), C = import('./C.vue')",
        &[
            "A = default of ./A.vue (dynamic)",
            "B = default of ./B.vue (dynamic)",
            "* = * of ./C.vue (dynamic)",
        ],
    ),
    (
        "TypeScript syntax is read, and JSX only as TSX",
        "const Item: Component = defineAsyncComponent((): Promise<unknown> => import('./Item.vue'))",
        &["Item = default of ./Item.vue (dynamic)"],
    ),
    (
        "multiple dynamic imports",
        "const A = import('./A.vue')
const B = import('./B.vue')",
        &["* = * of ./A.vue (dynamic)", "* = * of ./B.vue (dynamic)"],
    ),
];

#[test]
fn dynamic_imports_in_tsx() {
    check_bindings(Language::Tsx, DYNAMIC_IMPORTS_IN_TSX);
}

const DYNAMIC_IMPORTS_IN_TSX: &[Case<'_>] = &[(
    "TypeScript syntax is read, and JSX only as TSX",
    "export const meta = <X />;
const Item = lazy(() => import('./Item'))",
    &["Item = default of ./Item (dynamic)"],
)];

#[test]
fn import_phases() {
    check_bindings(Language::TypeScript, IMPORT_PHASES);
}

const IMPORT_PHASES: &[Case<'_>] = &[
    (
        "deferred namespace import keeps its namespace binding",
        "import defer * as ns from './Lazy.vue'",
        &["ns = * of ./Lazy.vue (namespace)"],
    ),
    (
        "default import named defer is not mistaken for the defer phase",
        "import defer from './defer.js'",
        &["defer = default of ./defer.js (default)"],
    ),
    (
        "source phase import is excluded because it binds a module source, not an export",
        "import source mod from './Lazy.vue'",
        &[],
    ),
    (
        "source phase dynamic import is excluded",
        "const mod = import.source('./Lazy.vue')",
        &[],
    ),
];

#[test]
fn a_source_the_lexer_rejects() {
    check_bindings(Language::Tsx, A_SOURCE_THE_LEXER_REJECTS);
}

const A_SOURCE_THE_LEXER_REJECTS: &[Case<'_>] = &[
    (
        "is read as TSX when the script kind says so, for a `.map` with an arrow function in children",
        "import Item from './Item.vue'
const r = () => <ul>{items.map(i => <li key={i}>{i}</li>)}</ul>",
        &["Item = default of ./Item.vue (default)"],
    ),
    (
        "is read as TSX when the script kind says so, for a fragment",
        "import Item from './Item.vue'
const r = () => <><A /></>",
        &["Item = default of ./Item.vue (default)"],
    ),
    (
        "is read as TSX when the script kind says so, for an apostrophe in the text",
        "import Item from './Item.vue'
const r = () => <p>it's</p>",
        &["Item = default of ./Item.vue (default)"],
    ),
    (
        "is read as TSX, whatever the JSX is before the import",
        "const r = () => <><A /></>
import Item from './Item.vue'",
        &["Item = default of ./Item.vue (default)"],
    ),
    (
        "has those of the rest when it has a syntax error too",
        "import Item from './Item.vue'
const r = () => <><A /></>
const = ;",
        &["Item = default of ./Item.vue (default)"],
    ),
];

#[test]
fn a_source_the_lexer_rejects_in_type_script() {
    check_bindings(Language::TypeScript, A_SOURCE_THE_LEXER_REJECTS_IN_TYPE_SCRIPT);
}

const A_SOURCE_THE_LEXER_REJECTS_IN_TYPE_SCRIPT: &[Case<'_>] = &[(
    "has those of the rest when it is JSX and is read as TypeScript, which is not JSX",
    "import Item from './Item.vue'
const r = () => <><A /></>",
    &["Item = default of ./Item.vue (default)"],
)];

#[test]
fn type_script_type_only_imports() {
    check_bindings(Language::TypeScript, TYPE_SCRIPT_TYPE_ONLY_IMPORTS);
}

const TYPE_SCRIPT_TYPE_ONLY_IMPORTS: &[Case<'_>] = &[
    (
        "import type statement is excluded from bindings",
        "import Button from './Button.vue'
import type { ButtonProps } from './types'",
        &["Button = default of ./Button.vue (default)"],
    ),
    ("import type default is excluded", "import type Foo from './types'", &[]),
    (
        "inline type keyword in named imports is excluded",
        "import { type ButtonProps, Card } from './ui'",
        &["Card = Card of ./ui (named)"],
    ),
    (
        "all inline type-only named imports produce no bindings",
        "import { type Foo, type Bar } from './types'",
        &[],
    ),
];

#[test]
fn edge_cases() {
    check_bindings(Language::TypeScript, EDGE_CASES);
}

const EDGE_CASES: &[Case<'_>] = &[
    ("empty source returns empty bindings", "", &[]),
    (
        "source with no imports returns empty bindings",
        "const x = 1;
console.log(x);",
        &[],
    ),
    (
        "handles trailing comma in named imports",
        "import { Button, } from './components'",
        &["Button = Button of ./components (named)"],
    ),
    (
        "non-JS content returns empty bindings without throwing",
        "# Hello World
Some markdown content",
        &[],
    ),
    (
        "malformed JS (an unterminated dynamic import) returns empty bindings without throwing",
        "import('./a",
        &[],
    ),
    (
        "concurrent calls do not cause double initialization",
        "import { A } from './a'",
        &["A = A of ./a (named)"],
    ),
    (
        "concurrent calls do not cause double initialization (2)",
        "import { B } from './b'",
        &["B = B of ./b (named)"],
    ),
];
