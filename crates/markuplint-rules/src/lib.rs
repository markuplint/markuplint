//! Lint rules and execution engine for markuplint.
//!
//! ```text
//! markuplint-types   (spec data)
//!       ↑
//! markuplint-selector (CSS selectors)
//!       ↑
//! markuplint-rules   (rules + lint engine)
//! ```
//!
//! This crate is deliberately separate so it can depend on *both*
//! `markuplint-types` (spec data) and `markuplint-selector` (CSS matching) at once.
//! Selector evaluation needs ARIA computation (computed role, accessible name),
//! which lives here in the rule engine; `markuplint-selector` cannot depend on
//! `markuplint-rules` without a cycle, so the selector defines the `AriaResolver`
//! trait and this crate supplies the implementation back to it (see
//! `aria_resolver_impl`), keeping the lower crates acyclic.

pub mod aria;
pub mod aria_check;
pub mod aria_resolver_impl;
pub mod attr_check;
pub(crate) mod attr_name_key;
pub mod conditional_block;
pub(crate) mod create_message;
pub mod declared_elements;
pub(crate) mod decode;
pub mod diagnostic;
pub(crate) mod feature_check;
pub mod fix;
pub(crate) mod h1_check;
pub mod heading_level;
pub mod helpers;
pub(crate) mod inline_script;
pub mod inspect;
pub(crate) mod js;
pub(crate) mod landmark_check;
pub(crate) mod lifecycle_check;
pub mod lint;
#[cfg(test)]
mod lint_diagnostics_tests;
#[cfg(test)]
mod lint_spec_conformance_tests;
pub(crate) mod matching;
pub mod parse_error_channel;
pub mod pretending;
pub mod reference_target;
pub mod rule;
pub mod rule_mapper;
mod rule_value;
pub mod rules;
mod ruleset;
pub mod slot_assignment;
pub(crate) mod slot_content;
pub(crate) mod srcset_check;
pub(crate) mod table_grid;
#[cfg(test)]
pub(crate) mod test_util;
pub mod tree_scope;
pub mod violation;
