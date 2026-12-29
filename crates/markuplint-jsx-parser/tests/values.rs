//! Where an element is when it is rendered in another place than the one it is written in.

use std::time::{Duration, Instant};

use markuplint_jsx_parser::{
    Reader, RendersChildNodes,
    mlast::{self, ElementType, NodeKind},
};

/// Each element after the first one, with what it is in up to the root: `b < =? < {} < p`.
///
/// `=` is a variable or a call that gives it, and what is after it says how: nothing for always, `?` for all or none, `1`
/// for one of them, `~` when it is not told, `*` for each item, `!` when it may give another element too, and `T` when it may give a text.
fn places(source: &str) -> Vec<String> {
    let source: Vec<u16> = source.encode_utf16().collect();
    let nodes = mlast::read(&Reader::new(), &source)
        .unwrap()
        .nodes(|_| ElementType::Html);
    let name = |index: usize| match &nodes[index].kind {
        NodeKind::StartTag(tag) => tag.name.clone().unwrap_or_else(|| "<>".to_owned()),
        NodeKind::Expression(code) => if code.renders_unknown_element { "{}!" } else { "{}" }.to_owned(),
        NodeKind::Unknown { .. } => "unknown".to_owned(),
        NodeKind::Elsewhere(_) => "elsewhere".to_owned(),
        NodeKind::Value(code) => {
            let which = match code.renders_child_nodes {
                Some(RendersChildNodes::Always) => "",
                Some(RendersChildNodes::Together) => "?",
                Some(RendersChildNodes::One) => "1",
                None => "~",
            };
            let each = if code.is_each { "*" } else { "" };
            let unknown = if code.renders_unknown_element { "!" } else { "" };
            let text = if code.text.is_some() { "T" } else { "" };
            format!("={which}{each}{unknown}{text}")
        }
        _ => panic!("{:?}", nodes[index]),
    };
    let elements = (0..nodes.len()).filter(|index| matches!(nodes[*index].kind, NodeKind::StartTag(_)));
    elements
        .map(|element| {
            let path = std::iter::successors(Some(element), |index| nodes[*index].parent);
            path.map(name).collect::<Vec<_>>().join(" < ")
        })
        .collect()
}

fn assert_places(cases: &[(&str, &[&str])]) {
    for (source, expected) in cases {
        assert_eq!(places(source), *expected, "{source}");
    }
}

#[test]
fn an_element_of_a_variable_is_where_the_variable_is_rendered() {
    assert_places(&[
        (
            "const f = () => { const v = <b/>; return <p>{v}</p> }",
            &["b < = < {} < p", "p"],
        ),
        (
            "const v = <b/>; const w = v; const f = () => <p>{w}</p>",
            &["b < = < {} < p", "p"],
        ),
        // It is a constant of the module
        ("const v = <b/>; const f = () => <p>{v}</p>", &["b < = < {} < p", "p"]),
        ("const v = <b/>; const w = <p>{v}</p>", &["b < = < {} < p", "p"]),
        // In a function in it, and through another variable
        (
            "function f() { const v = <b/>; const w = v; return <p>{a.map(() => <i>{w}</i>)}</p> }",
            &["b < = < {} < i < {} < p", "p", "i < {} < p"],
        ),
        (
            "function f() { const v = <b><i/></b>; return <p>{(v as any)}</p> }",
            &["b < = < {} < p", "i < b < = < {} < p", "p"],
        ),
        // A method of a class
        (
            "class A { render() { const v = <b/>; return <p>{v}</p> } }",
            &["b < = < {} < p", "p"],
        ),
    ]);
}

#[test]
fn an_element_that_is_there_on_a_condition_is_not_always_rendered() {
    assert_places(&[
        (
            "function f(a) { const v = a ? <b/> : null; return <p>{v}</p> }",
            &["b < =? < {} < p", "p"],
        ),
        (
            "function f(a) { let v; if (a) { v = <b/> } return <p>{v}</p> }",
            &["b < =? < {} < p", "p"],
        ),
        (
            "function f(a) { const v = <b/>; return <p>{a && v}</p> }",
            &["b < =? < {} < p", "p"],
        ),
        (
            "function f(a) { let v; if (a) { v = <b/> } else { v = <i/> } return <p>{v}</p> }",
            &["b < =1 < {} < p", "i < =1 < {} < p", "p"],
        ),
        (
            "function f(a) { let v = a.v; if (a) { v = <b/> } return <p>{v}</p> }",
            &["b < =?! < {} < p", "p"],
        ),
    ]);
}

