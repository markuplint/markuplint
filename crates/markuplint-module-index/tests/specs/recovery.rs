//! What is still read of a source with a syntax error that the parser gives up at.

use std::{
    fmt::Write as _,
    time::{Duration, Instant},
};

use crate::{check_bindings, check_exports, check_specifiers, module};
use markuplint_module_index::Language::{JavaScript, Tsx, TypeScript};

const A: &str = "A = default of ./a (default)";
const B: &str = "B = default of ./b (default)";

#[test]
fn each_form_of_an_import() {
    for language in [JavaScript, Tsx, TypeScript] {
        for (import, expected) in [
            ("import A from './a'", &["A = default of ./a (default)"][..]),
            ("import { A } from './a'", &["A = A of ./a (named)"]),
            ("import { A as B } from './a'", &["B = A of ./a (named)"]),
            ("import * as A from './a'", &["A = * of ./a (namespace)"]),
            ("import defer * as A from './a'", &["A = * of ./a (namespace)"]),
            (
                "import A, { B } from './a'",
                &["A = default of ./a (default)", "B = B of ./a (named)"],
            ),
            ("import type { A } from './a'", &[]),
            ("import source A from './a'", &[]),
            ("import './a'", &[]),
            ("import $A from './a'", &["$A = default of ./a (default)"]),
            ("import 日本 from './a'", &["日本 = default of ./a (default)"]),
            (
                "import {\n A, // c, d\n B } from './a'",
                &["A = A of ./a (named)", "B = B of ./a (named)"],
            ),
            (
                "import {\nA,\nB,\n} from './a'",
                &["A = A of ./a (named)", "B = B of ./a (named)"],
            ),
            ("const A = lazy(() => import('./a'))", &["A = default of ./a (dynamic)"]),
            (
                "const A = defineAsyncComponent({\n  loader: () => import('./a'),\n})",
                &["A = default of ./a (dynamic)"],
            ),
        ] {
            for source in [
                format!("{import}\nconst = ;"),
                format!("const = ;\n{import}"),
                format!("{import}\nfoo("),
                format!("foo(\n{import}"),
                format!("{import}\nconst x = "),
                format!("{import}\nconst x = 'é"),
                format!("  {import}\n  const = ;\n"),
            ] {
                check_bindings(language, &[(import, &source, expected)]);
            }
        }
    }
}

#[test]
fn a_statement_with_the_error() {
    check_bindings(
        Tsx,
        &[
            (
                "in a function",
                "import A from './a';\nfunction f() {\n  const = ;\n}\nimport B from './b';",
                &[A, B],
            ),
            (
                "in a function, on several lines",
                "import A from './a';\nfunction f() {\n  const = ;\n  if (;\n  g();\n}\nimport B from './b';",
                &[A, B],
            ),
            (
                "whose rest is read, for a loader next to it",
                "const o = {\n  a: lazy(() => import('./a')),\n  b: = ,\n};",
                &["* = * of ./a (dynamic)"],
            ),
            (
                "that is not closed",
                "import A from './a';\nfunction f() {\n  if (a) {\n}\nimport B from './b';",
                &[A, B],
            ),
            (
                "with JSX",
                "import A from './a';\nconst r = <><A /></>;\nconst s = <p>it's</p>;\nconst t = <A><;\nimport B from './b';",
                &[A, B],
            ),
            ("that is an import", "import A from ;\nimport B from './b';", &[B]),
            (
                "that is an import without its end",
                "import { A, \nimport B from './b';",
                &[B],
            ),
            (
                "whose rest looks as if it went on with the one before",
                "import A from './a';\nconst x = a\n`${b}`\nconst = ;\nconst y = a\n(1;",
                &[A],
            ),
            (
                "that is left of a template literal",
                "import A from './a';\nimport B from './b';\n`);\n`);",
                &[A, B],
            ),
            (
                "that can be a name by itself",
                "import A from './a';\nlet\nlet b;\nawait\nimport B from './b';",
                &[A, B],
            ),
            (
                "after a line for the shell",
                "#!/usr/bin/env node\nimport A from './a';\nconst = ;",
                &[A],
            ),
            (
                "on Windows",
                "import A from './a';\r\nconst = ;\r\nimport B from './b';",
                &[A, B],
            ),
        ],
    );
}

