//! What the records of `@markuplint/jsx-parser` (`records.rs`) do not say of the tree.

use markuplint_jsx_parser::{AttributeKind, AttributeValue, Kind, PieceText, Place, SourceTree, Span, TextPiece};

fn read(source: &str) -> SourceTree {
    SourceTree::read(source).unwrap()
}

/// The names of the elements, with the place of each and whether it is apart from it.
fn elements(source: &str) -> Vec<(String, Place, bool)> {
    read(source)
        .nodes
        .into_iter()
        .filter_map(|node| match node.kind {
            Kind::Element(element) => Some((element.name.unwrap_or_default(), node.place, node.is_apart)),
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
            (name("a"), Place::Root, false),
            (name("d"), Place::Attribute(0, 1), false),
            (name("f"), Place::Attribute(0, 2), false),
            (name("g"), Place::Expression(3), false),
            (name("h"), Place::Expression(5), true),
            // What it is written in starts again with each node, so nothing sets it apart
            (name("i"), Place::Expression(7), false),
        ]
    );
    assert_eq!(
        elements("<a>{[function () { return <b/> }, <c/>, class { d = <d/> }]}{...e.map(f => <f/>)}</a>"),
        [
            (name("a"), Place::Root, false),
            (name("b"), Place::Expression(1), true),
            (name("c"), Place::Expression(1), false),
            (name("d"), Place::Expression(1), true),
            (name("f"), Place::Expression(5), false),
        ]
    );
    assert_eq!(
        elements("<c><b<{ [<a/>]: 1 }>/></c>")[2],
        (name("a"), Place::Root, true)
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
        ("c.map((() => { return <b/> }) as D)", false),
        ("c.map(d ? () => { return <b/> } : () => {})", false),
        ("(d ? () => { return <b/> } : () => {})()", false),
        ("(async () => { return <b/> })()", false),
        ("Promise.all(c.map(async () => { return <b/> }))", false),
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
        // It gives an iterator
        ("(function* () { return <b/> })()", true),
        // What becomes of the result is not told
        ("c(() => { return <b/> })", true),
        ("c.filter(() => { return <b/> })", true),
        ("c[map](() => { return <b/> })", true),
        ("c.map(d || (() => { return <b/> }))", true),
        ("c['map'](() => { return <b/> })", true),
        ("new (function () { return <b/> })()", true),
    ] {
        let found = elements(&format!("<a>{{{code}}}</a>"));
        assert_eq!(found[1..], [("b".to_owned(), Place::Expression(1), is_apart)], "{code}");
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
        assert_eq!(found[1..], [("b".to_owned(), Place::Expression(1), true)], "{code}");
    }
}

/// What stands between an element of `<a>{…}</a>` and the braces.
fn around(code: &str) -> Vec<&'static str> {
    let tree = read(&format!("<a>{{{code}}}</a>"));
    let place = |id: usize| match tree.nodes[id].place {
        Place::Expression(outer) if !tree.nodes[id].is_apart => Some(outer),
        _ => None,
    };
    let elements = (1..tree.nodes.len()).filter(|id| matches!(tree.nodes[*id].kind, Kind::Element(_)));
    elements
        .map(|id| match place(id).map(|outer| &tree.nodes[outer].kind) {
            Some(Kind::Expression(_)) => "nothing",
            Some(Kind::Unknown) => "unknown",
            Some(Kind::Elsewhere(_)) => "elsewhere",
            _ => "apart",
        })
        .collect()
}

#[test]
fn what_is_given_to_code_is_in_an_unknown_element() {
    for code in [
        "b(<c/>)",
        "b(<></>)",
        "b(d, { e: f => <c/> })",
        "b([d && <c/>])",
        "b(d.map(e => <c/>))",
        "b.d(<c/>)",
        "b?.(<c/>)",
        "new B(<c/>)",
        "b`${<c/>}`",
        "(d => d)(<c/>)",
        // Another argument than the ones that are rendered
        "b.map(d => d, <c/>)",
        "b.filter(d => <c/>)",
        "b[map](d => <c/>)",
        "b.map(d => d, d => <c/>)",
        "B.all(<c/>)",
        "b.fill(d, <c/>)",
        "Array.from(<c/>, d => d)",
        "Children.toArray(b, <c/>)",
        // Nothing that is known to give it back
        "b.from(<c/>, d => <c/>)",
        "toArray(<c/>)",
        "b(createPortal, <c/>)",
    ] {
        assert!(around(code).iter().all(|it| *it == "unknown"), "{code}");
    }
}

#[test]
fn what_a_call_is_known_to_give_back_is_in_place() {
    for code in [
        "b.map(d => <c/>)",
        "b.map((d => <c/>) as D)",
        "b.map(d ? e => <c/> : e => <c/>)",
        "(d ? () => <c/> : () => <c/>)()",
        "b.map(async d => <c/>)",
        "await Promise.all(b.map(async d => <c/>))",
        "Promise.all([<c/>, d])",
        "Array(3).fill(<c/>)",
        "Array.of(<c/>, <c/>)",
        "b.flatMap(d => [<c/>])",
        "React.Children.map(b, d => <c/>)",
        "Array.from(b, d => <c/>)",
        "Array.from({ length: 3 }, () => { return <c/> })",
        "b.reduce((d, e) => [d, <c/>, e], <c/>)",
        "[<c/>, b].filter(Boolean)",
        "[<c/>, b].filter(Boolean).slice(1)",
        "b.map(d => <c/>).filter(Boolean)",
        "[<c/>, b].sort(d)",
        "[<c/>, b].find(Boolean)",
        "({ b: () => <c/>, d })[e]()",
        "({ b: () => { return <c/> } }).b()",
        "[<c/>].concat(<c/>, [<c/>])",
        "React.Children.toArray(<c/>)",
        "cloneElement(<c/>, { d })",
        "React.cloneElement(<c/>)",
        "useMemo(() => <c/>, [])",
        "(() => <c/>)()",
        "{ d: <c/> }[e]",
        "b && (d ? <c/> : [<c/>])",
    ] {
        assert!(around(code).iter().all(|it| *it == "nothing"), "{code}");
    }
}

