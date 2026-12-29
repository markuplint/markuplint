//! Which declarations are components, with their names and places.

use markuplint_component_scanner::{Declared, Language, Node, scan};

use super::scanned;

/// The names of the components, each with the text from its place on.
fn names(source: &str) -> Vec<String> {
    let (units, scan) = scanned(source);
    let components = scan.components.iter().filter(|component| component.rendered.is_some());
    components
        .map(|component| {
            let rest = String::from_utf16_lossy(&units[component.offset..]);
            let place: String = rest.chars().take(6).collect();
            format!("{}@{place}", component.name.as_deref().unwrap_or("default"))
        })
        .collect()
}

fn check<const N: usize>(expected: [(&str, &[&str]); N]) {
    for (source, components) in expected {
        assert_eq!(names(source), components, "{source}");
    }
}

#[test]
fn have_their_names_and_places() {
    check([
        ("const A = () => <a />;", &["A@ A = ("]),
        ("const /* b */ A = () => <a />;", &["A@ /* b "]),
        ("const B = 1, A = () => <a />;", &["A@ A = ("]),
        ("const A: FC = () => <a />;", &["A@ A: FC"]),
        ("function A() { return <a />; }", &["A@ A() {"]),
        ("export async function A() { return <a />; }", &["A@ A() {"]),
        ("'😀'; function A() { return <a />; }", &["A@ A() {"]),
        (
            "class A extends Component { render() { return <a />; } }",
            &["A@ A ext"],
        ),
        ("export default function A() { return <a />; }", &["A@ A() {"]),
        ("export default function () { return <a />; }", &["default@export"]),
        ("export default () => <a />;", &["default@export"]),
        ("export default memo(() => <a />);", &["default@export"]),
        (
            "export default class extends Component { render() { return <a />; } }",
            &["default@export"],
        ),
    ]);
}

#[test]
fn are_in_the_order_of_what_they_are() {
    check([
        (
            "function f() { const B = () => <b />; class C extends Component { render() { return <c />; } } return <a />; }",
            &["B@ B = (", "f@ f() {", "C@ C ext"],
        ),
        ("function A() { return <a />; } const A = () => <b />;", &["A@ A = ("]),
    ]);
}

#[test]
fn are_not_in_another_one_of_their_kind() {
    check([
        (
            "const A = () => { const B = () => <b />; return <a />; };",
            &["A@ A = ("],
        ),
        (
            "function A() { function B() { return <b />; } return <a />; }",
            &["A@ A() {"],
        ),
        (
            "function A() { const f = () => { const B = () => <b />; }; return <a />; }",
            &["A@ A() {"],
        ),
        ("const o = { f() { function B() { return <b />; } } };", &["B@ B() {"]),
    ]);
}

#[test]
fn have_a_function_in_what_does_not_change_it() {
    check([
        ("const A = memo(() => <a />);", &["A@ A = m"]),
        (
            "const A = memo(forwardRef(function (p) { return <a />; }));",
            &["A@ A = m"],
        ),
        ("const A = connect(f)(() => <a />);", &["A@ A = c"]),
        ("const A = (memo(() => <a />) as any)!;", &["A@ A = ("]),
        ("const A = memo?.(() => <a />);", &["A@ A = m"]),
        (
            "const A = memo(class extends Component { render() { return <a />; } });",
            &["A@ A = m"],
        ),
        ("const A = { b: () => <a /> };", &[]),
        ("const A = [() => <a />];", &[]),
        ("const A = <a />;", &[]),
        ("const { A } = () => <a />;", &[]),
    ]);
}

#[test]
fn are_not_a_default_export_of_a_name() {
    check([
        ("export default A;", &[]),
        ("export default memo(A);", &[]),
        ("export default withLayout(() => <a />)(A);", &[]),
        ("export default (memo(A) as FC);", &[]),
        ("export default memo(() => <a />, A);", &["default@export"]),
        ("export = () => <a />;", &[]),
    ]);
}

