//! `no-redundant-aria-prop` rule: report an `aria-*` attribute that restates what an equivalent
//! native HTML attribute already says.
//!
//! Ports `packages/@markuplint/rules/src/no-redundant-aria-prop/` and
//! `.../wai-aria/checkings/redundant-aria-prop.ts`. ARIA in HTML §6 recommends the native
//! attribute over its ARIA equivalent (`aria-required` and `required`), so repeating the same
//! value is superfluous. That is a "should", hence the default severity is a warning, where
//! `no-contradictory-aria-prop` (a "must") defaults to an error.
//!
//! The equivalence comes from the spec (`equivalentHtmlAttrs` of each ARIA property). The native
//! attribute is skipped when it does not apply to the element (unknown name, case mismatch, unmet
//! or undecided condition); `noUse` still counts, since a forbidden native attribute can be implicit.
//! The values are compared as the value type of the native attribute reads them
//! ([`is_same_as_native`]).

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el};
use markuplint_types::spec::aria;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::equivalent_value::{is_same_as_native, native_attr_type};
use crate::aria_check::{ElementContext, ElementGate, aria_prop_attrs, attr_name, name_key, spec_of, walk_elements};
use crate::attr_check::with_element_attr_context;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoRedundantAriaProp;

impl Rule for NoRedundantAriaProp {
    fn id(&self) -> &'static str {
        "no-redundant-aria-prop"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_elements(
            self.id(),
            arena,
            spec,
            config,
            ElementGate::Supported,
            |_| (),
            |(), ctx, violations| check(ctx, violations),
        )
    }
}

fn check(ctx: &ElementContext<'_>, violations: &mut Vec<Violation>) {
    let attrs = aria_prop_attrs(ctx.el);
    // TS: `getAttrSpecs()` is null for an element the spec does not know.
    if attrs.is_empty() || spec_of(ctx.spec, ctx.el).is_none() {
        return;
    }
    let props = &aria::get_aria_spec(ctx.spec, ctx.version).props;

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
            let Some(equivalents) = &prop.equivalent_html_attrs else {
                continue;
            };

            // The zero-length string is the absent attribute, which restates nothing
            let value = attr_value(attr);
            if value.is_empty() {
                continue;
            }

            for equivalent in equivalents {
                // The `contenteditable` row stands for the editable state, which the attribute does not tell, and ARIA
                // in HTML has no SHOULD NOT for restating it (`aria-readonly="false"`), only the MUST NOT of
                // `no-contradictory-aria-prop`
                if equivalent.condition.is_some() {
                    continue;
                }
                // Skip only when the native attribute does not apply to this element at all
                let Some(native_type) = native_attr_type(&equivalent.html_attr_name, attr_ctx) else {
                    continue;
                };
                let Some(native) = get_attr_node_from_el(ctx.el, &equivalent.html_attr_name) else {
                    continue;
                };

                let is_same = is_same_as_native(
                    value,
                    Some(attr_value(native)),
                    native_type.0.as_ref(),
                    &equivalent.html_attr_name,
                    equivalent.value.as_deref(),
                );
                if is_same {
                    let tr = ctx.tr;
                    let native_name = equivalent.html_attr_name.as_str();
                    let message = tr.t(
                        "{0} has {1}",
                        &[
                            Kw::S(&tr.t(
                                "the \"{0*}\" {1}",
                                &[Kw::S(name), Kw::S(&format!("ARIA {}", ctx.prop_type_of(&key)))],
                            )),
                            Kw::S(&tr.t(
                                "the same {0} as {1}",
                                &[
                                    Kw::S("semantics"),
                                    Kw::S(&tr.t(
                                        "{0} or {1}",
                                        &[
                                            Kw::S(&tr.t(
                                                "the current \"{0*}\" {1}",
                                                &[Kw::S(native_name), Kw::S("attribute")],
                                            )),
                                            Kw::S(&tr.t(
                                                "the implicit \"{0*}\" {1}",
                                                &[Kw::S(native_name), Kw::S("attribute")],
                                            )),
                                        ],
                                    )),
                                ],
                            )),
                        ],
                    );
                    violations.push(ctx.attr_violation(attr, tr.finish(&message)));
                    break;
                }
            }
        }
    });
}
