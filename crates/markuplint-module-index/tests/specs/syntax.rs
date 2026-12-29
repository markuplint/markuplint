//! What the specs of TypeScript have no case of: syntax that is read by the language, and rare ways to write an import.

use crate::{check_bindings, module};
use markuplint_module_index::Language::{JavaScript, Tsx, TypeScript};

#[test]
fn type_arguments() {
    let source = "const A = lazy<any>(() => import('./a'));";
    // Two comparisons, so nothing is called
    check_bindings(JavaScript, &[("in JavaScript", source, &["* = * of ./a (dynamic)"])]);
    check_bindings(Tsx, &[("in TypeScript", source, &["A = default of ./a (dynamic)"])]);
    let with_types = "const A: Component = lazy<any>(() => import('./a'));";
    check_bindings(
        JavaScript,
        &[("types in JavaScript", with_types, &["A = default of ./a (dynamic)"])],
    );
}

#[test]
fn names_of_static_imports() {
    for language in [JavaScript, Tsx, TypeScript] {
        check_bindings(
            language,
            &[
                (
                    "a string",
                    "import { 'a b' as c } from './a';",
                    &["c = a b of ./a (named)"],
                ),
                (
                    "a string with a brace",
                    "import { '}' as c } from './a';",
                    &["c = } of ./a (named)"],
                ),
                (
                    "a deferred module",
                    "import defer * as a from './a';",
                    &["a = * of ./a (namespace)"],
                ),
                ("the source of a module", "import source a from './a';", &[]),
                (
                    "comments",
                    "import /* a */ a /* b */, { b /* c, */, // d\n c } from './a';",
                    &[
                        "a = default of ./a (default)",
                        "b = b of ./a (named)",
                        "c = c of ./a (named)",
                    ],
                ),
                (
                    "characters outside of ASCII",
                    "import 日本, * as é from './a';",
                    &["日本 = default of ./a (default)", "é = * of ./a (namespace)"],
                ),
                (
                    "a dollar sign",
                    "import $a, { $ } from './a';",
                    &["$a = default of ./a (default)", "$ = $ of ./a (named)"],
                ),
                (
                    "an escape",
                    r"import { \u0061 } from './\u0061';",
                    &["a = a of ./a (named)"],
                ),
                (
                    "a name that is a word of TypeScript",
                    "import type from './a';",
                    &["type = default of ./a (default)"],
                ),
                (
                    "such a name in braces",
                    "import { type as b } from './a';",
                    &["b = type of ./a (named)"],
                ),
                (
                    "a template as the specifier",
                    "const A = lazy(() => import(`./a`));",
                    &["A = default of ./a (dynamic)"],
                ),
            ],
        );
    }
}

/// The function of the second file has another name in it than that of the first, though the variables are the same.
#[test]
fn a_file_after_another_one() {
    let source = |name: &str| {
        format!("import type {{ l }} from './t'; function l() {{ return import('./{name}'); }} const {name} = lazy(l);")
    };
    for name in ["a", "b"] {
        let given = module(&source(name), TypeScript).bindings;
        assert_eq!((given[0].local_name == *name, given.len()), (true, 1));
    }
}
