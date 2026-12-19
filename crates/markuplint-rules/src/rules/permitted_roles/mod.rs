//! `permitted-roles` rule: report a `role` token the element may not take, according to ARIA in
//! HTML.
//!
//! Ports `packages/@markuplint/rules/src/permitted-roles/`,
//! `.../wai-aria/checkings/permitted-roles.ts` and `ml-spec/src/algorithm/aria/
//! get-permitted-roles-spec.ts`. The list of roles an element may take ([`permitted_role_names`])
//! is built from [`crate::aria_check::PermittedRoles`] as TS does:
//!
//! - `true` is every non-abstract core role and every non-abstract `DPub` role (graphics roles are
//!   not included).
//! - `{ "core-aam": true }` is the non-abstract core roles, `{ "graphics-aam": true }` the
//!   non-abstract Graphics Module roles.
//! - A list is the list.
//! - The implicit role (with its `presentation` / `none` and, from ARIA 1.3, `img` / `image`
//!   synonyms) is then added, **except** when the spec says `false`: ARIA in HTML's "No role
//!   permitted" forbids even the implicit role (`<img alt="">` with `role="presentation"`,
//!   `<summary role="button">`), and an element with no corresponding role adds nothing.
//!
//! Only the first offending token of an attribute is reported. When the list is empty every
//! token is offending, so the first one is reported; when there is no token to name the message
//! falls back to the attribute.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::i18n::Translator;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::aria::{ARIAVersion, get_aria_spec};
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::conditions::{MatchState, condition_state, unknown_role_conditions};
use crate::aria_check::{
    ElementContext, ElementGate, PermittedRoles as ElementPermittedRoles, role_attr, role_tokens, walk_elements,
};
use crate::aria_check::{ResolvedElementARIA, get_element_aria_matching};
use crate::helpers::is_role_unknown;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct PermittedRoles;

impl Rule for PermittedRoles {
    fn id(&self) -> &'static str {
        "permitted-roles"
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

/// TS `t('{0} according to {1}', <message>, 'ARIA in HTML specification')`, then `finish`.
fn according_to_spec(tr: Translator<'static>, message: &str) -> String {
    tr.finish(&tr.t(
        "{0} according to {1}",
        &[Kw::S(message), Kw::S("ARIA in HTML specification")],
    ))
}

/// TS `t('Cannot overwrite {0} to {1}', t('the "{0*}" {1}', role, 'role'), t('the "{0*}" {1}', el, 'element'))`.
fn cannot_overwrite_role(tr: Translator<'static>, role: &str, el_name: &str) -> String {
    tr.t(
        "Cannot overwrite {0} to {1}",
        &[
            Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(role), Kw::S("role")])),
            Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(el_name), Kw::S("element")])),
        ],
    )
}

fn check(ctx: &ElementContext<'_>, violations: &mut Vec<Violation>) {
    let Some(attr) = role_attr(ctx.el) else {
        return;
    };
    // The tokens of a value that code gives, or of one that a spread attribute after it may override, are not
    // the roles that the element has when it is rendered
    if is_role_unknown(ctx.spec, ctx.arena, ctx.node_id) {
        return;
    }
    let permitted = permitted_role_names(ctx);
    let tokens = role_tokens(attr);
    let el_name = &ctx.local_name();

    if permitted.is_empty() {
        if let Some(first) = tokens.first() {
            violations.push(ctx.token_violation(
                first,
                according_to_spec(ctx.tr, &cannot_overwrite_role(ctx.tr, &first.value, el_name)),
            ));
        } else {
            violations.push(ctx.attr_violation(
                attr,
                according_to_spec(
                    ctx.tr,
                    &ctx.tr.t(
                        "Cannot overwrite {0}",
                        &[Kw::S(&ctx.tr.t(
                            "{0} of {1}",
                            &[
                                Kw::S(&ctx.tr.t("the {0}", &[Kw::S("role")])),
                                Kw::S(&ctx.tr.t("the \"{0*}\" {1}", &[Kw::S(el_name), Kw::S("element")])),
                            ],
                        ))],
                    ),
                ),
            ));
        }
        return;
    }

    if let Some(token) = tokens
        .iter()
        .find(|token| !permitted.contains(&token.value.to_ascii_lowercase()))
    {
        violations.push(ctx.token_violation(
            token,
            according_to_spec(ctx.tr, &cannot_overwrite_role(ctx.tr, &token.value, el_name)),
        ));
    }
}

/// TS `getPermittedRolesUnderAnyCondition`: the names of the roles that `role` may take on the element, for the
/// conditions of its ARIA spec that the markup does not decide too (`getUnknownARIAConditions`): the roles that
/// [`permitted_role_names_of`] gives, and those that each such condition gives when it is met on its own.
/// `<input type={t}>` may be a `checkbox`, a `button` or a `textbox`, so a role of any of them is not one that the
/// element is known to lack.
fn permitted_role_names(ctx: &ElementContext<'_>) -> Vec<String> {
    let mut names = permitted_role_names_of(ctx, ctx.aria());
    for alone in unknown_role_conditions(ctx.spec, ctx.arena, ctx.node_id) {
        let aria = get_element_aria_matching(
            ctx.spec,
            ctx.arena,
            ctx.node_id,
            ctx.el_name,
            ctx.version,
            &mut |selector| {
                selector == alone || condition_state(ctx.spec, ctx.arena, ctx.node_id, selector) == MatchState::Matched
            },
        );
        for name in permitted_role_names_of(ctx, aria.as_ref()) {
            if !names.contains(&name) {
                names.push(name);
            }
        }
    }
    names
}

/// TS `getPermittedRoles()`: the names of the roles `role` may take on the element whose ARIA spec resolves to
/// `aria`.
fn permitted_role_names_of(ctx: &ElementContext<'_>, aria: Option<&ResolvedElementARIA>) -> Vec<String> {
    let Some(aria) = aria else {
        return vec![];
    };
    let aria_spec = get_aria_spec(ctx.spec, ctx.version);
    let non_abstract = |roles: &[markuplint_types::spec::types::ARIARoleInSchema]| -> Vec<String> {
        roles
            .iter()
            .filter(|role| role.is_abstract != Some(true))
            .map(|role| role.name.clone())
            .collect()
    };

    let mut names: Vec<String> = match &aria.permitted_roles {
        ElementPermittedRoles::Any => {
            let mut names = non_abstract(&aria_spec.roles);
            names.extend(non_abstract(&aria_spec.dpub_roles));
            names
        }
        ElementPermittedRoles::Aam { core_aam, graphics_aam } => {
            let mut names = Vec::new();
            if *core_aam {
                names.extend(non_abstract(&aria_spec.roles));
            }
            if *graphics_aam {
                names.extend(non_abstract(&aria_spec.graphics_roles));
            }
            names
        }
        ElementPermittedRoles::Roles(roles) => roles.iter().map(|role| role.name.clone()).collect(),
        // "No role permitted": not even the implicit role.
        ElementPermittedRoles::Nothing => return vec![],
    };

    if let Some(implicit_role) = aria.implicit_role.as_deref() {
        names.extend(implicit_role_names(implicit_role, ctx.version));
    }
    names
}

/// The implicit role plus the synonym the spec treats as the same role.
fn implicit_role_names(implicit_role: &str, version: ARIAVersion) -> Vec<String> {
    match implicit_role {
        "presentation" | "none" => vec!["none".to_string(), "presentation".to_string()],
        "img" | "image" if version == ARIAVersion::V1_3 => vec!["image".to_string(), "img".to_string()],
        role => vec![role.to_string()],
    }
}
