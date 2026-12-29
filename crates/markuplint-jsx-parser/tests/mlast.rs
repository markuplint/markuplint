use markuplint_jsx_parser::{
    Reader, Span,
    mlast::{self, ElementType, FragmentNamespace, Namespace, Node, NodeKind, RenderedText, StartTag},
};

fn utf16(text: &str) -> Vec<u16> {
    text.encode_utf16().collect()
}

/// By the letter that a name starts with.
fn element_type(name: &str) -> ElementType {
    if name.starts_with(|ch: char| ch.is_ascii_uppercase()) {
        ElementType::Authored
    } else {
        ElementType::Html
    }
}

fn read(source: &[u16]) -> Vec<Node> {
    mlast::read(&Reader::new(), source).unwrap().nodes(element_type)
}

fn start_tags(nodes: &[Node]) -> impl Iterator<Item = &StartTag> {
    nodes.iter().filter_map(|node| match &node.kind {
        NodeKind::StartTag(tag) => Some(tag),
        _ => None,
    })
}

#[test]
fn what_an_element_is_is_asked_once_for_each_name() {
    let mut asked = Vec::new();
    let source = utf16("<a><B/><></><a/><B/></a>");
    let nodes = mlast::read(&Reader::new(), &source).unwrap().nodes(|name| {
        asked.push(name.to_owned());
        ElementType::Html
    });
    assert_eq!(start_tags(&nodes).count(), 5);
    assert_eq!(asked, ["a", "B", ""]);
}

#[test]
fn an_element_is_in_the_namespace_that_the_ones_around_it_give() {
    use Namespace::{Html, MathMl, Svg};
    for (source, namespaces) in [
        ("<svg><path/></svg>", &[Svg, Svg][..]),
        ("<svg>{a && <path/>}</svg>", &[Svg, Svg]),
        ("<svg><>{a ? <path/> : b}</></svg>", &[Svg, Svg, Svg]),
        ("<SVG><a/></SVG>", &[Html, Html]),
        ("<svg><A><b/></A></svg>", &[Svg, Svg, Svg]),
        ("<svg><math/></svg>", &[Svg, Svg]),
        ("<math>{<mi/>}</math>", &[MathMl, MathMl]),
        (
            "<svg><foreignObject><a/><svg><b/></svg></foreignObject><c/></svg>",
            &[Svg, Svg, Html, Svg, Svg, Svg],
        ),
        ("<svg><foreignobject><a/></foreignobject></svg>", &[Svg, Svg, Svg]),
        ("<foreignObject><a/></foreignObject>", &[Svg, Html]),
        // Where it is rendered is not known
        ("<svg a={<b/>}>{() => { return <c/> }}</svg>", &[Svg, Html, Html]),
    ] {
        let nodes = read(&utf16(source));
        let found: Vec<_> = start_tags(&nodes).map(|tag| tag.namespace).collect();
        assert_eq!(found, namespaces, "{source}");
    }
}

