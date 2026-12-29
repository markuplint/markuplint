//! Sources that are deep, long, or lead back to where they start.

use std::fmt::Write as _;

use crate::{binding, check_bindings, module};
use markuplint_module_index::{
    Language::{JavaScript, Tsx, TypeScript},
    read, to_json,
};

fn names(source: &str) -> Vec<String> {
    module(source, Tsx).bindings.iter().map(binding).collect()
}

fn lines(count: usize, line: impl Fn(usize) -> String) -> String {
    (0..count).fold(String::new(), |mut lines, index| {
        let _ = writeln!(lines, "{}", line(index));
        lines
    })
}

#[test]
fn deep_sources() {
    const DEPTH: usize = 20_000;
    for (open, inner, close) in [
        ("(", "import('./a')", ")"),
        ("lazy(() => ", "import('./a')", ")"),
        ("memo(", "lazy(() => import('./a'))", ")"),
        ("[", "import('./a')", "]"),
        ("{ components: ", "import('./a')", "}"),
        ("import(", "'./a'", ")"),
        ("await ", "import('./a')", ""),
        ("", "import('./a')", ".then(m => m)"),
        ("", "import('./a')", ".Y"),
        ("", "x", "(import('./a'))"),
        ("", "x", "?.(import('./a'))"),
        ("", "import('./a')", " as A"),
        ("", "import('./a')", "!"),
        ("() => {", "import('./a')", "}"),
        ("<a>", "{import('./a')}", "</a>"),
    ] {
        let expression = format!("{}{inner}{}", open.repeat(DEPTH), close.repeat(DEPTH));
        for start in ["export default ", "export const A = ", "let A;\n A = "] {
            assert!(to_json(&module(&format!("{start}{expression};"), Tsx)).ends_with('}'));
        }
    }
    let types = format!("type A = {}import('./a'){};", "[".repeat(DEPTH), "]".repeat(DEPTH));
    assert!(to_json(&module(&types, TypeScript)).ends_with('}'));
    let comment = format!(
        "/** @type {{{}import('./a'){}}} */\nf();",
        "{a:".repeat(DEPTH),
        "}".repeat(DEPTH)
    );
    assert_eq!(module(&comment, JavaScript).specifiers.len(), 1);
}

#[test]
fn a_long_chain_of_names_for_a_loader() {
    let chain = lines(20_000, |index| format!("const l{} = l{index};", index + 1));
    let source = format!("const l0 = React.lazy;\n{chain}const A = l20000(() => import('./a'));");
    assert_eq!(names(&source), ["A = default of ./a (dynamic)"]);
    let source = format!("import {{ lazy as l0 }} from 'react';\n{chain}const A = l20000(() => import('./a'));");
    assert_eq!(names(&source).last().unwrap(), "A = default of ./a (dynamic)");
}

#[test]
fn names_that_lead_back_to_themselves() {
    check_bindings(
        Tsx,
        &[
            (
                "a loader that is itself",
                "const l = l; const A = l(() => import('./a'));",
                &["* = * of ./a (dynamic)"],
            ),
            (
                "two that are each other",
                "const l = k; const k = l; const A = l(() => import('./a'));",
                &["* = * of ./a (dynamic)"],
            ),
            (
                "a function that loads itself",
                "const load = () => load(); const A = lazy(load);",
                &[],
            ),
            (
                "a loader function in its own loader",
                "function load() { return lazy(load); } const A = lazy(load);",
                &[],
            ),
        ],
    );
}

#[test]
fn many_of_everything() {
    const COUNT: usize = 20_000;
    let calls = lines(COUNT, |index| format!("const A{index} = lazy(load);"));
    let given = names(&format!("const load = () => import('./a');\n{calls}"));
    assert_eq!(given.len(), COUNT);
    let assigned = lines(COUNT, |index| {
        format!("import('./a{index}').then(m => {{ Item = m.default }});")
    });
    assert_eq!(names(&format!("let Item;\n{assigned}")).len(), COUNT);
    let functions = lines(COUNT, |index| {
        format!("function load() {{ return import('./a{index}'); }}")
    });
    assert!(names(&format!("{functions}const A = lazy(load);")).len() >= COUNT);
    let exported = lines(COUNT, |index| {
        format!(
            "export const A{index} = lazy(() => import('./a'));\nexport {{ A{index} as B{index} }};\nexport * from './b';"
        )
    });
    let exports = module(&exported, Tsx).exports;
    assert_eq!(
        (exports.by_name.len(), exports.star_re_export_sources.len()),
        (2 * COUNT, COUNT)
    );
    let comments = lines(COUNT, |_| "/** @type {import('./a').A} */".to_owned());
    assert_eq!(module(&format!("{comments}f();"), JavaScript).specifiers.len(), COUNT);
    let declared = lines(COUNT, |_| "declare module 'a' { import b from 'b'; }".to_owned());
    assert_eq!(module(&declared, TypeScript).specifiers.len(), COUNT);
}

/// Every call names every import of the functions of one name, so the names grow with the product of the two.
#[test]
fn names_of_many_functions_and_calls() {
    let functions = lines(3000, |index| format!("var load = () => import('./a{index}');"));
    let calls = lines(3000, |index| format!("const A{index} = lazy(load);"));
    assert!(names(&format!("{functions}{calls}")).len() < 200_000);
}

#[test]
fn a_surrogate_without_its_other_half() {
    let mut source: Vec<u16> = "import '".encode_utf16().collect();
    source.push(0xd800);
    source.extend("'; import A from './a'; /* ".encode_utf16());
    source.push(0xdfff);
    source.extend(" */ export default A;".encode_utf16());
    let module = read(&source, Tsx);
    assert!(!module.is_broken);
    assert_eq!(module.specifiers[0].0, [0xd800]);
    assert_eq!(module.exports.by_name.len(), 1);
}

/// The caller of these reads them in another way.
#[test]
fn broken_sources() {
    for source in [
        "const = ;",
        r"import A from '\u{zz}'",
        r"import('\xZZ')",
        r"import('\u{110000}')",
        "let t: typeof import('./a');\nconst = ;",
        "{{{",
    ] {
        assert!(module(source, TypeScript).is_broken, "{source}");
    }
    assert!(module("const a = <b />;", TypeScript).is_broken);
    assert!(!module("const a = <b />;", Tsx).is_broken);
    assert!(!module("const a = <b />;", JavaScript).is_broken);
}
