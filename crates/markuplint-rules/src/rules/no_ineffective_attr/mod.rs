//! `no-ineffective-attr` rule: report attributes that have no effect on their owner element.

use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::attr_name;
use markuplint_types::spec::types::{AttributeCondition, MLMLSpec};

use crate::attr_check::{MatchState, selector_match_state};
use crate::attr_name_key::{attr_specs_of, find_attr_spec};
use crate::create_message::Kw;
use crate::diagnostic;
use crate::fix::Fix;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoIneffectiveAttr;

impl Rule for NoIneffectiveAttr {
    fn id(&self) -> &'static str {
        "no-ineffective-attr"
    }

    /// Matches TS `createRule({ defaultSeverity: 'warning' })`.
    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let mut violations = Vec::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let Some(attr_specs) = attr_specs_of(spec, el) else {
                continue;
            };

            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };
                // A prop that the component may take for itself is not an attribute that the markup
                // tells (TS `MLAttr#mayBeConsumed`)
                if crate::helpers::attr_may_be_consumed(el, html_attr) {
                    continue;
                }
                // TS `attr.isAbsent`: an attribute that the framework does not output (`defer={false}`)
                // is not an attribute of the element
                if markuplint_dom::helpers::is_absent(html_attr) {
                    continue;
                }

                // TS `findAttrSpec`: the spec the attribute names as the DOM names it
                let Some(attr_spec) = find_attr_spec(&attr_specs, el, html_attr) else {
                    continue;
                };

                let Some(ref ineffective) = attr_spec.ineffective else {
                    continue;
                };

                let selectors = match ineffective {
                    AttributeCondition::Single(s) => vec![s.as_str()],
                    AttributeCondition::Multiple(v) => v.iter().map(String::as_str).collect(),
                };

                // A condition on a value that is known only when it is rendered (`dur={media}`,
                // `type={t}`) or on an attribute that a spread attribute may set is not known to hold,
                // and TS `matches()` reads it as not matched
                let is_ineffective = selectors.iter().any(|selector| {
                    // Read here first, so that a selector that cannot be read is reported as the
                    // ineffective condition it is
                    diagnostic::parse_selector("spec attribute ineffective condition", selector).is_some()
                        && selector_match_state(arena, node_id, spec, selector) == MatchState::Matched
                });

                if is_ineffective {
                    let raw_name = attr_name(html_attr);
                    // TS: The "name" attribute is ineffective. It doesn't need the attribute
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_string(),
                        name: None,
                        severity: rule_config.severity,
                        message: tr.finish(&format!(
                            "{}{}{}",
                            tr.t(
                                "{0} is {1:c}",
                                &[
                                    Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(raw_name), Kw::S("attribute")])),
                                    Kw::S("ineffective"),
                                ],
                            ),
                            tr.t(". ", &[]),
                            tr.t("It doesn't need {0}", &[Kw::S(&tr.t("the {0}", &[Kw::S("attribute")]))],),
                        )),
                        line: html_attr.line,
                        col: html_attr.col,
                        raw: html_attr.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: Fix::remove_attr(html_attr),
                    });
                }
            }
        }

        violations
    }
}