#[test]
fn a_text_that_a_variable_may_give_is_told() {
    assert_places(&[
        (
            "function f(a) { const v = a ? <b/> : 'c'; return <p>{v}</p> }",
            &["b < =?T < {} < p", "p"],
        ),
        (
            "function f(a) { const v = [<b/>, 1]; return <p>{v}</p> }",
            &["b < =T < {} < p", "p"],
        ),
        (
            "function f(a) { const v = a ? <b/> : ''; return <p>{v}</p> }",
            &["b < =? < {} < p", "p"],
        ),
    ]);
}

#[test]
fn an_element_that_a_function_returns_is_where_the_function_is_called() {
    assert_places(&[
        (
            "const f = () => <b/>; const g = () => <p>{f()}</p>",
            &["b < = < {} < p", "p"],
        ),
        (
            "const g = () => <p>{f()}</p>; function f() { return <b/> }",
            &["p", "b < = < {} < p"],
        ),
        (
            "const f = a => <b/>; const g = c => <p>{c.map(f)}</p>",
            &["b < =?* < {} < p", "p"],
        ),
        (
            "const f = a => <b/>; const g = c => <p>{c.map(a => f(a))}</p>",
            &["b < =?* < {} < p", "p"],
        ),
        // What it is given is in it
        (
            "const f = a => <b>{a}</b>; const g = () => <p>{f(<i/>)}</p>",
            &["b < = < {} < p", "p", "i < =?! < {} < b < = < {} < p"],
        ),
    ]);
}

#[test]
fn what_is_given_to_a_function_of_the_file_that_gives_it_back_is_in_place() {
    assert_places(&[
        (
            "const f = a => a; const g = () => <p>{f(<b/>)}</p>",
            &["p", "b < {} < p"],
        ),
        (
            "const all = (a, f) => a.map(f); const g = c => <p>{all(c, a => <b/>)}</p>",
            &["p", "b < {} < p"],
        ),
        (
            "const all = (a, f) => a.map(f); const g = c => <p>{all(c, a => { return <b/> })}</p>",
            &["p", "b < {} < p"],
        ),
        // It is dropped, and it is not known to be there
        (
            "const f = a => <b/>; const g = () => <p>{f(<i/>)}</p>",
            &["b < =~! < {} < p", "p", "i < unknown < =~! < {} < p"],
        ),
    ]);
}

#[test]
fn the_elements_of_a_list_are_where_the_list_is() {
    assert_places(&[
        (
            "function f() { const v = [<b/>, <i/>]; return <p>{v}</p> }",
            &["b < = < {} < p", "i < = < {} < p", "p"],
        ),
        (
            "function f(a) { const v = a.map(() => <b/>); return <p>{v}</p> }",
            &["b < =?* < {} < p", "p"],
        ),
        (
            "function f(a) { const v = []; for (const c of a) { v.push(<b/>) } return <p>{v}</p> }",
            &["b < =?* < {} < p", "p"],
        ),
    ]);
}

#[test]
fn an_element_is_in_the_first_of_the_places_where_it_is_rendered() {
    assert_places(&[(
        "function f() { const v = <b/>; return <><p>{v}</p><q>{v}</q></> }",
        &["b < = < {} < p < <>", "<>", "p < <>", "q < <>"],
    )]);
}

#[test]
fn an_element_whose_place_is_not_known_stays_a_root() {
    assert_places(&[
        // Which part gives it is not told
        (
            "function f(a) { const v = <b/>; const w = <i/>; return <p>{a ? v : w}</p> }",
            &["b", "i", "p"],
        ),
        // Another order than that of the code
        (
            "function f() { const v = <b/>; const w = <i/>; const x = [w, v]; return <p>{x}</p> }",
            &["b", "i", "p"],
        ),
        // Two calls give two
        (
            "const f = a => <p>{a}</p>; const v = f(<b/>); const w = f(<i/>)",
            &["p", "b", "i"],
        ),
        // Only some of them are there
        (
            "function f(a) { const v = [a && <b/>, <i/>]; return <p>{v}</p> }",
            &["b", "i", "p"],
        ),
        // It is given to a function that is not in the file, or changed
        ("function f() { const v = <b/>; return <p>{a(v)}</p> }", &["b", "p"]),
        ("let v = <b/>; const f = () => <p>{v}</p>; v = 1", &["b", "p"]),
        // It has a place already
        (
            "function f(a) { const v = <q><b/></q>; return <p>{v.props}</p> }",
            &["q", "b < q", "p"],
        ),
        // It is in no function, and in no variable
        ("const v = <b/>; a.render(<p>{v}</p>)", &["b", "p"]),
        // It would be in itself
        (
            "function f(a) { let v = <b/>; for (;;) { v = <p>{v}</p> } return v }",
            &["b < =?! < {} < p", "p"],
        ),
    ]);
}

