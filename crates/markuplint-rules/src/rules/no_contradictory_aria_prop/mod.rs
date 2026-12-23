//! `no-contradictory-aria-prop` rule: report an `aria-*` attribute whose value contradicts an
//! equivalent native HTML attribute.
//!
//! Ports `packages/@markuplint/rules/src/no-contradictory-aria-prop/` and
//! `.../wai-aria/checkings/contradictory-aria-prop.ts`. ARIA in HTML §6 makes the native attribute
//! take precedence over its ARIA equivalent, so a contradicting value is a conformance error, not
//! a style preference (contrast `no-redundant-aria-prop`).
//!
//! `aria-readonly="true"` on an editable element ([`is_content_editable`]) contradicts its editable state.
//! The other cases are read from the property's `equivalentHtmlAttrs` in the spec:
//!
//! - The native attribute is present and the values differ, compared as the value type of the native
//!   attribute reads them ([`is_same_as_native`]). A Boolean native attribute only contradicts
//!   `aria-*="false"`: its presence already means true. Beside `placeholder`, `max` and `min` any value
//!   contradicts.
//! - The native attribute (`checked` only) is absent, the ARIA value is `true`, the equivalence is strict and
//!   the native attribute is Boolean: the implicit (absent) value is false.
//!
//! An empty value is the absent attribute, and an invalid one the default: neither opposes anything.
//!
//! The native attribute is skipped when it does not apply to the element (unknown name, case
//! mismatch, unmet or undecided condition); `noUse` still counts.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el};
use markuplint_types::spec::aria;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::equivalent_value::{is_same_as_native, native_attr_type};
use crate::aria::may_be_focusable::is_content_editable;
use crate::aria::value::{is_aria_true, is_valid_aria_value_type};
use crate::aria_check::{ElementContext, ElementGate, aria_prop_attrs, attr_name, name_key, spec_of, walk_elements};
use crate::attr_check::{attr_spec_is_boolean, with_element_attr_context};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoContradictoryAriaProp;

impl Rule for NoContradictoryAriaProp {
    fn id(&self) -> &'static str {
        "no-contradictory-aria-prop"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_elements(
            self.id(),
            arena,
            spec,
            config,
            // An element without a spec (a custom element) has the ARIA attributes, as every HTML element has
            ElementGate::SupportedOrUnspecified,
            |_| (),
            |(), ctx, violations| check(ctx, violations),
        )
    }
}

/// Without the native attribute, only `checked` has an implicit value that `aria-*="true"` contradicts: the
/// checkedness of the element can be in opposition to `aria-checked`. ARIA in HTML lets authors use
/// `aria-required`, `aria-disabled` and `aria-readonly` in place of their native attributes, and forbids only the
/// value `"false"` beside the native attribute.
///
/// > Authors MUST NOT use the aria-checked attribute on any element where the checkedness, or the indeterminate
/// > checked value of the element can be in opposition to the current value of the aria-checked attribute.
///
/// @see <https://www.w3.org/TR/html-aria/#docconformance-attr>
const IMPLICIT_STATE_ATTRS: &[&str] = &["checked"];

/// Beside these native attributes the ARIA attribute is forbidden whatever its value, the same one included; the
/// other rows forbid a value that differs (`aria-colspan`, `aria-rowspan`) or `"false"` (the Boolean ones).
///
/// > Authors MUST NOT use the aria-placeholder attribute on any element which also has a placeholder attribute.
///
/// > Authors MUST NOT use aria-valuemax on any element which also has a max attribute.
///
/// > Authors MUST NOT use aria-valuemin on any element which also has a min attribute.
///
/// @see <https://www.w3.org/TR/html-aria/#docconformance-attr>
const FORBIDDEN_BESIDE_NATIVE_ATTRS: &[&str] = &["placeholder", "max", "min"];