/// The lines are no statements, though they start like some.
#[test]
fn text_that_is_not_indented() {
    check_bindings(
        TypeScript,
        &[
            (
                "a comment",
                "/*\nimport X from './x';\n*/\nimport A from './a';\nconst = ;",
                &[A],
            ),
            (
                "a template literal",
                "const css = `\nimport X from './x';\n`;\nimport A from './a';\nconst = ;",
                &[A],
            ),
            (
                "the body of a function",
                "function f() {\nconst A = lazy(() => import('./x'));\nreturn A;\n}\nimport A from './a';\nconst = ;",
                &["A = default of ./x (dynamic)", A],
            ),
        ],
    );
}

#[test]
fn what_goes_on_on_a_line_that_is_not_indented() {
    let source = "export {\n  A\n}\nfrom './a';\nconst = ;\nexport { B }\nfrom './b';";
    check_exports(TypeScript, &[("a re-export", source, &["A: A of ./a", "B: B of ./b"])]);
    let source = "if (a) {\n}\nelse {\n  A = lazy(() => import('./a'));\n}\nconst = ;\nlet A;";
    assert_eq!(module(source, TypeScript).specifiers.len(), 1);
}

#[test]
fn types_in_comments() {
    let source = "/** @type {import('./a').A} */\nconst a = f();\nconst = ;\n/** @import { B } from './b' */\nf();";
    check_specifiers(JavaScript, &[("of the statement after them", source, &["./a", "./b"])]);
}

#[test]
fn exports_and_registrations() {
    check_exports(
        TypeScript,
        &[(
            "a barrel",
            "export { A } from './a';\nexport { default as B } from './b';\nconst = ;\nexport * from './c';",
            &["A: A of ./a", "B: default of ./b", "* of ./c"],
        )],
    );
    let source = "import A from './a';\nexport default {\n  components: { A },\n  data() {\n    const = ;\n  },\n};";
    let given = module(source, TypeScript);
    assert_eq!((given.is_broken, given.registrations.len()), (true, 1));
}

#[test]
fn what_is_no_script() {
    check_bindings(
        TypeScript,
        &[
            ("markdown", "# Hello World\nSome markdown content", &[]),
            ("an escape that is none", r"import A from '\u{zz}'", &[]),
            ("a string without its end", "import('./a", &[]),
            ("a line break only", "\n", &[]),
        ],
    );
}

/// Each of these is parsed again and again when the ends of the statements are looked for.
#[test]
fn long_sources() {
    let mut lines = String::new();
    for index in 0..5_000 {
        let _ = writeln!(lines, "const a{index} = lazy(() => import('./a{index}'));");
    }
    for (name, source, least) in [
        ("an error at the end", format!("{lines}const = ;"), 5_000),
        ("one at the start", format!("const = ;\n{lines}"), 5_000),
        ("a comment without its end", format!("/*\n{lines}"), 0),
        ("a template literal without its end", format!("const a = `\n{lines}"), 0),
        ("a function without its end", format!("function f() {{\n{lines}"), 0),
        ("an error in each line", "const = ;\n".repeat(5_000), 0),
        ("an open bracket in each line", "f(\n".repeat(5_000), 0),
        ("an open brace in each line", "{\n".repeat(5_000), 0),
        (
            "a statement that goes on in each line",
            format!("const = ;\nif (a) {{\n}}\n{}", "else if (a) {\n}\n".repeat(2_000)),
            0,
        ),
    ] {
        let start = Instant::now();
        let given = module(&source, TypeScript);
        let time = start.elapsed();
        assert!(given.is_broken && given.bindings.len() >= least, "{name}");
        println!("{name}: {time:?}, {} bindings", given.bindings.len());
        assert!(time < Duration::from_secs(10), "{name}: {time:?}");
    }
}
