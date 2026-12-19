//! `no-deprecated-aria-prop` rule: report an `aria-*` attribute the element's role deprecates.
//!
//! Ports `packages/@markuplint/rules/src/no-deprecated-aria-prop/` and its checker
//! `wai-aria/checkings/deprecated-props.ts`. The role is the **computed** role, so a property
//! deprecated on an implicit role (`<article aria-disabled>`) is reported too; the pre-split
//! `wai-aria` implementation only looked at the explicit `role`. Properties are matched by the
//! attribute name as written, case-sensitively, so `ARIA-INVALID` is not recognised as
//! `aria-invalid` (as in TS). The default severity is `warning`.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::aria;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::computed_role::get_computed_role;
use crate::aria_check::{
    ElementContext, ElementGate, aria_prop_attrs, attr_name, name_key, prop_type_label, walk_elements,
};
use crate::helpers::is_role_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoDeprecatedAriaProp;

impl Rule for NoDeprecatedAriaProp {
    fn id(&self) -> &'static str {
        "no-deprecated-aria-prop"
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

    // What the role deprecates is not known where the role is not known until it is rendered. The checker reads
    // only the role's `ownedProperties`, and no property is deprecated on every role in the ARIA data of any
    // version, so "deprecated on every role that could apply" never holds and skipping the element loses no
    // report (`no-deprecated-aria-prop/spec-data.spec.ts` of `@markuplint/rules` asserts the data, and fails when
    // that changes; the Rust engine reads the same data, so it is the guard of this early return too).
    if is_role_unknown(ctx.spec, ctx.arena, ctx.node_id) {
        return;
    }
    let computed = get_computed_role(ctx.spec, ctx.arena, ctx.node_id, ctx.version, false);
    let Some(role) = computed.role else {
        return;
    };
    let Some(role_spec) = aria::get_role_spec(ctx.spec, &role.name, ctx.version) else {
        return;
    };
    let props = &aria::get_aria_spec(ctx.spec, ctx.version).props;

    for attr in attrs {
        let name = attr_name(attr);
        let key = name_key(ctx.el, attr);
        let deprecated = role_spec
            .owned_properties
            .iter()
            .find(|p| p.name == key)
            .is_some_and(|p| p.deprecated == Some(true));
        if !deprecated {
            continue;
        }
        let prop_type = props
            .iter()
            .find(|p| p.name == key)
            .map_or("property", |p| prop_type_label(&p.prop_type));
        violations.push(
            ctx.attr_violation(
                attr,
                ctx.tr.finish(
                    &ctx.tr.t(
                        "{0:c} on {1}",
                        &[
                            Kw::S(
                                &ctx.tr.t(
                                    "{0} is {1:c}",
                                    &[
                                        Kw::S(&ctx.tr.t(
                                            "the \"{0*}\" {1}",
                                            &[Kw::S(name), Kw::S(&format!("ARIA {prop_type}"))],
                                        )),
                                        Kw::S("deprecated"),
                                    ],
                                ),
                            ),
                            Kw::S(&ctx.tr.t("the \"{0*}\" {1}", &[Kw::S(&role.name), Kw::S("role")])),
                        ],
                    ),
                ),
            ),
        );
    }
}
