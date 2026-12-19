//! Ports `packages/@markuplint/ml-spec/src/algorithm/aria/get-computed-aria-props.ts`.

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_dom::node::ElementData;
use markuplint_types::spec::aria::{self, ARIAVersion};
use markuplint_types::spec::types::{ARIAProperty, MLMLSpec};

use super::computed_role::get_computed_role;
use super::implicit_value::{get_implicit_value_of_role, get_native_state_value};
use super::required_state::get_aria_required_states;
use super::value::is_valid_aria_value;

/// Where the value of a computed ARIA property comes from (TS `ARIAPropReferenceType`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AriaPropSource {
    /// The default value of the spec, or the implicit value of the role.
    Default,
    /// A value mapped from an equivalent HTML attribute, or given by a native state of the element
    /// (`defaultindeterminate`).
    HtmlAttr,
    /// An `aria-*` attribute of the element.
    AriaAttr,
}

/// A property of the computed role of an element, with the value it has (TS `ARIAProp`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ComputedAriaProp {
    /// The name of the property, with `aria-`.
    pub name: String,
    /// The value it has, from where [`Self::from`] says.
    pub value: Option<String>,
    /// The spec has deprecated the property.
    pub deprecated: bool,
    /// `ARIARequiredState.required`: the role's requirement, with its `requiredCondition` resolved against
    /// the element.
    pub required: bool,
    /// `ARIARequiredState.satisfied_by_element`, only together with `required`: the element itself satisfies
    /// the requirement.
    pub satisfied_by_element: bool,
    pub from: AriaPropSource,
}

/// The properties that the computed role of the element owns, in the order the spec lists them, with the
/// value each has: the native state that HTML-AAM exposes over an attribute first
/// ([`get_native_state_value`]), then the equivalent HTML attributes that HTML-AAM exposes over the `aria-*`
/// attribute ([`HTML_OVER_ARIA`]), then an `aria-*` attribute with a valid value, then the other equivalent
/// HTML attributes, and finally the implicit value of the role or the default value of the spec. Empty when
/// the element has no computed role. `required` and `satisfied_by_element` come from
/// [`get_aria_required_states`], the resolution that the rules share.
///
/// A property the role lists twice is one entry, at the place of the first, with the data of the
/// last (TS keeps them in a record by name).
#[must_use]
pub fn get_computed_aria_props(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    version: ARIAVersion,
) -> Vec<ComputedAriaProp> {
    let aria_spec = aria::get_aria_spec(spec, version);
    let Some(role) = get_computed_role(spec, arena, node_id, version, false).role else {
        return Vec::new();
    };
    let Some(role_spec) = aria::get_role_spec(spec, &role.name, version) else {
        return Vec::new();
    };
    let Some(el) = arena.get(node_id).and_then(|node| node.as_element()) else {
        return Vec::new();
    };
    let required_states = get_aria_required_states(spec, arena, node_id, &role.name, role.is_implicit, version);

    let mut props: Vec<ComputedAriaProp> = Vec::new();

    for owned in &role_spec.owned_properties {
        let Some(prop_spec) = aria_spec.props.iter().find(|prop| prop.name == owned.name) else {
            continue;
        };
        let state = required_states
            .iter()
            .find(|(name, _)| *name == owned.name)
            .map(|(_, state)| *state);
        let required = state.is_some_and(|state| state.required);
        let satisfied_by_element = required && state.is_some_and(|state| state.satisfied_by_element);
        let (value, from) = compute_value(spec, arena, node_id, el, &role.name, prop_spec, version);
        let computed = ComputedAriaProp {
            name: owned.name.clone(),
            value,
            deprecated: prop_spec.deprecated.unwrap_or(false),
            required,
            satisfied_by_element,
            from,
        };
        match props.iter_mut().find(|existing| existing.name == computed.name) {
            Some(existing) => *existing = computed,
            None => props.push(computed),
        }
    }

    props
}

