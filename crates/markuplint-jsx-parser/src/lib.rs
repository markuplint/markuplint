//! Reads the JSX of a JavaScript or TypeScript source, as it is written and not as it is rendered.
//!
//! - [`templates::read`] gives the tagged template literals of a source without JSX, for
//!   `@markuplint/tagged-template-literal-parser`. It is in this crate so that both parsers report the same syntax errors at
//!   the same places.
//! - [`mlast::read`] gives the nodes for JavaScript, with a [`Reader`] that is kept from one source to the next.
//! - A position in a [`SourceTree`] is in bytes. One in [`mlast`] or [`templates`] is in UTF-16 code units.
//! - What Oxc cannot read is a [`SyntaxError`], in the words of Oxc: what TypeScript says instead would take a copy of
//!   its checks. What Oxc finds wrong and reads all the same is no error when `typescript-estree` reads it too, because a
//!   file with an error is not linted at all.

mod braces;
mod calls;
pub mod mlast;
mod parse;
mod reader;
mod svg;
mod syntax_error;
pub mod templates;
mod text;
mod tree;
mod values;

pub use braces::{Braces, PieceText, RendersChildNodes, TextPiece};
pub use mlast::to_utf8;
pub use parse::{Language, with_stack_of};
pub use reader::Reader;
pub use syntax_error::SyntaxError;
pub use text::Reference;
pub use tree::{Attribute, AttributeKind, AttributeValue, Element, Kind, Node, NodeId, Place, SourceTree, Span, Value};
