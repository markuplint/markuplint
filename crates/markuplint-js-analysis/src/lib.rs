//! What the functions of a JavaScript or TypeScript module return, as far as it decides the markup.
//!
//! The passes are those of the React Compiler (`crates/vendor/react-compiler`): a function becomes a control flow graph,
//! the graph gets SSA form, and constants are propagated so that a branch that never runs is gone. Upstream calls them
//! only to compile or lint a whole file, which is not taken in. The inlining of immediately invoked functions is not
//! either, as it copies the body into the caller.
//!
//! On that graph, [`Function::origins`] follows a value back through copies, reassignments and joined branches. It stops
//! at the first thing that makes a value (an element, a literal, a property of something else) and does not look inside:
//! the parts are again [`Value`]s, to be followed when they are needed. Writing the parts out in place would double the
//! result at each variable that is a choice between two uses of another one.
//!
//! A constant decides an `if`, but not a `?:` or a `switch`: those keep all their branches, which says more than can happen
//! and never less. What is not followed is [`Origin::Unknown`]: calls, variables that a closure writes, objects, and what
//! the function writes to (`props.a = 1`), from its start to its end.
//!
//! One kind of write is not seen, because the alias analysis of the React Compiler is not run: that of a function which
//! is given the object (`Object.assign(props, a)`), or through a second way to it (`const a = [props]; a[0].b = 1`). The
//! object is then taken for what it was.
mod function;
mod origin;
mod ssa;

pub use function::{Failure, Function, for_each_function};
pub use origin::{Attribute, Element, Literal, Origin, Tag, Value};
