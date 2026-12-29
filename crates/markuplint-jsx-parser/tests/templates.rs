//! What is found of the tagged template literals of a source.

use markuplint_jsx_parser::templates::{TaggedTemplate, read};

fn units(source: &str) -> Vec<u16> {
    source.encode_utf16().collect()
}

/// Each as its name, its content and its expressions, cut out of the source by their offsets.
fn found(source: &str) -> Vec<(String, String, Vec<String>)> {
    let source = units(source);
    let cut = |start: usize, end: usize| String::from_utf16(&source[start..end]).unwrap();
    read(&source)
        .unwrap()
        .into_iter()
        .map(
            |TaggedTemplate {
                 name,
                 content,
                 expressions,
             }| {
                let expressions = expressions.iter().map(|it| cut(it.start, it.end)).collect();
                (name, cut(content.start, content.end), expressions)
            },
        )
        .collect()
}

fn names(source: &str) -> Vec<String> {
    found(source).into_iter().map(|(name, ..)| name).collect()
}

fn contents(source: &str) -> Vec<String> {
    found(source).into_iter().map(|(_, content, _)| content).collect()
}

#[test]
fn a_template_has_its_content_and_its_expressions() {
    let (name, content, expressions) = found("a = html`<p>${b} ${ {c: `}`} }${/* } */ d}</p>`").remove(0);
    assert_eq!(name, "html");
    assert_eq!(content, "<p>${b} ${ {c: `}`} }${/* } */ d}</p>");
    assert_eq!(expressions, ["${b}", "${ {c: `}`} }", "${/* } */ d}"]);
    assert_eq!(found("html``"), [("html".to_owned(), String::new(), vec![])]);
}

#[test]
fn a_tag_has_the_name_of_a_variable_or_of_a_member() {
    for source in [
        "html`a`",
        "html `a`",
        "html<T>`a`",
        "(html)`a`",
        r"\u0068tml`a`",
        "a.b.html`a`",
        "a[html]`a`",
        "a[(html)]`a`",
        "class A extends B { a() { super.html`a` } }",
        "(a as any).html`a`",
        // Not allowed by the grammar, which nothing here depends on
        "a?.html`a`",
        "a?.b.html`a`",
    ] {
        assert_eq!(names(source), ["html"], "{source}");
    }
    for source in [
        "`a`",
        "html()`a`",
        "a['html']`a`",
        "html!`a`",
        "(html as any)`a`",
        "(a?.html)`a`",
        "class A { #html; a() { this.#html`a` } }",
        "type A = `a${string}`",
    ] {
        assert_eq!(names(source), [""; 0], "{source}");
    }
}

#[test]
fn a_tag_can_be_a_template_itself() {
    assert_eq!(contents("a`b``c`"), ["b"]);
}

#[test]
fn templates_are_in_the_order_of_the_source() {
    for source in [
        "x ? a`1` : a`2`",
        "a`1`.b(a`2`)",
        "if (a`1`) a`2`; else a`3`",
        "for (const b of a`1`) a`2`",
        "class A { @b(a`1`) c = a`2` }",
        "({ [a`1`]: a`2` })",
        "enum A { b = a`1` }",
        "do { a`1` } while (a`2`)",
    ] {
        let mut sorted = contents(source);
        sorted.sort();
        assert!(!sorted.is_empty());
        assert_eq!(contents(source), sorted, "{source}");
    }
    assert_eq!(
        contents("a`1${a`2`}3${a`4`}`; a`5`"),
        ["1${a`2`}3${a`4`}", "2", "4", "5"]
    );
}

#[test]
fn offsets_are_in_code_units() {
    let template = read(&units("'\u{1F600}é'; a`\u{1F600}${b}`")).unwrap().remove(0);
    assert_eq!((template.content.start, template.content.end), (9, 15));
    assert_eq!((template.expressions[0].start, template.expressions[0].end), (11, 15));
    let error = read(&units("'\u{1F600}'; a.;")).unwrap_err();
    assert_eq!(error.offset, 8);
    // Half of a pair takes the place of a whole one in the text that is parsed
    let source = [&units("a`")[..], &[0xD83D], &units("`; a`b`")].concat();
    assert_eq!(read(&source).unwrap()[1].content.start, 8);
}

#[test]
fn a_source_is_read_as_typescript_without_jsx() {
    assert_eq!(contents("<any>a`1`; <T>(b) => a`2`"), ["1", "2"]);
    assert!(read(&units("a = <div>b</div>")).is_err());
}

#[test]
fn what_only_a_compiler_refuses_is_read() {
    for source in [
        "010; html`a`",
        "class A { b(@c(html`a`) d) {} }",
        "function a(@b(html`a`) c) {}",
    ] {
        assert_eq!(contents(source), ["a"], "{source}");
    }
}

#[test]
fn a_comment_of_html_is_none() {
    assert_eq!(contents("a<!--b\na`<!-- c -->`"), ["<!-- c -->"]);
}

#[test]
fn a_syntax_error_is_said_where_it_is() {
    for (marked, message) in [
        ("const ▲= 1", "Unexpected token `=`"),
        ("a`${b.▲}`", "Unexpected token `}`"),
        ("a`${`▲", "Unterminated string"),
        ("a`${b▲", "Expected `}` but found `EOF`"),
        ("a = <div▲/>", "Expected `>` but found `/`"),
        ("▲html`a` = 1", "Cannot assign to this expression"),
    ] {
        let offset = marked.find('▲').unwrap();
        let error = read(&units(&marked.replace('▲', ""))).expect_err(marked);
        assert_eq!((error.message.as_str(), error.offset), (message, offset), "{marked}");
    }
}

#[test]
fn a_source_that_is_nested_deeply_is_read() {
    let depth = 2_000;
    let source = format!("{}b{}", "a`${".repeat(depth), "}`".repeat(depth));
    let templates = read(&units(&source)).unwrap();
    assert_eq!(templates.len(), depth);
    assert_eq!(templates[depth - 1].content.start, 4 * depth - 2);
}
