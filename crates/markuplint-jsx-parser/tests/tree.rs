//! What the records of `@markuplint/jsx-parser` (`records.rs`) do not say of the tree.

use markuplint_jsx_parser::{AttributeKind, AttributeValue, Kind, Place, SourceTree, Span};

fn read(source: &str) -> SourceTree {
    SourceTree::read(source).unwrap()
}

/// The names of the elements, with the place and the two marks of each.
fn elements(source: &str) -> Vec<(String, Place, bool, bool)> {
    read(source)
        .nodes
        .into_iter()
        .filter_map(|node| match node.kind {
            Kind::Element(element) => Some((
                element.name.unwrap_or_default(),
                node.place,
                node.is_apart,
                node.is_overlooked,
            )),
            _ => None,
        })
        .collect()
}

#[test]
fn a_node_knows_what_it_is_written_in() {
    let name = str::to_owned;
    assert_eq!(
        elements("<a b c={<d/>} {...e(<f/>)}>{() => <g/>}{() => { return <h>{<i/>}</h> }}</a>"),
        [
            (name("a"), Place::Root, false, false),
            (name("d"), Place::Attribute(0, 1), false, false),
            (name("f"), Place::Attribute(0, 2), false, false),
            (name("g"), Place::Expression(3), false, false),
            (name("h"), Place::Expression(5), true, false),
            // What it is written in starts again with each node, so nothing sets it apart
            (name("i"), Place::Expression(7), false, false),
        ]
    );
    assert_eq!(
        elements("<a>{[function () { return <b/> }, <c/>, class { d = <d/> }]}{...e.map(f => <f/>)}</a>"),
        [
            (name("a"), Place::Root, false, false),
            (name("b"), Place::Expression(1), true, false),
            (name("c"), Place::Expression(1), false, false),
            (name("d"), Place::Expression(1), true, false),
            (name("f"), Place::Expression(5), false, false),
        ]
    );
    assert_eq!(
        elements("<c><b<{ [<a/>]: 1 }>/></c>")[2],
        (name("a"), Place::Root, false, true)
    );
}

#[test]
fn what_a_function_returns_that_is_called_in_place_is_not_apart() {
    for (code, is_apart) in [
        ("(() => <b/>)()", false),
        ("(() => { return <b/> })()", false),
        ("(function () { if (c) { return <b/> } })()", false),
        (
            "(() => { try { switch (c) { case 1: return <b/> } } finally {} })?.()",
            false,
        ),
        ("c.map(() => { return <b/> })", false),
        ("c?.flatMap(function () { return [<b/>] })", false),
        ("c[map](() => { return <b/> })", false),
        // `React.Children.map`
        ("c.map(d, () => { return <b/> })", false),
        ("c.map(d => { return d.map(() => { return <b/> }) })", false),
        ("c.map(d.map(() => {}), () => { return <b/> })", false),
        // Of the first function only
        ("c.map(() => {}, () => { return <b/> })", true),
        ("c.map(d, e, () => { return <b/> })", true),
        // What else is in the body
        ("(() => { const c = <b/>; return c })()", true),
        ("(() => { return () => { return <b/> } })()", true),
        ("c.map(() => { d(() => { return <b/> }) })", true),
        // It gives a promise or an iterator
        ("(async () => { return <b/> })()", true),
        ("(function* () { return <b/> })()", true),
        // What becomes of the result is not told
        ("c(() => { return <b/> })", true),
        ("c.filter(() => { return <b/> })", true),
        ("c['map'](() => { return <b/> })", true),
        ("new (function () { return <b/> })()", true),
    ] {
        let found = elements(&format!("<a>{{{code}}}</a>"));
        assert_eq!(
            found[1..],
            [("b".to_owned(), Place::Expression(1), is_apart, false)],
            "{code}"
        );
    }
}

#[test]
fn what_is_called_is_apart() {
    for code in [
        "(<b/>)()",
        "c(<b/>)(1)",
        "[<b/>].map(c)",
        "[() => <b/>].map(c => c())",
        "c(<b/>).d()",
    ] {
        let found = elements(&format!("<a>{{{code}}}</a>"));
        assert_eq!(
            found[1..],
            [("b".to_owned(), Place::Expression(1), true, false)],
            "{code}"
        );
    }
}

