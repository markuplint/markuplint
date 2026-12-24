//! What a syntax error says and where. Each source has a `▲` at the place, which is not in what is read.

use markuplint_jsx_parser::SourceTree;

fn check(cases: &[(&str, &str)]) {
    for (marked, message) in cases {
        let offset = marked.find('▲').unwrap();
        let error = SourceTree::read(&marked.replace('▲', "")).expect_err(marked);
        assert_eq!((error.message.as_str(), error.offset), (*message, offset), "{marked}");
    }
}

#[test]
fn an_unexpected_token_is_named() {
    check(&[
        ("<div><▲!-- a --></div>", "Unexpected token `!`"),
        ("a <!-- b;\n<c ▲'<!--'/>", "Unexpected token `'<!--'`"),
        ("a = ▲)", "Unexpected token `)`"),
        (
            "<a ▲\"0123456789012345678901234567890\"/>",
            "Unexpected token `\"0123456789012345678…`",
        ),
        ("<a ▲", "Unexpected end of file"),
        (
            "<a ▲\"012345678901234567\"/>",
            "Unexpected token `\"012345678901234567\"`",
        ),
        ("<a ▲`b\nc`/>", "Unexpected token ``b`"),
        ("é = ▲)", "Unexpected token `)`"),
    ]);
}

#[test]
fn an_element_that_is_not_closed_is_named_where_it_starts() {
    check(&[
        ("<▲p>a", "Expected corresponding JSX closing tag for 'p'."),
        (
            "<div>\n  <▲p>a\n</div>",
            "Expected corresponding JSX closing tag for 'p'.",
        ),
        (
            "<div><▲A.b>\n<c/></div>",
            "Expected corresponding JSX closing tag for 'A.b'.",
        ),
        ("▲<><a/>", "Expected corresponding closing tag for JSX fragment."),
        (
            "<div>▲<>a</div>",
            "Expected corresponding closing tag for JSX fragment.",
        ),
        ("<><▲p>a</>", "Expected corresponding JSX closing tag for 'p'."),
        ("<><▲p><></></>", "Expected corresponding JSX closing tag for 'p'."),
        ("<A.b><▲p>a</A . b>", "Expected corresponding JSX closing tag for 'p'."),
        ("<a:b><▲p>a</a : b>", "Expected corresponding JSX closing tag for 'p'."),
        (
            "<div><▲p>a</ /* < */ div>",
            "Expected corresponding JSX closing tag for 'p'.",
        ),
        (
            "< ><▲p>a</ /* > */ >",
            "Expected corresponding JSX closing tag for 'p'.",
        ),
        (
            "▲<><a/><>b</ // c\n>",
            "Expected corresponding closing tag for JSX fragment.",
        ),
        (
            "<A /* < */ . b><▲p></A.b>",
            "Expected corresponding JSX closing tag for 'p'.",
        ),
    ]);
}

#[test]
fn an_end_tag_of_nothing_is_named_where_it_is() {
    check(&[
        ("<div>a</▲p>", "Expected corresponding JSX closing tag for 'div'."),
        (
            "<div><p>a</▲b></div>",
            "Expected corresponding JSX closing tag for 'p'.",
        ),
    ]);
}

#[test]
fn what_is_not_terminated_is_named_where_the_rest_was_read() {
    check(&[
        ("a = 'b▲\nc", "Unterminated string"),
        ("a = 'b▲\r\nc", "Unterminated string"),
        ("a = 'b▲", "Unterminated string"),
        ("a = \"b▲\nc", "Unterminated string"),
        ("a = 'b▲\n", "Unterminated string"),
        ("a = 'b\\\nc▲\nd", "Unterminated string"),
        ("a = 'b\\\r\nc▲\r\nd", "Unterminated string"),
        ("<a b=\"c\n▲", "Unterminated string"),
        ("<a b=\"c\n/>\n▲", "Unterminated string"),
        ("a = `b\nc\n▲", "Unterminated string"),
        ("a /* b\n▲", "Unterminated multiline comment"),
        ("a = ▲/b", "Unterminated regular expression"),
    ]);
}

