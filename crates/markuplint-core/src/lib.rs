//! What the crates of the engine share, below the DOM: the MLAST serde types, and the facts of HTML and of JavaScript
//! that both the HTML parser and the DOM layer need.
//!
//! The two ways to a DOM have to agree on what a name and a value are, so what decides it is here and not in one of
//! them: the character references ([`char_ref`], whose table `build.rs` makes of `entities.json`) and how a value is
//! decoded by the settings of a parser ([`attr_value`]), and the names of foreign elements and attributes
//! ([`foreign_names`], [`namespace`]).
//!
//! # MLAST
//!
//! The deserialization boundary between any markuplint parser (TypeScript) and the Rust DOM layer: the Rust counterpart
//! of the TypeScript types in `@markuplint/ml-ast`. A parser
//! emits an MLAST document as JSON; this crate deserializes that JSON into Rust
//! structs so `markuplint-dom` can build a DOM without re-parsing the source.
//! This is "Path A" of the two DOM-construction paths: it lets the Rust engine
//! reuse the existing TS framework parsers (JSX/Vue/Svelte/etc.) for sources the
//! Rust HTML parser cannot handle, by accepting their MLAST output verbatim.

pub mod attr_value;
pub mod char_ref;
pub mod foreign_names;
pub mod i18n;
pub mod image_dimensions;
pub mod js;
pub mod literal;
pub mod mlast;
pub mod namespace;
pub mod pretender;
pub mod utf16;
pub mod violation;

pub type ParseError = serde_json::Error;
