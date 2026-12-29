//! What is in a list, and what is made for each of its items.

use super::returned;

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (body, values) in expected {
        assert_eq!(returned(&format!("function A(p) {{ {body} }}")), values, "{body}");
    }
}

#[test]
fn has_the_items_of_a_list() {
    check([
        ("return [<a />, <b />];", &["list(<a>, <b>)"]),
        (
            "return [<a />, ...p.a, , <b />];",
            &["list(<a>, ...param0.a, undefined*, <b>)"],
        ),
        ("const a = []; a.push(<a />); return a;", &["list(<a>*)"]),
        (
            "const a = [<b />]; for (const x of p.a) a.push(<a>{x}</a>, <i />); return a;",
            &["list(<b>, <a>[?]*, <i>*)"],
        ),
        ("const a = [<a />]; a.length = 0; return a;", &["?"]),
        ("const a = [<a />]; a.reverse(); return a;", &["?"]),
        ("const a = [<a />]; p.f(a); return a;", &["?"]),
        (
            "const a = [<a />]; const f = () => { a.push(<b />); }; f(); return a;",
            &["list(<a>, <b>*)"],
        ),
        (
            "const a = [<a />]; const f = b => { b.push(<b />); }; f(a); return a;",
            &["list(<a>, <b>*)"],
        ),
        ("return [<a />, <b />][0];", &["<a>"]),
        ("return [<a />, <b />][2];", &["undefined"]),
        ("return [<a />, <b />][p.a];", &["?"]),
        ("const [a, b] = [<a />, <b />]; return b;", &["<b>"]),
        ("const a = [<a />]; a.push(<b />); return a[1];", &["<b>", "undefined"]),
    ]);
}

#[test]
fn has_what_is_made_for_each_item() {
    check([
        ("return p.a.map(i => <p>a</p>);", &["list(<p>['a']*)"]),
        ("return p.a?.map(i => <p>{i}</p>);", &["list(<p>[?]*)", "undefined"]),
        ("return p.a.map(function (i) { return <p />; });", &["list(<p>*)"]),
        ("const f = i => <p />; return p.a.map(f);", &["list(<p>*)"]),
        ("return p.a.map(p.f);", &["?"]),
        ("return p.a.filter(x => x.b).map(i => <p />);", &["list(<p>*)"]),
        ("return Object.entries(p.a).map(([k, v]) => <p />);", &["list(<p>*)"]),
        ("return [...Array(3)].map(() => <p />);", &["list(<p>*)"]),
        (
            "return [<a />, <b />].map(x => <i>{x}</i>);",
            &["list(<i>[<a>], <i>[<b>])"],
        ),
        ("return ['a', 'b'].map(Tag => <Tag />);", &["list(<{'a'}>, <{'b'}>)"]),
        ("return p.a.flatMap(i => [<a />, <b />]);", &["list(<a>|<b>*)"]),
        ("return p.a.flatMap(i => <a />);", &["list(<a>*)"]),
        (
            "return [<a />, p.b && <b />, null].filter(Boolean);",
            &["list(<a>, param0.b|<b>*)"],
        ),
        ("return [<a />, <b />].filter(p.f);", &["list(<a>*, <b>*)"]),
        ("return { map: () => <a /> }.map(i => <b />);", &["?"]),
        ("return p.a.map(i => i.b.map(j => <a />));", &["list(list(<a>*)*)"]),
        (
            "const renderAll = (items, f) => <ul>{items.map(f)}</ul>; return renderAll(p.a, i => <p>a</p>);",
            &["<ul>[list(<p>['a']*)]"],
        ),
    ]);
}

#[test]
fn tells_the_children_of_react_from_something_with_the_name() {
    for (import, expression, expected) in [
        (
            "import { Children } from 'react';",
            "Children.map(p.children, c => <a>{c}</a>)",
            "list(<a>[?]*)|null|undefined",
        ),
        (
            "import React from 'react';",
            "React.Children.map(p.children, c => <a />)",
            "list(<a>*)|null|undefined",
        ),
        (
            "import * as React from 'react';",
            "React.Children.map(p.children, c => <a />)",
            "list(<a>*)|null|undefined",
        ),
        (
            "import { Children } from 'preact/compat';",
            "Children.map(p.children, c => <a />)",
            "list(<a>*)|null|undefined",
        ),
        ("import * as R from 'other';", "R.map(p.children, c => <a />)", "?"),
        (
            "const Children = { map: () => null };",
            "Children.map(p.children, c => <a />)",
            "?",
        ),
    ] {
        let source = format!("{import} export function A(p) {{ return {expression}; }}");
        let result = super::returned_by(&source, 10)
            .into_iter()
            .find(|(text, _)| text.starts_with("function A"));
        assert_eq!(result.unwrap().1.join("|"), expected, "{import}");
    }
}

