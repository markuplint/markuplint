//! Ports `packages/@markuplint/ml-spec/src/algorithm/aria/required-state.ts` and the inheritance of
//! a required property that `getRoleSpec` gives (`inheritRequired` of `get-role-spec.ts`).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::aria::{self, ARIAVersion};
use markuplint_types::spec::types::MLMLSpec;

use super::conditions::{MatchState, condition_state};
use crate::aria_check::{
    AltMethod, ElementProperties, ResolvedElementARIA, element_local_name, get_element_aria, get_element_aria_matching,
};

/// A state or property that a role owns, as `getRoleSpec` gives it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OwnedProperty {
    pub name: String,
    pub required: bool,
    /// Qualifies `required`: the only value in the spec data is `"focusable"`.
    pub required_condition: Option<String>,
}

/// The states and properties that a role owns, an inherited one marked required where a superclass role
/// requires it: the data of an edition can list an inherited property without the mark (the ARIA 1.1 and 1.2
/// data of `menuitemradio` and `treeitem`). The condition of the superclass goes with it (`aria-valuenow` of
/// `separator` only when it is focusable); a superclass that requires it without one, or under another
/// condition, makes it required without one.
///
/// > States and properties specifically required for the role and subclass roles.
///
/// <https://w3c.github.io/aria/#requiredState>
#[must_use]
pub fn owned_properties(spec: &MLMLSpec, role: &str, version: ARIAVersion) -> Vec<OwnedProperty> {
    let Some(role_spec) = aria::get_role_spec(spec, role, version) else {
        return Vec::new();
    };
    let superclasses = aria::get_superclass_roles(spec, role, version);
    role_spec
        .owned_properties
        .iter()
        .map(|prop| {
            let required = prop.required == Some(true);
            if prop.inherited != Some(true) || required {
                return OwnedProperty {
                    name: prop.name.clone(),
                    required,
                    required_condition: prop.required_condition.clone(),
                };
            }
            let requiring: Vec<Option<&String>> = superclasses
                .iter()
                .flat_map(|sup| {
                    sup.owned_properties
                        .iter()
                        .filter(|p| p.name == prop.name && p.required == Some(true))
                        .map(|p| p.required_condition.as_ref())
                })
                .collect();
            let Some(first) = requiring.first() else {
                return OwnedProperty {
                    name: prop.name.clone(),
                    required: false,
                    required_condition: prop.required_condition.clone(),
                };
            };
            let condition = requiring.iter().all(|c| c == first).then(|| first.cloned()).flatten();
            OwnedProperty {
                name: prop.name.clone(),
                required: true,
                required_condition: condition,
            }
        })
        .collect()
}

/// How a state or property that the role of an element owns is required of the element (TS
/// `ARIARequiredState`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ARIARequiredState {
    /// Whether the role requires it of this element: `required` of the role, with its `requiredCondition`
    /// resolved against the element (`separator`'s `aria-valuenow` only when the element may be focusable).
    pub required: bool,
    /// Whether the element itself satisfies the requirement, so that the author need not write it. Always
    /// `false` when `required` is `false`. The element satisfies it in three ways:
    ///
    /// - The role is the implicit role of the element (the quote below).
    /// - A native attribute of the element gives it in its place: `properties.without[].alt` with
    ///   `method: 'set-attr'` of the element's ARIA spec, which records what ARIA in HTML says of the element
    ///   (the `checked` attribute of `input[type=checkbox]` in place of `aria-checked` under the role `switch`).
    ///   A condition of the ARIA spec that the markup does not decide (`command={cmd}` beside `commandfor`, a
    ///   spread attribute) may hold, so the alternative it gives counts as well: the element is not told to
    ///   write what it may already give.
    /// - A native state of the element gives it ([`super::implicit_value::get_native_state_value`]:
    ///   `defaultindeterminate` gives `aria-checked`).
    ///
    /// > Features with implicit WAI-ARIA semantics satisfy WAI-ARIA structural requirements such as Required Accessibility Parent Roles, Allowed Accessibility Child Roles, required states and properties, etc. and do not require explicit WAI-ARIA semantics to be provided.
    ///
    /// <https://w3c.github.io/aria/#implicit_semantics>
    pub satisfied_by_element: bool,
}

