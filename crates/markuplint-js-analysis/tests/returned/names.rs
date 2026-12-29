use super::returned;

fn check<const N: usize>(pairs: [(&str, &[&str]); N]) {
    for (source, expected) in pairs {
        assert_eq!(returned(source), expected, "{source}");
    }
}

#[test]
fn tells_variables_with_one_name_apart() {
    check([
        (
            "function A() { const x = <a />; { const x = <b />; } return x; }",
            &["<a>"],
        ),
        (
            "function A() { const x = <a />; { const x = <b />; return x; } }",
            &["<b>"],
        ),
        ("function A(x) { { let x = <a />; } return x; }", &["param0"]),
        (
            "function A(p) { var x = <a />; { let x = null; { var y = x; } } return y; }",
            &["null"],
        ),
        (
            "function A(p) { for (let x of p.list) { let x = <a />; return x; } return null; }",
            &["<a>", "null"],
        ),
        ("function A(x) { const f = x => x; return x; }", &["param0"]),
    ]);
}

#[test]
fn takes_a_variable_for_the_parameter_with_its_name() {
    check([
        ("function A(x) { var x; return x; }", &["param0"]),
        ("function A(x) { var x = <a />; return x; }", &["<a>"]),
        ("function A({ x }) { var x; return x; }", &["param0.x"]),
        ("function A(x, x) { return x; }", &["param1"]),
    ]);
}

#[test]
fn does_not_take_the_variable_of_a_catch_for_another_one() {
    check([
        (
            "function A(p) { let e = <a />; try { p.f(); } catch (e) { e = <b />; } return e; }",
            &["<a>"],
        ),
        // Its initializer writes to the variable of the `catch`
        (
            "function A(p) { try { p.f(); } catch (e) { var e = <a />; } return e; }",
            &["undefined"],
        ),
        (
            "function A(p) { try { p.f(); } catch (e) { var e = <a />; return e; } return null; }",
            &["<a>", "null"],
        ),
    ]);
}

#[test]
fn has_a_variable_from_the_start_of_the_function() {
    check([
        (
            "function A(p) { if (p.a) { var x = <a />; } return x; }",
            &["<a>", "undefined"],
        ),
        ("function A() { const y = x; var x = <a />; return y; }", &["undefined"]),
        (
            "function A(p) { for (var x of p.list) {} return x; }",
            &["undefined", "?"],
        ),
        ("function A() { x = <a />; return x; var x; }", &["<a>"]),
    ]);
}

#[test]
fn has_the_value_of_a_resource() {
    check([
        ("function A(p) { using x = p.a; return x; }", &["param0.a"]),
        ("async function A(p) { await using x = p.a; return x; }", &["param0.a"]),
    ]);
}

#[test]
fn does_not_guess_a_variable_that_has_no_value_yet() {
    check([
        ("function A() { const y = x; let x = <a />; return y; }", &["?"]),
        (
            "function A(p) { switch (p.a) { case 1: let x = <a />; return x; case 2: return x; } return null; }",
            &["<a>", "?", "null"],
        ),
    ]);
}

#[test]
fn does_not_see_the_body_from_the_parameters() {
    check([
        (
            "const X = 1; function A(p, q = X) { var X = <a />; return <p a={q}>{X}</p>; }",
            &["<p a=variable(X)|param1>[<a>]"],
        ),
        ("function A(p, q = p) { p = null; return q; }", &["param0", "param1"]),
        (
            "function A(p, q = () => { p = <b />; }) { return p; }",
            &["param0", "<b>"],
        ),
    ]);
}

#[test]
fn has_the_variable_that_a_tag_refers_to() {
    check([
        (
            "function A({ B }) { { const B = <i />; } return <B />; }",
            &["<{param0.B}>"],
        ),
        ("function A({ B }) { { const B = <i />; return <B />; } }", &["<{<i>}>"]),
        ("function A(p) { const B = p.as; return <B />; }", &["<{param0.as}>"]),
        ("function A(p) { return <p.b.c />; }", &["<{param0.b.c}>"]),
        ("function A() { class B {} return <B />; }", &["<{?}>"]),
        ("const A = function B() { return <B />; };", &["<{?}>"]),
        // A name in lower case is that of an element, whatever variable there is
        ("function A({ b }) { return <b />; }", &["<b>"]),
        (
            "function A() { return <svg:path xlink:href='#a' />; }",
            &["<{'svg:path'} xlink:href='#a'>"],
        ),
    ]);
}

