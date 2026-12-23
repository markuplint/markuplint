//! `no-default-aria-value` rule: report an `aria-*` attribute set to the value the spec already
//! implies for it.
//!
//! Ports `packages/@markuplint/rules/src/no-default-aria-value/` and its checker
//! `wai-aria/checkings/default-value.ts`. What the element has without the attribute is the implicit value of
//! its role, else the default of the property; a keyword is compared as browsers read it and a number as a
//! number. The property is matched by the attribute name as written, case-sensitively (`ARIA-LIVE="off"` is not
//! reported, as in TS). An attribute with a dynamic value is skipped.
//! The default severity is `warning`.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::MLASTHTMLAttr;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el};
use markuplint_types::spec::aria;
use markuplint_types::spec::types::{ARIAProperty, MLMLSpec};

use crate::aria::computed_role::get_computed_role;
use crate::aria::implicit_value::{
    get_implicit_value_of_role, has_implicit_value_of_some_role, is_value_of_native_state,
};
use crate::aria::value::{is_valid_floating_point_number, trim_ascii_whitespace};
use crate::aria_check::{ElementContext, ElementGate, aria_prop_attrs, name_key, walk_elements};
use crate::attr_check::{AttrCheckContext, AttrEligibility, resolve_attr_eligibility, with_element_attr_context};
use crate::helpers::is_role_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoDefaultAriaValue;

impl Rule for NoDefaultAriaValue {
    fn id(&self) -> &'static str {
        "no-default-aria-value"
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
    if attrs.is_empty() {
        return;
    }

    let props = &aria::get_aria_spec(ctx.spec, ctx.version).props;
    let role_unknown = is_role_unknown(ctx.spec, ctx.arena, ctx.node_id);
    let role = if role_unknown {
        None
    } else {
        get_computed_role(ctx.spec, ctx.arena, ctx.node_id, ctx.version, false)
            .role
            .map(|role| role.name)
    };

    with_element_attr_context(ctx, |attr_ctx| {
        for attr in attrs {
            if is_default_value(ctx, attr_ctx, attr, props, role.as_deref(), role_unknown) {
                violations
                    .push(ctx.attr_violation(attr, ctx.tr.finish(&ctx.tr.t("It is {0}", &[Kw::S("default value")]))));
            }
        }
    });
}

/// TS `checkingDefaultValue`: whether `attr` is set to the value that the element has without it: the implicit
/// value of its role where the role gives one (`aria-live` of `alert` is `assertive`), else the default of the
/// property. A dynamic value never is.
fn is_default_value(
    ctx: &ElementContext<'_>,
    attr_ctx: &AttrCheckContext<'_>,
    attr: &MLASTHTMLAttr,
    props: &[ARIAProperty],
    role: Option<&str>,
    role_unknown: bool,
) -> bool {
    if !is_judged(attr) {
        return false;
    }
    let key = name_key(ctx.el, attr);
    // A role that is not known gives an implicit value that is not known, to a property that some role gives one
    if role_unknown && has_implicit_value_of_some_role(&key, ctx.version) {
        return false;
    }
    let prop = props.iter().find(|p| p.name == key);
    // What the element has without the attribute is the value of its native equivalent when it has one that
    // applies to the element, which `no-redundant-aria-prop` compares. The editable state of the `contenteditable`
    // row gives the property its default (`aria-readonly="false"`), so it makes no difference here.
    if prop
        .and_then(|prop| prop.equivalent_html_attrs.as_ref())
        .into_iter()
        .flatten()
        .any(|equivalent| {
            equivalent.condition.is_none()
                && get_attr_node_from_el(ctx.el, &equivalent.html_attr_name).is_some()
                // A condition that the markup does not decide may hold (TS `status !== 'condition-not-met'`)
                && !matches!(
                    resolve_attr_eligibility(&equivalent.html_attr_name, attr_ctx),
                    AttrEligibility::Unknown { .. } | AttrEligibility::ConditionNotMet
                )
        })
    {
        return false;
    }
    // The value of an `input` and the selectedness of an `option` are their own state, which the markup does not
    // tell in full
    if is_value_of_native_state(ctx.el, &key) {
        return false;
    }
    let implicit = role.and_then(|role| get_implicit_value_of_role(Some(ctx.el), role, &key, ctx.version));
    let Some(default_value) = implicit.or_else(|| prop.and_then(|prop| prop.default_value.clone())) else {
        return false;
    };
    is_same_value(attr_value(attr), &default_value)
}

/// A value that code gives is not known, and is not judged.
fn is_judged(attr: &MLASTHTMLAttr) -> bool {
    attr.is_dynamic_value != Some(true)
}

#[allow(clippy::float_cmp)] // JS `===` of two numbers
/// TS `isSameValue`: a keyword as browsers read it (ASCII case-insensitively, not trimmed, see
/// [`crate::aria::value::is_aria_true`]), a number as a number (the whole value with ASCII white space trimmed).
fn is_same_value(value: &str, default_value: &str) -> bool {
    if is_valid_floating_point_number(default_value) {
        let trimmed = trim_ascii_whitespace(value);
        return is_valid_floating_point_number(trimmed)
            && trimmed.parse::<f64>().ok() == default_value.parse::<f64>().ok();
    }
    value.to_ascii_lowercase() == default_value
}
