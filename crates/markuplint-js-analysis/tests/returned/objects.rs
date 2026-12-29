//! What is in an object, where it is used.

use super::{assert_has, returned};

/// Checks what `<div {...a} />` is given at the end of a function with this body.
fn check<const N: usize>(expected: [(&str, &str); N]) {
    for (body, attributes) in expected {
        let source = format!("function A(p, q) {{ {body} return <div {{...a}} />; }}");
        assert_eq!(returned(&source), [format!("<div ...{attributes}>")], "{body}");
    }
}

#[test]
fn has_what_an_object_is_made_with() {
    check([
        ("const a = { role: 'button' };", "{role='button'}"),
        (
            "const a = { 'aria-label': p.a, b: true };",
            "{aria-label=param0.a b=true}",
        ),
        ("const role = p.role; const a = { role };", "{role=param0.role}"),
        ("const a = { ...p, role: 'link' };", "{...param0 role='link'}"),
        (
            "const { b, ...rest } = p; const a = { ...rest, 'aria-label': b };",
            "{...rest(param0 without b) aria-label=param0.b}",
        ),
        ("const a = { ['ro' + 'le']: 'link' };", "{role='link'}"),
        ("const a = { b: 1, [p.a]: 2 };", "{b=1 ...?}"),
        (
            "const a = { b() {}, get c() { return 1; }, set d(x) {} };",
            "{b=function c=? d=?}",
        ),
        ("const a = { __proto__: p };", "{...?}"),
        ("const a = {};", "{}"),
    ]);
}

/// What a write does is not followed, whichever way it takes. Hardly any component writes to such an object.
#[test]
fn says_nothing_of_an_object_that_is_written_to() {
    for body in [
        "const b = { role: 'button' }; const a = b; b.role = 'link';",
        "const a = {}; a['role'] = 'link';",
        "const a = {}; a[p.a] = 'link';",
        "const a = { b: 1 }; a.b++;",
        "const a = { b: 1 }; delete a.b;",
        "const a = {}; if (p.a) a.role = 'link';",
        "const a = {}; Object.assign(a, p);",
        "const a = {}; Object.defineProperty(a, 'b', {});",
        "const a = {}; const b = { c: a }; b.c.role = 'link';",
        "const a = {}; const { b } = { b: a }; b.role = 'link';",
        "const a = {}; const { c, ...b } = { a }; b.a.role = 'link';",
        "const a = {}; const b = [a]; b[0].role = 'link';",
        "const a = {}; const [b] = [a]; b.role = 'link';",
        "const a = {}; const [b, ...c] = [1, a]; c[0].role = 'link';",
        "const a = {}; const b = [a]; for (const c of b) c.role = 'link';",
        "const a = {}; const b = []; b.push(a); b[0].role = 'link';",
        "const a = {}; [a].map(c => c)[0].role = 'link';",
        "const a = {}; [a].forEach(c => { c.role = 'link'; });",
        "const a = {}; Object.values({ a })[0].role = 'link';",
        "const a = {}; const f = () => { a.role = 'link'; }; f();",
        "const a = {}; let b; b = a; const f = () => { b = null; }; b.role = 'link';",
        "const a = {}; const f = b => { b.role = 'link'; }; f(a);",
        "const a = {}; const f = b => b; f(a).role = 'link';",
        "const a = {}; const f = (...b) => { b[0].role = 'link'; }; f(a);",
        "const a = { b() { this.role = 'link'; } }; a.b();",
        // In a loop, a write can come before what is above it
        "const a = {}; for (const x of p.a) { p.f(<i {...a} />); a.role = 'link'; }",
    ] {
        check([(body, "{...?}")]);
    }
    let after = "const a = { b: true }; const x = <div {...a} />; a.b = false; return x;";
    assert_eq!(returned(&format!("function A(p) {{ {after} }}")), ["<div ...{...?}>"]);
}

