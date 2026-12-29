//! By which names a tag calls what it renders.

use super::called;

#[test]
fn a_call_by_a_name() {
    for (code, expected) in [
        ("children()", "children"),
        ("children?.()", "children"),
        ("(children)!()", "children"),
        ("props.children()", "props.children"),
        ("props?.header?.(a)", "props.header"),
        ("(props as a).header()", "props.header"),
        ("(a ? b : c)()", "b c"),
        ("(a ? children : children)?.()", "children children"),
        ("(a ? b : c).d()", "b.d c.d"),
        ("(a && b)()", "b"),
        ("(a || b.c)()", "a b.c"),
        ("(a ?? (b, c))()", "a c"),
        ("(a() as b)", "a"),
        ("a(), b()", "b"),
    ] {
        assert_eq!(called(code), expected, "{code}");
    }
}

#[test]
fn what_is_not_called_by_a_name() {
    for code in [
        "",
        "children",
        "children()()",
        "a.b.c()",
        "a[b]()",
        "a?.[b]()",
        "a?.[b].c()",
        "this.a()",
        "(() => a)()",
        "new A()",
        "await a()",
        "a() b",
        "...a()",
    ] {
        assert_eq!(called(code), "?", "{code}");
    }
    assert_eq!(called("(a ? b.c.d : e)()"), "? e");
}
