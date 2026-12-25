use super::returned;

/// Of each pair, the first is the body of a function with the parameter `p`, and the second what it returns, in any order.
fn check<const N: usize>(pairs: [(&str, &[&str]); N]) {
    for (body, expected) in pairs {
        let mut origins = returned(&format!("function A(p) {{ {body} }}"));
        origins.sort_unstable();
        let mut expected = expected.to_vec();
        expected.sort_unstable();
        assert_eq!(origins, expected, "{body}");
    }
}

#[test]
fn falls_through_to_the_next_case() {
    check([
        (
            "let x = <i />; switch (p.a) { case 1: x = <a />; case 2: return x; default: return null; }",
            &["<a>", "<i>", "null"],
        ),
        (
            "let x = <i />; switch (p.a) { default: x = <a />; case 1: return x; case 2: return <b />; }",
            &["<a>", "<i>", "<b>"],
        ),
        (
            "let x = <i />; switch (p.a) { case 1: x = <a />; break; case 2: x = <b />; } return x;",
            &["<a>", "<b>", "<i>"],
        ),
    ]);
}

#[test]
fn has_what_a_test_of_a_case_does() {
    check([(
        "let x = <i />; switch (p.a) { case 1: return x; case (x = <a />): return x; case 2: return x; }",
        &["<i>", "<a>", "undefined"],
    )]);
}

#[test]
fn has_a_variable_as_it_was_when_a_loop_does_not_run() {
    check([
        ("let x = <a />; while (p.f()) { x = <b />; } return x;", &["<a>", "<b>"]),
        (
            "let x = <a />; for (const y of p.list) { x = <b />; } return x;",
            &["<a>", "<b>"],
        ),
        (
            "let x = <a />; for (const y in p) { x = <b />; } return x;",
            &["<a>", "<b>"],
        ),
        ("let x = <a />; for (x of p.list) {} return x;", &["<a>", "?"]),
        ("let x = <a />; for (x in p) {} return x;", &["<a>", "?"]),
        ("let x = <a />; for ([x] of p.list) {} return x;", &["<a>", "?"]),
        (
            "for (const y of p.list) { return <a />; } return <b />;",
            &["<a>", "<b>"],
        ),
    ]);
}

#[test]
fn runs_a_loop_with_its_test_at_the_end_once_at_least() {
    check([
        ("let x = <a />; do { x = <b />; } while (p.f()); return x;", &["<b>"]),
        (
            "let x = <a />; do { if (p.f()) break; x = <b />; } while (p.g()); return x;",
            &["<a>", "<b>"],
        ),
    ]);
}

#[test]
fn has_what_one_pass_of_a_loop_leaves_for_the_next() {
    check([
        (
            "let x = <a />, y = null; while (p.f()) { y = x; x = <b />; } return y;",
            &["null", "<a>", "<b>"],
        ),
        (
            "let x = null; for (const y of p.list) { x = <b>{x}</b>; } return x;",
            &["null", "<b>[null|<b>[…]]"],
        ),
    ]);
}

#[test]
fn goes_on_and_ends_where_the_statement_says() {
    check([
        (
            "let x = <a />; for (const y of p.list) { if (y) continue; x = <b />; } return x;",
            &["<a>", "<b>"],
        ),
        (
            "let x = <a />; for (const y of p.list) { x = <b />; if (y) break; x = <i />; } return x;",
            &["<a>", "<b>", "<i>"],
        ),
        ("a: { if (p.a) break a; return <b />; } return <i />;", &["<b>", "<i>"]),
        (
            "while (p.f()) { do { break; } while (p.g()); return <b />; } return null;",
            &["<b>", "null"],
        ),
        (
            "while (p.f()) { switch (p.a) { default: break; } return <b />; } return null;",
            &["<b>", "null"],
        ),
        (
            "let x = <a />; a: do { do { x = <b />; if (p.f()) continue a; return <i />; } while (p.g()); } while (p.h()); return x;",
            &["<i>", "<b>"],
        ),
        (
            "let x = <a />; a: b: for (const y of p.list) { x = <b />; if (y) continue a; return <i />; } return x;",
            &["<i>", "<a>", "<b>"],
        ),
    ]);
}

