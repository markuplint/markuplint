//! The conditions of the ARIA spec of an element that the markup does not decide (TS `getUnknownARIAConditions` and
//! `hasUnknownARIACondition` of `@markuplint/ml-spec`), and the state of a condition ([`condition_state`]).

use std::cell::RefCell;
use std::collections::HashSet;
use std::sync::Arc;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::types::{ARIAConditions, ARIAConditionsOrFalse, MLMLSpec};

use crate::matching::{AskedOf, MatchState, spec_match_state};

/// TS `getMatchState` of a condition of the element's ARIA spec.
pub(crate) fn condition_state(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> MatchState {
    condition_state_of(spec, arena, (node_id, AskedOf::Element), selector)
}

/// [`condition_state`] of the element that `asked` names.
pub(crate) fn condition_state_of(
    spec: &MLMLSpec,
    arena: &DomArena,
    asked: (NodeId, AskedOf),
    selector: &str,
) -> MatchState {
    spec_match_state("spec ARIA condition", selector, arena, asked, spec)
}

/// TS `el.mayMatch(selector)` of a selector that a rule holds.
pub(crate) fn may_match(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId, selector: &str) -> bool {
    condition_state(spec, arena, node_id, selector) != MatchState::Unmatched
}

/// TS `getUnknownARIAConditions`: the conditions of the ARIA spec of the element, of every edition, that give
/// a role (`implicitRole` or `permittedRoles`) and that the markup does not decide. Which version a rule
/// judges by does not change which attribute decides the role; a condition that gives properties alone
/// (`button[commandfor]` with a popover command) leaves the role as it is. Kept per element ([`DomArena::memoize`]).
///
/// A condition that asks for the role itself (`:role()`) comes back here for the same element; it is taken as decided
/// there.
pub(crate) fn unknown_role_conditions(
    spec: &MLMLSpec,
    arena: &DomArena,
    (node_id, asked_of): (NodeId, AskedOf),
) -> Arc<Vec<String>> {
    thread_local! {
        static ASKING: RefCell<HashSet<NodeId>> = RefCell::new(HashSet::new());
    }
    /// Takes the element out of the set when dropped, so that a panic does not leave it there.
    struct Asking(NodeId);
    impl Drop for Asking {
        fn drop(&mut self) {
            ASKING.with(|asking| asking.borrow_mut().remove(&self.0));
        }
    }
    if ASKING.with(|asking| asking.borrow().contains(&node_id)) {
        return Arc::default();
    }
    let kept_as = match asked_of {
        AskedOf::Element => "aria-unknown-role-conditions",
        AskedOf::AttrOwner => "aria-unknown-role-conditions-of-attr-owner",
    };
    arena.memoize(kept_as, node_id, || {
        ASKING.with(|asking| asking.borrow_mut().insert(node_id));
        let _asking = Asking(node_id);
        role_condition_selectors(spec, arena, node_id)
            .into_iter()
            .filter(|selector| {
                condition_state_of(spec, arena, (node_id, asked_of), selector) == MatchState::Unknown
                    || names_consumed_attr(arena, node_id, selector)
            })
            .map(str::to_owned)
            .collect()
    })
}

/// TS `namesConsumedAttr` of `get-aria.ts`: the selector of a condition names an attribute that the element has as a
/// prop that the component may take for itself ([`crate::helpers::attr_may_be_consumed`], `MLAttr#mayBeConsumed`). A
/// selector reads such a prop as it is written, so that `Button[variant="primary"]` of a configuration is decided by the
/// prop; the element that is rendered may not have it, so the role that a condition on it gives is not known.
fn names_consumed_attr(arena: &DomArena, node_id: NodeId, selector: &str) -> bool {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return false;
    };
    crate::helpers::selector_attr_names(selector).iter().any(|name| {
        markuplint_dom::helpers::get_html_attr_from_el(el, name)
            .is_some_and(|attr| crate::helpers::attr_may_be_consumed(el, attr))
    })
}

/// TS `hasUnknownARIACondition`: whether the role of the element depends on a condition that the markup does
/// not decide, so that a rule that judges the role must not report on it.
pub(crate) fn has_unknown_aria_condition(spec: &MLMLSpec, arena: &DomArena, node_id: NodeId) -> bool {
    !unknown_role_conditions(spec, arena, (node_id, AskedOf::Element)).is_empty()
}

/// The selectors of the conditions of the ARIA spec of the element, of the base and of each edition, that give a role.
fn role_condition_selectors<'a>(spec: &'a MLMLSpec, arena: &DomArena, node_id: NodeId) -> Vec<&'a str> {
    let Some(el_spec) = arena
        .get(node_id)
        .and_then(|node| node.as_element())
        .and_then(|el| crate::aria_check::spec_of(spec, el))
    else {
        return Vec::new();
    };
    let aria = &el_spec.aria;
    let of_versions = [&aria.v1_1, &aria.v1_2, &aria.v1_3]
        .into_iter()
        .flatten()
        .filter_map(|block| match &block.conditions {
            Some(ARIAConditionsOrFalse::Conditions(conditions)) => Some(conditions),
            _ => None,
        });
    let mut selectors: Vec<&str> = Vec::new();
    let all: Vec<&ARIAConditions> = aria.conditions.iter().chain(of_versions).collect();
    for (selector, condition) in all.into_iter().flatten() {
        // The fields of a condition that are read into the role; the others give properties
        let gives_role = condition.get("implicitRole").is_some() || condition.get("permittedRoles").is_some();
        if gives_role && !selectors.contains(&selector.as_str()) {
            selectors.push(selector);
        }
    }
    selectors
}