#[test]
fn are_classes_of_react() {
    let class = |base: &str, member: &str| format!("class A {base} {{ {member} }}");
    let render = "render() { return <a />; }";
    for (base, member) in [
        ("extends Component", render),
        ("extends PureComponent<P>", render),
        ("extends React.Component", render),
        ("extends Component", "'render'() { return <a />; }"),
        ("extends Component", "render = () => <a />;"),
        ("extends Component", "render = (function () { return <a />; }) as F;"),
        ("extends Component", "render(): X; render() { return <a />; }"),
        (
            "extends Component",
            "static render() { return <b />; } render() { return <a />; }",
        ),
    ] {
        assert_eq!(names(&class(base, member)).len(), 1, "{base} {member}");
    }
    for (base, member) in [
        ("", render),
        ("extends Base", render),
        ("extends Preact.Component", render),
        ("extends Component", "static render() { return <a />; }"),
        ("extends Component", "#render() { return <a />; }"),
        ("extends Component", "['render']() { return <a />; }"),
        ("extends Component", "get render() { return () => <a />; }"),
        ("extends Component", "render = memo(() => <a />);"),
        ("extends Component", "draw() { return <a />; }"),
    ] {
        assert_eq!(names(&class(base, member)).len(), 0, "{base} {member}");
    }
}

#[test]
fn opt_out_with_a_comment() {
    const COMMENT: &str = "/** @pretends null */";
    for source in [
        "$\nfunction A() { return <a />; }",
        "$\nexport function A() { return <a />; }",
        "export $ function A() { return <a />; }",
        "$\n// other\nfunction A() { return <a />; }",
        "$\nexport default () => <a />;",
        "$\nexport default function () { return <a />; }",
        "$\n@b class A extends Component { render() { return <a />; } }",
        "$\nexport class A extends Component { render() { return <a />; } }",
        "$\nconst A = () => <a />;",
        "$\nexport const A = () => <a />;",
        "const $ A = () => <a />;",
        "const B = 1, $ A = () => <a />;",
        "function f() { $ const A = () => <a />; }",
    ] {
        let source = source.replace('$', COMMENT);
        assert_eq!(names(&source).len(), 0, "{source}");
    }
    for source in [
        "$\nconst B = 1, A = () => <a />;",
        "$\nconst B = 1; const A = () => <a />;",
        "const A = $ () => <a />;",
        "$; function A() { return <a />; }",
    ] {
        let source = source.replace('$', COMMENT);
        assert_eq!(names(&source).len(), 1, "{source}");
    }
}

#[test]
fn have_the_templates_and_the_calls_in_them() {
    let source = "const 😀 = 1; const A = styled(B.c).attrs(f(1))`${styled.d`x`}`, C = g`y`;";
    let (units, scan) = scanned(&source.replace('😀', "x"));
    let text = |range: &std::ops::Range<usize>| String::from_utf16_lossy(&units[range.clone()]);
    let found: Vec<_> = scan
        .components
        .iter()
        .map(|component| {
            let tags: Vec<String> = component.template_tags.iter().map(text).collect();
            let calls: Vec<String> = component
                .calls
                .iter()
                .map(|call| {
                    let arguments: Vec<String> = call.arguments.iter().map(text).collect();
                    format!("{}({})", text(&call.callee), arguments.join("; "))
                })
                .collect();
            (component.name.clone().unwrap_or_default(), tags, calls)
        })
        .collect();
    assert_eq!(
        found,
        [
            (
                "A".to_owned(),
                vec!["styled(B.c).attrs(f(1))".to_owned()],
                vec!["styled(B.c).attrs(f(1))".to_owned()]
            ),
            ("C".to_owned(), vec!["g".to_owned()], vec![]),
        ]
    );
}

#[test]
fn are_not_told_by_their_calls_unless_these_are_asked_for() {
    let source: Vec<u16> = "const A = f(B);".encode_utf16().collect();
    assert_eq!(scan(&source, Language::Jsx, true).components.len(), 1);
    assert_eq!(scan(&source, Language::Jsx, false).components.len(), 0);
}

#[test]
fn are_read_as_the_language_of_the_file() {
    let count = |source: &str, language| {
        let units: Vec<u16> = source.encode_utf16().collect();
        scan(&units, language, false).components.len()
    };
    let source = "const a = <T>b; const A = styled.a`x`;";
    assert_eq!(count(source, Language::TypeScript), 1);
    assert_eq!(count(source, Language::Jsx), 0);
}

#[test]
fn are_none_for_what_cannot_be_read() {
    check([("", &[]), ("const A = () => <a>;", &[]), ("const A = ", &[])]);
}

/// Where the component is declared that `A` of a source renders.
fn declared(source: &str) -> Declared {
    let (_, scan) = scanned(source);
    let mut components = scan.components.iter();
    let a = components.find(|component| component.name.as_deref() == Some("A"));
    let root = a.and_then(|a| a.rendered).unwrap();
    match &scan.nodes[root.0 as usize] {
        Node::Element(element) => element.declared,
        node => panic!("{node:?}"),
    }
}

