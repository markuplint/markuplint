mod called;
mod components;
mod expression;
mod json;
mod limits;
mod script;

use markuplint_template_code::{
    Called, Expression, Framework, Language, Node, NodeId, ScriptProps, read_called, read_expression,
    read_interpolation, read_script,
};

fn units(text: &str) -> Vec<u16> {
    text.encode_utf16().collect()
}

fn script(framework: Framework, source: &str) -> ScriptProps {
    read_script(framework, &units(source), Language::TypeScript)
}

/// The code of an expression, with `□` in the place of each markup.
fn expression(code: &str) -> Expression {
    let pieces: Vec<_> = code.split('□').map(units).collect();
    let pieces: Vec<_> = pieces.iter().map(Vec::as_slice).collect();
    read_expression(&pieces)
}

/// What an expression renders: `-` is nothing, `"a"` a text, `#0` the first markup, `?` something that is not known, `?#0`
/// with that markup in it, `(a|b)` one of two, `[a b]` a list, and `{a}*` what is repeated.
fn value(code: &str) -> String {
    show(&expression(code).nodes)
}

fn interpolation(framework: Framework, code: &str) -> String {
    show(&read_interpolation(framework, &units(code)))
}

fn show(nodes: &[Node]) -> String {
    for (index, node) in nodes.iter().enumerate() {
        if let Node::OneOf(within) | Node::List(within) | Node::Repeated(within) = node {
            assert!(
                within.iter().all(|id| id.0 < index),
                "a node comes after those that it has"
            );
        }
    }
    show_node(nodes, NodeId(nodes.len() - 1))
}

fn show_node(nodes: &[Node], id: NodeId) -> String {
    let all = |ids: &[NodeId], between: &str| {
        let shown: Vec<_> = ids.iter().map(|id| show_node(nodes, *id)).collect();
        shown.join(between)
    };
    match &nodes[id.0] {
        Node::Nothing => "-".to_owned(),
        Node::Text(text) => format!("{:?}", String::from_utf16_lossy(text)),
        Node::Markup(markup) => format!("#{markup}"),
        Node::Unknown(markups) => {
            let markups: Vec<_> = markups.iter().map(|markup| format!("#{markup}")).collect();
            format!("?{}", markups.concat())
        }
        Node::OneOf(ids) => format!("({})", all(ids, "|")),
        Node::List(ids) => format!("[{}]", all(ids, " ")),
        Node::Repeated(ids) => format!("{{{}}}*", all(ids, " ")),
    }
}

/// The markup that an expression renders itself: `0` is rendered once, and `0*` any number of times.
fn rendered(code: &str) -> String {
    let shown: Vec<_> = (expression(code).rendered.iter())
        .map(|rendered| format!("{}{}", rendered.markup, if rendered.is_repeated { "*" } else { "" }))
        .collect();
    shown.join(" ")
}

fn declared(code: &str) -> String {
    expression(code).declared.join(" ")
}

fn called(code: &str) -> String {
    let shown: Vec<_> = read_called(&units(code))
        .into_iter()
        .map(|called| match called {
            Called::Name(name) => name,
            Called::Member { object, name } => format!("{object}.{name}"),
            Called::Unknown => "?".to_owned(),
        })
        .collect();
    shown.join(" ")
}
