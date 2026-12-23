//! Whether a selector holds for an element, as TS `MLElement#matches`, `#matchState` and `#mayMatch` say.
//!
//! The selector engine reads `:model()` from the spec and `:role()`, `:aria()` and `:heading()` through a resolver, and a
//! selector that is matched without one never holds. TS gives the engine both wherever a selector is matched, so a rule
//! asks here. What needs more of the engine calls it by itself: the content models (`permitted_contents/engine.rs`: one
//! identity of a pretended element, and the node that a `:not()` fails on), the node rules (`rule_mapper.rs`: the
//! specificity), the conditions of the ARIA specs (`aria_check.rs`: the resolver that its caller gives, or none, which
//! ends a recursion) and the search of the document (`inspect/search.rs`: the document as `:scope`).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::tree::{is_in_no_tree, queried_descendants};
use markuplint_selector::ast::SelectorList;
use markuplint_selector::matcher;
use markuplint_types::spec::types::{AttributeCondition, MLMLSpec};

use crate::aria_resolver_impl::SpecAriaResolver;

/// The three outcomes of a selector on an element (TS `MatchState`):
/// [`markuplint_selector::matcher::MatchState`] without its specificity.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum MatchState {
    Matched,
    Unmatched,
    /// The markup does not decide it: a condition on a value known only when it is rendered, or on an attribute that a
    /// spread attribute may set.
    Unknown,
}

impl From<matcher::MatchState> for MatchState {
    fn from(state: matcher::MatchState) -> Self {
        match state {
            matcher::MatchState::Matched(_) => Self::Matched,
            matcher::MatchState::Unknown(_) => Self::Unknown,
            matcher::MatchState::Unmatched => Self::Unmatched,
        }
    }
}

/// Which element a selector is asked of, when the element pretends to be another. It is the same element otherwise.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum AskedOf {
    /// The element of the document (TS `el`): the one it stands for, and the one that it is written as.
    Element,
    /// The element that has the attributes (TS `attr.ownerElement`): the one it stands for alone. What the specification
    /// says of an attribute depends on the other attributes of that element, which the one that is written may lack
    /// (`type`, given by the pretender).
    AttrOwner,
}

/// TS `MLElement#matchState`.
pub(crate) fn match_state(selector: &SelectorList, arena: &DomArena, node_id: NodeId, spec: &MLMLSpec) -> MatchState {
    match_state_in(selector, arena, node_id, None, spec)
}

/// `scope` is what `:scope` is: the element itself when `None`.
fn match_state_in(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    scope: Option<NodeId>,
    spec: &MLMLSpec,
) -> MatchState {
    matcher::match_state(
        selector,
        arena,
        node_id,
        scope,
        Some(spec),
        Some(&SpecAriaResolver { spec }),
    )
    .into()
}

/// TS `MLElement#matches`: a selector that the markup does not decide is not matched.
pub(crate) fn matches(selector: &SelectorList, arena: &DomArena, node_id: NodeId, spec: &MLMLSpec) -> bool {
    match_state(selector, arena, node_id, spec) == MatchState::Matched
}

/// Whether TS `querySelectorAll` of `scope` (the document, `0`, or an element) selects the element, one of its
/// descendants: `:scope` in the selector is `scope`, not the element.
pub(crate) fn is_selected_from(
    scope: NodeId,
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    spec: &MLMLSpec,
) -> bool {
    match_state_in(selector, arena, node_id, Some(scope), spec) == MatchState::Matched
}

/// TS `querySelectorAll` of an element: its descendants in its tree that the selector selects, in the order of the markup.
/// `:scope` is `scope`, and an element in a block of a template language is a child of what holds the block.
pub(crate) fn query_selector_all(
    scope: NodeId,
    selector: &SelectorList,
    arena: &DomArena,
    spec: &MLMLSpec,
) -> Vec<NodeId> {
    queried_descendants(arena, Some(spec), scope)
        .into_iter()
        .filter(|&id| !is_in_no_tree(arena, spec, id) && is_selected_from(scope, selector, arena, id, spec))
        .collect()
}

/// TS `MLElement#mayMatch`: a selector that the markup does not decide may match. A reader whose match means that
/// nothing is to be reported asks this.
pub(crate) fn may_match(selector: &SelectorList, arena: &DomArena, node_id: NodeId, spec: &MLMLSpec) -> bool {
    match_state(selector, arena, node_id, spec) != MatchState::Unmatched
}

/// The state of a selector that the data of the specification holds. One that cannot be read (a spec that extends the
/// data) is reported once with `origin` ([`crate::diagnostic`]) and is [`MatchState::Unknown`]: what it says of the
/// element is not known, so nothing that depends on it is reported.
pub(crate) fn spec_match_state(
    origin: &str,
    selector: &str,
    arena: &DomArena,
    (node_id, asked_of): (NodeId, AskedOf),
    spec: &MLMLSpec,
) -> MatchState {
    let Some(parsed) = crate::diagnostic::parse_selector(origin, selector, spec) else {
        return MatchState::Unknown;
    };
    match asked_of {
        AskedOf::Element => match_state(&parsed, arena, node_id, spec),
        AskedOf::AttrOwner => {
            let resolver = SpecAriaResolver { spec };
            matcher::identity_state(&parsed, arena, node_id, Some(spec), Some(&resolver), false).into()
        }
    }
}

/// [`spec_match_state`] of the selectors of a condition, of which any may hold.
pub(crate) fn spec_condition_state(
    origin: &str,
    condition: &AttributeCondition,
    arena: &DomArena,
    asked: (NodeId, AskedOf),
    spec: &MLMLSpec,
) -> MatchState {
    let selectors = match condition {
        AttributeCondition::Single(selector) => std::slice::from_ref(selector),
        AttributeCondition::Multiple(selectors) => selectors.as_slice(),
    };
    let mut state = MatchState::Unmatched;
    // TS `toNoEmptyStringArrayFromStringOrArray`
    for selector in selectors.iter().filter(|selector| !selector.is_empty()) {
        match spec_match_state(origin, selector, arena, asked, spec) {
            MatchState::Matched => return MatchState::Matched,
            MatchState::Unknown => state = MatchState::Unknown,
            MatchState::Unmatched => {}
        }
    }
    state
}
