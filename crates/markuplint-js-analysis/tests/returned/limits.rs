use oxc_span::SourceType;

use super::{on_the_stack_for, returned, returned_by, returned_here, returned_in};

const EVAL: &str = "The 'eval' function is not supported";
const ARGUMENTS: &str = "Implicit 'arguments' is not supported";
const AROUND: &str = "What is around the function can give another meaning to the names in it";
const FUNCTION_IN_BLOCK: &str = "A function in a block is not supported when it is seen outside";
const FUNCTION_AS_STATEMENT: &str = "A function in the place of a statement is not supported";

fn has_result(source: &str) -> bool {
    let returned = returned(source).concat();
    !returned.starts_with("unsupported: ") && !returned.starts_with("broken: ")
}

fn unsupported(reason: &str) -> Vec<String> {
    vec![format!("unsupported: {reason}")]
}

#[test]
fn says_what_is_not_supported() {
    for (source, reason) in [
        (
            "function A(p) { with (p) { return a; } }",
            "JavaScript 'with' syntax is not supported",
        ),
        ("function A(p) { eval('p = 1'); return p; }", EVAL),
        // Whatever variable has the name, its value can be the real one
        ("function A(p, eval) { eval('p = 1'); return p; }", EVAL),
        (
            "var eval = globalThis.eval; function A(p) { eval('p = 1'); return p; }",
            EVAL,
        ),
        // The object is there under this name, and `var` leaves it there
        (
            "function A(x) { var arguments; arguments[0] = <a />; return x; }",
            ARGUMENTS,
        ),
        (
            "function A(x) { for (var arguments of x); return arguments; }",
            ARGUMENTS,
        ),
        (
            "let arguments; function A(x) { arguments[0] = <a />; return x; }",
            ARGUMENTS,
        ),
        // In a script, a write to `arguments` is one to the parameters
        ("function A(x) { arguments[0] = <a />; return x; }", ARGUMENTS),
        (
            "function A(x) { const f = () => { arguments[0] = <a />; }; return x; }",
            ARGUMENTS,
        ),
        // They are those of the function around it, which is not in strict mode
        (
            "function A(x) { const f = () => { 'use strict'; arguments[0] = <a />; }; return x; }",
            ARGUMENTS,
        ),
        // There, a function in a block is a variable of the function around it too
        ("function A(p) { { function f() {} } return f; }", FUNCTION_IN_BLOCK),
        (
            "function A(p) { { function f() {} } return () => f; }",
            FUNCTION_IN_BLOCK,
        ),
        ("function A(f) { { function f() {} } return f; }", FUNCTION_IN_BLOCK),
        // The parameter of a `catch` has the name in between, and has no part in this
        (
            "function A(p) { var f = <a />; try { p(); } catch (f) { { function f() {} } } return f; }",
            FUNCTION_IN_BLOCK,
        ),
        (
            "function A(p) { if (p.a) function f() {} return f; }",
            FUNCTION_AS_STATEMENT,
        ),
        ("function A(p) { a: function f() {} return f; }", FUNCTION_AS_STATEMENT),
        (
            "function A(p) { for (var x = <a /> in p) {} return x; }",
            "A `for…in` with a first value is not supported",
        ),
        (
            "function A(p) { namespace N { export const x = 1; } return p; }",
            "A namespace in a function is not supported",
        ),
    ] {
        assert_eq!(returned(source), unsupported(reason), "{source}");
    }
}