#[test]
fn says_nothing_of_an_object_that_code_from_elsewhere_has() {
    for body in [
        "const a = { b: true }; p.f(a);",
        "const a = { b: true }; new p.F(a);",
        "const a = { b: true }; p.f({ a });",
        "const a = { b: true }; p.f(...[a]);",
        "const a = { b: true }; p.a = a;",
        "const a = { b: true }; p.a.push(a);",
        "const a = { b: true }; p.f(() => a);",
        "const a = { b: true }; p.f(() => p.g(a));",
        "const a = { b: true }; p.a.map(p.f, a);",
        "const a = { b: true }; const f = c => { p.f(c); }; f(a);",
    ] {
        check([(body, "{...?}")]);
    }
    check([
        ("const a = p.f();", "?"),
        ("const a = p.f(); a.role = 'link';", "?"),
        ("const a = Object.assign({}, p, { role: 'link' });", "?"),
        ("const a = Object.freeze({ role: 'link' });", "?"),
    ]);
}

#[test]
fn does_not_lose_an_object_that_is_only_read() {
    check([
        ("const a = { b: true }; p.f();", "{b=true}"),
        ("const a = { b: true }; console.log(a);", "{b=true}"),
        ("const a = { b: true }; const c = { a }; p.f();", "{b=true}"),
        ("const a = { b: true }; p.f(a.b);", "{b=true}"),
        ("const a = { b: true }; p.f(<i {...a} style={a} />);", "{b=true}"),
        ("const a = { b: true }; const c = Object.keys(a); p.f(c);", "{b=true}"),
        ("const a = { b: true }; const f = c => c.b; f(a);", "{b=true}"),
        ("const a = { b: true }; const b = { a }; b.c = 1;", "{b=true}"),
        (
            "const a = { b: true }; const b = Object.assign({}, a); b.c = 1;",
            "{b=true}",
        ),
        ("const a = { b: true }; [a].map(c => c.b);", "{b=true}"),
        ("const a = { b: true }; [a].filter(c => c)[0].b;", "{b=true}"),
        ("const a = p.a ? { b: true } : { c: true };", "{b=true}|{c=true}"),
    ]);
}

#[test]
fn reads_the_properties_of_an_object() {
    for (body, expected) in [
        ("const a = { b: <b /> }; return a.b;", ["<b>"].as_slice()),
        ("const a = { b: <b /> }; return a['b'];", &["<b>"]),
        ("const a = { b: <b /> }; const { b } = a; return b;", &["<b>"]),
        ("const a = { b: <b /> }; return a.c;", &["undefined"]),
        ("const a = { b: <b /> }; return a.toString;", &["?"]),
        ("const a = { b: { c: <b /> } }; return a.b.c;", &["<b>"]),
        ("const a = { b: <a /> }; a.b = <b />; return a.b;", &["?", "undefined"]),
        ("const a = { b: <a />, ...p }; return a.b;", &["param0.b", "<a>"]),
        ("const a = { ...p, b: <a /> }; return a.b;", &["<a>"]),
        ("const a = { b: <a />, c: <b /> }; return a[p.a];", &["?"]),
        (
            "const a = { b: <a />, c: <b /> }; return a[p.a ? 'b' : 'c'];",
            &["<a>", "<b>"],
        ),
        ("const a = p.a ? { b: <a /> } : p; return a.b;", &["<a>", "param0.b"]),
        ("const { a, ...rest } = { a: 1, b: <b /> }; return rest.b;", &["<b>"]),
        (
            "const { a, ...rest } = { a: <a />, b: <b /> }; return rest.a;",
            &["undefined"],
        ),
        ("const { a, ...rest } = p; return rest.a;", &["undefined"]),
        ("return null.a;", &[]),
        ("const a = { b: <a /> }; p.f(a); return a.b;", &["?", "undefined"]),
    ] {
        assert_eq!(returned(&format!("function A(p) {{ {body} }}")), expected, "{body}");
    }
}

#[test]
fn keeps_the_tag_and_the_attributes_of_a_branch_together() {
    assert_eq!(
        returned("function A(p) { return p.mode ? <a href={p.href} /> : <button type='button' />; }"),
        ["<a href=param0.href>", "<button type='button'>"]
    );
}

