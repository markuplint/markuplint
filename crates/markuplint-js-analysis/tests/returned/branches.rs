//! Which branch of an expression gives its value.

use super::returned;

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (expression, values) in expected {
        let source = format!("function A(p) {{ return {expression}; }}");
        assert_eq!(returned(&source), values, "{expression}");
    }
}

#[test]
fn has_what_is_left_of_the_left_side() {
    check([
        ("p.a > 0 && <b />", &["false", "<b>"]),
        ("!p.a && <b />", &["false", "<b>"]),
        ("!!p.a && <b />", &["false", "<b>"]),
        ("p.a === p.b && <b />", &["false", "<b>"]),
        ("p.a != null && <b />", &["false", "<b>"]),
        ("'a' in p && <b />", &["false", "<b>"]),
        ("p instanceof Date && <b />", &["false", "<b>"]),
        ("Boolean(p.a) && <b />", &["false", "<b>"]),
        ("p.a && <b />", &["param0.a", "<b>"]),
        ("p.a > 0 || <b />", &["true", "<b>"]),
        ("!p.a ?? <b />", &["true", "false"]),
        ("void 0 ?? <b />", &["<b>"]),
        ("(p.a ? null : <a />) ?? <b />", &["<a>", "<b>"]),
        ("(p.a ? null : <a />) || <b />", &["<a>", "<b>"]),
        ("(p.a ? null : <a />) && <b />", &["null", "<b>"]),
        ("(p.a ? '' : 'a') || <b />", &["'a'", "<b>"]),
        ("(p.a > 0 && p.b > 0) || <b />", &["true", "<b>"]),
    ]);
}

#[test]
fn leaves_out_a_side_that_never_gives_the_value() {
    check([
        ("<a /> && <b />", &["<b>"]),
        ("<a /> || <b />", &["<a>"]),
        ("<a /> ?? <b />", &["<a>"]),
        ("null && <b />", &["null"]),
        ("'' || <b />", &["<b>"]),
        ("'' ?? <b />", &["''"]),
        ("0 || <b />", &["<b>"]),
        ("1 && <b />", &["<b>"]),
        ("true ? <a /> : <b />", &["<a>"]),
        ("'' ? <a /> : <b />", &["<b>"]),
        ("{} ? <a /> : <b />", &["<a>"]),
        ("[] ? <a /> : <b />", &["<a>"]),
        ("(() => {}) ? <a /> : <b />", &["<a>"]),
        ("!<i /> ? <a /> : <b />", &["<b>"]),
        ("p.a ? <a /> : <b />", &["<a>", "<b>"]),
    ]);
}

#[test]
fn has_the_default_of_a_value_that_can_be_undefined() {
    for (source, expected) in [
        (
            "function A({ a = <a /> }) { return a; }",
            ["<a>", "param0.a"].as_slice(),
        ),
        (
            "function A(p) { const { a = <a /> } = { a: <b /> }; return a; }",
            &["<b>"],
        ),
        (
            "function A(p) { const { a = <a /> } = { a: null }; return a; }",
            &["null"],
        ),
        (
            "function A(p) { const { a = <a /> } = { a: undefined }; return a; }",
            &["<a>"],
        ),
        ("function A(p) { const { a = <a /> } = {}; return a; }", &["<a>"]),
        (
            "function A(p) { const { a = <a /> } = { a: p.a ? <b /> : undefined }; return a; }",
            &["<a>", "<b>"],
        ),
    ] {
        assert_eq!(returned(source), expected, "{source}");
    }
}

#[test]
fn has_each_value_that_a_loop_can_leave() {
    for (body, expected) in [
        (
            "let x = null; while (p.a()) { x = x || <a />; } return x;",
            ["null", "<a>"].as_slice(),
        ),
        (
            "let x = <a />; while (p.a()) { x = x && <b />; } return x;",
            &["<a>", "<b>"],
        ),
        (
            "let x = true; while (p.a()) { x = !x; } return x ? <a /> : <b />;",
            &["<a>", "<b>"],
        ),
        (
            "let x; while (p.a()) { if (x === undefined) x = <a />; else x = <b />; } return x;",
            &["undefined", "<a>", "<b>"],
        ),
    ] {
        assert_eq!(returned(&format!("function A(p) {{ {body} }}")), expected, "{body}");
    }
}

#[test]
fn compares_with_a_literal_on_either_side() {
    for test in ["null === a", "a === null"] {
        assert_eq!(
            returned(&format!(
                "function A(p) {{ const a = <i />; return {test} ? <b /> : <c />; }}"
            )),
            ["<c>"],
            "{test}"
        );
        assert_eq!(
            returned(&format!(
                "function A(p) {{ const a = p.x ? null : {{ b: 1 }}; return {test} ? <b /> : <c />; }}"
            )),
            ["<b>", "<c>"],
            "{test}"
        );
    }
}
