//! Type validation for markuplint.
//!
//! Rust implementation of `@markuplint/types` validators, exposed through `markuplint-builder`.
//!
//! No validator compiles a regular expression of its own: a pattern that a specification defines
//! is a hand-written matcher, and its tests compare it with the regular expression it replaced
//! over every short string of the characters that tell them apart (the `test-support` feature
//! gives the crates that do the same the helper). A regular expression is compiled only for a
//! pattern that a user writes, and for the ones of the library that `require-datetime` of
//! `markuplint-rules` ports, with JavaScript semantics ([`check::js_regex`]). Whether the value of a
//! `pattern` attribute is a regular expression is for the JavaScript engine of the host to say; when
//! the host registers no function that asks it, a reader of the grammar in Rust answers
//! ([`check::pattern_syntax`]).

pub mod check;
pub mod css;
pub mod js_string;
pub mod primitive;
pub mod rfc;
pub mod simple_patterns;
pub mod spec;
pub mod token;
pub mod w3c;
pub mod whatwg;

#[cfg(any(test, feature = "test-support"))]
pub mod equivalence;
