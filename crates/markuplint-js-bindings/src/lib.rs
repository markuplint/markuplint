//! The functions of these crates that JavaScript calls, as an N-API addon (`addon.rs`) and as a module of WebAssembly
//! (`wasm.rs`). `packages/@markuplint/js-native` loads either, and gives the same function for both.
//!
//! The addon is what is installed. The module is for where none can be loaded: `WebContainer`, where the playground of
//! markuplint runs, and a platform that has no addon. It is slower, and its stack is that of JavaScript and not one that is
//! made for the source: on Node.js 26 it reads elements that are nested about 1,800 deep, and about 800 when each is in an
//! expression of the one before.

#[cfg(not(target_arch = "wasm32"))]
mod addon;
mod code;
mod component_wire;
mod files;
mod resolution;
#[cfg(target_arch = "wasm32")]
mod wasm;
mod wire;

use markuplint_component_scanner::{Language, scan};
use markuplint_jsx_parser::mlast::ElementType;

use crate::wire::Wire;

/// What JavaScript says an element is: 0 for HTML, 1 for a custom element and 2 for a component.
fn element_type_of(number: u32) -> ElementType {
    match number {
        1 => ElementType::WebComponent,
        2 => ElementType::Authored,
        _ => ElementType::Html,
    }
}

/// Finds the components of a source, and says what each renders. `has_jsx` is false only for a file of TypeScript that can
/// have none, and `with_calls` is for whom the calls in a component say something.
fn components(source: &[u16], has_jsx: bool, with_calls: bool) -> Wire {
    let language = if has_jsx { Language::Jsx } else { Language::TypeScript };
    component_wire::components(&scan(source, language, with_calls))
}