#[test]
fn does_not_say_what_a_name_is_for_when_something_around_the_function_can_change_that() {
    let of_the_last = |around: &str, count: usize| {
        let source = format!("const x = <a />; {around}");
        returned_by(&source, count).pop().unwrap().1
    };
    for (around, count) in [
        ("with (o) { f = () => x; }", 1),
        ("function g() { eval('var x'); return () => x; }", 2),
        ("const g = () => { eval('var x'); return { f() { return x; } }; };", 2),
        (
            "namespace N { export const x = 1; } namespace N { export const f = () => x; }",
            1,
        ),
        (
            "declare namespace N { const x: 1; } namespace N { export const f = () => x; }",
            1,
        ),
        (
            "namespace N { export const x = 1; } namespace N { export namespace M { f = () => x; } }",
            1,
        ),
        ("enum E { x } enum E { y = (() => x)() }", 1),
        // Both of these become a function, so the variable is in there
        ("namespace N { eval('var x'); f = () => x; }", 1),
        ("enum E { y = eval('var x'), z = (() => x)() }", 1),
    ] {
        assert_eq!(of_the_last(around, count), unsupported(AROUND), "{around}");
    }
    for (around, count) in [
        ("{ f = () => x; }", 1),
        // It declares a property of the global object, and the `const` comes before that
        ("eval('var y'); f = () => x;", 1),
        ("namespace N { export const f = () => x; }", 1),
        ("class N { static x = 1; } namespace N { export const f = () => x; }", 1),
        ("interface N { x: 1 } namespace N { export const f = () => x; }", 1),
        ("enum E { y = (() => x)() }", 1),
    ] {
        assert_eq!(of_the_last(around, count), ["variable(x)"], "{around}");
    }
}

/// The function around the block has no result then, but this is about others.
#[test]
fn does_not_say_what_a_name_is_for_when_it_can_be_a_function_in_a_block_elsewhere() {
    let of_the_last = |source: &str| returned_by(source, usize::MAX).pop().unwrap().1;
    for source in [
        "function A() { { function f() {} } return () => f; }",
        "let f = <a />; function A() { { function f() {} } return () => f; }",
        "function A() { let f = <a />; return () => { { function f() {} } return () => f; }; }",
        "if (a) { function F() {} } function A() { return <F />; }",
        "switch (a) { case 1: function F() {} } function A() { return <F />; }",
    ] {
        assert_eq!(of_the_last(source), unsupported(FUNCTION_IN_BLOCK), "{source}");
    }
    for (source, expected) in [
        // In the block, the name is for that function, and in another function for something else
        ("function A() { { function f() {} (() => f); } }", "variable(f)"),
        (
            "function A() { { function f() {} } } function B() { return f; }",
            "global(f)",
        ),
        (
            "function A() { { function f() {} } return () => { let f = <a />; return f; }; }",
            "<a>",
        ),
        // Only strict mode, and other kinds of functions, have no variable around the block
        (
            "export function A() { { function f() {} } return () => f; }",
            "global(f)",
        ),
        (
            "function A() { 'use strict'; { function f() {} } return () => f; }",
            "global(f)",
        ),
        (
            "function A() { { async function f() {} } return () => f; }",
            "global(f)",
        ),
        ("function A() { { function* f() {} } return () => f; }", "global(f)"),
        ("function A() { { (function f() {}); } return () => f; }", "global(f)"),
    ] {
        assert_eq!(of_the_last(source), [expected], "{source}");
    }
}

#[test]
fn does_not_see_what_is_done_with_an_object_that_is_caught() {
    assert_eq!(
        returned("function A(p) { const a = { b: 1 }; try { throw a; } catch (e) { e.c = 1; } return <i {...a} />; }"),
        ["<i ...{b=1}>"]
    );
}

#[test]
fn does_not_see_a_write_through_a_second_way_to_the_props() {
    for (write, value, expected) in [
        ("const a = [props]; a[0][props.k] = 1;", "props.b", "?"),
        ("const a = [props]; a[0].b = 1;", "<p {...props} />", "<p ...param0>"),
        ("const f = a => { a.b = 1; }; f(props);", "props.b", "?"),
        ("g(props);", "props.b", "param0.b"),
    ] {
        assert_eq!(
            returned(&format!(
                "function A(props) {{ {write} return {value}; }} function g(a) {{ a.b = 1; }}"
            )),
            [expected],
            "{write}"
        );
    }
}

#[test]
fn supports_a_function_in_a_block_that_nothing_outside_refers_to() {
    assert_eq!(returned("function A(p) { { function f() {} } return p; }"), ["param0"]);
    // In a module there is no variable of the function around the block
    assert_eq!(
        returned("export function A(p) { { function f() {} } return f; }"),
        ["global(f)"]
    );
    // This name is for what is nearer
    assert_eq!(
        returned("function A(p) { { let f = <a />; { function f() {} } return f; } }"),
        ["<a>"]
    );
}

