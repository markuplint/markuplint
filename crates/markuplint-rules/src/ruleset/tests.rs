use serde_json::json;

use super::*;
use crate::rules::no_restricted_attr::NoRestrictedAttr;
use crate::rules::require_attr::RequireAttr;

fn all_rules() -> Vec<Box<dyn Rule>> {
    vec![Box::new(NoRestrictedAttr), Box::new(RequireAttr)]
}

/// The virtual rules that the configuration makes, each with the rule that it wraps.
fn wrapped(config: &Value) -> Vec<(String, String)> {
    let rules = config["rules"].as_object().cloned().unwrap_or_default();
    let read = |key: &str| -> Vec<NodeRuleEntry> { serde_json::from_value(config[key].clone()).unwrap_or_default() };
    let (node_rules, child_node_rules) = (read("nodeRules"), read("childNodeRules"));
    let all_rules = all_rules();
    Ruleset::new(&rules, &node_rules, &child_node_rules, &all_rules)
        .runs
        .iter()
        .filter_map(|run| Some((run.name.to_string(), run.wrapped.as_ref()?.base.to_string())))
        .collect()
}

fn pairs(expected: &[(&str, &str)]) -> Vec<(String, String)> {
    expected
        .iter()
        .map(|(name, base)| ((*name).to_owned(), (*base).to_owned()))
        .collect()
}

#[test]
fn v6_ruleset_groups_001_names() {
    assert_eq!(
        wrapped(&json!({ "rules": {
            "x/one": { "rules": { "require-attr": "a", "no-restricted-attr": false } },
            "x/many": { "rules": { "require-attr": "a", "no-restricted-attr": ["b"] } },
        } })),
        pairs(&[
            ("x/one", "require-attr"),
            ("x/many/require-attr", "require-attr"),
            ("x/many/no-restricted-attr", "no-restricted-attr"),
        ])
    );
}

/// A value is a group by its `rules`, under a key that has a namespace.
#[test]
fn v6_ruleset_groups_002_not_a_group() {
    assert_eq!(
        wrapped(&json!({ "rules": {
            "x/value": true,
            "x/object": { "severity": "warning", "options": { "foo": true } },
            "x/array": { "rules": ["require-attr"] },
            "x/empty": { "rules": {} },
            "x/off": { "rules": { "require-attr": false } },
            "x/unknown": { "rules": { "foo": true } },
            "x/*": { "rules": { "require-attr": "a" } },
            "require-attr": { "rules": { "no-restricted-attr": ["b"] } },
        } })),
        []
    );
}

#[test]
fn v6_ruleset_entries_001_names() {
    assert_eq!(
        wrapped(&json!({
            "nodeRules": [
                { "selector": "a", "rules": { "require-attr": "a" } },
                { "name": "x/one", "selector": "a", "rules": { "require-attr": "a", "no-restricted-attr": false } },
                { "name": "x/many", "selector": "a", "rules": { "require-attr": "a", "no-restricted-attr": ["b"] } },
            ],
            "childNodeRules": [{ "name": "x/one", "selector": "a", "rules": { "no-restricted-attr": ["b"] } }],
        })),
        pairs(&[
            ("x/one", "require-attr"),
            ("x/many/require-attr", "require-attr"),
            ("x/many/no-restricted-attr", "no-restricted-attr"),
            ("x/one", "no-restricted-attr"),
        ])
    );
}

/// An entry whose name cannot be the one of a rule of its own makes none.
#[test]
fn v6_ruleset_entries_002_names_not_used() {
    let entry = |name: &str| json!({ "name": name, "selector": "a", "rules": { "require-attr": "a" } });
    assert_eq!(
        wrapped(&json!({
            "rules": { "x/group": { "rules": { "require-attr": "a" } } },
            "nodeRules": [
                entry("no-namespace"),
                entry("/a"),
                entry("a/"),
                entry("x/group"),
                entry("x/twice"),
                entry("x/twice"),
                { "name": "x/off", "selector": "a", "rules": { "require-attr": false } },
                { "name": "x/no-rules", "selector": "a" },
            ],
        })),
        pairs(&[("x/group", "require-attr"), ("x/twice", "require-attr")])
    );
}

/// An entry can wrap the rule that a group makes: that is the rule its violations are of.
#[test]
fn v6_ruleset_entries_003_of_a_group() {
    assert_eq!(
        wrapped(&json!({
            "rules": { "x/group": { "rules": { "require-attr": "a" } } },
            "nodeRules": [{ "name": "x/a", "selector": "a", "rules": { "x/group": "b" } }],
        })),
        pairs(&[("x/group", "require-attr"), ("x/a", "x/group")])
    );
}