#[test]
fn what_a_portal_renders_is_elsewhere() {
    assert_eq!(around("createPortal(<c/>, d)"), ["elsewhere"]);
    assert_eq!(
        around("ReactDOM.createPortal(b ? <c/> : [<c/>], d)"),
        ["elsewhere", "elsewhere"]
    );
    assert_eq!(around("b(createPortal(<c/>, d))"), ["elsewhere"]);
    assert_eq!(around("createPortal(b(<c/>), d)"), ["unknown"]);
    // Where it is itself is not known
    assert_eq!(around("() => { return createPortal(<c/>, d) }"), ["apart"]);
    assert_eq!(around("this.createPortal(<c/>)"), ["unknown"]);
}

#[test]
fn a_portal_renders_nothing_in_its_place() {
    let tree = read("<a>{createPortal(<b/>, c)}</a>");
    let Kind::Expression(braces) = &tree.nodes[1].kind else {
        panic!()
    };
    assert_eq!(braces.text, Some(vec![]));
    assert!(!braces.renders_unknown_element);
}

/// There can be other tags and `>` in it: in the type arguments, the values and the comments.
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

/// The JSX there is rendered somewhere else, if at all.
#[test]
fn what_is_in_a_default_or_a_key_is_apart() {
    for code in [
        "import(<b/>)",
        "function (c = <b/>) {}",
        "(c = <b/>) => c",
        "({ c = <b/> }) => c",
        "([c = <b/>]) => c",
        "((c = <b/>) => c)()",
        "c.map((d = <b/>) => d)",
        "@c(<b/>) class {}",
        "class extends c(<b/>) {}",
        "class { @c(<b/>) d() {} }",
        "class { constructor(@c(<b/>) d) {} }",
        "class { [<b/>]() {} }",
        "class<C extends { [<b/>]: 1 }> {}",
        "class implements C<{ [<b/>]: 1 }> {}",
        "c<{ [<b/>]: 1 }>()",
        "[c = <b/>] = d",
        "({ c: d.e = <b/> } = f)",
        "({ [<b/>]: 1 })",
        "({ [<b/>]() {} })",
        "({ get [<b/>]() { return 1 } })",
        "c as { [<b/>]: 1 }",
    ] {
        let found = elements(&format!("<a>{{{code}}}</a>"));
        assert_eq!(found[1..], [("b".to_owned(), Place::Expression(1), true)], "{code}");
    }
    // What is beside it is not
    for code in [
        "({ [c]: <b/> })",
        "(c = <d/>) => <b/>",
        "({ c = <d/> } = <b/>)",
        "c.map((e = <d/>) => { return <b/> })",
    ] {
        let found = elements(&format!("<a>{{{code}}}</a>"));
        let found = found.into_iter().find(|(name, ..)| name == "b");
        assert_eq!(found, Some(("b".to_owned(), Place::Expression(1), false)), "{code}");
    }
}

#[test]
fn a_statement_has_it_in_every_place() {
    // The mark tells nothing here, as each is in no element
    for (source, is_apart) in [
        ("function f(b = <a/>) {}", true),
        ("let { b = <a/> } = c", false),
        ("for (b[<a/>] of c);", false),
        ("for (const { b = <a/> } of c);", false),
        ("for (const { b = <a/> } in c);", false),
        ("try {} catch ({ b = <a/> }) {}", false),
        ("@b(<a/>) class A {}", true),
        ("let b: { [<a/>]: 1 }", true),
        ("interface A { [<a/>]: 1 }", true),
        ("enum A { b = f(<a/>) }", false),
        ("<b<{ [<a/>]: 1 }>/>", true),
    ] {
        let found = elements(source);
        let found = found.into_iter().find(|(name, ..)| name == "a");
        assert_eq!(found, Some(("a".to_owned(), Place::Root, is_apart)), "{source}");
    }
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
    let tree = read("a <!-- b; <c>{'<!--'}{`<!--`}</c>");
    for (id, start) in [(1, 15), (2, 23)] {
        let Kind::Expression(braces) = &tree.nodes[id].kind else {
            panic!("{id}")
        };
        let span = Span { start, end: start + 4 };
        let text = PieceText::Source(span);
        assert_eq!(braces.text, Some(vec![Some(TextPiece { span, text })]));
    }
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
fn a_call_of_map_is_a_loop_when_its_callback_returns_jsx() {
    for (code, is_loop) in [
        ("a.map(b => <c/>)", true),
        ("a.map((b) => (<></>))", true),
        ("(a.map)((b => <c/>))", true),
        ("a[map](b => <c/>)", false),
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
