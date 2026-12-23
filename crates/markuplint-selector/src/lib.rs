//! CSS selector engine for markuplint, with markuplint-specific extensions
//! (`:role()`, `:aria()`, `:model()`, `:display-size()`) and `:heading()`.
//!
//! Self-contained implementation — no external selector crate dependency: which text is a selector is what the parser
//! of the TS engine reads, of which `syntax` is a port.

pub mod aria_resolver;
pub mod ast;
pub mod extended;
pub mod matcher;
pub mod parser;
pub mod regex_selector;
mod syntax;