/// `@markuplint/jsx-parser` finds another name, other attributes or another end in each of these.
#[test]
fn a_start_tag_is_whole() {
    for (source, name, opening, attributes) in [
        (
            "<A<string> b=\"c\" {...d}>e</A>",
            "A",
            "<A<string> b=\"c\" {...d}>",
            &["b=\"c\"", "{...d}"][..],
        ),
        ("<A<B<C>>/>", "A", "<A<B<C>>/>", &[]),
        ("<a b=<c/> d/>", "a", "<a b=<c/> d/>", &["b=<c/>", "d"]),
        (
            "<a {...b}\n  c={d}/>",
            "a",
            "<a {...b}\n  c={d}/>",
            &["{...b}", "c={d}"],
        ),
        ("<a{...b}/>", "a", "<a{...b}/>", &["{...b}"]),
        ("<a b{...c}/>", "a", "<a b{...c}/>", &["b", "{...c}"]),
        ("<a b/**/:c=\"d\"/>", "a", "<a b/**/:c=\"d\"/>", &["b/**/:c=\"d\""]),
        ("<a/**/.b/>", "a.b", "<a/**/.b/>", &[]),
        ("< a/>", "a", "< a/>", &[]),
    ] {
        let tree = read(source);
        let Kind::Element(element) = &tree.nodes[0].kind else {
            panic!("{source}")
        };
        let raw = |span: Span| &source[span.start..span.end];
        let found: Vec<_> = element.attributes.iter().map(|attribute| raw(attribute.span)).collect();
        assert_eq!(
            (element.name.as_deref(), raw(element.opening), &found[..]),
            (Some(name), opening, attributes),
            "{source}"
        );
    }
}

#[test]
fn a_node_in_a_place_that_is_overlooked_is_there_with_a_mark() {
    for source in [
        "import(<a/>)",
        "function f(b = <a/>) {}",
        "(@b(<a/>) class {})",
        "class A extends b(<a/>) {}",
        "class A<B extends { [<a/>]: 1 }> {}",
        "class A implements B<{ [<a/>]: 1 }> {}",
        "b<{ [<a/>]: 1 }>()",
        "let { b = <a/> } = c",
        "[b = <a/>] = c",
        "({ [<a/>]: 1 })",
        "({ [<a/>]() {} })",
        "({ get [<a/>]() { return 1 } })",
        "for (b[<a/>] of c);",
        "try {} catch ({ b = <a/> }) {}",
        "let b: { [<a/>]: 1 }",
        "interface A { [<a/>]: 1 }",
        "<b<{ [<a/>]: 1 }>/>",
    ] {
        let found = elements(source);
        let (.., is_overlooked) = found.iter().find(|(name, ..)| name == "a").expect(source);
        assert!(is_overlooked, "{source}");
    }
    // So is all that is in it
    assert!(
        elements("import(<a b={<c/>}>{<d/>}</a>)")
            .iter()
            .all(|(.., is_overlooked)| *is_overlooked)
    );
}

/// Oxc takes the rest of the line for a comment of HTML, and TypeScript does not.
#[test]
fn what_looks_like_the_start_of_a_comment_of_html_is_read_as_operators() {
    let script = "a<!--b && <c/>\nd <!-- e[`\n${<f/>}<!--`], <g/>; h <!-- i; // <!-- j\n<k/>";
    for source in [script, &format!("import 'a'\n{script}")] {
        let tree = read(source);
        let found: Vec<_> = tree
            .nodes
            .iter()
            .map(|node| &source[node.span.start..node.span.end])
            .collect();
        assert_eq!(found, ["<c/>", "<f/>", "<g/>", "<k/>"], "{source}");
        assert_eq!(tree.comments.len(), 1, "{source}");
    }
    // One can be in what another one is given, and other operators stay what they are
    assert_eq!(elements("a <!-- b[c <!-- d]; void 0; <e/>").len(), 1);
    // It stays what it is in a string
    let source = "a <!-- b; <c>{'<!--'}{`<!--`}</c>";
    let tree = read(source);
    let texts: Vec<_> = [1, 2].map(|id| tree.rendered_text(id, source)).into();
    let written: Vec<u16> = "<!--".encode_utf16().collect();
    assert_eq!(texts, [Some(written.clone()), Some(written)]);
}

