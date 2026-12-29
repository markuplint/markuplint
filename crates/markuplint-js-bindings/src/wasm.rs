//! The module of WebAssembly. What calls it is `packages/@markuplint/js-native/src/wasm.ts`, which has the same layout: a
//! change here is one there.
//!
//! It is for `wasm32-unknown-unknown`, so that nothing is needed to run it: no WASI, no threads and no runtime of N-API. A
//! panic is a trap, after which the instance is not to be used again.

use std::cell::RefCell;

use markuplint_jsx_parser::{Reader, mlast};

use crate::{
    components, element_type_of,
    wire::{Wire, to_u32},
};

#[link(wasm_import_module = "js")]
unsafe extern "C" {
    /// Says what an element of a name is, which is in UTF-16.
    fn element_type(name: *const u16, length: usize) -> u32;
}

/// What a call gives. The lists are pointed to by the numbers before them, so nothing is moved while JavaScript reads it.
#[derive(Default)]
struct Answer {
    /// 0, or the offset of the syntax error plus one, then the place and the length of each list.
    head: [u32; 5],
    numbers: Vec<u32>,
    /// The text of the nodes, or the message of the syntax error, in UTF-16.
    text: Vec<u16>,
}

thread_local! {
    static READER: Reader = Reader::new();
    static ANSWER: RefCell<Answer> = RefCell::default();
}

/// Room for a source of that many code units, which JavaScript fills and gives to [`parse_jsx`].
#[unsafe(no_mangle)]
pub extern "C" fn allocate(units: usize) -> *mut u16 {
    Box::into_raw(vec![0_u16; units].into_boxed_slice()).cast()
}

/// Parses a source. What is given back is the `head` of an [`Answer`], which stays until the next call.
///
/// # Safety
///
/// `source` is what [`allocate`] gave for the same number of `units`, and it is not used again.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn parse_jsx(source: *mut u16, units: usize) -> *const u32 {
    // SAFETY: as the caller promises
    let source = unsafe { take(source, units) };
    let mut answer = Answer::default();
    match READER.with(|reader| mlast::read(reader, &source)) {
        Ok(parsed) => {
            let nodes = parsed.nodes(|name| {
                let name: Vec<u16> = name.encode_utf16().collect();
                // SAFETY: JavaScript reads the name before it answers, and keeps no pointer
                element_type_of(unsafe { element_type(name.as_ptr(), name.len()) })
            });
            answer.set(Wire::new(&nodes));
        }
        Err(error) => {
            answer.head[0] = to_u32(error.offset + 1);
            answer.text = error.message.encode_utf16().collect();
        }
    }
    answer.keep()
}

/// Finds the components of a source: see `components`. What is given back is as that of [`parse_jsx`], and never an error.
///
/// # Safety
///
/// As that of [`parse_jsx`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scan_components(source: *mut u16, units: usize, has_jsx: u32, with_calls: u32) -> *const u32 {
    // SAFETY: as the caller promises
    let source = unsafe { take(source, units) };
    let mut answer = Answer::default();
    answer.set(components(&source, has_jsx != 0, with_calls != 0));
    answer.keep()
}

/// The source that JavaScript has written.
///
/// # Safety
///
/// As that of [`parse_jsx`].
unsafe fn take(source: *mut u16, units: usize) -> Box<[u16]> {
    // SAFETY: as the caller promises
    unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(source, units)) }
}

impl Answer {
    fn set(&mut self, wire: Wire) {
        self.numbers = wire.numbers;
        self.text = wire.text;
    }

    /// Keeps it until the next call, and says where it is.
    fn keep(mut self) -> *const u32 {
        self.head[1] = to_u32(self.numbers.as_ptr().addr());
        self.head[2] = to_u32(self.numbers.len());
        self.head[3] = to_u32(self.text.as_ptr().addr());
        self.head[4] = to_u32(self.text.len());
        ANSWER.with_borrow_mut(|kept| {
            *kept = self;
            kept.head.as_ptr()
        })
    }
}
