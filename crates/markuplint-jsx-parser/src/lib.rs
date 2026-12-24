//! Reads the JSX of a JavaScript or TypeScript source, as it is written and not as it is rendered.
//!
//! - [`mlast::read`] gives the nodes for JavaScript, with a [`Reader`] that is kept from one source to the next.
//! - A position in a [`SourceTree`] is in bytes. One in [`mlast`] is in UTF-16 code units.
//! - What Oxc cannot read is a [`SyntaxError`], in the words of Oxc: what TypeScript says instead would take a copy of
//!   its checks. What Oxc finds wrong and reads all the same is no error when `typescript-estree` reads it too, because a
//!   file with an error is not linted at all.
//! - The tree has all the JSX. `@markuplint/jsx-parser` misses some, and takes some for the root of a tree of its own.
//!   [`Node::is_overlooked`] and [`Node::is_apart`] are for a caller that has to give the same tree. That it cuts off a
//!   start tag at the first `>` (`<A<string> b/>`, `<a b=<c/> d/>`) is not marked: the tag is whole here.

mod braces;
pub mod mlast;
mod parse;
mod reader;
mod syntax_error;
mod text;
mod tree;

pub use braces::{Braces, PieceText, RendersChildNodes, TextPiece};
pub use reader::Reader;
pub use syntax_error::SyntaxError;
pub use text::Reference;
pub use tree::{Attribute, AttributeKind, AttributeValue, Element, Kind, Node, NodeId, Place, SourceTree, Span};