#[test]
fn what_a_function_that_is_called_can_be_given_besides_is_not_told() {
    assert_places(&[
        (
            "export const f = a => <ul>{a}</ul>; const g = () => { const v = <b/>; return <p>{f(<li/>)}{v}</p> }",
            &[
                "ul < = < {} < p",
                "b < = < {} < p",
                "p",
                "li < =?! < {} < ul < = < {} < p",
            ],
        ),
        // The other way round, too
        (
            "export const f = a => <ul>{a}</ul>; const g = () => { const v = <b/>; return <p>{v}{f(<li/>)}</p> }",
            &[
                "ul < = < {} < p",
                "b < = < {} < p",
                "p",
                "li < =?! < {} < ul < = < {} < p",
            ],
        ),
    ]);
}

#[test]
fn what_goes_over_a_limit_is_left_where_it_is_written() {
    let list = |length: usize| {
        let source = format!(
            "const f = () => {{ const v = [{}]; return <p>{{v}}</p> }}",
            "<b/>,".repeat(length)
        );
        places(&source).swap_remove(0)
    };
    assert_eq!(list(100), "b < = < {} < p");
    assert_eq!(list(20_001), "b");
}

/// Whether the other function runs is not known, so each value may be the one that is rendered.
#[test]
fn a_variable_that_another_function_sets_may_have_each_value() {
    assert_places(&[(
        "function f(a) { let v = <b/>; a.forEach(() => { v = <i/> }); return <p>{v}</p> }",
        &["b < =1 < {} < p", "i < =1 < {} < p", "p"],
    )]);
}

#[test]
fn a_list_that_has_itself_in_it_is_not_followed_again() {
    for source in [
        "function f(xs) { let a = []; for (const x of xs) { a = [...a, <b/>]; } return <p>{a}</p> }",
        "function f(xs) { let a = []; xs.forEach(x => { a = [...a, <b/>]; }); return <p>{a}</p> }",
        "function f(xs) { let a = []; for (const x of xs) { a = [a, <b/>]; } return <p>{a}</p> }",
        "function f(xs) { let a = <i/>; for (const x of xs) { a = [a, a]; } return <p>{a}</p> }",
    ] {
        let found = places(source);
        assert!(found.iter().all(|place| !place.contains("< p")), "{source}: {found:?}");
    }
}

#[test]
fn a_list_that_is_in_many_others_is_read_once() {
    let started = Instant::now();
    let with = |line: &dyn Fn(usize) -> String, count: usize| {
        let lines: String = (0..count).map(line).collect();
        places(&format!(
            "function f(p) {{ let l = [<b/>]; {lines}return <p>{{l}}</p> }}"
        ))
    };
    let conditions = with(&|index| format!("if (p.a{index}) l = [...l, <b/>]; "), 60);
    assert_eq!(conditions.len(), 62);
    // The element is rendered many times, and is where it is first
    assert_eq!(with(&|_| "l = [...l, ...l]; ".to_owned(), 60), ["b < = < {} < p", "p"]);
    // Deeper than what is followed
    assert_eq!(with(&|_| "l = [l]; ".to_owned(), 5_000), ["b", "p"]);
    // Twice as many steps for each line would take years
    assert!(started.elapsed() < Duration::from_secs(30));
}

#[test]
fn an_element_that_a_function_in_the_expression_keeps_is_with_the_others() {
    let start = "function f(x) { const v = <b/>; return <p>{(() => { let w; ";
    let end = " return w; })()}</p> }";
    for (statement, expected) in [
        (
            "if (x) { w = <i/>; } else { w = v; }",
            ["b < =1 < {} < p", "p", "i < =1 < {} < p"],
        ),
        (
            "w = <i/>; if (x) { w = v; }",
            ["b < =1 < {} < p", "p", "i < =1 < {} < p"],
        ),
    ] {
        assert_eq!(places(&format!("{start}{statement}{end}")), expected, "{statement}");
    }
}
