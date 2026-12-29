//! The N-API addon, for Node.js, Bun and Deno.
//!
//! No function gives JavaScript an array in memory of this library. Each is a copy in memory that the JavaScript engine
//! allocates, which is what `copy_from` of `Uint32ArraySlice` and its like make. `clippy.toml` of the workspace refuses what
//! `napi` has for the others. Node.js frees an array of this library when a thread of V8 asks for it, which can be at any
//! time. While Node.js is ending, that can abort the process on Windows (`Assertion failed: !(handle->flags &
//! UV_HANDLE_CLOSING)`). It is a bug of Node.js, which <https://github.com/nodejs/node/pull/67417> corrects.

use std::{
    cell::{Cell, RefCell},
    mem::ManuallyDrop,
};

use markuplint_jsx_parser::{
    Reader, SyntaxError,
    mlast::{self, ElementType, Parsed},
};
use markuplint_module_resolver::Resolver;
use napi::{
    Either, Env,
    bindgen_prelude::{FnArgs, Function, Result, Uint32ArraySlice, Utf16String},
};
use napi_derive::napi;

use crate::{
    code, components, element_type_of,
    files::Files,
    resolution,
    wire::{Wire, to_u32},
};

thread_local! {
    /// Dropped by the hook that [`read`] adds, and not when the thread ends: on Windows, a thread that ends cannot wait for
    /// another one.
    static READER: RefCell<Option<ManuallyDrop<Reader>>> = const { RefCell::new(None) };

    /// Not here while it is used, as JavaScript is called then: see [`read`].
    static RESOLVER: Cell<Option<Resolver>> = const { Cell::new(None) };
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

/// The nodes of a source, in the form that `wire.rs` describes, or the components of it, in that of `component_wire.rs`.
#[napi(object)]
pub struct Numbers<'env> {
    pub numbers: Uint32ArraySlice<'env>,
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
pub fn parse_jsx<'env>(
    env: &'env Env,
    source: Utf16String,
    element_type: Function<String, u32>,
) -> Result<Either<Numbers<'env>, JsxSyntaxError>> {
    let parsed = match read(*env, &source)? {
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
    Ok(Either::A(numbers(env, Wire::new(&nodes))?))
}

/// Finds the components of a source, and says what each renders: see `components`.
///
/// # Errors
///
/// When there is no memory for the numbers.
#[napi(catch_unwind)]
#[allow(clippy::needless_pass_by_value)]
pub fn scan_components(env: &Env, source: Utf16String, has_jsx: bool, with_calls: bool) -> Result<Numbers<'_>> {
    numbers(env, components(&source, has_jsx, with_calls))
}

/// Reads a script or the code of a template: see `code.rs`.
#[napi(catch_unwind)]
#[allow(clippy::needless_pass_by_value)]
#[must_use]
pub fn read_code(question: u32, code: Utf16String, option: u32) -> String {
    code::read_code(question, &code, option)
}

/// Finds what an import names: see `resolution.rs`. `ask` is the file system, as `files.rs` describes it.
///
/// # Errors
///
/// When `ask` throws, as for `parse_jsx`. Nothing that was found is kept then.
#[napi(catch_unwind)]
#[allow(clippy::needless_pass_by_value)]
pub fn resolve(
    question: u32,
    specifier: Utf16String,
    is_case_sensitive: bool,
    ask: Function<FnArgs<(u32, String)>, Option<String>>,
) -> Result<String> {
    let resolver = RESOLVER.take().unwrap_or_default();
    let thrown = RefCell::new(None);
    let files = Files {
        ask: |question, path: &str| {
            if thrown.borrow().is_some() {
                return None;
            }
            ask.call((question as u32, path.to_owned()).into())
                .unwrap_or_else(|error| {
                    thrown.replace(Some(error));
                    None
                })
        },
        is_case_sensitive,
    };
    let answer = resolution::resolve(&resolver, &files, question, &specifier);
    if let Some(error) = thrown.take() {
        return Err(error);
    }
    RESOLVER.set(Some(resolver));
    Ok(answer)
}

/// Forgets what was found by [`resolve`].
#[napi]
pub fn clear_resolver() {
    RESOLVER.take();
}

fn numbers(env: &Env, wire: Wire) -> Result<Numbers<'_>> {
    Ok(Numbers {
        numbers: Uint32ArraySlice::copy_from(env, wire.numbers)?,
        text: wire.text.into(),
    })
}