fn compute_value(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    el: &ElementData,
    role: &str,
    prop_spec: &ARIAProperty,
    version: ARIAVersion,
) -> (Option<String>, AriaPropSource) {
    if let Some(native) = get_native_state_value(el, prop_spec, Some(role)) {
        return (Some(native.to_owned()), AriaPropSource::HtmlAttr);
    }

    if HTML_OVER_ARIA.contains(&prop_spec.name.as_str())
        && let Some(value) = equivalent_over_aria(spec, arena, node_id, el, prop_spec)
    {
        return (Some(value), AriaPropSource::HtmlAttr);
    }

    // An empty value is the absent attribute (see `is_valid_aria_value`)
    if let Some(attr) = helpers::get_html_attr_from_el(el, &prop_spec.name) {
        let value = crate::aria_check::decoded_value(attr);
        if !value.is_empty() && is_valid_aria_value(prop_spec, &value, Some(role), false, false) {
            return (Some(value), AriaPropSource::AriaAttr);
        }
    }

    // An entry with a `condition` (the editable state of `contenteditable`) is not read from the attribute,
    // and the value that it would give, `aria-readonly="false"`, is the default of the property.
    if let Some(equivalent) = prop_spec
        .equivalent_html_attrs
        .iter()
        .flatten()
        .find(|attr| attr.condition.is_none())
        && let Some(attr) = helpers::get_html_attr_from_el(el, &equivalent.html_attr_name)
    {
        let value = match &equivalent.value {
            None => crate::aria_check::decoded_value(attr),
            Some(value) => value.clone(),
        };
        return (Some(value), AriaPropSource::HtmlAttr);
    }

    // The implicit value of the role takes the place of the default of the property (the rank of a heading
    // element for its role `heading`)
    let default_value = get_implicit_value_of_role(Some(el), role, &prop_spec.name, version)
        .or_else(|| prop_spec.default_value.clone());
    (default_value, AriaPropSource::Default)
}

/// The states whose HTML attribute HTML-AAM exposes over the `aria-*` attribute when the element has both:
///
/// > If an input element in the checkbox or radio state includes both the checked attribute and the
/// > aria-checked attribute with a valid value, User Agents MUST expose only the checked attribute value.
///
/// > If the element has both the disabled attribute and the aria-disabled attribute with a valid value, User
/// > Agents MUST expose only the disabled attribute value.
///
/// > If the element includes both the readonly attribute and the aria-readonly attribute with a valid value,
/// > User Agents MUST expose only the readonly attribute value.
///
/// > If the element includes both the required attribute and the aria-required attribute with a valid value,
/// > User Agents MUST expose only the required attribute value.
///
/// > When the placeholder and aria-placeholder attributes are both present, and the placeholder attribute's
/// > value is non-empty, user agents MUST expose the value of the placeholder attribute, and ignore
/// > aria-placeholder.
///
/// The passages qualify the `aria-*` attribute "with a valid value"; an invalid value is not exposed either,
/// so the HTML attribute is the state whether the `aria-*` value is valid or not. The other equivalents
/// (`colspan`, `hidden`, `max`, `min`, `rowspan`) have no such passage, and the `aria-*` attribute is read
/// first for them.
///
/// - <https://w3c.github.io/html-aam/#att-checked>
/// - <https://w3c.github.io/html-aam/#att-disabled>
/// - <https://w3c.github.io/html-aam/#att-readonly>
/// - <https://w3c.github.io/html-aam/#att-required>
/// - <https://w3c.github.io/html-aam/#att-placeholder>
const HTML_OVER_ARIA: &[&str] = &[
    "aria-checked",
    "aria-disabled",
    "aria-readonly",
    "aria-required",
    "aria-placeholder",
];

/// The value that the HTML attribute equivalent to the state gives when HTML-AAM exposes it over the
/// `aria-*` attribute: only where the element has the attribute as one of its own (its condition holding:
/// `checked` of a checkbox or radio, `disabled` of a form control), and a `placeholder` that is not empty.
fn equivalent_over_aria(
    spec: &MLMLSpec,
    arena: &DomArena,
    node_id: NodeId,
    el: &ElementData,
    prop_spec: &ARIAProperty,
) -> Option<String> {
    let equivalent = prop_spec
        .equivalent_html_attrs
        .iter()
        .flatten()
        .find(|attr| attr.condition.is_none())?;
    let attr = helpers::get_html_attr_from_el(el, &equivalent.html_attr_name)?;
    let attr_specs = crate::attr_name_key::attr_specs_of(spec, el)?;
    let attr_spec = attr_specs
        .iter()
        .find(|attr_spec| attr_spec.name.as_deref() == Some(equivalent.html_attr_name.as_str()))?;
    let conditions: Vec<&String> = match &attr_spec.condition {
        None => Vec::new(),
        Some(markuplint_types::spec::types::AttributeCondition::Single(condition)) => vec![condition],
        Some(markuplint_types::spec::types::AttributeCondition::Multiple(conditions)) => conditions.iter().collect(),
    };
    if !conditions.is_empty()
        && !conditions.iter().any(|condition| {
            crate::diagnostic::parse_selector("spec attribute condition", condition).is_some_and(|selector| {
                markuplint_selector::matcher::matches(&selector, arena, node_id, None, Some(spec), None)
            })
        })
    {
        return None;
    }
    let value = equivalent
        .value
        .clone()
        .unwrap_or_else(|| crate::aria_check::decoded_value(attr));
    (!value.is_empty()).then_some(value)
}

#[cfg(test)]
mod tests;
