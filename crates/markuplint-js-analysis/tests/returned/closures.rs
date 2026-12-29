use super::returned;

/// What a function with the parameter `p` returns that starts with `let x = <a />;`, goes on with `body` and ends with
/// `return x;`.
fn variable_after(body: &str) -> Vec<String> {
    returned(&format!("function A(p) {{ let x = <a />; {body} return x; }}"))
}

#[test]
fn has_what_a_closure_writes() {
    for body in [
        "const f = () => { x = <b />; }; f();",
        "function f() { x = <b />; } p.f(f);",
        "p.f(f); function f() { x = <b />; }",
        "if (p.a) { p.f(f); function f() { x = <b />; } }",
        "switch (p.a) { case 1: p.f(f); function f() { x = <b />; } }",
        "switch (p.a) { case 1: p.f(f); break; case 2: function f() { x = <b />; } }",
        "p.f(function () { x = <b />; });",
        "const f = () => () => { x = <b />; }; f()();",
        "const f = (y = (x = <b />)) => {};",
        "const f = () => { try { p.f(); } catch { x = <b />; } };",
        "const o = { f() { x = <b />; } }; o.f();",
        "const o = { get y() { return (x = <b />); } }; o.y;",
        "class B { f() { x = <b />; } } new B().f();",
        "class B { y = (x = <b />); } new B();",
        "class B { static { x = <b />; } }",
        "class B { static y = (x = <b />); }",
        "class B { static accessor y = (x = <b />); }",
    ] {
        assert_eq!(variable_after(body), ["<a>", "<b>"], "{body}");
    }
    for body in [
        "const f = () => { x += 1; };",
        "const f = () => { x++; };",
        "const f = () => { --x; };",
        "const f = () => { [x] = p.a; };",
        "const f = () => { [, ...x] = p.a; };",
        "const f = () => { ({ y: [x] } = p.a); };",
        "const f = () => { for (x of p.a) {} };",
        "const f = () => { for (x in p.a) {} };",
        "const f = () => { for ([x] of p.a) {} };",
        "const o = { set y(v) { x = v; } }; o.y = <b />;",
    ] {
        assert_eq!(variable_after(body), ["<a>", "?"], "{body}");
    }
    assert_eq!(variable_after("const f = () => { x ??= 1; };"), ["<a>", "1"]);
}

#[test]
fn has_the_property_that_a_closure_writes_to_a_variable() {
    assert_eq!(
        variable_after("const f = () => { ({ y: x } = p.a); };"),
        ["<a>", "param0.a.y"]
    );
    assert_eq!(variable_after("const f = () => { x = p.a; };"), ["<a>", "param0.a"]);
}

#[test]
fn has_each_value_of_a_variable_that_a_closure_writes() {
    // When it is called is not known
    assert_eq!(
        variable_after("const f = () => { x = <b />; }; x = null;"),
        ["<a>", "null", "<b>"]
    );
    assert_eq!(
        returned("function A(p) { const f = () => { p = <b />; }; return p; }"),
        ["param0", "<b>"]
    );
    assert_eq!(
        returned("function A(p) { try { p.f(); return null; } catch (x) { p.f(() => { x = <b />; }); return x; } }"),
        ["null", "?", "<b>"]
    );
    // The number is there when `f` is called, but not when it is made
    assert_eq!(
        returned("function A(p) { let x = p.a; let y; const f = () => { y = x; }; x++; f(); return y; }"),
        ["undefined", "param0.a", "?"]
    );
}

/// The caller of a generator can end it at each `yield`, with `return()` or `throw()`.
#[test]
fn has_what_a_generator_that_is_ended_at_a_yield_does() {
    for body in [
        "try { yield; y = p.c; } finally { x = y; }",
        "try { yield; y = p.c; } catch { x = y; }",
        "try { yield* p.d; y = p.c; } finally { x = y; }",
        "try { for (const z of p.d) { try { yield z; y = p.c; } finally { x = y; } } } catch {}",
    ] {
        assert_eq!(
            variable_after(&format!("p.f(function* () {{ let y = p.b; {body} }});")),
            ["<a>", "param0.c", "param0.b"],
            "{body}"
        );
    }
}

