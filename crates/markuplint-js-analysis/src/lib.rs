//! What the functions of a JavaScript or TypeScript module return, as far as it decides the markup.
//!
//! The passes are those of the React Compiler (`crates/vendor/react-compiler`): a function becomes a control flow graph,
//! the graph gets SSA form, and constants are propagated so that a branch that never runs is gone. Upstream calls them
//! only to compile or lint a whole file, and only for components and hooks. That is not taken in, and
//! [`Analysis::function`] calls them here, for any function: a method, a getter and the `render` of a class too.
//!
//! On that graph, [`Function::origins`] follows a value back through copies, reassignments, joined branches and the calls of
//! functions of the same file. It stops at the first thing that makes a value (an element, an object, a literal, a property
//! of something else) and does not look inside: the parts are again [`Value`]s, to be followed when they are needed. If they
//! were written out in place, the result would double at each variable whose two possible values both have the variable
//! before it in them, and never end for one that a loop makes a part of itself (`x = <a>{x}</a>`).
//!
//! # What the result says
//!
//! Whatever the function can return is in it, by itself or as [`Origin::Unknown`], but for what is taken for granted (see
//! below). It can say more than that, and is not to be read as if each origin could happen:
//!
//! - A constant decides an `if` and a `switch`, but not a loop, so that the code after `for (;;) {}` counts as reached.
//! - Nearly everything in a `try` is taken to throw. What a `catch` sees is each value that a variable has on the way.
//! - A variable that a function inside writes has all the values that are ever written to it, at each place.
//!
//! These are followed, as components are made of them:
//!
//! - The branches of `?:`, `&&`, `||` and `??`, with what each side can still be there: `a && <b />` is the element, or
//!   something falsy.
//! - The parts of a string that the code puts together.
//! - A call of a function of the same file, for the arguments of that call, unless it is `async`, a generator or running
//!   already. The function is one that is written where it is called, a variable that nothing writes to, or an argument.
//! - `map`, `flatMap` and `filter` of a list, and `Children.map` of React.
//! - An object and a list that the code makes, their spreads and the rest of them, as they were made. The one change that is
//!   followed is `push`, by which lists of elements are made: its items can be there or not, whatever the order.
//! - A `const` of the module, by [`Analysis::variable`], which says how it has to be used for that.
//!
//! # What is unknown
//!
//! Anything else, and above all an object that is written to. It is either as it was made or not known at all: a write to it,
//! through any of its names and at any time, and a use that is not known to only read it, is enough for the latter. So is a
//! function in it that has a `this`, as a getter runs where the code only reads, and a string that is made of it, as that
//! calls its `toString`. Which
//! write comes first, and through which name, would take an alias analysis, and the objects that components make for their
//! elements are hardly ever written to. An error or a warning about such code is none of this crate's: the code is right, and
//! what is unknown is only not reported on.
//!
//! So is what takes more calls, or more steps, than any component has.
//!
//! # What is taken for granted
//!
//! These could make a result wrong, and nothing of them is looked for:
//!
//! - Another function does not write to the props that it is given (`f(props)`), whether it is in the file or from elsewhere,
//!   nor does one from elsewhere to the rest of them (`const { a, ...rest } = props; f(rest)`),
//!   and nothing writes through a second way to them (`const a = [props]; a[0].b = 1`). React does not allow it. What the
//!   function itself writes to a property of them makes that [`Origin::Unknown`], from its start to its end, and in the
//!   functions that it calls.
//! - Nothing writes to what an element has been given.
//! - The `map` of something that the code does not make is that of a list, and the functions that a method of a list calls do
//!   not write to that list.
//! - An object that is thrown is not written to in the `catch`.
//! - A function of the module is not called before the `const` that it reads has its value.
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
mod calls;
mod captures;
mod changes;
mod function;
mod graph;
mod ingredients;
mod objects;
mod origin;
#[cfg(test)]
mod snapshots;
mod ssa;
mod unit;

pub use analysis::{Analysis, Failure, stack_for};
pub use function::Function;
pub use ingredients::Ingredient;
pub use origin::{Attribute, Element, Imported, Item, Literal, Number, Origin, Outside, Tag, Value};
