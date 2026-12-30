//! Reads what a JavaScript or TypeScript module imports and exports, so that a component can be followed to the file that
//! declares it.
//!
//! A module is read once, and all that is asked of it is given together: [`Module`]. Nothing here looks at another file:
//! where a specifier leads is decided by `markuplint-module-resolver`, and how far to follow it by
//! `packages/@markuplint/pretenders`.
//!
//! A dynamic `import()` has no name of its own, but the way in which a component is loaded gives it one, and that is what
//! most of this crate is about ([`names`]).
mod declared;
mod exports;
mod globals;
mod jsdoc;
mod json;
mod loaders;
mod meaning;
mod module;
mod names;
mod options;
mod origin;
mod recovery;
mod registrations;
mod specifiers;
mod syntax;
mod text;

pub use json::to_json;
pub use module::{
    Binding, BindingType, Component, Declared, ExportEntry, ExportTable, ImportedFrom, Language, Module, Options,
    Registration, Tag, read,
};
pub use text::Text;