#[test]
fn a_comment_of_html_is_refused() {
    check(&[
        ("▲<!-- a -->\n<b/>", "HTML comments are not allowed"),
        ("a ▲<!-- b -->\nc", "HTML comments are not allowed"),
        ("a ▲<!-- b <!-- c d\ne", "HTML comments are not allowed"),
        ("a\n▲--> b\nc", "HTML comments are not allowed"),
        // The first is an operator, and in the string it is none
        ("a <!-- b['\\\n'];\nc ▲<!-- d e", "HTML comments are not allowed"),
        ("a = '<!--' + ▲)", "Unexpected token `)`"),
        ("a = ( // <!-- b▲", "Unexpected end of file"),
        ("a = (▲<!-- b )\n", "HTML comments are not allowed"),
        ("é ▲<!-- b -->\nc", "HTML comments are not allowed"),
        ("import 'a'\n▲<!-- b -->", "HTML comments are not allowed"),
        ("import 'a'\n▲--> b", "HTML comments are not allowed"),
        ("a = ▲)\n<!-- b", "Unexpected token `)`"),
        ("a = 1▲b\n<!-- c -->", "Invalid characters after number"),
        (
            "class A { public ▲public a }\n--> b",
            "Accessibility modifier already seen.",
        ),
        (
            "a <!-- b\nc▲ d",
            "Expected a semicolon or an implicit semicolon after a statement, but found none",
        ),
    ]);
}

#[test]
fn an_error_that_oxc_recovers_from_is_an_error_all_the_same() {
    check(&[
        ("▲\\u0069f (a) {}", "Keywords cannot contain escape characters"),
        ("a = '▲\\u{}'", "Invalid escape sequence"),
        ("class A { public ▲public a }", "Accessibility modifier already seen."),
    ]);
}

#[test]
fn what_oxc_stops_at_is_an_error() {
    check(&[
        ("a = 1▲b", "Invalid characters after number"),
        ("▲3 = 4", "Cannot assign to this expression"),
        (
            "<a/>▲<b/>",
            "Adjacent JSX elements must be wrapped in an enclosing tag.",
        ),
    ]);
}

#[test]
fn the_first_error_is_given() {
    check(&[
        ("const a; b = 1▲c; d = 2e", "Invalid characters after number"),
        // The lexer finds the second, and the parser the first
        (
            "class A { public ▲public a }\nb = '\\u{}'",
            "Accessibility modifier already seen.",
        ),
        ("({ a = 1, ▲. })", "Unexpected token `.`"),
        ("a 'b▲\nc", "Unterminated string"),
        // Oxc gives it no place
        ("<b\u{fffd}</b>▲", "File appears to be binary."),
        // It is accepted where Oxc goes on after it, and stops here
        (
            "class A<▲in",
            "Identifier expected. 'in' is a reserved word that cannot be used here.",
        ),
        // Both are accepted, but Oxc stops at the second
        (
            "type A = import(B)\nfunction f(a, ▲this) {}",
            "Identifier expected. 'this' is a reserved word that cannot be used here.",
        ),
    ]);
}

/// The stack that they need is more than any thread has unless it is asked for.
#[test]
fn a_source_that_is_nested_deeply_does_not_end_the_process() {
    let levels = 20_000;
    for (open, close) in [
        ("<a>", "</a>"),
        ("<a>{", "}</a>"),
        ("(", ")"),
        ("[", "]"),
        ("() => {", "}"),
    ] {
        let source = [open.repeat(levels), close.repeat(levels)].concat();
        // `()` is no expression, and all the others are empty
        assert_eq!(SourceTree::read(&source).is_ok(), open != "(", "{open}");
        assert!(SourceTree::read(&open.repeat(levels)).is_err(), "{open}");
    }
}
