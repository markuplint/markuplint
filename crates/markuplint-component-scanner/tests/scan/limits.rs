//! Code that is long, or nested deeply.

use super::{rendered, rendered_by, scanned};

#[test]
fn an_element_in_itself_is_unknown() {
    assert_eq!(
        rendered_by("let a = <a />; for (const b of props.c) { a = <b>{a}</b>; } return a;"),
        "(<a/>|<b>(<a/>|<b>?</>)</>)"
    );
}

#[test]
fn what_doubles_with_each_line_is_cut() {
    let lines: String = (0..200).map(|_| "a = <b>{a}{a}</b>;").collect();
    let (_, scan) = scanned(&format!(
        "function A(props) {{ let a = <a>{{props.children}}</a>; {lines} return a; }}"
    ));
    assert!(scan.nodes.len() < 1_000);
    assert!(scan.components[0].rendered.is_some());
}

/// Read twice each, these would not end.
#[test]
fn what_doubles_with_each_constant_is_read_once() {
    let lines = |last: &str, line: fn(usize) -> String| -> String {
        let lines: String = (1..200).map(line).collect();
        format!("{last} {lines}")
    };
    let nodes = lines("const a0 = <i/>;", |i| {
        format!("const a{i} = <b>{{a{0}}}{{a{0}}}</b>;", i - 1)
    });
    let objects = lines("const a0 = { b: 'c' };", |i| {
        format!("const a{i} = {{ ...a{0}, ...a{0} }};", i - 1)
    });
    for source in [
        format!("{nodes} const A = () => <p>{{a199}}</p>;"),
        format!("{objects} const A = () => <p {{...a199}} />;"),
        format!("function A() {{ {objects} return <p {{...a199}} />; }}"),
        format!(
            "function A(a0) {{ {} return <p {{...a199}} />; }}",
            &objects["const a0 = { b: 'c' };".len()..]
        ),
    ] {
        assert!(scanned(&source).1.components[0].rendered.is_some());
    }
}

#[test]
fn a_property_of_itself_is_unknown() {
    for line in [
        "a = a.b;",
        "a = a.b.c;",
        "a = a.b.c.d;",
        "const { b, ...c } = a; a = c.d;",
    ] {
        let source = |last: &str| rendered_by(&format!("let a; while (props.b) {{ {line} }} return {last};"));
        assert_eq!(source("<p {...a} />"), "<p ...?>?</>", "{line}");
        assert_eq!(source("<p>{f(a)}</p>"), "<p>?</>", "{line}");
    }
}

#[test]
fn constants_that_are_in_each_other_end() {
    for (source, tree) in [
        ("const a = <b>{a}</b>; const A = () => <p>{a}</p>;", "<p><b>?</></>"),
        (
            "const a = <b>{c}</b>; const c = <i>{a}</i>; const A = () => <p>{a}</p>;",
            "<p><b><i>?</></></>",
        ),
        (
            "const a = { ...c }; const c = { ...a }; const A = () => <p {...a} />;",
            "<p ...?>?</>",
        ),
        (
            "const a = <b {...c} />; const c = { d: a }; const A = () => <p>{a}</p>;",
            "<p><b d=?/></>",
        ),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}

#[test]
fn long_and_deep_code_is_read() {
    let many = |count: usize, text: &str| text.repeat(count);
    let deep = format!("const A = () => {}{};", many(5_000, "<a>"), many(5_000, "</a>"));
    let constants = (1..5_000).fold(String::new(), |code, i| {
        code + &format!("const a{i} = <b>{{a{}}}</b>;", i - 1)
    });
    for source in [
        deep,
        format!("const A = () => <a>{}</a>;", many(20_000, "<b c='d' />")),
        format!("const A = (p) => <a>{}</a>;", many(5_000, "{f(p.children)}")),
        format!("const A = (p) => <a {} />;", many(5_000, "{...p} ")),
        many(5_000, "const A = () => <a />;"),
        format!("const A = (p) => {{ {} return <a /> }};", many(5_000, "f(p);")),
        format!("const A = f{}`x`;", many(3_000, "(1)")),
        format!("const a0 = <i/>; {constants} const A = () => <p>{{a4999}}</p>;"),
    ] {
        assert_ne!(scanned(&source).1.components.len(), 0);
    }
}