#[test]
fn elements_that_nothing_is_around_are_in_the_namespace_that_their_names_tell() {
    use Namespace::{Html, MathMl, Svg};
    for (source, namespaces) in [
        ("<g><path/></g>", &[Svg, Svg][..]),
        ("<g><foreignObject><b/></foreignObject></g>", &[Svg, Svg, Html]),
        ("<div><g/></div>", &[Html, Html]),
        ("<lineargradient/>", &[Html]),
        // Each value of the code is by itself
        ("a ? <g/> : <b/>", &[Svg, Html]),
        ("<><g/>{a}<path/></>", &[Svg, Svg, Svg]),
        ("<><g/>{a && <b/>}</>", &[Html, Html, Html]),
        ("<><b/>{a && <g/>}</>", &[Html, Html, Svg]),
        (
            "<><React.Fragment><g/></React.Fragment><title/></>",
            &[Svg, Svg, Svg, Svg],
        ),
        // Names that both have
        ("<><title/><path/></>", &[Svg, Svg, Svg]),
        ("<><title/><font><b/></font></>", &[Html, Html, Html, Html]),
        ("<a><path/></a>", &[Svg, Svg]),
        ("<a><b/></a>", &[Html, Html]),
        ("<><a><b/></a><g/></>", &[Html, Html, Html, Html]),
        ("<><svg><b/></svg><math/><g/></>", &[Svg, Svg, Svg, MathMl, Svg]),
        ("<><a-b/><g/></>", &[Html, Html, Html]),
        // What is given to a component
        ("<A><g/></A>", &[Html, Svg]),
        ("<><A/><g/></>", &[Svg, Svg, Svg]),
        ("<div><A><g/></A></div>", &[Html, Html, Svg]),
        ("<><g/><A><b/></A></>", &[Svg, Svg, Svg, Html]),
        ("<><g/><A><title/></A></>", &[Svg, Svg, Svg, Svg]),
        ("<g><A><b/></A></g>", &[Svg, Svg, Svg]),
        (
            "<svg><foreignObject><A><g/></A></foreignObject></svg>",
            &[Svg, Svg, Html, Svg],
        ),
        ("<b a={<g/>}>{() => { return <path/> }}</b>", &[Html, Svg, Svg]),
    ] {
        let nodes = read(&utf16(source));
        let found: Vec<_> = start_tags(&nodes).map(|tag| tag.namespace).collect();
        assert_eq!(found, namespaces, "{source}");
    }
}

#[test]
fn the_content_of_a_raw_text_element_is_no_node_but_for_its_elements() {
    let kinds = |source: &str| {
        read(&utf16(source))
            .iter()
            .map(|node| {
                let kind = match node.kind {
                    NodeKind::StartTag(_) => "start",
                    NodeKind::EndTag { .. } => "end",
                    NodeKind::Text { .. } => "text",
                    NodeKind::Comment { .. } => "comment",
                    NodeKind::Expression(_) | NodeKind::Spread | NodeKind::Elsewhere(_) | NodeKind::Value(_) => "block",
                    NodeKind::Unknown { .. } => "unknown",
                };
                (kind, node.parent, node.depth)
            })
            .collect::<Vec<_>>()
    };
    let element_in_it = [
        ("start", None, 0),
        ("start", None, 0),
        ("text", Some(1), 1),
        ("end", None, 0),
        ("end", None, 0),
    ];
    assert_eq!(kinds("<style>a{b}<c>d</c></style>"), element_in_it);
    // The name is all that is asked
    assert_eq!(kinds("<Script>a{b}<c>d</c></Script>"), element_in_it);
    assert_eq!(
        kinds("<svg><style>a</style></svg>"),
        [
            ("start", None, 0),
            ("start", Some(0), 1),
            ("text", Some(1), 2),
            ("end", Some(0), 1),
            ("end", None, 0),
        ]
    );
    // It is of SVG as well where only the name of what it is in tells so
    assert_eq!(kinds("<g><style>a</style></g>"), kinds("<svg><style>a</style></svg>"));
}

#[test]
fn an_unknown_element_is_an_empty_one_before_what_is_in_it() {
    let nodes = read(&utf16("<p>{a(<b>c</b>)}</p>"));
    let found: Vec<_> = nodes
        .iter()
        .map(|node| {
            (
                node.span,
                node.parent,
                node.depth,
                matches!(node.kind, NodeKind::Unknown { .. }),
            )
        })
        .collect();
    let at = |start, end| Span { start, end };
    assert_eq!(
        found,
        [
            (at(0, 3), None, 0, false),
            (at(3, 16), Some(0), 1, false),
            (at(6, 6), Some(1), 2, true),
            (at(6, 9), Some(2), 3, false),
            (at(9, 10), Some(3), 4, false),
            (at(10, 14), Some(2), 3, false),
            (at(16, 20), None, 0, false),
        ]
    );
}

