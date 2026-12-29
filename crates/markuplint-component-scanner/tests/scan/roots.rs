//! What the function of a component returns.

use super::{rendered, rendered_by};

#[test]
fn are_found_through_the_code() {
    for (body, tree) in [
        ("return <a />;", "<a/>"),
        ("return (<a />);", "<a/>"),
        ("const a = <a />; return a;", "<a/>"),
        (
            "let a; if (props.b) { a = <b />; } else { a = <c />; } return a;",
            "(<b/>|<c/>)",
        ),
        ("if (props.b) return <b />; return <c />;", "(<b/>|<c/>)"),
        ("if (props.b) return null; return <c />;", "(-|<c/>)"),
        ("return props.b && <b />;", "(-|<b/>)"),
        ("return props.b ?? <b />;", "(?|<b/>)"),
        ("if (false) return <a />; return <button />;", "<button/>"),
        ("function b() { return <b />; } return b();", "<b/>"),
        ("return [<a />, <b />];", "[<a/>, <b/>]"),
        ("return props.b.map(b => <li>{b}</li>);", "<li>?</>*"),
        ("return <><a /><b /></>;", "[<a/>, <b/>]"),
        ("return <><a /></>;", "<a/>"),
        ("return <>text</>;", "'text'"),
        ("return props.b ? <b /> : 'text';", "(<b/>|'text')"),
        ("return props.b ? <b /> : props.children;", "(<b/>|children)"),
        (
            "switch (props.b) { case 1: return <a />; default: return <b />; }",
            "(<a/>|<b/>)",
        ),
        ("try { return <a />; } catch { return <b />; }", "(<a/>|<b/>)"),
    ] {
        assert_eq!(rendered_by(body), tree, "{body}");
    }
    assert_eq!(rendered("const b = () => <b />; const A = () => b();"), "<b/>");
}

#[test]
fn are_none_without_jsx() {
    for body in [
        "",
        "return;",
        "return null;",
        "return 'text';",
        "return props.children;",
        "return f(<a />);",
        "return ['a', 1];",
        "const a = <a />; f(a);",
        "return () => <a />;",
    ] {
        assert_eq!(rendered_by(body), "no component", "{body}");
    }
}

#[test]
fn are_none_for_a_function_that_the_analysis_does_not_support() {
    assert_eq!(
        rendered("function A(p) { eval('p = 1'); return <a />; }"),
        "no component"
    );
}

#[test]
fn are_told_of_a_component_that_is_always_given_props() {
    for (source, tree) in [
        ("const A = (props = {}) => <a {...props} />;", "<a ...props>children</>"),
        (
            "const A = (props = { b: 1 }) => <a {...props} />;",
            "<a ...props>children</>",
        ),
        ("const A = ({ b } = {}) => <a c={b} />;", "<a c=props.b/>"),
        (
            "const A = props => <a {...(props.b ? props : {})} />;",
            "<a ...?>?(?, children)</>",
        ),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}
