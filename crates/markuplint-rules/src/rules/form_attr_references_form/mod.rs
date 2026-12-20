//! `form-attr-references-form` rule: the `form` attribute of a form-associated element
//! must reference a `<form>` element.
//!
//! Per HTML LS: "If specified, the value must be the ID of a form element in the
//! element's tree." Whether the ID exists at all is `no-refer-to-non-existent-id`'s
//! concern; this rule only checks the element type once the ID resolves.
//!
//! A reference to a host whose shadow root has a reference target is judged by the element it is forwarded to
//! ([`resolve_forwarded_reference`]).
//!
//! <https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fae-form>

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_selector::{matcher, parser};
use markuplint_types::spec::types::MLMLSpec;

use crate::helpers::{is_attr_unknown, is_pretender_attrs_unknown};
use crate::reference_target::resolve_forwarded_reference;
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{Trees, is_expression};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct FormAttrReferencesForm;

/// Listed form-associated elements (HTML LS §4.10.2), the ones that may carry `form`.
/// The same fixed selector as TS: the category is not in the spec data.
///
/// <https://html.spec.whatwg.org/multipage/forms.html#category-listed>
const FORM_ASSOCIATED_SELECTOR: &str = "button,fieldset,input,label,meter,object,output,progress,select,textarea";

impl Rule for FormAttrReferencesForm {
    fn id(&self) -> &'static str {
        "form-attr-references-form"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let trees = Trees::new(arena, spec);
        let selector = parser::parse(FORM_ASSOCIATED_SELECTOR).expect("a valid built-in selector");
        let mut violations = Vec::new();
        let tr = config.translator();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if !matcher::matches(&selector, arena, node_id, None, Some(spec), None) {
                continue;
            }
            if is_pretender_attrs_unknown(el) {
                continue;
            }
            let Some(form_attr) = get_attr_node_from_el(el, "form") else {
                continue;
            };
            if is_attr_unknown(el, form_attr) {
                continue;
            }

            // An unresolved ID is left to `no-refer-to-non-existent-id`.
            let Some(target) = trees
                .element_by_id_in_tree(
                    node_id,
                    markuplint_dom::helpers::attr_value(form_attr),
                    is_expression(form_attr),
                )
                // A shadow root with a reference target forwards the reference to an element in it: that element is
                // the one whose kind matters, and where the markup does not tell it there is nothing to report
                .and_then(|id| resolve_forwarded_reference(arena, spec, id))
                .and_then(|id| arena.get(id))
                .and_then(|n| n.as_element())
            else {
                continue;
            };
            if target.base.node_name == "form" {
                continue;
            }

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "The \"{0*}\" attribute on a form-associated element must reference a \"{1*}\" element",
                    &[Kw::S("form"), Kw::S("form")],
                )),
                line: form_attr.value.line,
                col: form_attr.value.col,
                raw: form_attr.value.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}
