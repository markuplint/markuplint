//! `no-aria-hidden-on-hidden-until-found` rule: no `aria-hidden="true"` on an element whose
//! `hidden` is in the Hidden Until Found state.
//!
//! Ports `packages/@markuplint/rules/src/no-aria-hidden-on-hidden-until-found/`. ARIA in HTML,
//! the `hidden` row of "Rules of ARIA attribute usage by HTML feature": "authors MUST NOT use
//! `aria-hidden="true"` on any element which also has the `hidden` attribute specified in the
//! Hidden Until Found state." Both values are compared trimmed and lower-cased; the report is
//! on the `aria-hidden` attribute. An `aria-hidden` or a `hidden` that the markup does not tell (`is_attr_unknown`) is skipped.
//!
//! As TS `getAttrNode('aria-hidden')` compares the lower-cased query with the attribute
//! name as written, an `ARIA-HIDDEN` attribute is not found; `getAttrValue('hidden')`
//! lower-cases both sides, so `HIDDEN` is.
//!
//! <https://w3c.github.io/html-aria/#att-hidden>

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoAriaHiddenOnHiddenUntilFound;

/// TS `asciiLowerCase(value) === expected`.
/// An enumerated attribute: the keyword ASCII case-insensitively, with no white space trimmed.
fn is_value(value: &str, expected: &str) -> bool {
    value.eq_ignore_ascii_case(expected)
}

impl Rule for NoAriaHiddenOnHiddenUntilFound {
    fn id(&self) -> &'static str {
        "no-aria-hidden-on-hidden-until-found"
    }

    fn default_severity(&self) -> Severity {
        Severity::Error
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        for (node_id, el) in arena.elements() {
            // TS `el.getAttrNode('aria-hidden')`.
            let Some(aria_hidden) = get_attr_node_from_el(el, "aria-hidden") else {
                continue;
            };
            if crate::helpers::is_attr_unknown(el, aria_hidden)
                || !crate::aria::value::is_aria_true(Some(markuplint_dom::helpers::attr_value(aria_hidden)))
            {
                continue;
            }
            // TS `el.getAttrNode('hidden')`: a `hidden` that the markup does not tell is not judged.
            let Some(hidden) = get_attr_node_from_el(el, "hidden") else {
                continue;
            };
            if crate::helpers::is_attr_unknown(el, hidden)
                || !is_value(markuplint_dom::helpers::attr_value(hidden), "until-found")
            {
                continue;
            }
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "\"aria-hidden\" must not be \"{0*}\" on an element with \"hidden\" value \"{1*}\"",
                    &[Kw::S("true"), Kw::S("until-found")],
                )),
                line: aria_hidden.line,
                col: aria_hidden.col,
                raw: aria_hidden.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }
        violations
    }
}
