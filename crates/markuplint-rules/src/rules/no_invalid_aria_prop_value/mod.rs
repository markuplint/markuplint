//! `no-invalid-aria-prop-value` rule: report an `aria-*` attribute whose value does not fit the
//! property's value type.
//!
//! Ports `packages/@markuplint/rules/src/no-invalid-aria-prop-value/` and its checker
//! `wai-aria/checkings/value.ts`. The value is read by [`is_valid_aria_value`], the one reader of an ARIA
//! value (`isValidAriaValue` of `@markuplint/ml-spec`), so the rule and the computed ARIA props agree. The
//! property is matched by the attribute name as written, case-sensitively (`ARIA-LIVE="x"` is not looked
//! at, as in TS), and an attribute with a dynamic value is skipped.
//!
//! The value is the one the DOM has ([`decoded_value`]): the JSX shorthand `<div aria-hidden />` is the
//! literal `true`, which the TS side of the MLAST path renders to `"true"`, and a character reference of the
//! markup is the character it names.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::i18n::Translator;
use markuplint_core::mlast::MLASTHTMLAttr;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::ElementData;
use markuplint_types::spec::aria;
#[cfg(test)]
use markuplint_types::spec::types::ARIAAttributeValue;
use markuplint_types::spec::types::{ARIAProperty, MLMLSpec};

use crate::aria::computed_role::{ResolvedRole, get_computed_role};
use crate::aria::required_state::get_aria_required_states;
use crate::aria::value::is_valid_aria_value;
use crate::aria_check::{
    ElementContext, ElementGate, aria_prop_attrs, attr_name, decoded_value, name_key, prop_type_label, walk_elements,
};
use crate::helpers::is_role_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoInvalidAriaPropValue;

impl Rule for NoInvalidAriaPropValue {
    fn id(&self) -> &'static str {
        "no-invalid-aria-prop-value"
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

    // The computed role of an element whose role is not known is the fallback one, which is not the role it has
    let role_unknown = is_role_unknown(ctx.spec, ctx.arena, ctx.node_id);
    let role = get_computed_role(ctx.spec, ctx.arena, ctx.node_id, ctx.version, false).role;
    // Once for the element, not for each attribute: it matches the element against its ARIA spec
    let required_props = if role_unknown {
        Vec::new()
    } else {
        required_props_of(ctx, role.as_ref())
    };
    let role_name = if role_unknown { None } else { role.map(|role| role.name) };
    let props = &aria::get_aria_spec(ctx.spec, ctx.version).props;

    for attr in attrs {
        let required = required_props.contains(&name_key(ctx.el, attr));
        if let Some(message) = invalid_value_message_in(
            ctx.tr,
            ctx.el,
            attr,
            props,
            role_name.as_deref(),
            role_unknown,
            required,
        ) {
            violations.push(ctx.attr_violation(attr, message));
        }
    }
}

/// TS `requiredPropsOf` (`wai-aria/checkings/required-prop.ts`): the states and properties that the role of
/// the element requires of its author, the ones [`get_aria_required_states`] resolves as `required` and not
/// `satisfied_by_element`. An empty value of one is reported, as an empty value is the absent attribute.
pub(crate) fn required_props_of(ctx: &ElementContext<'_>, role: Option<&ResolvedRole>) -> Vec<String> {
    let Some(role) = role else {
        return Vec::new();
    };
    get_aria_required_states(
        ctx.spec,
        ctx.arena,
        ctx.node_id,
        &role.name,
        role.is_implicit,
        ctx.version,
    )
    .into_iter()
    .filter(|(_, state)| state.required && !state.satisfied_by_element)
    .map(|(name, _)| name)
    .collect()
}

/// [`invalid_value_message_in`] in English.
#[cfg(test)]
fn invalid_value_message(
    el: &ElementData,
    attr: &MLASTHTMLAttr,
    props: &[ARIAProperty],
    role_name: Option<&str>,
) -> Option<String> {
    invalid_value_message_in(Translator::new(None), el, attr, props, role_name, false, false)
}

/// The message for `attr` when its value is not a valid one for the property (TS `checkingValue` over
/// [`is_valid_aria_value`], the reader that the computed ARIA props share), `None` when it is, when the
/// property is unknown, or when the value is dynamic. The value is the one the DOM has
/// ([`decoded_value`]). With `role_unknown` (TS `isRoleUnknown`) every value type of the property is a
/// candidate; with `required` an empty value is an author error.
fn invalid_value_message_in(
    tr: Translator<'static>,
    el: &ElementData,
    attr: &MLASTHTMLAttr,
    props: &[ARIAProperty],
    role_name: Option<&str>,
    role_unknown: bool,
    required: bool,
) -> Option<String> {
    if attr.is_dynamic_value == Some(true) {
        return None;
    }
    let name = attr_name(attr);
    let key = name_key(el, attr);
    let prop = props.iter().find(|p| p.name == key)?;

    let value = decoded_value(attr);
    if is_valid_aria_value(prop, &value, role_name, role_unknown, required) {
        return None;
    }

    let mut message = tr.t(
        "{0:c} on {1}",
        &[
            Kw::S(&tr.t(
                "{0} is {1:c}",
                &[Kw::S(&tr.t("the \"{0*}\"", &[Kw::S(&value)])), Kw::S("disallowed")],
            )),
            Kw::S(&tr.t(
                "the \"{0*}\" {1}",
                &[
                    Kw::S(name),
                    Kw::S(&format!("ARIA {}", prop_type_label(&prop.prop_type))),
                ],
            )),
        ],
    );
    if !prop.enum_values.is_empty() {
        message.push_str(&tr.t(". ", &[]));
        message.push_str(&tr.t(
            "Allowed values are: {0}",
            &[Kw::S(&tr.t_list(
                &crate::create_message::no_translate_all(&prop.enum_values),
                false,
            ))],
        ));
    }
    Some(tr.finish(&message))
}

/// TS `checkAriaValue` (`wai-aria/checkings/value.ts`): [`is_valid_aria_value_type`], kept for its unit tests,
/// which pin the reading of each value type here as well.
#[cfg(test)]
fn check_aria_value(value_type: &ARIAAttributeValue, value: &str, enum_values: &[String]) -> bool {
    crate::aria::value::is_valid_aria_value_type(value_type, value, enum_values)
}