#[test]
fn are_told_from_those_of_other_files_with_the_same_name() {
    let of_a = |source: &str| declared(&format!("{source}; const A = () => <B/>;"));
    assert_eq!(of_a("const B = () => <p/>"), Declared::Here(Some(0)));
    assert_eq!(
        of_a("const C = () => <i/>; function B() { return <p/> }"),
        Declared::Here(Some(1))
    );
    assert_eq!(declared("const A = () => <A/>;"), Declared::Here(Some(0)));
    assert_eq!(
        declared("const C = () => <p/>; const B = C; const A = () => <B/>;"),
        Declared::Here(Some(0))
    );

    for source in [
        "import { C } from 'c'; const B = memo(C)",
        "import * as C from 'c'; const { B } = C",
        "const B = require('c')",
        "const B = require('c').B",
        "const { B } = require('c')",
    ] {
        assert_eq!(of_a(source), Declared::Elsewhere, "{source}");
    }

    assert_eq!(of_a("/** @pretends null */ const B = () => <p/>"), Declared::Here(None));
    assert_eq!(of_a("const B = make()"), Declared::Here(Some(0)));
    assert_eq!(of_a("const B = () => 'b'"), Declared::Here(None));

    assert_eq!(of_a("import B from 'b'"), Declared::Elsewhere);
    assert_eq!(of_a("import C from 'b'; const B = C"), Declared::Elsewhere);
    assert_eq!(of_a(""), Declared::Elsewhere);
    assert_eq!(of_a("const B = 'p'"), Declared::Elsewhere);
    assert_eq!(declared("const A = () => <a/>;"), Declared::Elsewhere);
    assert_eq!(declared("const A = ({ as: B }) => <B/>;"), Declared::Elsewhere);
}

#[test]
fn are_told_from_what_has_the_name_in_the_function() {
    let in_a = |body: &str| {
        declared(&format!(
            "const B = () => <p/>; const A = props => {{ {body}; return <B/> }};"
        ))
    };
    assert_eq!(in_a("const B = props.map[props.kind]"), Declared::Here(None));
    assert_eq!(in_a("const B = () => <i/>"), Declared::Here(None));
    assert_eq!(in_a("function B() { return <i/> }"), Declared::Here(None));
    assert_eq!(in_a("const C = 1"), Declared::Here(Some(0)));
}

#[test]
fn are_those_that_the_name_stands_for_in_the_module() {
    check([
        // One in a function is not what the name is anywhere else
        (
            "function A() { const B = () => <b />; return <B />; } const B = () => <i />;",
            &["A@ A() {", "B@ B = ("],
        ),
        (
            "import { B } from 'b'; function A() { const B = () => <b />; return <B />; }",
            &["A@ A() {"],
        ),
        (
            "const B = make(); function A() { const B = () => <b />; return <B />; }",
            &["A@ A() {"],
        ),
        (
            "interface B {} function A() { const B = () => <b />; return <B />; }",
            &["B@ B = (", "A@ A() {"],
        ),
        // The last one is what is rendered
        ("var A = () => <a />; var A = () => <b />;", &["A@ A = ("]),
        (
            "function A() { return <a />; } function A(b) { return <b />; }",
            &["A@ A(b) "],
        ),
        ("function A(): B; function A(b?: C) { return <b />; }", &["A@ A(b?:"]),
        ("let A = () => <a />; A = () => <b />;", &[]),
        ("function A() { return <a />; } A = f(<b />);", &[]),
        ("function A() { return <a />; } [A] = memo(A);", &[]),
        ("function A() { return <a />; } A = memo(B);", &[]),
        ("function A() { return <a />; } A = memo(A); A = () => <b />;", &[]),
        // What a call gives for it renders it
        ("function A() { return <a />; } A = memo(A);", &["A@ A() {"]),
        ("let A = () => <a />; A = connect(b)(memo(A));", &["A@ A = ("]),
        ("let A = () => <a />;", &["A@ A = ("]),
    ]);
}

#[test]
fn are_not_a_function_that_is_given_beside_a_component() {
    check([
        ("const A = withAuth(B, () => <a />);", &[]),
        ("const A = connect(b => <a />)(B);", &[]),
        ("const A = withAuth(UI.B, () => <a />);", &[]),
        ("export default withAuth(B, () => <a />);", &[]),
        ("const A = create(theme, () => <a />);", &["A@ A = c"]),
        ("const A = memo(() => <a />, B);", &["A@ A = m"]),
    ]);
}
