//! The trees of the port against those of `postcss-selector-parser`.
//!
//! `expected.ndjson` is written by `packages/@markuplint/selector/src/selector-syntax-port.spec.ts`, which says how to
//! update it: each node as its type, its `toString()` and its properties, the nodes of a selector separated by `;` and
//! the selectors by `,`.

use super::*;

fn describe_namespace(namespace: Option<&Namespace>) -> String {
    match namespace {
        None => String::new(),
        Some(Namespace::Empty) => " namespace=".to_owned(),
        Some(Namespace::Named { name, .. }) => format!(" namespace={name}"),
    }
}

fn describe_node(node: &Node) -> String {
    let named = |kind: &str, namespace: Option<&Namespace>| {
        format!("{kind} `{node}`{} value={}", describe_namespace(namespace), node.value)
    };
    match &node.kind {
        NodeKind::Tag(namespace) => named("tag", namespace.as_ref()),
        NodeKind::Universal(namespace) => named("universal", namespace.as_ref()),
        NodeKind::Id => named("id", None),
        NodeKind::Class => named("class", None),
        NodeKind::Combinator => named("combinator", None),
        NodeKind::Nesting => named("nesting", None),
        NodeKind::Comment => named("comment", None),
        NodeKind::Str => named("string", None),
        NodeKind::Pseudo(selectors) if selectors.is_empty() => named("pseudo", None),
        NodeKind::Pseudo(selectors) => format!("{} ({})", named("pseudo", None), describe(selectors)),
        NodeKind::Attribute(attribute) => {
            let part =
                |name: &str, value: Option<&String>| value.map(|value| format!(" {name}={value}")).unwrap_or_default();
            format!(
                "attribute `{node}` name={}{}{}{}{}",
                attribute.name,
                describe_namespace(attribute.namespace.as_ref()),
                part("operator", attribute.operator.as_ref()),
                part("value", attribute.value.as_ref()),
                if attribute.insensitive { " insensitive" } else { "" },
            )
        }
    }
}

fn describe(selectors: &[Selector]) -> String {
    let selectors: Vec<_> = selectors
        .iter()
        .map(|selector| selector.nodes.iter().map(describe_node).collect::<Vec<_>>().join("; "))
        .collect();
    selectors.join(" , ")
}

#[derive(serde::Deserialize)]
struct Case {
    selector: String,
    tree: String,
}

#[test]
fn v6_syntax_001_builds_the_trees_of_postcss_selector_parser() {
    let cases: Vec<Case> = include_str!("expected.ndjson")
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert!(!cases.is_empty());
    for Case { selector, tree } in cases {
        let actual = match parse(&selector) {
            Ok(selectors) => describe(&selectors),
            Err(SyntaxError::Rejected(message)) => format!("rejected: {message}"),
            Err(SyntaxError::Defect) => "DEFECT".to_owned(),
        };
        assert_eq!(actual, tree, "{selector:?}");
    }
}

#[test]
fn v6_syntax_002_limits_the_nesting_of_parentheses() {
    let nested = |depth: usize| format!("{}a{}", ":is(".repeat(depth), ")".repeat(depth));
    assert!(parse(&nested(MAX_NESTING_DEPTH)).is_ok());
    assert!(matches!(
        parse(&nested(MAX_NESTING_DEPTH + 1)),
        Err(SyntaxError::Rejected(message))
            if message == "Cannot parse selector: nesting depth exceeds the maximum of 256."
    ));
}
