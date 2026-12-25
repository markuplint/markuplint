//! The functions of these crates that JavaScript calls, as an N-API addon (`addon.rs`) and as a module of WebAssembly
//! (`wasm.rs`). `packages/@markuplint/js-native` loads either, and gives the same function for both.
//!
//! The addon is what is installed. The module is for where none can be loaded: `WebContainer`, where the playground of
//! markuplint runs, and a platform that has no addon. It is slower, and its stack is that of JavaScript and not one that is
//! made for the source: on Node.js 26 it reads elements that are nested about 1,800 deep, and about 800 when each is in an
//! expression of the one before.

#[cfg(not(target_arch = "wasm32"))]
mod addon;
#[cfg(target_arch = "wasm32")]
mod wasm;
mod wire;

use markuplint_jsx_parser::mlast::ElementType;

/// What JavaScript says an element is: 0 for HTML, 1 for a custom element and 2 for a component.
fn element_type_of(number: u32) -> ElementType {
    match number {
        1 => ElementType::WebComponent,
        2 => ElementType::Authored,
        _ => ElementType::Html,
    }
}