#[test]
fn does_not_take_a_type_for_a_value() {
    check([
        ("function A(B) { { type B = string; return <B />; } }", &["<{param0}>"]),
        ("function A(B) { { interface B {} return <B />; } }", &["<{param0}>"]),
        ("type B = string; function A() { return <B />; }", &["<{global(B)}>"]),
        ("interface B {} function A() { return <B />; }", &["<{global(B)}>"]),
        (
            "declare const B: string; function A() { return <B />; }",
            &["<{global(B)}>"],
        ),
        (
            "import type { B } from 'b'; function A() { return <B />; }",
            &["<{global(B)}>"],
        ),
        (
            "import { type B } from 'b'; function A() { return <B />; }",
            &["<{global(B)}>"],
        ),
        (
            "type B = string; const B = 'b'; function A() { return <B />; }",
            &["<{variable(B)}>"],
        ),
        ("function A(this: Window, p) { return p; }", &["param0"]),
    ]);
}

#[test]
fn tells_a_variable_from_a_type_with_its_name() {
    check([
        ("function A<B>(B: B) { return <B />; }", &["<{param0}>"]),
        (
            "function A<B>({ as: B = 'b', ...rest }: { as: B }) { return <B {...rest} />; }",
            &["<{'b'|param0.as} ...rest(param0 without as)>"],
        ),
        (
            "function A<B>(p, q = <B />) { return q; }",
            &["<{global(B)}>", "param1"],
        ),
        ("function A<B>(p) { const B = p.as; return <B />; }", &["<{param0.as}>"]),
        (
            "function A<B>(p) { if (p.a) { var B = p.as; } return <B />; }",
            &["<{param0.as|undefined}>"],
        ),
        ("function A<B>() { return <B />; function B() {} }", &["<{function}>"]),
        (
            "function A(p) { type B = string; const B = p.as; return <B />; }",
            &["<{param0.as}>"],
        ),
        ("function A(B) { type B = string; return <B />; }", &["<{param0}>"]),
        (
            "interface B {} const B = 'b'; function A() { return <B />; }",
            &["<{variable(B)}>"],
        ),
    ]);
}

#[test]
fn takes_the_body_of_a_function_and_not_its_overloads() {
    check([
        (
            "function A(p: 'a'); function A(p: 'b'); function A(p) { return <A a={p} />; }",
            &["<{variable(A)} a=param0>"],
        ),
        (
            "function A(p) { function f(a: 'a'); function f(a: 'b'); function f(a) { p = a; } return p; }",
            &["param0", "?"],
        ),
    ]);
}

#[test]
fn has_the_value_of_an_enum_as_something_unknown() {
    check([
        ("function A() { enum B { c } return <p a={B.c} />; }", &["<p a=?.c>"]),
        (
            "enum B { c } function A() { return <p a={B.c} />; }",
            &["<p a=variable(B).c>"],
        ),
    ]);
}

#[test]
fn says_what_comes_from_outside_of_the_function() {
    check([
        (
            "import B from 'b'; function A() { return <B />; }",
            &["<{import(b).default}>"],
        ),
        (
            "import { default as B } from 'b'; function A() { return <B />; }",
            &["<{import(b).default}>"],
        ),
        (
            "import { B } from 'b'; function A() { return <B />; }",
            &["<{import(b).B}>"],
        ),
        (
            "import { C as B } from 'b'; function A() { return <B />; }",
            &["<{import(b).C}>"],
        ),
        (
            "import * as B from 'b'; function A() { return <B.C />; }",
            &["<{import(b).C}>"],
        ),
        (
            "const B = 'b'; export function A() { return <B />; }",
            &["<{variable(B)}>"],
        ),
        ("export function A() { return <B />; }", &["<{global(B)}>"]),
        ("function A() { return undefined; }", &["undefined"]),
        ("function A(undefined) { return undefined; }", &["param0"]),
        // Another function can write to it in the meantime
        ("let x; function A() { x = <a />; return x; }", &["variable(x)"]),
        (
            "let x; function A(p) { let y = x; if (p) { x = <a />; y = x; } return y; }",
            &["variable(x)"],
        ),
    ]);
    let [(_, outer), (_, inner)] = super::returned_by("const f = B => () => <B />;", 2).try_into().unwrap();
    assert_eq!(
        (outer, inner),
        (vec!["function".to_owned()], vec!["<{variable(B)}>".to_owned()])
    );
}

