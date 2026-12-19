//! `require-landmark-label` rule: when a role has more than one landmark, report each one that
//! has no label.
//!
//! Ports `packages/@markuplint/rules/src/require-landmark-label/`, the labelling half of the
//! former `landmark-roles` rule. Landmarks come from the selector-based set in
//! [`crate::landmark_check`], so an element is counted once for a role even when it is both
//! selected and a top-level `<header role="banner">` (#4180). TS `hasLabel()` accepts an
//! `aria-label` attribute whenever present, even empty, and an `aria-labelledby` attribute only
//! when the landmark contains a heading (computed role `heading`); neither value is resolved. The former
//! `labelEachArea` option is gone: disabling this rule is how to opt out. Fragments are skipped.
//! The default severity is `warning`.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::types::MLMLSpec;

use markuplint_types::spec::aria::ARIAVersion;

use crate::aria::computed_role::get_computed_role;
use crate::aria::conditions::may_match;
use crate::aria_check::resolve_aria_version;
use crate::landmark_check::{compute_landmark_roles_of_each_tree, matches, parse};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::Trees;
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct RequireLandmarkLabel;

impl Rule for RequireLandmarkLabel {
    fn id(&self) -> &'static str {
        "require-landmark-label"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        if arena.is_fragment() {
            return vec![];
        }
        let mut violations = Vec::new();
        let tr = config.translator();
        let version = resolve_aria_version(&serde_json::Value::Null, config.common_settings());
        let trees = Trees::new(arena, spec);
        // Landmarks are counted by tree: the content of a `template` element is a tree of its own
        let roles_of_trees = compute_landmark_roles_of_each_tree(arena, spec, &trees);
        for (_, ids) in roles_of_trees.into_iter().flatten() {
            if ids.len() < 2 {
                continue;
            }
            for node_id in ids {
                let rule_config = config.get(node_id);
                if rule_config.disabled || has_label(arena, spec, &trees, node_id, version) {
                    continue;
                }
                let Some(el) = arena.get(node_id).and_then(|n| n.as_element()) else {
                    continue;
                };
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "Require {0}",
                        &[Kw::S(&tr.t("unique {0}", &[Kw::S("accessible name")]))],
                    )),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }
        violations
    }
}

/// TS `hasLabel()`: a descendant that counts as a heading for landmark labeling (TS `isHeadingForLandmarkLabel`:
/// its computed role is `heading`, so a native `h1`–`h6` and a `role="heading"` count and a presentational override
/// does not) with an `aria-labelledby`, or an `aria-label`. Each attribute is one that the element may have
/// (`mayMatch`).
fn has_label(arena: &DomArena, spec: &MLMLSpec, trees: &Trees<'_>, node_id: NodeId, version: ARIAVersion) -> bool {
    let candidates = parse("h1, h2, h3, h4, h5, h6, [role]");
    let has_heading = trees
        .descendant_elements_in_tree(node_id)
        .into_iter()
        .any(|id| matches(&candidates, arena, spec, id) && is_heading_for_landmark_label(spec, arena, id, version));
    if has_heading && may_match(spec, arena, node_id, "[aria-labelledby]") {
        return true;
    }
    may_match(spec, arena, node_id, "[aria-label]")
}

/// TS `isHeadingForLandmarkLabel` (`packages/@markuplint/rules/src/heading-level.ts`): the computed role is `heading`.
fn is_heading_for_landmark_label(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> bool {
    get_computed_role(spec, arena, node_id, version, false)
        .role
        .is_some_and(|role| role.name == "heading")
}
