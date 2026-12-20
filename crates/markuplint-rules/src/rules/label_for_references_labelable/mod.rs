//! `label-for-references-labelable` rule: the `for` attribute of a `<label>` element must
//! reference a labelable element.
//!
//! Per HTML LS: "If the attribute is specified, the attribute's value must be the ID of a
//! labelable element in the same tree as the label element." Whether the ID exists at all
//! is `no-refer-to-non-existent-id`'s concern; this rule only checks the element type once
//! the ID resolves, to the first element with that ID in tree order.
//!
//! A reference to a host whose shadow root has a reference target is judged by the element it is forwarded to
//! ([`resolve_forwarded_reference`]).
//!
//! <https://html.spec.whatwg.org/multipage/forms.html#attr-label-for>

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

pub struct LabelForReferencesLabelable;

/// Labelable elements (HTML LS §4.10.2), `<input>` only outside the Hidden state (the
/// `i` flag matches the state keyword ASCII case-insensitively). The same fixed selector
/// as TS: the category is not in the spec data.
///
/// Known limitation (shared with TS): form-associated custom elements are labelable too,
/// but that is decided by `ElementInternals` at run time, so custom elements are treated
/// as not labelable.
///
/// <https://html.spec.whatwg.org/multipage/forms.html#category-label>
pub(crate) const LABELABLE_SELECTOR: &str =
    r#"button,input:not([type="hidden" i]),meter,output,progress,select,textarea"#;

impl Rule for LabelForReferencesLabelable {
    fn id(&self) -> &'static str {
        "label-for-references-labelable"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let trees = Trees::new(arena, spec);
        let labelable = parser::parse(LABELABLE_SELECTOR).expect("a valid built-in selector");
        let mut violations = Vec::new();
        let tr = config.translator();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if el.base.node_name != "label" {
                continue;
            }
            if is_pretender_attrs_unknown(el) {
                continue;
            }
            let Some(for_attr) = get_attr_node_from_el(el, "for") else {
                continue;
            };
            if is_attr_unknown(el, for_attr) {
                continue;
            }

            // An unresolved ID is left to `no-refer-to-non-existent-id`.
            let Some(target) = trees.element_by_id_in_tree(
                node_id,
                markuplint_dom::helpers::attr_value(for_attr),
                is_expression(for_attr),
            ) else {
                continue;
            };
            // A shadow root with a reference target forwards the reference to an element in it: that element is the
            // one whose kind matters, and where the markup does not tell it there is nothing to report
            let Some(target) = resolve_forwarded_reference(arena, spec, target) else {
                continue;
            };
            // An element that may be labelable (an `input` whose `type` is known only when it is rendered) is taken as
            // labelable, as TS asks `mayMatch` (dev 37db28322)
            if matcher::may_match(&labelable, arena, target, None, Some(spec), None) {
                continue;
            }

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "The \"{0*}\" attribute of the \"{1*}\" element must reference a labelable element",
                    &[Kw::S("for"), Kw::S("label")],
                )),
                line: for_attr.value.line,
                col: for_attr.value.col,
                raw: for_attr.value.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}