#[test]
fn a_name_has_no_space_and_no_comment() {
    let names: Vec<_> = elements("[<a . b/>, <c /**/ : d/>, <this.e/>, <f-g/>, <></>]")
        .into_iter()
        .map(|(name, ..)| name)
        .collect();
    assert_eq!(names, ["a.b", "c:d", "this.e", "f-g", ""]);
}

#[test]
fn an_attribute_has_its_quotes_or_braces_and_no_space() {
    let tree = read("<a b = 'c' d={ e } f=<g/> {... h} i:j/>");
    let Kind::Element(element) = &tree.nodes[0].kind else {
        panic!()
    };
    let span = |start, end| Span { start, end };
    let given: Vec<_> = element
        .attributes
        .iter()
        .map(|attribute| (attribute.span, attribute.kind))
        .collect();
    let named = |start, end, value| AttributeKind::Named {
        name: span(start, end),
        value,
    };
    assert_eq!(
        given,
        [
            (span(3, 10), named(3, 4, Some(AttributeValue::Quoted(span(7, 10))))),
            (
                span(11, 18),
                named(11, 12, Some(AttributeValue::Expression(span(13, 18))))
            ),
            (span(19, 25), named(19, 20, Some(AttributeValue::Element(span(21, 25))))),
            (span(26, 33), AttributeKind::Spread),
            (span(34, 37), named(34, 37, None)),
        ]
    );
}

#[test]
fn what_the_code_tells_is_rendered() {
    for (child, text) in [
        // White space that is written as a reference is kept
        ("a&#10;b&#32;\n c", Some("a b c")),
        ("&constructor;&lt;", Some("&constructor;<")),
        ("{'a\\n&lt;'}", Some("a\n&lt;")),
        ("{(\"a\")}", Some("a")),
        ("{`a\\`b`}", Some("a`b")),
        ("{1e21}", Some("1e+21")),
        ("{0x10}", Some("16")),
        ("{.50}", Some("0.5")),
        ("{true}{null}{}{/* a */}", Some("")),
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
    ] {
        let source = format!("<title>{child}</title>");
        let tree = read(&source);
        let texts: Option<Vec<_>> = (0..tree.nodes.len())
            .filter(|id| tree.nodes[*id].place == Place::Child(0))
            .map(|id| tree.rendered_text(id, &source))
            .collect();
        assert_eq!(
            texts
                .map(|texts| String::from_utf16(&texts.concat()).unwrap())
                .as_deref(),
            text,
            "{child}"
        );
    }
}

#[test]
fn a_call_of_map_is_a_loop_when_its_callback_returns_jsx() {
    for (code, is_loop) in [
        ("a.map(b => <c/>)", true),
        ("a.map((b) => (<></>))", true),
        ("(a.map)((b => <c/>))", true),
        ("a[map](b => <c/>)", true),
        ("a.map(b => <c/>, d)", true),
        ("a?.map(b => <c/>)", true),
        ("a?.b.map(b => <c/>)", true),
        ("a.map?.(b => <c/>)", true),
        ("a.map(b => { return <c/> })", false),
        ("a.map(function () { return <c/> })", false),
        ("a.map(b => b && <c/>)", false),
        ("a.map(b => b)", false),
        ("a.map(b, c => <c/>)", false),
        ("a.map(b)", false),
        ("a.map()", false),
        ("a.filter(b => <c/>)", false),
        ("a?.filter(b => <c/>)", false),
        ("a['map'](b => <c/>)", false),
        ("map(b => <c/>)", false),
        ("map?.(b => <c/>)", false),
        ("a?.map", false),
    ] {
        let tree = read(&format!("<a>{{{code}}}</a>"));
        let Kind::Expression(braces) = &tree.nodes[1].kind else {
            panic!("{code}")
        };
        assert_eq!(braces.is_map, is_loop, "{code}");
    }
}
