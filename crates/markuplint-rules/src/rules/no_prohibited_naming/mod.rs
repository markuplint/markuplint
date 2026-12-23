//! `no-prohibited-naming` rule: report `aria-label` / `aria-labelledby` / `aria-braillelabel` on an
//! element whose naming is prohibited.
//!
//! Ports `packages/@markuplint/rules/src/no-prohibited-naming/` and
//! `.../wai-aria/checkings/prohibited-naming.ts`. ARIA in HTML marks the elements without a
//! corresponding role (`abbr`, `cite`, `figcaption`, ...) as `namingProhibited`
//! (<https://w3c.github.io/html-aria/#dfn-naming-prohibited>); the flag is read from the spec, not
//! listed here.
//!
//! An autonomous custom element (a web component without an `is` attribute) has no spec entry yet
//! is treated the same way, because ARIA in HTML §4.4 forbids naming attributes on it unless the
//! author gives it a role. The computed role is `None` for a custom element even with a `role`
//! attribute, so a non-empty `role` value is taken as "a role that supports naming is set" without
//! validating it: `role="presentation"` lifts the prohibition too. That is permissive on purpose
//! (pinned by the TS test `no-prohibited-naming-014`).

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::ElementType;
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::{ElementContext, ElementGate, aria_prop_attrs, attr_name, name_key, role_attr, walk_elements};
use crate::helpers::is_role_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

const NAMING_ATTRS: [&str; 3] = ["aria-label", "aria-labelledby", "aria-braillelabel"];

pub struct NoProhibitedNaming;

impl Rule for NoProhibitedNaming {
    fn id(&self) -> &'static str {
        "no-prohibited-naming"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_elements(
            self.id(),
            arena,
            spec,
            config,
            ElementGate::SupportedOrWebComponent,
            |_| (),
            |(), ctx, violations| check(ctx, violations),
        )
    }
}

fn check(ctx: &ElementContext<'_>, violations: &mut Vec<Violation>) {
    let naming_attrs: Vec<_> = aria_prop_attrs(ctx.el)
        .into_iter()
        .filter(|attr| NAMING_ATTRS.contains(&name_key(ctx.el, attr).as_str()))
        .collect();
    // Whether the element has no role to name is not known where the role is not known until it is rendered
    if naming_attrs.is_empty() || is_role_unknown(ctx.spec, ctx.arena, ctx.node_id) || ctx.computed_role().is_some() {
        return;
    }

    let is_autonomous_custom_element =
        ctx.el.element_type == ElementType::WebComponent && get_attr_node_from_el(ctx.el, "is").is_none();
    // The role attribute is a set of tokens split on ASCII white space (TS `hasText`): a value of U+00A0
    // is a token, so an explicit role is set
    let has_explicit_role_attr = is_autonomous_custom_element
        && role_attr(ctx.el).is_some_and(|attr| !markuplint_dom::helpers::attr_value(attr).trim_ascii().is_empty());
    if has_explicit_role_attr {
        return;
    }

    let naming_prohibited = ctx.aria().is_some_and(|aria| aria.naming_prohibited);
    if !naming_prohibited && !is_autonomous_custom_element {
        return;
    }

    for attr in naming_attrs {
        let name = attr_name(attr);
        let key = name_key(ctx.el, attr);
        let tr = ctx.tr;
        let message = tr.t(
            "{0:c} on {1}",
            &[
                Kw::S(&tr.t(
                    "{0} is {1:c}",
                    &[
                        Kw::S(&tr.t(
                            "the \"{0*}\" {1}",
                            &[Kw::S(name), Kw::S(&format!("ARIA {}", ctx.prop_type_of(&key)))],
                        )),
                        Kw::S("prohibited"),
                    ],
                )),
                Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(ctx.el_name), Kw::S("element")])),
            ],
        );
        violations.push(ctx.attr_violation(attr, tr.finish(&message)));
    }
}
