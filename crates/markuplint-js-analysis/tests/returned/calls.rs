//! What a function of the same file gives when it is called.

use super::{returned, returned_by};

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (body, values) in expected {
        assert_eq!(returned(&format!("function A(p) {{ {body} }}")), values, "{body}");
    }
}

#[test]
fn has_what_a_function_returns_for_the_arguments() {
    check([
        (
            "const wrap = x => <li>{x}</li>; return wrap(<p>a</p>);",
            &["<li>[<p>['a']]"],
        ),
        ("const f = () => <a />; return f();", &["<a>"]),
        ("return (() => <a />)();", &["<a>"]),
        ("return (function () { return <a />; })();", &["<a>"]),
        ("return f(); function f() { return <a />; }", &["<a>"]),
        ("const f = () => {}; return f();", &["undefined"]),
        ("const f = x => x; return f();", &["undefined"]),
        ("const f = x => x; return f(p.a);", &["param0.a"]),
        ("const f = (x = <a />) => x; return f();", &["<a>"]),
        ("const f = (x = <a />) => x; return f(<b />);", &["<b>"]),
        ("const f = ({ x }) => x; return f({ x: <b /> });", &["<b>"]),
        ("const f = (x, y) => y; return f(...p.a, <b />);", &["?"]),
        ("const f = x => x ? <a /> : <b />; return f(true);", &["<a>"]),
        (
            "const f = x => { if (x) return <a />; return <b />; }; return f(false);",
            &["<b>"],
        ),
        ("const f = x => x && <a />; return f(p.a > 0);", &["false", "<a>"]),
        (
            "const f = x => <i>{x}</i>; return <>{f(<a />)}{f(<b />)}</>;",
            &["<>[<i>[<a>]][<i>[<b>]]"],
        ),
        ("const { f } = { f: () => <a /> }; return f();", &["<a>"]),
        (
            "const f = p.a ? () => <a /> : () => <b />; return f();",
            &["<a>", "<b>"],
        ),
        ("const f = p.a || (() => <b />); return f();", &["<b>", "?"]),
        ("const f = x => () => x; return f(<a />)();", &["<a>"]),
        ("const f = () => { throw 1; }; return f();", &[]),
    ]);
}

#[test]
fn has_what_a_function_of_the_module_returns() {
    for (rest, expected) in [
        ("function f() { return <a />; }", ["<a>"].as_slice()),
        ("const f = () => <a />;", &["<a>"]),
        ("const f = function () { return <a />; } as F;", &["<a>"]),
        ("function f(): void; function f() { return <a />; }", &["<a>"]),
        ("const f = () => g(); const g = () => <a />;", &["<a>"]),
        ("const f = x => x;", &["param0"]),
        ("const f = () => <B />; const B = () => null;", &["<{variable(B)}>"]),
        ("let f = () => <a />; f = () => <b />;", &["?"]),
        ("const f = memo(() => <a />);", &["?"]),
        ("const { f } = p;", &["?"]),
        ("import { f } from 'f';", &["?"]),
        ("async function f() { return <a />; }", &["?"]),
        ("function* f() { return <a />; }", &["?"]),
        ("function f() { return this; }", &["?"]),
        ("function f() { return eval('1'); }", &["?"]),
        ("class f { constructor() { return <a />; } }", &["?"]),
    ] {
        assert_eq!(
            returned(&format!("function A(p) {{ return f(p); }} {rest}")),
            expected,
            "{rest}"
        );
    }
}

#[test]
fn does_not_guess_what_other_calls_give() {
    check([
        // The object is the `this` of the method, which can write to it
        ("const a = { f: () => <a /> }; return a.f();", &["?"]),
        ("return createPortal(<div />, document.body);", &["?"]),
        ("return p.t.rich('a', { b: x => <b>{x}</b> });", &["?"]),
        ("return new (function () { return <a />; })();", &["?"]),
        ("return p.f(<a />);", &["?"]),
        ("return f`a`; function f() { return <a />; }", &["?"]),
        ("const f = async () => <a />; return f();", &["?"]),
    ]);
}

#[test]
fn ends_for_a_function_that_calls_itself() {
    check([
        ("return A(p);", &["?"]),
        ("const f = x => p.a ? <a /> : f(x); return f(p);", &["<a>", "?"]),
        (
            "const f = x => x ? g(x) : <a />; const g = x => x ? f(x) : <b />; return f(p);",
            &["?", "<b>", "<a>"],
        ),
        ("const f = x => x(x); return f(f);", &["?"]),
    ]);
}

#[test]
fn does_not_take_the_values_of_one_call_for_those_of_another() {
    check([
        (
            "let x = null; const f = v => { if (v) x = v; return x; }; f(<a />); return f(null);",
            &["null", "?"],
        ),
        (
            "const f = () => ({}); const a = f(); const b = f(); a.c = true; return <i {...b} />;",
            &["<i ...{}>"],
        ),
        (
            "const f = () => ({}); const a = f(); a.c = true; return <i {...a} />;",
            &["<i ...{...?}>"],
        ),
    ]);
}

#[test]
fn has_the_object_that_a_function_returns() {
    check([
        (
            "const f = () => ({ role: 'link' }); return <i {...f()} />;",
            &["<i ...{role='link'}>"],
        ),
        (
            "const f = x => ({ ...x, role: 'link' }); return <i {...f(p)} />;",
            &["<i ...{...param0 role='link'}>"],
        ),
        (
            "const f = () => { const a = {}; a.b = true; return a; }; return <i {...f()} />;",
            &["<i ...{...?}>"],
        ),
        (
            "const f = () => { const a = {}; p.g(a); return a; }; return <i {...f()} />;",
            &["<i ...{...?}>"],
        ),
        (
            "const f = () => { const a = {}; return { a }; }; const b = f(); b.a.c = true; return <i {...b.a} />;",
            &["<i ...{...?}>"],
        ),
        (
            "const f = () => { const a = {}; return { a }; }; const b = f(); p.g(b); return <i {...b.a} />;",
            &["<i ...?|undefined>"],
        ),
        ("return <i {...getProps()} />;", &["<i ...?>"]),
    ]);
}

#[test]
fn analyses_each_function_with_what_it_calls() {
    let source = "const f = x => <i>{x}</i>; const g = () => f(<a />); const h = () => f(<b />);";
    let result: Vec<_> = returned_by(source, 3)
        .into_iter()
        .map(|(_, values)| values.join("|"))
        .collect();
    assert_eq!(result, ["<i>[param0]", "<i>[<a>]", "<i>[<b>]"]);
}

#[test]
fn does_not_take_a_variable_of_a_pattern_for_the_function_that_it_is_taken_from() {
    assert_eq!(
        returned("function A(p) { return b(); } const { b } = function () { return <a />; };"),
        ["?"]
    );
}

#[test]
fn leaves_out_what_the_arguments_of_the_call_never_reach() {
    assert_eq!(
        returned(
            "function A(p) { const f = x => { if (x) { if (p.a) return <a />; return <b />; } return <c />; }; return f(null); }"
        ),
        ["<c>"]
    );
}

#[test]
fn does_not_call_what_is_no_function() {
    assert_eq!(
        returned("function A(p) { const f = p.x ? null : () => <a />; return f(); }"),
        ["<a>"]
    );
}
