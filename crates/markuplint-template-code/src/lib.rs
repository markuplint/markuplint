//! Reads the code that a component of Vue, Svelte or Astro has around its template and in it.
//!
//! - [`read_script`] says what the script of the component tells of its props.
//! - [`read_expression`], [`read_interpolation`] and [`read_called`] say what the code in the template renders. They know
//!   nothing of the markup in that code but where it is. What the markup renders, and what is true of several branches, is
//!   for `packages/@markuplint/pretenders` to say, which does it for the components of all languages alike.
//!
//! Code that cannot be read is no error: each function says of it that nothing is known.
mod called;
mod code;
mod expression;
mod json;
mod script;

pub use called::{Called, read_called};
pub use code::Framework;
pub use expression::{Expression, Node, NodeId, Rendered, read_expression, read_interpolation};
pub use json::{called_to_json, nodes_to_json};
pub use markuplint_jsx_parser::Language;
pub use script::{PropName, ScriptProps, read_script};