#[test]
fn has_what_is_written_where_other_functions_give_the_object_back() {
    assert_has([
        (
            "function A(p) { const a = {}; const g = b => b; const f = b => g(b); f(a).r = <y />; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const g = b => b; const f = () => g({ r: <x /> }); const a = f(); a.r = <y />; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = f(); a.r = <y />; return a.r; } const g = b => b; const f = () => g({ r: <x /> });",
            "<y>",
        ),
        (
            "function A(p) { const g = b => b; const f = () => { const a = {}; return g(a); }; const a = f(); a.r = <y />; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: null }; const g = b => b; const f = b => g(b); p.g(f(a)); return a.r; }",
            "?",
        ),
        (
            "function A(p) { const a = {}; const b = a; const f = () => b; [a].forEach(f); f().r = <y />; return a.r; }",
            "<y>",
        ),
    ]);
    // Without a write, it is still known
    assert_eq!(
        returned("function A(p) { const g = b => b; const f = b => g(b); return <i {...f({ role: 'link' })} />; }"),
        ["<i ...{role='link'}>"]
    );
}

#[test]
fn has_what_an_object_writes_to_itself() {
    assert_has([
        (
            "function A(p) { const o = { a: { r: <x />, map() { this.r = <y />; } } }; o.a.map(); return o.a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const f = b => b.map(); const a = { r: <x />, map() { this.r = <y />; } }; f(a); return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const f = b => b.push(<y />); const a = { r: <x />, push(b) { this.r = b; } }; f(a); return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const f = () => ({ find() { this.r = <y />; } }); const a = f(); a.find(); return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x />, get b() { this.r = <y />; return 1; } }; a.b; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x />, get b() { (() => { this.r = <y />; })(); } }; a.b; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x />, toString() { this.r = <y />; return ''; } }; `${a}`; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x />, b() { this.r = <y />; } }; a.b``; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x /> }; const b = { a, get c() { this.a.r = <y />; } }; b.c; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x />, toString: p.f }; `${a}`; return a.r; }",
            "?",
        ),
        (
            "function A(p) { const m = { toString() { this.r = <y />; return ''; } }; const a = { ...m, r: <x /> }; `${a}`; return a.r; }",
            "<y>",
        ),
        (
            "function A(p) { const a = { r: <x /> }; const b = { ...m, a }; `${b}`; return a.r; } const m = { toString() { this.a.r = <y />; return ''; } };",
            "<y>",
        ),
        // A method from elsewhere, which can do the same
        (
            "function A(p) { const a = { r: <x />, map: p.f }; const f = b => b.map(); f(a); return a.r; }",
            "?",
        ),
    ]);
}

#[test]
fn has_what_is_written_through_the_arguments_of_a_function() {
    assert_has([
        (
            "export function A(p) { const f = function () { arguments[0].r = <y />; }; const a = {}; f(a); return a.r; }",
            "<y>",
        ),
        (
            "export function A(p) { const f = function (b) { (() => { arguments[1].r = <y />; })(); }; const a = {}; f(1, a); return a.r; }",
            "<y>",
        ),
    ]);
}

#[test]
fn has_what_is_written_to_the_props_before_another_function_reads_them() {
    assert_has([
        (
            "function A(p) { p.a.r = <y />; return g(p); } const g = b => b.a.r;",
            "<y>",
        ),
        (
            "function A(p) { p.o.a = <y />; const { b, ...c } = p; return c.o; }",
            "?",
        ),
        (
            "function A(p) { p.o.a = <y />; const { b, ...c } = p; const { d, ...e } = c; return ({ ...e }).o; }",
            "?",
        ),
        (
            "function A(p) { p.o.a = <y />; const { b, ...c } = p; return g(c); } const g = d => d.o;",
            "?",
        ),
        (
            "function A(p) { p.o.a = <y />; return g(p); } const g = ({ b, ...c }) => c.o;",
            "?",
        ),
        ("function A(p) { p[p.k].b = <y />; return p.a.b; }", "<y>"),
        (
            "function A(p) { const k = p.c ? 'a' : 'b'; p[k].b = <y />; return ({ ...p[k] }).b; }",
            "<y>",
        ),
        (
            "function A(p) { const f = () => null; f.b = <y />; return f.b; }",
            "<y>",
        ),
        (
            "function A(p) { const f = () => null; f.b = <y />; return ({ ...f }).b; }",
            "<y>",
        ),
    ]);
}

