//! What is told of the code in braces that no spec of `@markuplint/jsx-parser` asks of the parser itself.

use markuplint_jsx_parser::{Braces, Kind, RendersChildNodes, SourceTree};

fn braces(code: &str) -> Braces {
    first_of(&format!("<>{code}</>"))
}

fn first_of(source: &str) -> Braces {
    let tree = SourceTree::read(source).unwrap();
    let braces = tree.nodes.into_iter().find_map(|node| match node.kind {
        Kind::Expression(braces) => Some(braces),
        _ => None,
    });
    braces.unwrap()
}

/// `renders-child-nodes.spec.ts` of `@markuplint/parser-utils` has the same code.
#[test]
fn which_of_its_elements_code_renders() {
    for (rendered, codes) in [
        (
            Some(RendersChildNodes::Always),
            &[
                "{<i />}",
                "{(<><i /><b /></>)}",
                "{<i /> as Item}",
                "{<i /> satisfies Item}",
                "{(<i />)!}",
                "{[<i />, <b />]}",
                "{[<i />, 'a', b, , null, <b />]}",
                "{[<i />, ...items]}",
                "{[[<i />, <b />], <u />]}",
                "{(() => [<i />, <b />])()}",
            ][..],
        ),
        (
            Some(RendersChildNodes::Together),
            &[
                "{a && <i />}",
                "{a && [<i />, <b />]}",
                "{a && b && [<i />, <b />]}",
                "{a || [<i />, <b />]}",
                "{a ?? [<i />, <b />]}",
                "{a ? [<i />, <b />] : null}",
                "{a ? b : [<i />, <b />]}",
                "{a ? b : c && [<i />, <b />]}",
                "{[a && [<i />, <b />], c]}",
                "{a.map(b => <i />)}",
                "{a.b?.map(c => [<i />, <b />])}",
                "{a.flatMap(b => (b ? [<i />, <b />] : []))}",
                "{React.Children.map(a, b => [<i />, <b />])}",
                "{(() => a && [<i />, <b />])()}",
            ],
        ),
        (
            None,
            &[
                "{a ? <i /> : <b />}",
                "{a ? <i /> : b ? <b /> : null}",
                "{(a && <i />) || <b />}",
                "{[a && <i />, <b />]}",
                "{[a ? <i /> : <b />]}",
                "{a ? [b ? <i /> : <b />] : <u />}",
                "{a ? [b ? <i /> : <b />] : null}",
                "{[[a ? <i /> : <b />], <u />]}",
                "{a.map(b => [b ? <i /> : <b />])}",
                "{[<i />, ...a.map(b => <b />)]}",
                "{a(<i />) && <b />}",
                "{a(<i />) ? <b /> : null}",
                "{a.map(b => (b ? <i /> : <b />))}",
                "{[<i />, <b />].map(a => a)}",
                "{a.map(b => <i />, <b />)}",
                "{a.map(b => { if (b) return <i />; return <b />; })}",
                "{render(<i />, <b />)}",
                "{render([<i />, <b />])}",
                "{(a => [a, <b />])(<i />)}",
                "{(async () => [<i />, <b />])()}",
                "{(<i />, <b />)}",
                "{{ a: <i />, b: <b /> }[c]}",
                // No element is written in it
                "{a}",
                "{'a'}",
                "{/* a */}",
                "{[]}",
                "{[a, b]}",
                "{a ? b : c}",
                "{a && b}",
                "{a.map(b => b)}",
            ],
        ),
    ] {
        for code in codes {
            assert_eq!(braces(code).renders_child_nodes, rendered, "{code}");
        }
    }
}

#[test]
fn a_private_method_whose_name_is_map_is_not_the_one_of_an_array() {
    let braces = first_of("class A { #map() { return <>{this.#map(a => <i />)}</> } }");
    assert_eq!(braces.renders_child_nodes, None);
    assert!(braces.renders_unknown_element);
    assert!(!braces.is_map);
}