#[test]
fn what_is_given_to_code_is_in_the_namespace_that_its_names_tell_where_nothing_else_does() {
    use Namespace::{Html, Svg};
    for (source, namespaces) in [
        // As what is given to a component
        ("<p>{a(<path/>)}</p>", &[Html, Svg][..]),
        ("<svg>{a(<b/>)}</svg>", &[Svg, Svg]),
        // It is in another place of the document, whatever is around it
        ("<svg>{createPortal(<b/>, a)}</svg>", &[Svg, Html]),
        ("<p>{createPortal(<><path/></>, a)}</p>", &[Html, Svg, Svg]),
        ("<><path/>{createPortal(<b/>, a)}</>", &[Svg, Svg, Html]),
    ] {
        let nodes = read(&utf16(source));
        let found: Vec<_> = start_tags(&nodes).map(|tag| tag.namespace).collect();
        assert_eq!(found, namespaces, "{source}");
    }
}

#[test]
fn a_comment_is_in_a_tag_or_not() {
    let nodes = read(&utf16("/*a*/<b /*c*/ d={<e>{/*f*/}</e>} /*g*/>{/*h*/}</b /*i*/>"));
    let comments: Vec<_> = nodes
        .iter()
        .filter_map(|node| match node.kind {
            NodeKind::Comment { is_in_tag } => Some(is_in_tag),
            _ => None,
        })
        .collect();
    assert_eq!(comments, [false, true, true, true, false, false]);
}

#[test]
fn an_element_renders_the_text_of_its_children() {
    for (children, text) in [
        // White space that is written as a reference is kept
        ("a&#10;b&#32;\n c", Some("a b c")),
        ("&constructor;&lt;", Some("&constructor;<")),
        ("{'a\\n&lt;'}", Some("a\n&lt;")),
        ("{(\"a\")}", Some("a")),
        ("{`a\\`b`}", Some("a`b")),
        (
            "{'\\u{1F600}\\u4e8C\\x41\\b\\t\\v\\f\\r'}",
            Some("\u{1f600}二A\u{8}\t\u{b}\u{c}\r"),
        ),
        ("{'a\\\r\nb\\\rc\\\nd\\\u{2028}e'}", Some("abcde")),
        ("{`a\r\nb\rc`}", Some("a\nb\nc")),
        // Only the lower case makes an escape of a code
        ("{'\\U4E8C\\X41'}", Some("U4E8CX41")),
        // An octal escape goes up to `\377`
        ("{'\\0\\08\\101\\477\\8'}", Some("\0\08A'78")),
        ("{1e21}", Some("1e+21")),
        ("{0x10}", Some("16")),
        ("{.50}", Some("0.5")),
        ("{true}{null}{}{/* a */}", Some("")),
        ("a{'b'}{1}", Some("ab1")),
        ("{undefined}{[]}", Some("")),
        ("{(1, 'a')}{2, 'b'}", Some("ab")),
        ("{'a' as string}{'b'!}{'c' satisfies string}", Some("abc")),
        ("{'a' + ('b' + 1)}{1 + `c`}", Some("ab11c")),
        ("{`a${'b'}${1}`}", Some("ab1")),
        ("{`a${b}`}", None),
        // They are words in a string
        ("{`a${null}`}", None),
        ("{'a' + true}", None),
        ("{`${undefined}`}", None),
        ("{'a' + []}", None),
        // Nothing is computed
        ("{1 + 2}", None),
        ("{1 + 2 + 'a'}", None),
        ("{'a' - 1}", None),
        ("{'a' + b}", None),
        ("{a ? 'b' : 'b'}", None),
        ("{a && 'b'}", None),
        ("{['a']}", None),
        ("{[,]}", None),
        ("{t('a')}", None),
        ("{a}", None),
        ("{-1}", None),
        ("{1n}", None),
        ("{/a/}", None),
        ("{...a}", None),
        ("<a/>", None),
        ("a{b}c", None),
    ] {
        let nodes = read(&utf16(&format!("<title>{children}</title>")));
        let rendered = start_tags(&nodes).next().unwrap().rendered_text.as_ref();
        let expected = text.map_or(RenderedText::Unknown, |text| RenderedText::Known(utf16(text)));
        assert_eq!(rendered, Some(&expected), "{children}");
    }
    assert_eq!(
        start_tags(&read(&utf16("<title></title>")))
            .next()
            .unwrap()
            .rendered_text,
        None
    );
}