#[test]
fn does_not_guess_what_is_written_to_outside() {
    check([
        ("import B from 'b'; function A() { B.x = 1; return B.y; }", &["?.y"]),
        (
            "import B from 'b'; function A() { const f = () => { B.x = 1; }; return B.y; }",
            &["?.y"],
        ),
        (
            "import B, { C } from 'b'; function A() { B.x = 1; return C.y; }",
            &["import(b).C.y"],
        ),
    ]);
}

#[test]
fn says_what_this_is_of() {
    check([
        (
            "class C { render() { return <p>{this.props.children}</p>; } }",
            &["<p>[this.props.children]"],
        ),
        (
            "class C { render() { const { as: Tag = 'a', ...rest } = this.props; return <Tag {...rest} />; } }",
            &["<{'a'|this.props.as} ...rest(this.props without as)>"],
        ),
        (
            "class C { render = () => <p>{this.props.children}</p>; }",
            &["<p>[this.props.children]"],
        ),
        ("const o = { get a() { return <p>{this.b}</p>; } };", &["<p>[this.b]"]),
        ("class C { #x; f() { return this.#x; } }", &["this.#x"]),
        // Another property, with a public name
        ("class C { #x; f() { const { '#x': x } = this; return x; } }", &["?"]),
        // TypeScript writes the parameter to it
        ("class C { constructor(public a = <a />) { return this.a; } }", &["?"]),
        ("class C { constructor(readonly a) { return this.b; } }", &["?.b"]),
    ]);
}

#[test]
fn takes_a_write_to_super_for_one_to_this() {
    for write in [
        "super.a = <b />;",
        "super[p.k] = <b />;",
        "super.a++;",
        "[super.a] = p;",
        "p.f(() => { super.a = <b />; });",
    ] {
        let source = format!("class C extends B {{ f(p) {{ {write} return this.b; }} }}");
        assert_eq!(returned(&source), ["?.b"], "{write}");
    }
    check([
        ("class C extends B { f() { return super.a; } }", &["?.a"]),
        (
            "class C { f() { const o = { g() { super.a = 1; } }; return this.b; } }",
            &["this.b"],
        ),
    ]);
}

#[test]
fn does_not_take_the_this_of_another_function_for_its_own() {
    check([
        (
            "function A() { let x; const f = () => { x = this; }; return x; }",
            &["undefined", "this"],
        ),
        (
            "function A() { let x; const f = function () { x = this; }; return x; }",
            &["undefined", "?"],
        ),
        (
            "function A() { const f = () => { this.x = 1; }; return this.y; }",
            &["?.y"],
        ),
        (
            "function A() { const f = function () { this.x = 1; }; return this.y; }",
            &["this.y"],
        ),
        (
            "function A() { const o = { f() { this.x = 1; } }; return this.y; }",
            &["this.y"],
        ),
    ]);
}

#[test]
fn does_not_guess_the_arguments() {
    check([
        ("function A() { return arguments; }", &["?"]),
        ("export function A(x) { return arguments; }", &["?"]),
        // In a module, a write to them is not one to the parameters
        ("export function A(x) { arguments[0] = <a />; return x; }", &["param0"]),
        ("function A(x, y = 1) { arguments[0] = <a />; return x; }", &["param0"]),
        (
            "function A(x) { 'use strict'; const f = () => { arguments[0] = <a />; }; return x; }",
            &["param0"],
        ),
        // An arrow function has none of its own
        ("const A = x => { arguments[0] = <a />; return x; }", &["param0"]),
    ]);
}