#[test]
fn keeps_the_order_of_the_writes_when_a_closure_only_reads() {
    for body in [
        "const f = () => x; x = <b />;",
        "x = <b />; const f = () => x;",
        "const f = () => () => <p>{x}</p>; x = <b />;",
        "function f() { return x; } x = <b />;",
    ] {
        assert_eq!(variable_after(body), ["<b>"], "{body}");
    }
    for parameters in ["p", "{ p }", "...p", "...[p]"] {
        assert_eq!(
            returned(&format!(
                "function A({parameters}) {{ p = null; const f = () => p; return p; }}"
            )),
            ["null"],
            "{parameters}"
        );
    }
    // A variable that no closure reads is as it would be without them
    for update in ["i++", "++i", "i += 1"] {
        let body = format!("let i = 0; {update}; const f = () => x; if (i === 1) x = <b />; else x = <c />;");
        assert_eq!(variable_after(&body), ["<b>"], "{body}");
    }
}

#[test]
fn has_the_function_that_a_variable_with_its_name_starts_with() {
    // `f` is made before the other function, and is called after it
    assert_eq!(
        returned("function A(p, x) { let y = null; function f() { y = x; } function x() {} f(); return y; }"),
        ["null", "param1", "function"]
    );
    assert_eq!(
        returned("function A() { var x; let y = null; function f() { y = x; } function x() {} f(); return y; }"),
        ["null", "undefined", "function"]
    );
}

#[test]
fn does_not_take_the_value_of_an_expression_for_a_variable() {
    for (expression, expected) in [
        ("(p.a = <i />) || x", ["<i>"].as_slice()),
        ("(p.a = x) ?? null", &["<a>", "<b>"]),
        ("p.a++ ? x : null", &["<a>", "<b>", "null"]),
    ] {
        let source = format!("function A(p) {{ let x = <a />; p.f(() => {{ x = <b />; }}); return {expression}; }}");
        assert_eq!(returned(&source), expected, "{expression}");
    }
}

#[test]
fn does_not_take_a_variable_of_the_closure_for_the_one_around_it() {
    for body in [
        "const f = () => { let x; x = <b />; };",
        "const f = () => { x = <b />; var x; };",
        "const f = x => { x = <b />; };",
        "const f = ({ y: [x] }) => { x = <b />; };",
        "const f = () => { for (let x of p.a) { x = <b />; } };",
        "const f = () => { try { p.f(); } catch (x) { x = <b />; } };",
        "const f = function x() { x = <b />; };",
        "const f = () => { class x {} x = <b />; };",
    ] {
        assert_eq!(variable_after(body), ["<a>"], "{body}");
    }
}

#[test]
fn has_what_the_code_of_a_class_does_where_the_class_is() {
    for body in [
        "class B { [(x = <b />)] = 1; }",
        "class B { [(x = <b />)]() {} }",
        "class B { accessor [(x = <b />)] = 1; }",
        "@(x = <b />) class B {}",
        "class B { @(x = <b />) y = 1; }",
        "class B { @(x = <b />) accessor y = 1; }",
        "class B { @(x = <b />) f() {} }",
        "class B { @(x = <b />) declare y: 1; }",
        "class B { f(@(x = <b />) y) {} }",
        "class B extends (x = <b />, p.C) {}",
        "p.f(class extends (x = <b />, p.C) {});",
    ] {
        assert_eq!(variable_after(body), ["<b>"], "{body}");
    }
}

#[test]
fn has_the_values_of_a_loop_variable_that_closures_read() {
    assert_eq!(
        returned(
            "function A(p) { for (let x = <a />; p.f(); x = <b />) { p.g(() => x); if (p.h()) return x; } return null; }"
        ),
        ["<a>", "<b>", "null"]
    );
    assert_eq!(
        returned(
            "function A(p) { let y = null; while (p.d()) { let x = p.a; if (p.b) x = p.c; const f = () => { y = x; }; f(); } return y; }"
        ),
        ["null", "param0.c", "param0.a"]
    );
}

#[test]
fn does_not_take_what_a_test_says_for_what_is_read_after_a_write() {
    super::assert_has([
        (
            "function A(p) { let x = <x />; const f = () => { x = null; }; if (x) { f(); const y = x; return y; } return <z />; }",
            "null",
        ),
        (
            "function A(p) { let x = <x />; const f = () => { x = null; }; let y = <b />; if (x) { f(); y = x; } return y; }",
            "null",
        ),
        (
            "function A(p) { let x = <x />; const f = () => { x = undefined; }; let y = <b />; if (x !== undefined) { f(); y = x; } return y; }",
            "undefined",
        ),
    ]);
}
