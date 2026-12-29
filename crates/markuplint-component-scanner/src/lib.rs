//! Finds the components of a JavaScript or TypeScript module, and says what each renders.
//!
//! What a component is, is decided here, by syntax. What its function returns is what `markuplint-js-analysis` says, and
//! [`rendered`] turns that into a tree of what is rendered: elements with their attributes, texts, the place of the children
//! that the component is given, and what is not known.
//!
//! The tree says it for each branch. What is true of all of them, and how a pretender puts that, is decided by
//! `packages/@markuplint/pretenders`, for the components of all languages alike. So is what the options of its scanner say:
//! they have regular expressions of JavaScript, which only JavaScript can run.
mod find;
mod jsdoc;
mod rendered;
mod scan;

pub use markuplint_jsx_parser::Language;
pub use rendered::{Attribute, AttributeValue, Declared, Element, Node, NodeId, Spread, TagProp};
pub use scan::{Call, Component, Scan, scan};
