//! `require-aria-prop` rule: report an element whose explicit role is missing a required ARIA
//! state or property.
//!
//! Ports `packages/@markuplint/rules/src/require-aria-prop/` and its checker
//! `wai-aria/checkings/required-prop.ts`:
//!
//! - Only an element with a `role` attribute is looked at.
//! - What the role requires of the author is [`required_props_of`] (TS `getARIARequiredStates`): a property that
//!   the element satisfies itself (its implicit role, a native attribute or state that gives it, a condition of
//!   its ARIA spec that the markup does not decide) is not, and a subclass role requires what its superclass
//!   requires. A property marked `requiredCondition: "focusable"` (`separator`'s `aria-valuenow`) is required
//!   only when the element may be focusable.
//! - The first missing property decides the outcome, so an element is reported at most once. A missing property that code
//!   may set (a spread attribute, the component that an `as` attribute makes stand for the element) is not read as absent:
//!   the element is not judged.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::computed_role::get_computed_role;
use crate::aria::required_state::required_props_of;
use crate::aria_check::{ElementContext, ElementGate, html_attrs, name_key, role_attr, walk_elements};
use crate::helpers::attribute_may_be_set_by_code;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct RequireAriaProp;

impl Rule for RequireAriaProp {
    fn id(&self) -> &'static str {
        "require-aria-prop"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_elements(
            self.id(),
            arena,
            spec,
            config,
            ElementGate::Supported,
            |_| (),
            |(), ctx, violations| violations.extend(check(ctx)),
        )
    }
}

fn check(ctx: &ElementContext<'_>) -> Option<Violation> {
    role_attr(ctx.el)?;

    let role = get_computed_role(ctx.spec, ctx.arena, ctx.node_id, ctx.version, false).role?;

    let requireds = required_props_of(
        ctx.spec,
        ctx.arena,
        ctx.node_id,
        &role.name,
        role.is_implicit,
        ctx.version,
    );
    // TS `attr.nameKey === requiredProp`; an attribute that the framework does not output is not there
    let is_written = |required: &str| html_attrs(ctx.el).any(|attr| name_key(ctx.el, attr) == required);
    // A required state or property that code may set (a spread, the component that an `as` attribute makes stand for the
    // element) is not read as absent
    if requireds
        .iter()
        .any(|required| !is_written(required) && attribute_may_be_set_by_code(ctx.el, required))
    {
        return None;
    }

    for required in requireds {
        if is_written(&required) {
            continue;
        }

        let tr = ctx.tr;
        return Some(ctx.element_violation(tr.finish(&tr.t(
            "{0:c} on {1}",
            &[
                Kw::S(&tr.t(
                    "Require {0}",
                    &[Kw::S(&tr.t(
                        "the \"{0*}\" {1}",
                        &[
                            Kw::S(&required),
                            Kw::S(&format!("ARIA {}", ctx.prop_type_of(&required))),
                        ],
                    ))],
                )),
                Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(&role.name), Kw::S("role")])),
            ],
        ))));
    }

    None
}