#[test]
fn has_a_list_that_a_loop_makes_a_part_of_itself() {
    check([(
        "let a = []; for (const x of p.a) a = [...a, <a />]; return a;",
        &["list()", "list(...list()|list(...…, <a>), <a>)"],
    )]);
}

#[test]
fn has_what_react_does_with_the_children() {
    let of = |expression: &str| {
        let source = format!("import {{ Children }} from 'react'; const A = p => {expression};");
        returned(&source).join("|")
    };
    for (expression, expected) in [
        // Nothing to go through is given back
        ("Children.map(p.children, c => <a />) || <b />", "list(<a>*)|<b>"),
        ("Children.map(p.children, c => <a />) ? <c /> : <b />", "<c>|<b>"),
        ("Children.map([<i />], c => <a />) || <b />", "list(<a>*)"),
        // Lists are taken apart, both the children and what the function returns
        ("Children.map([<i />], c => [<a />, [<b />]])", "list(<a>|<b>*)"),
        ("Children.map([[<i />]], c => c)", "list(?*)"),
        (
            "Children.map([p.a > 0 && <i />], c => c === null ? <a /> : <b />)",
            "list(<a>|<b>*)",
        ),
    ] {
        assert_eq!(of(expression), expected, "{expression}");
    }
}

#[test]
fn does_not_take_any_function_with_the_name_for_the_method_of_a_list() {
    for source in [
        "function A({ map }) { return map(x => <a />); }",
        "import R from 'r'; const { flatMap } = R; export const A = p => flatMap(x => <a />);",
        "function A(p) { const { filter } = p; return filter(Boolean); }",
    ] {
        assert_eq!(returned(source), ["?"], "{source}");
    }
}

#[test]
fn has_something_unknown_for_a_list_of_the_input_that_is_taken_apart() {
    check([
        ("return [1].flatMap(() => p.b)[0];", &["?", "undefined"]),
        ("return p.a.flatMap(i => i.b);", &["list(?*)"]),
        ("return p.a.flatMap(i => <b />);", &["list(<b>*)"]),
        ("return p.a.flatMap(i => [<b />, null]);", &["list(<b>|null*)"]),
    ]);
}

#[test]
fn follows_each_item_of_a_short_list() {
    let mapped = |length: usize| {
        returned(&format!(
            "function A(p) {{ return [{}].map(b => <a>{{b}}</a>); }}",
            "'c',".repeat(length)
        ))
    };
    assert_eq!(mapped(20), [format!("list({})", ["<a>['c']"; 20].join(", "))]);
    assert_eq!(mapped(21), ["list(<a>['c']*)"]);
}

#[test]
fn knows_which_methods_of_a_list_give_what_is_in_it() {
    // An object that is in the list is written to through what each of them gives
    for method in [
        "at(0)",
        "find(Boolean)",
        "findLast(Boolean)",
        "concat()[0]",
        "filter(Boolean)[0]",
        "flat()[0]",
        "flatMap(b => b)[0]",
        "map(b => b)[0]",
        "slice()[0]",
        "toReversed()[0]",
        "toSorted()[0]",
        "toSpliced(1)[0]",
        "with(1, 1)[0]",
        "values().next().value",
        "filter(Boolean).map(b => b)[0]",
    ] {
        let result = returned(&format!(
            "function A(p) {{ const a = {{}}; [a].{method}.r = <b />; return a.r; }}"
        ));
        assert!(result.contains(&"?".to_owned()), "{method}: {result:?}");
    }
    for method in [
        "every",
        "find",
        "findIndex",
        "findLast",
        "findLastIndex",
        "filter",
        "flatMap",
        "forEach",
        "map",
        "some",
    ] {
        let result = returned(&format!(
            "function A(p) {{ const a = {{}}; [a].{method}(b => {{ b.r = <b />; }}); return a.r; }}"
        ));
        assert!(result.contains(&"?".to_owned()), "{method}: {result:?}");
        let result = returned(&format!(
            "function A(p) {{ const a = {{}}; [a].{method}(b => b.r); return a.r; }}"
        ));
        assert_eq!(result, ["undefined"], "{method}");
    }
}

#[test]
fn has_what_a_function_that_is_not_known_gives_for_an_item() {
    check([
        (
            "const f = p.x ? () => <a /> : p.f; return [1].map(f);",
            &["list(<a>|?)"],
        ),
        ("return [1].flatMap(() => [[<a />]]);", &["list(list(<a>)*)"]),
    ]);
}

#[test]
fn has_what_the_function_does_to_a_child() {
    assert_eq!(
        returned(
            "import { Children } from 'preact/compat'; function A(p) { const a = {}; Children.map([a], c => { c.role = 'link'; }); return <div {...a} />; }"
        ),
        ["<div ...{...?}>"]
    );
}
