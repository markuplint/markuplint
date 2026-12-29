//! What a variable of the module is, for a function that has [`Outside::Variable`].

use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

use super::*;

/// The origins of the value of `a`, or nothing when nothing is said of it. It takes no more stack than the analysis asks for.
fn value_of_a(source: &str) -> Option<Vec<String>> {
    on_the_stack_for(source, || value_of_a_here(source))
}

fn value_of_a_here(source: &str) -> Option<Vec<String>> {
    let allocator = Allocator::default();
    let parsed = Source::from_str(source, SourceType::tsx(), &allocator).parse();
    assert!(parsed.diagnostics.is_empty(), "{:?}", parsed.diagnostics);
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    let scoping = semantic.scoping();
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let memory = Allocator::default();
    let a = scoping
        .get_binding(scoping.root_scope_id(), "a".into())
        .expect("a variable `a`");
    let function = analysis.variable(a, &memory)?.unwrap();
    Some(Writer::new(&function, scoping).all(function.returned()))
}

fn check(cases: &[(&str, &str)]) {
    for (source, expected) in cases {
        assert_eq!(
            value_of_a(source).map(|values| values.join("|")).as_deref(),
            Some(*expected),
            "{source}"
        );
    }
}

#[test]
fn has_an_object_that_is_only_read() {
    check(&[
        (
            "const a = { role: 'button' }; const C = () => <div {...a} />;",
            "{role='button'}",
        ),
        (
            "const a = { role: 'button' } as const; const C = () => <div {...a} />;",
            "{role='button'}",
        ),
        (
            "const a = { b: 'c' }; const C = () => <div d={a.b} e={a['b']} f={a}>{a.b}</div>;",
            "{b='c'}",
        ),
        (
            "const a = { b: 'c' }; const C = () => <div {...{ ...a, d: 1 }} />;",
            "{b='c'}",
        ),
        (
            "const a = { b: 'c' }; type A = typeof a; const C = (p: A) => <div {...a} />;",
            "{b='c'}",
        ),
        (
            "const a = { b: { c: 'd' } }; const C = () => <div {...a} />;",
            "{b={c='d'}}",
        ),
    ]);
}

#[test]
fn has_what_is_made_of_other_variables() {
    check(&[
        (
            "const b = 'x'; const a = { b, c: d }; const d = 1; <i {...a} />;",
            "{b=variable(b) c=variable(d)}",
        ),
        (
            "import b from 'b'; const a = { ...b, c: 'd' }; <i {...a} />;",
            "{...import(b).default c='d'}",
        ),
        ("const b = () => ({ c: 'd' }); const a = b(); <i {...a} />;", "{c='d'}"),
        ("var b = 1; const a = { b }; <i {...a} />;", "{b=variable(b)}"),
    ]);
}

#[test]
fn has_what_nothing_can_write_to_wherever_it_goes() {
    check(&[
        ("export const a = 'b';", "'b'"),
        ("const a = true; f(a); export { a };", "true"),
        ("export const a = <p>b</p>;", "<p>['b']"),
        ("const a = b ? 'p' : 'q'; f(a);", "'p'|'q'"),
        ("const a = !b || <p />; f(a);", "true|<p>"),
        ("const a = `b`; f(a);", "'b'"),
        ("const a = 'b' + 'c'; f(a);", "'bc'"),
        ("const a = !b; f(a);", "true|false"),
        ("const a = 1n; f(a);", "?"),
        ("const a = this;", "?"),
        ("const a = <></>; f(a);", "<>"),
    ]);
}

#[test]
fn says_nothing_of_what_can_become_something_else() {
    for source in [
        "let a = 'b';",
        "var a = 'b';",
        "const { a } = { a: 1 };",
        "const [a] = [1];",
        "function a() {}",
        "import a from 'a';",
        "export const a = { b: 1 };",
        "const a = { b: 1 }; export { a };",
        "const a = { b: 1 }; export default a;",
        "const a = { b: 1 }; a.b = 2;",
        "const a = { b: 1 }; a['b'] = 2;",
        "const a = { b: 1 }; a.b++;",
        "const a = { b: 1 }; delete a.b;",
        "const a = { b: 1 }; [a.b] = [2];",
        "const a = { b: 1 }; ({ c: a.b } = { c: 2 });",
        "const a = { b: 1 }; for (a.b of [2]);",
        "const a = { b: 1 }; for (a.b in {}) ;",
        "const a = { b: 1 }; const c = a; c.b = 2;",
        "const a = { b: 1 }; f(a);",
        "const a = { b: 1 }; f({ a });",
        "const a = { b: 1 }; (a as any).b = 2;",
        "const a = { b: { c: 1 } }; a.b.c = 2;",
        "const a = { b: { c: 1 } }; const d = { ...a }; d.b.c = 2;",
        "const a = { b() { this.c = 1; } }; a.b();",
        "const a = { b() { this.c = 1; } }; const d = a.b;",
        "const a = [<p />]; a.push(<q />);",
        "const a = { b: 1 }; { const C = () => { a.b = 2; }; }",
        // One use is enough, whatever the others are
        "const a = { b: 1 }; const C = () => <i {...a} />; a.b = 2;",
        "const a = { b: 1 }; a.b = 2; const C = () => <i {...a} />;",
        // So is one of the values that it can be
        "const a = b ? 'c' : { d: 1 }; f(a);",
        "const a = b ? { d: 1 } : 'c'; f(a);",
        "const a = b && { d: 1 }; f(a);",
        // Not looked into, although they only read
        "const a = [<p />]; const C = () => <ul>{a.map(b => b)}</ul>;",
        "const a = [<p />]; const C = () => <ul>{a[0]}</ul>;",
        "const a = { b: { c: 1 } }; const C = () => <i d={a.b} />;",
    ] {
        assert_eq!(value_of_a(source), None, "{source}");
    }
}

#[test]
fn has_a_list_that_is_only_in_an_element() {
    check(&[(
        "const a = [<p />, 'b']; const C = () => <ul>{a}</ul>;",
        "list(<p>, 'b')",
    )]);
}

#[test]
fn says_nothing_of_what_is_in_an_object_with_code_of_its_own() {
    check(&[
        (
            "const a = { b: 'c', get d() { this.b = 1; } }; const C = () => <i {...a} />;",
            "{...?}",
        ),
        (
            "const a = { b: 'c', get d() { return 1; } }; const C = () => <i {...a} />;",
            "{b='c' d=?}",
        ),
    ]);
}

#[test]
fn has_the_stack_for_a_value_that_is_nested_deeply() {
    let source = format!("const a = {}'b'{}; f(a);", "(".repeat(3000), ")".repeat(3000));
    assert_eq!(value_of_a(&source), Some(vec!["'b'".to_owned()]));
}
