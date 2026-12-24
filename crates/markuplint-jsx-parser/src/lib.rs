//! Reads the JSX of a JavaScript or TypeScript source, as it is written and not as it is rendered.
//!
//! - Every position is in bytes. A caller that gives one to JavaScript converts it (`markuplint-utf16`).
//! - What Oxc cannot read is a [`SyntaxError`], in the words of Oxc: what TypeScript says instead would take a copy of
//!   its checks. What Oxc finds wrong and reads all the same is no error when `typescript-estree` reads it too, because a
//!   file with an error is not linted at all.
//! - The tree has all the JSX. `@markuplint/jsx-parser` misses some, and takes some for the root of a tree of its own.
//!   [`Node::is_overlooked`] and [`Node::is_apart`] are for a caller that has to give the same tree. That it cuts off a
//!   start tag at the first `>` (`<A<string> b/>`, `<a b=<c/> d/>`) is not marked: the tag is whole here.

mod parse;
mod syntax_error;
mod text;
mod tree;

pub use syntax_error::SyntaxError;
pub use text::{Reference, references};
pub use tree::{
    Attribute, AttributeKind, AttributeValue, Braces, Element, Kind, Node, NodeId, Place, SourceTree, Span,
};