#[test]
fn supports_a_function_that_is_only_used_in_its_block_of_javascript() {
    let returned = |body: &str| {
        let source = format!("function A(p) {{ {body} }}");
        returned_in(SourceType::jsx().with_script(true), &source, 1)
            .swap_remove(0)
            .1
    };
    for body in [
        "{ function f() { return 1; } p.a = f(); } return <a />;",
        "if (p.a) { function f() {} f(); } return <a />;",
    ] {
        assert_eq!(returned(body), ["<a>"], "{body}");
    }
    // Outside of the block, the variable has no value when the block does not run
    for body in [
        "{ function f() {} } return f;",
        "if (p.a) { function f() {} } return f;",
        "switch (p.a) { case 1: function f() {} } return f;",
    ] {
        assert_eq!(returned(body), unsupported(FUNCTION_IN_BLOCK), "{body}");
    }
    for body in [
        "{ function f() {} f = <a />; } return f;",
        "{ function f() {} } f = <a />; return f;",
        "let f = <a />; { function f() {} } return f;",
        // Oxc takes this name for the one of the `let`
        "{ let f = <a />; { function f() {} return f; } }",
    ] {
        assert_eq!(returned(body), unsupported(FUNCTION_IN_BLOCK), "{body}");
    }
}

#[test]
fn has_the_stack_for_code_that_is_nested_deeply() {
    const DEPTH: usize = 1000;
    let expression = |before: &str, inner: &str, after: &str| {
        format!(
            "function A(p) {{ return {}{inner}{}; }}",
            before.repeat(DEPTH),
            after.repeat(DEPTH)
        )
    };
    let statement = |before: &str, after: &str| {
        format!(
            "function A(p) {{ {}p{} return p; }}",
            before.repeat(DEPTH),
            after.repeat(DEPTH)
        )
    };
    let sources = [
        expression("!", "p", ""),
        expression("", "p", "!"),
        expression("[", "p", "]"),
        expression("p(", "p", ")"),
        expression("", "p", "()"),
        expression("", "p", "+p"),
        expression("p=", "p", ""),
        expression("p=>", "p", ""),
        expression("(p,", "p", ")"),
        expression("p?p:", "p", ""),
        expression("(()=>", "p", ")()"),
        expression("<a>", "", "</a>"),
        expression("<a b=", "<i/>", "/>"),
        expression("class{a=", "p", "}"),
        // What these are is followed through each of them
        expression("({...", "{}", "})"),
        expression("({a:", "p", "}).a"),
        expression("[", "p", "].map(b=>b)"),
        expression("(b=>b)(", "p", ")"),
        statement("{", "}"),
        statement("if(p)", ";"),
        statement("for(;;)", ";"),
        statement("do ", ";while(p)"),
        statement("try{", "}catch{}"),
        statement("switch(p){case p:", "}"),
    ];
    for source in sources {
        assert!(has_result(&source), "{}", returned(&source).concat());
    }
}

#[test]
fn has_something_unknown_when_too_many_calls_are_in_each_other() {
    let chain_of = |length: usize| {
        let functions: Vec<_> = (0..length)
            .map(|i| format!("function f{i}(a) {{ return f{}(a); }}", i + 1))
            .collect();
        let functions = functions.concat();
        returned(&format!(
            "function A(p) {{ return f0(<a />); }} {functions} function f{length}(a) {{ return a; }}"
        ))
    };
    assert_eq!(chain_of(10), ["<a>"]);
    assert_eq!(chain_of(11), ["?"]);
    assert_eq!(chain_of(1000), ["?"]);

    // Twice as many calls with each function
    let functions: Vec<_> = (0..30)
        .map(|i| {
            format!(
                "function f{i}(a) {{ return <b>{{f{0}(a.b)}}{{f{0}(a.c)}}{{f{0}(a) || f{0}(a.d)}}</b>; }}",
                i + 1
            )
        })
        .collect();
    let functions = functions.concat();
    let source =
        format!("function A(p) {{ return f0(p) || f0(p.a); }} {functions} function f30(a) {{ return a.e || a.f; }}");
    assert!(returned(&source).concat().contains('?'));
}