#[test]
fn has_a_variable_as_it_was_before_what_throws() {
    check([
        (
            "let x = <a />; try { p.f(); x = <b />; } catch { return x; } return null;",
            &["<a>", "<b>", "null"],
        ),
        (
            "let x = <a />; try { x = p.f(); } catch { return x; } return null;",
            &["<a>", "?", "null"],
        ),
        (
            "let x = <a />; try { [x] = p.f; } catch { return x; } return null;",
            &["<a>", "?", "null"],
        ),
        (
            "let x = <a />; try { ({ x } = p.f()); } catch { return x; } return null;",
            &["<a>", "?.x", "null"],
        ),
    ]);
}

#[test]
fn throws_in_a_pattern_without_items() {
    for pattern in [
        "const {} = null;",
        "const [] = null;",
        "const [,] = null;",
        "({} = null);",
        "[] = null;",
        "[,] = null;",
    ] {
        assert_eq!(
            returned(&format!(
                "function A() {{ let x = <a />; try {{ {pattern} x = null; }} catch {{ return x; }} return x; }}"
            )),
            ["null", "<a>"],
            "{pattern}"
        );
    }
    // The first `catch` has nothing else that can throw
    for pattern in ["{}", "[]", "[,]"] {
        let body = format!(
            "let x = <a />; try {{ try {{ x = <b />; }} catch ({pattern}) {{}} }} catch {{ return x; }} return null;"
        );
        check([(&body, &["<a>", "<b>", "null"] as &[&str])]);
    }
}

#[test]
fn returns_what_the_finally_does_when_it_does() {
    check([
        ("try { return <a />; } finally { p.f(); }", &["<a>"]),
        ("try { return <a />; } finally { return <b />; }", &["<b>"]),
        (
            "try { try { return <a />; } finally { return <b />; } } finally { p.f(); }",
            &["<b>"],
        ),
        (
            "for (const y of p.list) { try { return <a />; } finally { break; } } return <b />;",
            &["<b>"],
        ),
        (
            "a: { try { return <a />; } finally { if (p.f()) break a; } } return <b />;",
            &["<a>", "<b>"],
        ),
    ]);
}

#[test]
fn returns_the_value_from_before_the_finally() {
    check([("let x = <a />; try { return x; } finally { x = <b />; }", &["<a>"])]);
}

#[test]
fn runs_the_finally_on_each_way_out() {
    check([
        (
            "let x = <a />; try { p.f(); } catch { return <i />; } finally { x = <b />; } return x;",
            &["<i>", "<b>"],
        ),
        (
            "let x = <a />; for (const y of p.list) { try { if (y) continue; break; } finally { x = <b />; } } return x;",
            &["<a>", "<b>"],
        ),
        (
            "let x = <a />; try { try { p.f(); } finally { x = <b />; } } catch { return x; } return null;",
            // To make an element is a call, which can throw too
            &["<a>", "<b>", "null"],
        ),
        (
            "let x = <a />; a: for (const y of p.a) { try { for (const z of y) continue a; return null; } finally { x = <b />; } } return x;",
            &["null", "<a>", "<b>"],
        ),
        (
            "let x = <a />; a: { try { for (const y of p.a) break a; return null; } finally { x = <b />; } } return x;",
            &["null", "<b>"],
        ),
    ]);
}

#[test]
fn does_not_run_the_finally_for_a_jump_inside_the_try() {
    for statement in [
        "for (const y of p.a) { if (y) break; }",
        "for (const y of p.a) { if (y) continue; p.f(); }",
        "a: for (const y of p.a) { for (const z of y) continue a; }",
        "a: { if (p.a) break a; }",
        "switch (p.a) { case 1: break; }",
    ] {
        let body = format!("let x = <a />; try {{ {statement} return x; }} finally {{ x = <b />; }}");
        check([(&body, &["<a>"] as &[&str])]);
    }
}

