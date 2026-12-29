//! What a value is made of that is not told.

use super::ingredients;

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (expression, values) in expected {
        let source = format!("function A(p) {{ return {expression}; }}");
        assert_eq!(ingredients(&source), values, "{expression}");
    }
}

#[test]
fn are_what_a_call_is_given() {
    check([
        ("f(p.a, <b />)", &["global(f)", "param0.a", "<b>"]),
        ("p.f(<b />)", &["param0", "param0.f", "<b>"]),
        ("f(p.a).g(<b />)", &["global(f)", "param0.a", "<b>"]),
        ("f(g(<b />))", &["global(f)", "global(g)", "<b>"]),
        ("new F(<b />)", &["global(F)", "<b>"]),
        ("f`a${<b />}`", &["global(f)", "<b>"]),
    ]);
}

#[test]
fn are_what_the_functions_return_that_a_call_is_given() {
    check([
        ("f(() => <b />)", &["<b>", "(global(f))"]),
        (
            "f(function () { if (p.a) return <a />; return <b />; })",
            &["<a>", "<b>", "(global(f))"],
        ),
        ("f({ g: () => <b /> }, [<i />])", &["global(f)", "<b>", "<i>"]),
    ]);
}

/// Those in parentheses are inputs: the call gives what the function makes of them.
#[test]
fn are_what_a_function_makes_of_what_a_call_is_given_beside_it() {
    check([
        (
            "f(p.a, b => b)",
            &["global(f)", "param0.a", "(global(f))", "(param0.a)"],
        ),
        (
            "p.a.b(b => b.c)",
            &["param0.a", "param0.a.b", "(param0.a)", "(param0.a.b)"],
        ),
        ("f(p.a).find(b => b.c)", &["global(f)", "param0.a"]),
        ("f(p.a, () => 'b')", &["'b'", "(global(f))", "(param0.a)"]),
        (
            "f(g(p.a, () => 'b'), () => 'c')",
            &["'c'", "(global(f))", "('b')", "(global(g))", "(param0.a)"],
        ),
        (
            "f(p.a, b => g(b, () => 'c'))",
            &["'c'", "(global(g))", "(global(f))", "(param0.a)"],
        ),
        (
            "f(p.a, (...b) => b[0])",
            &["global(f)", "param0.a", "(global(f))", "(param0.a)"],
        ),
        (
            "f(p.a, function g(b) { return f(b, g); })",
            &["global(f)", "param0.a", "(global(f))", "(param0.a)"],
        ),
        ("f(p.a, async b => b)", &["(global(f))", "(param0.a)"]),
    ]);
}

#[test]
fn are_not_the_props_of_an_element() {
    check([
        ("f(<b />).props.children", &[]),
        ("f(p.a, b => b.props.children)", &["(global(f))", "(param0.a)"]),
        ("f(<b />).a", &["global(f)", "<b>"]),
    ]);
}

#[test]
fn are_found_through_variables_and_branches() {
    for (body, expected) in [
        ("const a = f(<b />); return a;", ["global(f)", "<b>"].as_slice()),
        (
            "let a = f(<b />); if (p.a) { a = <i />; } return a;",
            &["global(f)", "<b>"],
        ),
        ("const g = x => f(x); return g(<b />);", &["global(f)", "<b>"]),
        ("const [a] = f(<b />); return a;", &["global(f)", "<b>"]),
        ("const [, ...a] = f(<b />); return a;", &["global(f)", "<b>"]),
        ("const [, ...a] = props.b; return a;", &["global(props).b"]),
        ("const { a } = f(<b />); return a.b;", &["global(f)", "<b>"]),
    ] {
        assert_eq!(ingredients(&format!("function A(p) {{ {body} }}")), expected, "{body}");
    }
}

#[test]
fn are_none_for_what_is_told() {
    check([
        ("<b />", &[]),
        ("p.a", &[]),
        ("p.a ? <a /> : 'b'", &[]),
        ("p.a && <a />", &[]),
    ]);
}

#[test]
fn end_for_a_value_that_is_made_of_itself() {
    assert_eq!(
        ingredients("function A(p) { let a = f(); while (p.a) { a = f(a, <b />); } return a; }"),
        ["global(f)", "<b>"]
    );
}

#[test]
fn are_what_a_changed_object_is_made_of() {
    for (body, expected) in [
        (
            "const a = { ...p.b, c: <b /> }; a.d = <i />; return a;",
            ["param0.b", "<b>"].as_slice(),
        ),
        ("const a = { ...p }; a.d = 1; return a;", &["param0"]),
        ("const a = { ...p }; delete a.d; return a;", &["param0"]),
        ("const a = { ...p }; if (p.b) a.d = 1; return a;", &["param0"]),
        ("const a = { ...p }; a.d = 1; return { ...a };", &["param0"]),
        ("const a = { ...p }; a.d = 1; return <b {...a} />;", &[]),
    ] {
        assert_eq!(ingredients(&format!("function A(p) {{ {body} }}")), expected, "{body}");
    }
}