/// TS `getARIARequiredStates`: how each state and property that the role of an element owns is required of
/// the element. This is the one resolution that the accessibility properties
/// ([`super::computed_props::get_computed_aria_props`]) and the rules (`require-aria-prop`,
/// `no-invalid-aria-prop-value`) share: a property is reported missing when it is `required` and not
/// `satisfied_by_element`.
///
/// Whether the element may be focusable and the ARIA spec of the element are looked up once per element, and
/// only when a property needs them. The entries are in the order the role lists them; a property the role
/// lists twice is one entry, at the place of the first, with the state of the last (TS keeps them in a map).
#[must_use]
pub fn get_aria_required_states(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    role: &str,
    is_implicit: bool,
    version: ARIAVersion,
) -> Vec<(String, ARIARequiredState)> {
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return Vec::new();
    };
    let el_name = element_local_name(el);
    let mut focusable: Option<bool> = None;
    let mut el_aria: Option<Option<ResolvedElementARIA>> = None;
    let mut if_unknown_holds: Option<Vec<Option<ResolvedElementARIA>>> = None;
    let props = &aria::get_aria_spec(spec, version).props;

    let mut states: Vec<(String, ARIARequiredState)> = Vec::new();
    for owned in owned_properties(spec, role, version) {
        let required = owned.required
            && (owned.required_condition.as_deref() != Some("focusable")
                || *focusable.get_or_insert_with(|| super::may_be_focusable::may_be_focusable(spec, arena, node_id)));
        let state = if !required || is_implicit {
            ARIARequiredState {
                required,
                satisfied_by_element: required,
            }
        } else {
            let el_aria = el_aria.get_or_insert_with(|| get_element_aria(spec, arena, node_id, &el_name, version));
            let prop_spec = props.iter().find(|prop| prop.name == owned.name);
            let mut satisfied = given_by_attr(el_aria.as_ref(), &owned.name, arena, node_id)
                || prop_spec
                    .is_some_and(|prop| super::implicit_value::get_native_state_value(el, prop, Some(role)).is_some());
            if !satisfied {
                let specs = if_unknown_holds
                    .get_or_insert_with(|| aria_specs_if_unknown_holds(spec, arena, node_id, &el_name, version));
                satisfied = specs
                    .iter()
                    .any(|aria| given_by_attr(aria.as_ref(), &owned.name, arena, node_id));
            }
            ARIARequiredState {
                required,
                satisfied_by_element: satisfied,
            }
        };
        match states.iter_mut().find(|(name, _)| *name == owned.name) {
            Some(existing) => existing.1 = state,
            None => states.push((owned.name, state)),
        }
    }
    states
}

/// The ARIA spec of the element read once for each condition that the markup does not decide (the match state
/// is unknown), with that condition taken as holding and the others as the markup decides them: a later
/// condition replaces the properties an earlier one gives, so taking them all at once would hide the
/// alternative of every condition but the last (`input` with `type={t}`).
fn aria_specs_if_unknown_holds(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    el_name: &str,
    version: ARIAVersion,
) -> Vec<Option<ResolvedElementARIA>> {
    let mut unknown: Vec<String> = Vec::new();
    get_element_aria_matching(spec, arena, node_id, el_name, version, &mut |selector| {
        let state = condition_state(spec, arena, node_id, selector);
        if state == MatchState::Unknown {
            unknown.push(selector.to_owned());
        }
        state == MatchState::Matched
    });
    unknown
        .iter()
        .map(|condition| {
            get_element_aria_matching(spec, arena, node_id, el_name, version, &mut |selector| {
                selector == condition || condition_state(spec, arena, node_id, selector) == MatchState::Matched
            })
        })
        .collect()
}

/// Whether a native attribute of the element gives the property in its place (`properties.without[].alt`
/// with `method: 'set-attr'`).
fn given_by_attr(aria: Option<&ResolvedElementARIA>, name: &str, arena: &DomArena, node_id: NodeId) -> bool {
    let Some(ElementProperties::Constrained(constraint)) = aria.map(|aria| &aria.properties) else {
        return false;
    };
    let Some(alt) = constraint
        .without
        .iter()
        .flatten()
        .find(|entry| entry.name == name)
        .and_then(|entry| entry.alt.as_ref())
    else {
        return false;
    };
    alt.method == AltMethod::SetAttr && markuplint_dom::helpers::has_attr(arena, node_id, &alt.target)
}

/// TS `requiredPropsOf` (`wai-aria/checkings/required-prop.ts`): the states and properties that the role of the
/// element requires of its author, the ones [`get_aria_required_states`] resolves as `required` and not
/// `satisfied_by_element`.
#[must_use]
pub fn required_props_of(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    role: &str,
    is_implicit: bool,
    version: ARIAVersion,
) -> Vec<String> {
    get_aria_required_states(spec, arena, node_id, role, is_implicit, version)
        .into_iter()
        .filter(|(_, state)| state.required && !state.satisfied_by_element)
        .map(|(name, _)| name)
        .collect()
}
