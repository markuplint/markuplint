//! Trait for ARIA computation, used by `:role()` and `:aria()` pseudo-classes.
//!
//! This trait breaks the circular dependency between `markuplint-selector`
//! (which needs ARIA computation) and `markuplint-rules` (which provides it
//! but depends on `markuplint-selector` for CSS condition evaluation).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::aria::ARIAVersion;

/// Implemented by `markuplint-rules` and passed to the matcher to resolve
/// `:role()` and `:aria()` pseudo-classes.
pub trait AriaResolver {
    /// `None` when the element has no role.
    fn get_computed_role_name(&self, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> Option<String>;

    /// Empty string when the element has no accessible name.
    fn get_accessible_name(&self, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> String;

    /// TS `SelectorElement#mayHaveAccessibleName`, asked when the name as written is empty: the name is not empty in
    /// some branch of a conditional block, or the `aria-labelledby` may refer to an element that the markup does not
    /// tell. `false` by default.
    fn may_have_accessible_name(&self, _arena: &DomArena, _node_id: NodeId, _version: ARIAVersion) -> bool {
        false
    }

    /// TS `hasUnknownARIACondition`, asked by `:role()` for an element that has no `role` attribute: the implicit role
    /// depends on a condition on an attribute that the markup does not decide (`input[type={t}]`). `false` by default.
    fn has_unknown_aria_condition(&self, _arena: &DomArena, _node_id: NodeId) -> bool {
        false
    }
}
