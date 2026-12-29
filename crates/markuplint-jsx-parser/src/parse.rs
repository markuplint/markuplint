//! Oxc, called in one way: the tree and the search for an element that is not closed have to read a source alike.

use std::{panic, thread};

use oxc_allocator::Allocator;
use oxc_ast::{
    CommentKind,
    ast::{Program, UnaryExpression},
};
use oxc_ast_visit::{Visit, walk};
use oxc_parser::{ParseOptions, ParserReturn, Source};
use oxc_span::SourceType;
use oxc_syntax::operator::UnaryOperator;

use crate::syntax_error::{self, SyntaxError};

/// How a source is read. Its path would tell it, but no caller has the path, so each says which one it reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Language {
    /// TypeScript with JSX, which JavaScript is read as too: the widest one. What is lost is what only a file without JSX
    /// can have, `<T>a` for a type assertion and `<T>(a) => a`.
    Jsx,
    /// TypeScript without JSX, and JavaScript without it.
    TypeScript,
}

impl Language {
    /// What it is for Oxc.
    #[must_use]
    pub fn source_type(self) -> SourceType {
        match self {
            Self::Jsx => SourceType::tsx(),
            Self::TypeScript => SourceType::ts(),
        }
    }
}

pub(crate) fn parse_with_oxc<'a>(allocator: &'a Allocator, source: &'a str, language: Language) -> ParserReturn<'a> {
    Source::from_str(source, language.source_type(), allocator).parse_with_options(ParseOptions {
        // TypeScript leaves it to its type checker
        allow_return_outside_function: true,
        ..ParseOptions::default()
    })
}

const HTML_OPEN: &str = "<!--";
/// Another operator of the same length: it gives the same tree in the same places, and no comment.
const AS_OPERATORS: &str = "<~--";

/// Parses a source without the comments of HTML, which Oxc has in every file that is not known to be a module.
/// TypeScript has none: `a<!--b` is `a < !(--b)` there, and `-->` at the start of a line is an error.
pub(crate) fn parse<'a>(
    allocator: &'a Allocator,
    source: &'a str,
    language: Language,
) -> Result<Program<'a>, SyntaxError> {
    if !source.contains(HTML_OPEN) {
        return read(allocator, source, source, language);
    }
    // Each of them is replaced first, which changes no token but the operators: in a string, a comment or a text it is as
    // good as any other character. The tree tells which are operators, and only those are replaced in what is returned,
    // because the value of a string is read too.
    let scratch = Allocator::default();
    let replaced = source.replace(HTML_OPEN, AS_OPERATORS);
    let mut operators = Operators(Vec::new());
    let program = read(&scratch, source, &replaced, language).map_err(|error| meant(source, error, language))?;
    operators.visit_program(&program);
    let mut text = source.to_owned();
    for start in operators.0 {
        text.replace_range(start..=start, "~");
    }
    read(allocator, source, allocator.alloc_str(&text), language)
}

/// Parses the text that stands for a source.
fn read<'a>(
    allocator: &'a Allocator,
    source: &str,
    text: &'a str,
    language: Language,
) -> Result<Program<'a>, SyntaxError> {
    let parsed = parse_with_oxc(allocator, text, language);
    let error = syntax_error::find(source, text, language, &parsed.diagnostics, parsed.fatal_error);
    let closed = parsed
        .program
        .comments
        .iter()
        .find(|comment| comment.kind == CommentKind::HtmlClose)
        .map(|comment| SyntaxError::html_comment(comment.span.start));
    // In a module Oxc has the comment and an error at the same place
    match (closed, error) {
        (Some(closed), Some(error)) if error.offset < closed.offset => Err(error),
        (Some(error), _) | (None, Some(error)) => Err(error),
        (None, None) => Ok(parsed.program),
    }
}

/// Says that a comment was meant when what is wrong is with the operators, or with the text after them.
fn meant(source: &str, error: SyntaxError, language: Language) -> SyntaxError {
    let line = source[..error.offset]
        .rfind(['\n', '\r', '\u{2028}', '\u{2029}'])
        .unwrap_or(0);
    // Only a comment of this line can have the error in it, and Oxc finds it when nothing before hides it
    let text = [&source[..line].replace(HTML_OPEN, AS_OPERATORS), &source[line..]].concat();
    let allocator = Allocator::default();
    parse_with_oxc(&allocator, &text, language)
        .program
        .comments
        .iter()
        .filter(|comment| comment.kind == CommentKind::HtmlOpen)
        .find(|comment| (comment.span.start as usize..=comment.span.end as usize).contains(&error.offset))
        .map_or(error, |comment| SyntaxError::html_comment(comment.span.start))
}

/// The places of each `~` that is an operator.
struct Operators(Vec<usize>);

impl<'a> Visit<'a> for Operators {
    fn visit_unary_expression(&mut self, it: &UnaryExpression<'a>) {
        if it.operator == UnaryOperator::BitwiseNot {
            self.0.push(it.span.start as usize);
        }
        walk::walk_unary_expression(self, it);
    }
}

/// More than a byte of the source takes in a debug build, which takes several times what a release build does. The analysis of
/// the values ([`crate::values`]) takes more there, by [`markuplint_js_analysis::stack_for`].
pub(crate) const STACK_FOR_A_BYTE: usize = if cfg!(debug_assertions) { 32 * 1024 } else { 8 * 1024 };
const LEAST_STACK: usize = if cfg!(debug_assertions) {
    16 * 1024 * 1024
} else {
    2 * 1024 * 1024
};

/// It has no limit but the address space, because it is only reserved: what the source does not use costs nothing.
pub(crate) fn stack_for(source: &str) -> usize {
    source
        .len()
        .saturating_mul(STACK_FOR_A_BYTE)
        .clamp(LEAST_STACK, isize::MAX as usize)
}

/// Runs what recurses as deep as the source is nested on a stack that is large enough for it.
///
/// Oxc has no limit of its own, and a stack that overflows ends the process, which can be an editor's language server.
/// Where it runs is not known either: the stack of a worker of Node.js is 4 MB.
///
/// Where the system does not reserve that much, the source is read on the most that it gives, and only one that is
/// nested deeper than that overflows. To refuse it by its size would leave a large file unread that is not nested at all.
pub(crate) fn with_stack_for<T: Send>(source: &str, run: impl Fn() -> T + Sync) -> T {
    with_stack_of(stack_for(source), run)
}

/// Runs something on a stack of its own, of this size or of the most that the system gives when that is less.
pub fn with_stack_of<T: Send>(mut size: usize, run: impl Fn() -> T + Sync) -> T {
    thread::scope(|scope| {
        loop {
            match thread::Builder::new().stack_size(size).spawn_scoped(scope, &run) {
                Ok(thread) => return thread.join().unwrap_or_else(|payload| panic::resume_unwind(payload)),
                Err(_) if size > LEAST_STACK => size /= 2,
                Err(_) => return run(),
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_stack_grows_with_the_source_without_a_limit() {
        assert_eq!(stack_for(""), LEAST_STACK);
        assert_eq!(stack_for(&"[".repeat(1_500_000)), 1_500_000 * STACK_FOR_A_BYTE);
    }

    #[test]
    fn a_stack_that_no_system_gives_is_made_smaller() {
        let of_thread = with_stack_of(isize::MAX as usize, || thread::current().id());
        assert_ne!(of_thread, thread::current().id());
    }

    #[test]
    #[should_panic(expected = "a fault")]
    fn a_panic_is_passed_on() {
        with_stack_for("", || panic!("a fault"));
    }
}