#[test]
fn has_what_a_function_that_code_from_elsewhere_calls_writes() {
    assert_has([(
        "function A(p) { const a = { b: { r: <x /> } }; JSON.stringify(a, (k, v) => { if (v.r) v.r = <y />; return v; }); return a.b.r; }",
        "<y>",
    )]);
}

#[test]
fn has_the_items_of_a_list_that_is_spread_into_an_object() {
    assert_has([
        ("function A(p) { return ({ ...[<x />] })['0']; }", "<x>"),
        ("function A(p) { return ({ ...'ab' })['0']; }", "'a'"),
    ]);
}

#[test]
fn has_what_is_written_to_something_that_can_be_the_props() {
    assert_eq!(
        returned("function A(p) { const o = p.x ? {} : p; o.role = 'link'; return <div role={p.role} />; }"),
        ["<div role=?>"]
    );
}

#[test]
fn has_the_rest_of_what_can_be_nothing() {
    check([("const { b, ...a } = p.x ? null : { c: 1 };", "{...{}|{c=1}}")]);
    assert_eq!(
        returned("function A(p) { const { a, ...b } = { ...(p.x ? null : { c: 1 }) }; return b.d; }"),
        ["undefined"]
    );
    assert_eq!(
        returned("function A(p) { const { role } = { ...[p.a] }; return role; }"),
        ["undefined"]
    );
}

#[test]
fn has_the_rest_of_the_props_after_a_function_was_given_them() {
    for uses in [
        "f(a);",
        "f(...p.c, a);",
        "const c = f({ a }); c.d = 1;",
        "useMemo(() => a.c, [a]);",
        "a.onClick(1);",
        "'c' in a;",
        "const c = d => 'e' in d; c(a);",
        "const c = d => f(d); c(a);",
    ] {
        check([(
            format!("const {{ b, ...a }} = p; {uses}").as_str(),
            "rest(param0 without b)",
        )]);
    }
    for uses in [
        "a.c = 1;",
        "delete a.c;",
        "Object.assign(a, p.c);",
        "const c = d => { d.e = 1; }; c(a);",
        "a[p.c] = 1;",
    ] {
        check([(format!("const {{ b, ...a }} = p; {uses}").as_str(), "{...?}")]);
    }
    // An object that the component makes itself can be one that a function fills
    check([
        ("const a = { ...p }; f(a);", "{...?}"),
        ("const a = {}; 'c' in a;", "{}"),
    ]);
}

#[test]
fn does_not_lose_an_object_by_what_is_done_with_another_one() {
    check([
        ("const a = { role: 'x' }; const b = []; b.push(a);", "{role='x'}"),
        ("const a = { role: 'x' }; const b = [...q]; p.f(b);", "{role='x'}"),
    ]);
    assert_eq!(
        returned("function A(p) { const a = [<a />]; const b = [...a]; p.f(b); return a; }"),
        ["list(<a>)"]
    );
}

#[test]
fn says_nothing_of_an_object_that_a_string_is_made_of() {
    let of = |code: &str| {
        returned(&format!(
            "function A(p) {{ const a = {{ b: true }}; {code}; return <i {{...a}} />; }}"
        ))
    };
    for code in [
        "`${a}`",
        "'' + a",
        "a + ''",
        "+a",
        "-a",
        "a < 1",
        "a == 'b'",
        "String(a)",
        "Number(a)",
        "JSON.stringify(a)",
        "p[a]",
        "({ [a]: 1 })",
        "[a].join()",
        "`${[a]}`",
        "[a].toSorted()",
        "JSON.stringify({ a })",
    ] {
        assert_eq!(of(code), ["<i ...{...?}>"], "{code}");
    }
    for code in [
        "!a",
        "typeof a",
        "void a",
        "a === p",
        "p !== a",
        "a == null",
        "undefined != a",
        "Boolean(a)",
        "[a].length",
        "a.b + 1",
    ] {
        assert_eq!(of(code), ["<i ...{b=true}>"], "{code}");
    }
    // A list has no code that writes to it
    for code in ["`${a}`", "a.join(' ')", "JSON.stringify(a)", "a + ''"] {
        assert_eq!(
            returned(&format!("function A(p) {{ const a = ['b']; {code}; return a; }}")),
            ["list('b')"],
            "{code}"
        );
    }
}
