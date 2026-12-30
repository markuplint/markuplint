//! Code that is long, or nested deeply. A result that is not of the length of the code would not end here.

use markuplint_template_code::{
    Framework::{Svelte, Vue},
    Node, read_called,
};

use super::{called, expression, script, units};

const DEPTH: usize = 2_000;

fn nested(before: &str, within: &str, after: &str) -> String {
    format!("{}{within}{}", before.repeat(DEPTH), after.repeat(DEPTH))
}

#[test]
fn code_that_is_nested_deeply() {
    for (before, within, after) in [
        ("(", "□", ")"),
        ("[", "□", "]"),
        ("a ? b : ", "□", ""),
        ("a ? ", "□", " : b"),
        ("(a || ", "□", ")"),
        ("f(x => ", "□", ")"),
        ("f(x => { return ", "□", " })"),
        ("(() => { if (a) return b; return ", "□", " })()"),
        ("`${", "□", "}`"),
        ("1 + (", "'a' + □", ")"),
        ("f(", "□", ")"),
        ("{ a: [", "□", "] }"),
    ] {
        let read = expression(&nested(before, within, after));
        assert!(read.nodes.len() <= 5 * DEPTH, "{before}");
        assert!(
            read.nodes
                .iter()
                .any(|node| matches!(node, Node::Markup(0)) || *node == Node::Unknown(vec![0])),
            "{before}"
        );
    }
}

#[test]
fn code_that_is_long() {
    let long = DEPTH * 20;
    for (part, end) in [
        ("a || ", "□"),
        ("'a' + ", "□"),
        ("1 + ", "'a' + □"),
        ("1 + ", "□"),
        ("a, ", "□"),
        ("□ || ", "□"),
    ] {
        let read = expression(&format!("{}{end}", part.repeat(long)));
        assert!(read.nodes.len() <= 2 * long + 3, "{part}");
    }
    let calls = expression(&format!("□{}", ".map(x => a)".repeat(DEPTH)));
    assert_eq!(calls.declared.len(), 0);
    let functions = expression(&format!("{}□", "x => ".repeat(DEPTH)));
    assert_eq!(functions.declared.len(), DEPTH);
    assert_eq!(calls.nodes.len(), 2);
}

#[test]
fn code_that_is_nested_deeply_and_cannot_be_read() {
    for part in ["(", "[", "{", "`${", "a ? ", "(a = "] {
        assert_eq!(expression(&part.repeat(DEPTH)).nodes, [Node::Unknown(vec![])], "{part}");
    }
}

/// Written out, the names would be as many as the alternatives times the properties.
#[test]
fn a_call_with_many_alternatives_and_many_properties() {
    let long = DEPTH * 20;
    let code = format!("({}a){}()", "a || ".repeat(long), ".b".repeat(long));
    assert_eq!(read_called(&units(&code)).len(), long + 1);
    assert_eq!(called(&format!("a{}()", ".b".repeat(long))), "?");
}

#[test]
fn a_script_that_is_long_or_nested_deeply() {
    let many = DEPTH * 10;
    let names: Vec<_> = (0..many).map(|i| format!("p{i}")).collect();
    let props = script(Vue, &format!("defineProps(['{}'])", names.join("', '")));
    assert_eq!(props.locals.len(), many);

    let defaults = names.join(": 1, ");
    let object = names.join(": { default: 1 }, ");
    let props = script(
        Vue,
        &format!("withDefaults(defineProps({{ {object}: 1 }}), {{ {defaults}: 1 }})"),
    );
    assert_eq!((props.names.len(), props.locals.len()), (many, 0));

    let hidden: Vec<_> = (names.iter())
        .map(|name| format!("export let {name}; function {name}() {{}}"))
        .collect();
    let props = script(Svelte, &hidden.join(" "));
    assert_eq!((props.locals.len(), props.others.len()), (0, many));

    let pattern = format!("let {} = b;", nested("[", "a", "]"));
    assert_eq!(script(Vue, &pattern).others, ["a"]);
    let wrapped = nested("withDefaults(", "defineProps(['a'])", ")");
    assert_eq!(script(Vue, &wrapped).locals.len(), 1);
}
