//! What the functions of a JavaScript or TypeScript module return, as far as it decides the markup.
//!
//! The passes are those of the React Compiler (`crates/vendor/react-compiler`): a function becomes a control flow graph,
//! the graph gets SSA form, and constants are propagated so that a branch that never runs is gone. Upstream calls them
//! only to compile or lint a whole file, and only for components and hooks. That is not taken in, and
//! [`Analysis::function`] calls them here, for any function: a method, a getter and the `render` of a class too. The
//! inlining of functions that are called where they are made is not taken in either: what such a call gives is
//! [`Origin::Unknown`].
//!
//! On that graph, [`Function::origins`] follows a value back through copies, reassignments and joined branches. It stops
//! at the first thing that makes a value (an element, a literal, a property of something else) and does not look inside:
//! the parts are again [`Value`]s, to be followed when they are needed. If they were written out in place, the result would
//! double at each variable whose two possible values both have the variable before it in them, and never end for one that a
//! loop makes a part of itself (`x = <a>{x}</a>`).
//!
//! # What the result says
//!
//! Whatever the function can return is in it, by itself or as [`Origin::Unknown`], but for the writes that are not seen (see
//! below). It can say more than that, and is not to be read as if each origin could happen:
//!
//! - A constant decides an `if` and a `switch`, but not a `?:`, a logical expression or a loop. Those keep all their
//!   branches, so that the code after `for (;;) {}` counts as reached. In a long chain of `if`s whose tests depend on each
//!   other, only the first ones are decided.
//! - Nearly everything in a `try` is taken to throw. What a `catch` sees is each value that a variable has on the way.
//! - A variable that a function inside writes has all the values that are ever written to it, at each place.
//!
//! What is not followed is [`Origin::Unknown`]: calls, objects and lists, what a function inside makes, and what the
//! function writes to (`props.a = 1`), from its start to its end.
//!
//! Two kinds of writes to an object are not seen, because the alias analysis of the React Compiler is not run: that of a
//! function which is given the object (`Object.assign(props, a)`), and one through a second way to it (`const a = [props];
//! a[0].b = 1`), where only `props.b` is known to be [`Origin::Unknown`]. The object itself is then taken for what it was
//! before, which can be wrong.
//!
//! # What has no result
//!
//! A function is [`Failure::Unsupported`] as a whole when it, or one in it, has code that the graph would be wrong for:
//!
//! - `eval` and a `namespace`
//! - What strict mode does not allow and JSX, which is mostly in modules, does not need: `with`, a variable with the name
//!   `eval` or `arguments`, a function in the place of a statement or with a label (`if (a) function b() {}`), and
//!   `for (var a = 1 in b) {}`
//! - What means something else in sloppy mode: `arguments` that are the parameters under another name, and a function that
//!   is declared in a block and seen outside of it (in JavaScript only when something writes to its name, or something else
//!   in the function has that name)
//! - Far more of something than an application has: members in one chain, variables that are written in many branches, or
//!   copies of nested `finally` blocks
//!
//! It is also when a name in it can be one for something else than Oxc finds, because of what is around it: a `with`, an
//! `eval` in a function, a `namespace` or an `enum`, one of the last two that is declared more than once, or such a function
//! in a block.
mod analysis;
mod captures;
mod function;
mod graph;
mod origin;
#[cfg(test)]
mod snapshots;
mod ssa;

pub use analysis::{Analysis, Failure, stack_for};
pub use function::Function;
pub use origin::{Attribute, Element, Imported, Literal, Origin, Outside, Tag, Value};