fn check(ctx: &ElementContext<'_>, violations: &mut Vec<Violation>) {
    let attrs = aria_prop_attrs(ctx.el);
    if attrs.is_empty() {
        return;
    }
    // TS: `getAttrSpecs()` is null for an element the spec does not know.
    let known = spec_of(ctx.spec, ctx.el).is_some();
    let props = &aria::get_aria_spec(ctx.spec, ctx.version).props;
    let tr = ctx.tr;
    let message = |name: &str, key: &str, with: String| {
        tr.finish(&tr.t(
            "{0} contradicts {1}",
            &[
                Kw::S(&tr.t(
                    "the \"{0*}\" {1}",
                    &[Kw::S(name), Kw::S(&format!("ARIA {}", ctx.prop_type_of(key)))],
                )),
                Kw::S(&with),
            ],
        ))
    };

    with_element_attr_context(ctx, |attr_ctx| {
        for attr in attrs {
            if attr.is_dynamic_value == Some(true) {
                continue;
            }
            let name = attr_name(attr);
            let key = name_key(ctx.el, attr);
            let Some(prop) = props.iter().find(|prop| prop.name == key) else {
                continue;
            };
            let value = attr_value(attr);

            // An editable element is not read-only, whatever element it is:
            //
            // > Authors MUST NOT set aria-readonly="true" on an element that has isContentEditable="true".
            //
            // @see https://www.w3.org/TR/html-aria/#docconformance-attr
            if prop.name == "aria-readonly"
                && is_aria_true(Some(value))
                && is_content_editable(ctx.spec, ctx.arena, ctx.node_id)
            {
                // The element's own `contenteditable`, or that of the editing host it is in
                let own = get_attr_node_from_el(ctx.el, "contenteditable").is_some();
                let with = if own {
                    tr.t(
                        "the current \"{0*}\" {1}",
                        &[Kw::S("contenteditable"), Kw::S("attribute")],
                    )
                } else {
                    tr.t("the \"{0*}\" {1}", &[Kw::S("contenteditable"), Kw::S("attribute")])
                };
                violations.push(ctx.attr_violation(attr, message(name, &key, with)));
                continue;
            }
            if !known {
                continue;
            }
            let Some(equivalents) = &prop.equivalent_html_attrs else {
                continue;
            };
            // The zero-length string is the absent attribute, and a value that is not valid is the default
            // (`no-invalid-aria-prop-value` reports it): neither opposes a native attribute
            if value.is_empty() || !is_valid_aria_value_type(&prop.value, value, &prop.enum_values) {
                continue;
            }

            for equivalent in equivalents {
                // The `contenteditable` row stands for the editable state, not for the attribute: the branch above
                // compares it
                if equivalent.condition.is_some() {
                    continue;
                }
                let native_name = equivalent.html_attr_name.as_str();
                let Some(native_type) = native_attr_type(native_name, attr_ctx) else {
                    continue;
                };

                let with = if let Some(native) = get_attr_node_from_el(ctx.el, native_name) {
                    if !FORBIDDEN_BESIDE_NATIVE_ATTRS.contains(&native_name)
                        && is_same_as_native(
                            value,
                            Some(attr_value(native)),
                            native_type.0.as_ref(),
                            native_name,
                            equivalent.value.as_deref(),
                        )
                    {
                        // Redundant, not contradictory: `no-redundant-aria-prop`'s concern
                        continue;
                    }
                    // Beside a native attribute whose presence stands for a keyword, only `"false"` contradicts it
                    if equivalent.value.is_some() && !value.eq_ignore_ascii_case("false") {
                        continue;
                    }
                    tr.t("the current \"{0*}\" {1}", &[Kw::S(native_name), Kw::S("attribute")])
                } else if is_aria_true(Some(value))
                    && IMPLICIT_STATE_ATTRS.contains(&native_name)
                    && equivalent.is_not_strict_equivalent != Some(true)
                    && attr_spec_is_boolean(native_name, attr_ctx)
                {
                    tr.t("the implicit \"{0*}\" {1}", &[Kw::S(native_name), Kw::S("attribute")])
                } else {
                    continue;
                };
                violations.push(ctx.attr_violation(attr, message(name, &key, with)));
                break;
            }
        }
    });
}
