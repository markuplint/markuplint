//! Trait for what `:role()`, `:aria()` and `:heading()` read of the document.
//!
//! This trait breaks the circular dependency between `markuplint-selector`
//! (which needs ARIA computation) and `markuplint-rules` (which provides it
//! but depends on `markuplint-selector` for CSS condition evaluation).

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::aria::ARIAVersion;

/// Implemented by `markuplint-rules` and passed to the matcher to resolve
/// `:role()`, `:aria()` and `:heading()` pseudo-classes.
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

    /// TS `getPossibleHeadingLevels`: the heading levels of HTML that an `h1`–`h6` may have (several when the markup does
    /// not tell an offset above it), or `None` for any other element. `None` by default.
    fn possible_heading_levels(&self, _arena: &DomArena, _node_id: NodeId) -> Option<Vec<u32>> {
        None
    }

    /// Told of an entry of a content model category that the selector parser rejects, each time `:model()` comes to it
    /// ([`crate::extended::ModelEntry::Unreadable`]). Does nothing by default.
    fn unreadable_model_entry(&self, _category: &str, _entry: &str, _reason: &str) {}
}
