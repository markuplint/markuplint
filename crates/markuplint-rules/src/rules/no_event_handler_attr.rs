//! `no-event-handler-attr` rule: disallow inline event handler attributes.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::{ElementType, MLASTAttr};
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::attr_name;
use markuplint_types::check::js_regex::read_literal;
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::helpers::{attr_may_be_consumed, pattern_match};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoEventHandlerAttr;

impl Rule for NoEventHandlerAttr {
    fn id(&self) -> &'static str {
        "no-event-handler-attr"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let mut violations = Vec::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled || el.element_type != ElementType::Html {
                continue;
            }
            let ignore_list = strings_of(rule_config.options.get("ignore"));
            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };

                // Framework directives that resolve to an `onXxx` name (Vue `@click`, Alpine
                // `x-on:click`, htmx `hx-on:click`, Svelte `on:click`) never reach the DOM as a
                // literal inline-handler attribute. A prop that the component may take for itself is not
                // an attribute that the markup tells.
                if html_attr.is_directive == Some(true) || attr_may_be_consumed(el, html_attr) {
                    continue;
                }

                let name = attr_name(html_attr);
                // The ignore list matches the full attribute name, not the bare event name.
                if ignore_list.iter().any(|pattern| pattern_match(name, pattern)) {
                    continue;
                }
                let Some(event_name) = event_name_of(name) else {
                    continue;
                };
                let is_disallowed = match &rule_config.value {
                    Value::Array(_) => strings_of(Some(&rule_config.value))
                        .iter()
                        .any(|pattern| matches_event_name(&event_name, pattern)),
                    value => *value != Value::Bool(false),
                };
                if !is_disallowed {
                    continue;
                }

                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "{0} is disallowed",
                        &[Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S("attribute")]))],
                    )),
                    line: html_attr.line,
                    col: html_attr.col,
                    raw: html_attr.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}

/// A string, or the strings of a list.
fn strings_of(value: Option<&Value>) -> Vec<&str> {
    match value {
        Some(Value::String(text)) => vec![text],
        Some(Value::Array(list)) => list.iter().filter_map(Value::as_str).collect(),
        _ => vec![],
    }
}

/// TS `extractEventName`: what follows `on`, in lower case, or `None` for an attribute that is no event handler.
fn event_name_of(attr_name: &str) -> Option<String> {
    attr_name
        .split_at_checked(2)
        .filter(|(on, event)| on.eq_ignore_ascii_case("on") && !event.is_empty())
        .map(|(_, event)| event.to_lowercase())
}

/// TS `matchEventName`: the pattern is a regular expression literal, or a name compared without regard to case.
fn matches_event_name(event_name: &str, pattern: &str) -> bool {
    if read_literal(pattern, false).is_some() {
        pattern_match(event_name, pattern)
    } else {
        event_name == pattern.to_lowercase()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;
    use crate::violation::Severity;
    use markuplint_types::spec::load_spec;
    use markuplint_types::spec::types::MLMLSpec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    #[test]
    fn onclick_reported() {
        let arena = make_element_with_attrs("button", &[("onclick", "alert()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "The \"onclick\" attribute is disallowed");
    }

    #[test]
    fn onload_reported() {
        let arena = make_element_with_attrs("body", &[("onload", "init()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "The \"onload\" attribute is disallowed");
    }

    #[test]
    fn non_event_attr_no_violation() {
        let arena = make_element_with_attrs("div", &[("class", "foo"), ("id", "bar")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn disabled_by_config() {
        let arena = make_element_with_attrs("button", &[("onclick", "alert()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let config = RuleConfig {
            severity: Severity::Error,
            value: serde_json::Value::Bool(false),
            options: serde_json::Value::Null,
            disabled: false,
            reason: None,
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert!(violations.is_empty());
    }

    #[test]
    fn on_attribute_alone_not_event_handler() {
        let arena = make_element_with_attrs("div", &[("on", "value")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn disabled_by_false_value() {
        let arena = make_element_with_attrs("button", &[("onclick", "doSomething()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let config = RuleConfig {
            value: serde_json::Value::Bool(false),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert!(violations.is_empty());
    }

    #[test]
    fn value_array_only_specified_events() {
        // value: ["click"] → only onclick is disallowed
        let arena = make_element_with_attrs("button", &[("onclick", "x()"), ("onload", "y()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let config = RuleConfig {
            value: serde_json::json!(["click"]),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert_eq!(violations.len(), 1);
        assert!(violations[0].message.contains("onclick"));
    }

    #[test]
    fn ignore_option_skips_attr() {
        let arena = make_element_with_attrs("div", &[("onclick", "x()"), ("onload", "y()")]);
        let s = spec();
        let rule = NoEventHandlerAttr;
        let config = RuleConfig {
            options: serde_json::json!({ "ignore": ["onclick"] }),
            ..Default::default()
        };
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(config));
        assert_eq!(violations.len(), 1);
        assert!(violations[0].message.contains("onload"));
    }

    /// Rust-only: a framework directive that resolves to an `onXxx` name (Vue `@click`, Svelte
    /// `on:click`) never reaches the DOM as an inline handler, and an element that is not an HTML
    /// element is not checked, as in TS.
    #[test]
    fn v6_directives_and_authored_elements_are_not_checked() {
        let run_mlast = |element_type: &str, resolved: serde_json::Value| {
            let json = crate::test_util::mlast_element_of_type(
                "button",
                element_type,
                &[("on:click", "go", resolved)],
                &serde_json::json!({}),
            );
            crate::test_util::lint_mlast_brief(
                "no-event-handler-attr",
                &json,
                serde_json::json!({ "rules": { "no-event-handler-attr": true } }),
            )
        };
        let directive = serde_json::json!({ "potentialName": "onclick", "isDirective": true });
        let resolved = serde_json::json!({ "potentialName": "onclick" });
        assert_eq!(run_mlast("html", directive.clone()), []);
        assert_eq!(run_mlast("authored", resolved.clone()), []);
        let v = run_mlast("html", resolved);
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].3, "The \"onclick\" attribute is disallowed");
    }

    #[test]
    fn v6_a_name_of_other_characters_is_not_an_event_handler() {
        let config = || serde_json::json!({ "rules": { "no-event-handler-attr": true } });
        assert_eq!(
            crate::test_util::lint_brief("no-event-handler-attr", "<p 日 é o></p>", config()),
            []
        );
        assert_eq!(
            crate::test_util::lint_brief("no-event-handler-attr", "<p on日></p>", config()).len(),
            1
        );
    }
}
