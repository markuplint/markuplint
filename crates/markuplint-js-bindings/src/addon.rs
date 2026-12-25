//! The N-API addon, for Node.js, Bun and Deno.

use std::{cell::RefCell, mem::ManuallyDrop};

use markuplint_jsx_parser::{
    Reader, SyntaxError,
    mlast::{self, ElementType, Parsed},
};
use napi::{
    Either, Env,
    bindgen_prelude::{Function, Result, Uint32Array, Utf16String},
};
use napi_derive::napi;

use crate::{
    element_type_of,
    wire::{Wire, to_u32},
};

thread_local! {
    /// Dropped by the hook that [`read`] adds, and not when the thread ends: on Windows, a thread that ends cannot wait for
    /// another one.
    static READER: RefCell<Option<ManuallyDrop<Reader>>> = const { RefCell::new(None) };
}

/// Reads a source with the reader of the thread, which is made for the first source and ended before Node.js unloads the
/// addon: when the environment is torn down, at the end of a worker or of the process.
///
/// No JavaScript is called while the reader is borrowed. It could come back here for another source, and it could end the
/// worker, whose hook takes the reader.
fn read(env: Env, source: &[u16]) -> Result<std::result::Result<Parsed<'_>, SyntaxError>> {
    if READER.with_borrow(Option::is_none) {
        env.add_env_cleanup_hook((), |()| {
            READER.take().map(ManuallyDrop::into_inner);
        })?;
        READER.set(Some(ManuallyDrop::new(Reader::new())));
    }
    READER.with_borrow(|reader| Ok(mlast::read(reader.as_ref().expect("it was made above"), source)))
}

/// The nodes of a source, in the form that `wire.rs` describes.
#[napi(object)]
pub struct JsxNodes {
    pub numbers: Uint32Array,
    pub text: Utf16String,
}

#[napi(object)]
pub struct JsxSyntaxError {
    pub message: String,
    /// In UTF-16 code units.
    pub offset: u32,
}

/// Parses a source. `element_type` says what an element of a name is: 0 for HTML, 1 for a custom element and 2 for a
/// component.
///
/// # Errors
///
/// When `element_type` throws. What it threw is given back only when it is an `Error`, which is all that N-API keeps for
/// a Rust error. A syntax error is returned.
#[napi(catch_unwind)]
#[allow(clippy::needless_pass_by_value)]
pub fn parse_jsx(
    env: Env,
    source: Utf16String,
    element_type: Function<String, u32>,
) -> Result<Either<JsxNodes, JsxSyntaxError>> {
    let parsed = match read(env, &source)? {
        Ok(parsed) => parsed,
        Err(error) => {
            return Ok(Either::B(JsxSyntaxError {
                message: error.message,
                offset: to_u32(error.offset),
            }));
        }
    };
    let mut thrown = None;
    let nodes = parsed.nodes(|name| {
        if thrown.is_some() {
            return ElementType::Html;
        }
        match element_type.call(name.to_owned()) {
            Ok(number) => element_type_of(number),
            Err(error) => {
                thrown = Some(error);
                ElementType::Html
            }
        }
    });
    if let Some(error) = thrown {
        return Err(error);
    }
    let wire = Wire::new(&nodes);
    Ok(Either::A(JsxNodes {
        numbers: wire.numbers.into(),
        text: wire.text.into(),
    }))
}
