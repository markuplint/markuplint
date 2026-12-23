//! `no-restricted-element` rule: report elements matching configured CSS selectors.
//!
//! TS implementation has two phases:
//! 1. Global rule value: querySelectorAll on document (check all elements)
//! 2. Per-element overrides (nodeRules): querySelectorAll on the matched
//!    element's descendants (the override selectors are checked against children)

use markuplint_core::i18n::{Primitive as Kw, Translator};
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_dom::tree::is_flattened_element;
use markuplint_types::spec::types::MLMLSpec;

use crate::diagnostic;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoRestrictedElement;

/// TS `t('{0} is disallowed', t('the "{0*}" {1}', query, 'element'))`, through `finish`.
fn disallowed(tr: Translator<'static>, query: &str) -> String {
    tr.finish(&tr.t(
        "{0} is disallowed",
        &[Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(query), Kw::S("element")]))],
    ))
}

impl Rule for NoRestrictedElement {
    fn id(&self) -> &'static str {
        "no-restricted-element"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        // TS `document.deepQuerySelectorAll(query)` of each query in turn
        for (query, selector) in parse_selectors(&config.global().value, spec) {
            for (node_id, el) in arena.queried_elements() {
                // TS `report({ scope: el })`: the config of the element found, which a node rule may
                // give its own severity and reason
                let rule_config = config.get(node_id);
                if rule_config.disabled || !crate::matching::is_selected_from(0, &selector, arena, node_id, spec) {
                    continue;
                }
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: disallowed(tr, &query),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        // Per-element overrides apply to the matched element's DESCENDANTS,
        // mirroring TS `el.querySelectorAll` on nodeRule-matched elements.
        for (node_id, _el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled || !config.has_own_value(node_id) {
                continue;
            }

            for (query, selector) in parse_selectors(&rule_config.value, spec) {
                for el in arena.descendants(node_id).filter_map(DomNode::as_element) {
                    if is_flattened_element(el)
                        || !crate::matching::is_selected_from(node_id, &selector, arena, el.base.id, spec)
                    {
                        continue;
                    }
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_string(),
                        name: None,
                        severity: rule_config.severity,
                        message: disallowed(tr, &query),
                        line: el.base.line,
                        col: el.base.col,
                        raw: el.base.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: None,
                    });
                }
            }
        }

        violations
    }
}

fn parse_selectors(
    value: &serde_json::Value,
    spec: &MLMLSpec,
) -> Vec<(String, std::sync::Arc<markuplint_selector::ast::SelectorList>)> {
    let strs: Vec<String> = match value {
        serde_json::Value::Array(arr) => arr.iter().filter_map(|v| v.as_str().map(String::from)).collect(),
        serde_json::Value::String(s) => vec![s.clone()],
        _ => return vec![],
    };
    strs.into_iter()
        .filter_map(|s| {
            diagnostic::parse_option_selector("config no-restricted-element selector", &s, spec).map(|sel| (s, sel))
        })
        .collect()
}