/// Leaving a `for…of` calls `return()` of the iterator, which can throw. Only a `catch` around the loop sees that, with what
/// the loop has done by then.
#[test]
fn closes_the_iterator_of_a_loop_that_is_left() {
    let inner = "try { x = <b />; } catch {}";
    for (statement, after) in [
        ("for (const y of p.list) { INNER break; }", "return null;"),
        ("for (const y of p.list) { INNER return null; }", "return null;"),
        ("a: { for (const y of p.list) { INNER break a; } }", "return null;"),
        (
            "for (const y of p.list) { INNER if (y) break; return null; }",
            "return null;",
        ),
        // The `finally` inside runs before, and that outside after
        (
            "for (const y of p.list) { try { INNER break; } finally {} }",
            "return null;",
        ),
        (
            "for (const y of p.list) { try { break; } finally { INNER } }",
            "return null;",
        ),
        (
            "try { for (const y of p.list) { INNER break; } } finally {}",
            "return null;",
        ),
        // With a list of one item, this loop is left by its first pass
        (
            "a: for (const z of [1]) { for (const y of p.list) { INNER continue a; } }",
            "return null;",
        ),
    ] {
        let statement = statement.replace("INNER", inner);
        let body = format!("let x = <a />; try {{ {statement} }} catch {{ return x; }} {after}");
        check([(&body, &["<a>", "<b>", "null"] as &[&str])]);
    }
}

#[test]
fn closes_the_iterator_of_an_asynchronous_loop_that_is_left() {
    let mut returned = returned(
        "async function A(p) { let x = <a />; try { for await (const y of p.list) { try { x = <b />; } catch {} break; } } catch { return x; } return null; }",
    );
    returned.sort_unstable();
    assert_eq!(returned, ["<a>", "<b>", "null"]);
}

#[test]
fn has_nothing_to_close_for_a_loop_without_an_iterator() {
    for start in ["for (;;)", "while (p.f())", "for (const y in p)"] {
        let body = format!(
            "let x = <a />; try {{ {start} {{ try {{ x = <b />; }} catch {{}} break; }} }} catch {{ return x; }} return null;"
        );
        check([(&body, &["<a>", "null"] as &[&str])]);
    }
}

/// The end of the block disposes of what it declares with `using`, and that can throw.
#[test]
fn disposes_of_what_using_declares() {
    let inner = "try { x = <b />; } catch {}";
    for statement in [
        "{ using y = p.a; INNER }",
        "using y = p.a; INNER",
        "for (using y of p.list) { INNER break; }",
        "for (using y of p.list) { INNER return null; }",
        "for (using y = p.a; ;) { INNER break; }",
        "for (using y = p.a; ;) { INNER return null; }",
        "a: for (;;) { using y = p.a; INNER break a; }",
        "do { using y = p.a; INNER continue; } while (null);",
    ] {
        let statement = statement.replace("INNER", inner);
        for source in [
            format!("function A(p) {{ let x = <a />; try {{ {statement} }} catch {{ return x; }} return null; }}"),
            format!(
                "async function A(p) {{ let x = <a />; try {{ {} }} catch {{ return x; }} return null; }}",
                statement.replace("using", "await using")
            ),
        ] {
            let mut origins = returned(&source);
            origins.sort_unstable();
            assert_eq!(origins, ["<a>", "<b>", "null"], "{source}");
        }
    }
}

#[test]
fn disposes_of_the_item_of_a_loop_after_each_pass() {
    check([(
        "let x = <a />; try { for (using y of p.list) { try { x = <b />; } catch {} if (y) continue; } x = null; } catch { return x; } return x;",
        &["<a>", "<b>", "null"],
    )]);
}

#[test]
fn has_the_variables_as_they_were_when_a_constructor_has_no_this_yet() {
    // `this` throws before `super()`
    let returned = |body: &str| returned(&format!("class A extends B {{ constructor() {{ {body} }} }}"));
    assert_eq!(
        returned("try { this; return null; } catch { return <a />; }"),
        ["null", "<a>"]
    );
    assert_eq!(
        returned("let x = <a />; try { x = this; } catch {} return x;"),
        ["this", "<a>"]
    );
}

