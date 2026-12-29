//! The elements that a function makes.

use super::elements;

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (body, values) in expected {
        let mut found = elements(&format!("function A(p) {{ {body} }}"));
        found.sort_unstable();
        assert_eq!(found, values, "{body}");
    }
}

#[test]
fn are_all_that_are_written_in_it() {
    check([
        ("return <a><b /></a>;", &["<a>[<b>]", "<b>"]),
        ("if (p.a) return <a />; return <b />;", &["<a>", "<b>"]),
        ("return p.a;", &[]),
    ]);
}

#[test]
fn are_there_whatever_becomes_of_them() {
    check([
        ("p.f(<a />); return 1;", &["<a>"]),
        ("const a = <a />; return () => a;", &["<a>"]),
        ("return p.a.map(() => <a />);", &["<a>"]),
        ("return p.f({ g: () => <a /> });", &["<a>"]),
    ]);
}