#[test]
fn a_surrogate_without_its_other_half_is_what_it_is() {
    let mut source = utf16("<title>");
    source.push(0xD83D);
    source.extend(utf16("é{'\\ud800'}&#xDC00;</title>"));
    let nodes = read(&source);
    let expected = vec![0xD83D, 0xE9, 0xD800, 0xDC00];
    assert_eq!(
        start_tags(&nodes).next().unwrap().rendered_text,
        Some(RenderedText::Known(expected))
    );
    // Every offset after it is that of the source
    assert_eq!(
        nodes.last().unwrap().span,
        Span {
            start: source.len() - "</title>".len(),
            end: source.len()
        }
    );
}

#[test]
fn a_surrogate_that_is_written_in_a_literal_is_what_it_is() {
    const HIGH: u16 = 0xD83D;
    const LOW: u16 = 0xDE00;
    const REPLACEMENT: u16 = 0xFFFD;
    // `H` and `L` stand for the two halves
    for (literal, expected) in [
        ("'H'", vec![HIGH]),
        ("(/* L */ `H` /* L */)", vec![HIGH]),
        ("'aH\\uFFFDL'", vec![u16::from(b'a'), HIGH, REPLACEMENT, LOW]),
        ("'\\u{0fffd}\u{FFFD}L'", vec![REPLACEMENT, REPLACEMENT, LOW]),
        (
            "'\\L\\\\H\\'H'",
            vec![LOW, u16::from(b'\\'), HIGH, u16::from(b'\''), HIGH],
        ),
        ("'H\\uDE00'", vec![HIGH, LOW]),
        ("'𠮷H'", [utf16("𠮷"), vec![HIGH]].concat()),
    ] {
        let source: Vec<u16> = utf16(&format!("<title>{{{literal}}}</title>"))
            .into_iter()
            .map(|unit| match u8::try_from(unit) {
                Ok(b'H') => HIGH,
                Ok(b'L') => LOW,
                _ => unit,
            })
            .collect();
        assert_eq!(
            start_tags(&read(&source)).next().unwrap().rendered_text,
            Some(RenderedText::Known(expected)),
            "{literal}"
        );
    }
}

#[test]
fn a_syntax_error_is_at_a_code_unit() {
    let error = mlast::read(&Reader::new(), &utf16("'é𠮷'; <a>")).err().unwrap();
    assert_eq!(error.offset, 8);
}

#[test]
fn what_the_names_tell_is_said_where_nothing_around_does() {
    use FragmentNamespace::{Known, NotAsked, Unknown};
    use Namespace::{Html, Svg};
    for (source, fragments) in [
        ("<A/>", &[Unknown][..]),
        ("<><A/></>", &[Unknown, Unknown]),
        ("<><A/><g/></>", &[Known(Svg), Known(Svg), Known(Svg)]),
        ("<><A/><div/></>", &[Known(Html), Known(Html), Known(Html)]),
        ("<A><B/></A>", &[Unknown, Unknown]),
        ("<div><A/></div>", &[Known(Html), NotAsked]),
        ("<div><A><B/></A></div>", &[Known(Html), NotAsked, Unknown]),
        ("<svg><A><B/></A></svg>", &[Unknown, NotAsked, NotAsked]),
    ] {
        let nodes = read(&utf16(source));
        let found: Vec<_> = start_tags(&nodes).map(|tag| tag.fragment_namespace).collect();
        assert_eq!(found, fragments, "{source}");
    }
}