#[test]
fn has_the_variables_as_they_were_when_an_assignment_to_a_constant_throws() {
    check([(
        "const c = 1; let x = <a />; try { c = 2; x = null; } catch { return x; } return x;",
        &["<a>", "null"],
    )]);
}

#[test]
fn does_not_return_what_is_thrown() {
    check([("if (p.a) throw <a />; return <b />;", &["<b>"]), ("throw <a />;", &[])]);
}

#[test]
fn does_not_take_the_return_of_a_function_inside_for_its_own() {
    check([
        (
            "const f = () => { return <b />; }; function g() { return <i />; } return <a />;",
            &["<a>"],
        ),
        (
            "const o = { f() { return <b />; }, get g() { return <i />; } }; return <a />;",
            &["<a>"],
        ),
        (
            "class B { f() { return <b />; } static { p.f(() => { return <i />; }); } } return <a />;",
            &["<a>"],
        ),
    ]);
}

#[test]
fn has_what_only_one_side_of_an_expression_does() {
    check([
        ("let x = <a />; p.a && (x = <b />); return x;", &["<a>", "<b>"]),
        (
            "let x = <a />; p.a ? (x = <b />) : (x = <i />); return x;",
            &["<b>", "<i>"],
        ),
        ("let x = <a />; p.f?.(x = <b />); return x;", &["<a>", "<b>"]),
        ("let x = <a />; delete p?.[(x = <b />)]; return x;", &["<a>", "<b>"]),
        ("let x = <a />; delete p?.a[(x = <b />)]; return x;", &["<a>", "<b>"]),
        ("let x = <a />; delete p?.a![(x = <b />)]!; return x;", &["<a>", "<b>"]),
        ("return delete p?.a;", &["?"]),
        ("let x = p.a; x ??= <b />; return x;", &["param0.a", "<b>"]),
        ("let x = p.a; x ||= <b />; return x;", &["param0.a", "<b>"]),
        ("return p?.a;", &["param0.a", "undefined"]),
    ]);
}

#[test]
fn evaluates_the_parts_of_an_expression_in_their_order() {
    check([
        (
            "let x = <a />; return <p>{x}{x = <b />}{x}</p>;",
            &["<p>[<a>][<b>][<b>]"],
        ),
        (
            "let x = <a />; return <p a={x} b={(x = <b />, x)} {...x} />;",
            &["<p a=<a> b=<b> ...<b>>"],
        ),
    ]);
}

#[test]
fn has_what_is_evaluated_for_a_value_that_it_does_not_know() {
    for value in [
        "import((x = <b />));",
        "import('a', (x = <b />));",
        "enum B { c = (x = <b />, 1) }",
        "new p.B((x = <b />));",
        "p.f`${x = <b />}`;",
        "typeof (x = <b />);",
        "p[(x = <b />)]++;",
        "delete p[(x = <b />)];",
        "delete p.f((x = <b />))?.a;",
        "delete (x = <b />);",
    ] {
        let body = format!("let x = <a />; {value} return x;");
        check([(&body, &["<b>"] as &[&str])]);
    }
}

#[test]
fn does_not_run_what_is_only_declared() {
    for declaration in [
        "declare enum B { c = (x = <b />, 1) }",
        "declare namespace B { const c: 1; }",
        "declare class B extends (x = <b />, p.C) {}",
        "declare class B { [(x = <b />)]: 1; }",
        "class B { declare [(x = <b />)]: 1; }",
        "class B { [(x = <b />)](): void; }",
        "abstract class B { abstract [(x = <b />)]: 1; }",
        "abstract class B { abstract [(x = <b />)](): void; }",
        "abstract class B { abstract accessor [(x = <b />)]: 1; }",
    ] {
        let body = format!("let x = <a />; {declaration} return x;");
        check([(&body, &["<a>"] as &[&str])]);
    }
}