#[test]
fn has_something_unknown_for_an_object_that_is_larger_than_what_is_looked_at() {
    let properties: Vec<_> = (0..200_000).map(|i| format!("a{i}: p,")).collect();
    let source = format!("function A(p) {{ return {{ {} }}.a0; }}", properties.concat());
    // Linux refuses a stack of the size for a file that is as long as this one. The code is not nested, so the least is enough
    let mut result = on_the_stack_for("", || returned_here(SourceType::tsx(), &source, 1));
    assert_eq!(result.swap_remove(0).1, ["?"]);
}

#[test]
fn has_a_result_for_an_object_that_a_loop_makes_of_itself() {
    let source = "function A(p) { let a = {}; while (p.a()) { const { b, ...c } = a; a = { ...c, d: a.b, b: a.d }; } return <i {...a} />; }";
    let result = returned(source).concat();
    assert!(result.starts_with("<i ...{") && result.contains('…'), "{result}");
}

#[test]
fn gives_up_on_a_function_that_takes_too_long() {
    // After each branch, each variable can have another value
    let each = |part: &dyn Fn(usize) -> String| (0..800).map(part).collect::<String>();
    let source = format!(
        "function A(p) {{ {} {} return [{}]; }}",
        each(&|i| format!("let v{i};")),
        each(&|i| format!("if (p.a) v{i} = p;")),
        each(&|i| format!("v{i},"))
    );
    let reason = "Too many variables are written in too many branches";
    assert_eq!(returned(&source), unsupported(reason));

    // Each `finally` is there twice in each copy of the one around it
    let nested = (0..30).fold("p.f();".to_owned(), |inner, _| {
        format!("try {{ p.f(); }} finally {{ {inner} }}")
    });
    let reason = "There are too many copies of nested `finally` blocks";
    assert_eq!(returned(&format!("function A(p) {{ {nested} }}")), unsupported(reason));
}

#[test]
fn has_the_values_of_any_number_of_expressions_with_branches() {
    for expression in ["p && <b />", "p ? <b /> : null", "p?.b", "p?.b!()", "p.b ??= <b />"] {
        let children = format!("{{{expression}}}").repeat(5000);
        let source = format!("function A(p) {{ return <a>{children}</a>; }}");
        assert!(has_result(&source), "{expression}");
    }
}

#[test]
fn has_a_result_for_try_statements_in_each_other() {
    let nested = |depth: usize, statement: &dyn Fn(&str) -> String| {
        let body = (0..depth).fold("p.f();".to_owned(), |inner, _| statement(&inner));
        format!("function A(p) {{ {body} return p; }}")
    };
    let in_the_try = nested(200, &|inner| format!("try {{ {inner} }} finally {{ p.f(); }}"));
    assert!(has_result(&in_the_try));
    let in_the_finally = nested(8, &|inner| format!("try {{ p.f(); }} finally {{ {inner} }}"));
    assert!(has_result(&in_the_finally));
}

#[test]
fn has_a_result_for_a_large_function_with_a_finally() {
    let large = "0,".repeat(100_000);
    assert!(has_result(&format!(
        "function A(p) {{ try {{ p.f([{large}]); }} finally {{ p.f(); }} return p; }}"
    )));
    // All of the `return`s have one copy of the `finally`
    let returns = "if (p.a) return p.b;".repeat(5000);
    let long = "p.f();".repeat(100);
    assert!(has_result(&format!(
        "function A(p) {{ try {{ {returns} }} finally {{ {long} }} return p; }}"
    )));
}

#[test]
fn decides_every_test_in_a_long_chain_of_them() {
    let chain_of = |length: usize| {
        let steps: Vec<_> = (1..=length)
            .map(|i| format!("let v{i}; if (v{}) v{i} = true; else v{i} = false;", i - 1))
            .collect();
        let steps = steps.concat();
        returned(&format!(
            "function A() {{ let v0 = true; {steps} if (v{length}) return <a />; return <b />; }}"
        ))
    };
    assert_eq!(chain_of(10), ["<a>"]);
    assert_eq!(chain_of(1000), ["<a>"]);
}
