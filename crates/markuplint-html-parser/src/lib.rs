//! HTML parsing algorithm defined in
//! [WHATWG HTML §13.2](https://html.spec.whatwg.org/multipage/parsing.html).
//!
//! - Tokenizer (`tokenizer`): §13.2.5
//! - Tree Construction (`tree_construction`): §13.2.6

pub mod input;
pub mod parse_error;
pub mod processing_instruction;
pub mod tables;
pub mod tokenizer;
pub mod tree;
pub mod tree_construction;

use markuplint_core::js::is_js_whitespace;
use tree::Arena;
use tree_construction::TreeBuilder;

pub(crate) const DEFAULT_FRAGMENT_CONTEXT: &str = "template";

/// What `.` and `^` of a JavaScript regular expression take for the end of a line.
fn is_js_line_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// `rest` without `prefix`, which is compared case-insensitively (ASCII).
fn strip_prefix_ignoring_case<'a>(rest: &'a str, prefix: &str) -> Option<&'a str> {
    rest.get(..prefix.len())
        .filter(|start| start.eq_ignore_ascii_case(prefix))
        .map(|_| &rest[prefix.len()..])
}

/// TS `isDocumentFragment` of `@markuplint/html-parser`: a source is a document when a line of it opens with the doctype
/// of HTML or an `html` start tag, whatever comes before (a comment, a byte order mark).
///
/// `/^\s*(?:<!doctype html(?:\s*(?:\S.*|[\t\v\f ...]))?>|<html[\s>])/im`
#[must_use]
pub fn is_document_fragment(html: &str) -> bool {
    !html
        .match_indices('<')
        .any(|(at, _)| opens_document(&html[at..]) && starts_line(&html[..at]))
}

/// Whether only white space is between the start of a line and the end of `before`.
fn starts_line(before: &str) -> bool {
    before
        .chars()
        .rev()
        .take_while(|&c| is_js_whitespace(c))
        .any(is_js_line_terminator)
        || before.chars().all(is_js_whitespace)
}

fn opens_document(tag: &str) -> bool {
    if let Some(rest) = strip_prefix_ignoring_case(tag, "<html") {
        return rest.starts_with(|c| c == '>' || is_js_whitespace(c));
    }
    let Some(rest) = strip_prefix_ignoring_case(tag, "<!doctype html") else {
        return false;
    };
    let trimmed = rest.trim_start_matches(is_js_whitespace);
    let spaces = &rest[..rest.len() - trimmed.len()];
    // The first `>` after the name ends it, unless a line break is right before it
    if trimmed.starts_with('>') && !spaces.ends_with(is_js_line_terminator) {
        return true;
    }
    let line = trimmed.split(is_js_line_terminator).next().unwrap_or_default();
    line.char_indices().skip(1).any(|(_, c)| c == '>')
}

/// Also takes a source that opens with `<head>` or `<body>` (TS `isStartsHeadTagOrBodyTag`) for a document: the tree
/// builder drops these tags in a fragment, and with them the parent that a rule like `permitted-contents` reads. TS
/// keeps them by giving them another name for the parse; read as a document, the content of `<head>` is parsed as the
/// Standard parses it.
#[must_use]
pub fn should_parse_as_document(html: &str) -> bool {
    !is_document_fragment(html) || opens_with_head_or_body(html)
}

fn opens_with_head_or_body(html: &str) -> bool {
    let opening = html.trim_start_matches(is_js_whitespace);
    ["<head", "<body"].iter().any(|name| {
        strip_prefix_ignoring_case(opening, name)
            .is_some_and(|rest| rest.starts_with(|c| c == '>' || is_js_whitespace(c)))
    })
}

#[must_use]
pub fn parse(html: &str) -> Arena {
    let is_fragment = is_document_fragment(html);
    let mut builder = TreeBuilder::new(html, is_fragment);
    builder.run();
    builder.arena
}

/// The context element of a fragment that no element is known to hold is `template` (the default of parse5's
/// `parseFragment`, which the TS parser uses): what it holds is read as it is written, so the `td` of a file that has the
/// cells of a table is an element, where `body` would drop its tag.
#[must_use]
pub fn parse_fragment(html: &str) -> Arena {
    parse_fragment_with_context(html, DEFAULT_FRAGMENT_CONTEXT)
}

/// The context element determines the initial insertion mode and
/// tokenizer state per WHATWG §13.2.6.5.
#[must_use]
pub fn parse_fragment_with_context(html: &str, context: &str) -> Arena {
    let mut builder = TreeBuilder::with_context(html, true, Some(context), tree::node::Namespace::Html);
    builder.run();
    builder.arena
}

#[must_use]
pub fn parse_fragment_with_context_ns(html: &str, context: &str, ns: tree::node::Namespace) -> Arena {
    let mut builder = TreeBuilder::with_context(html, true, Some(context), ns);
    builder.run();
    builder.arena
}

/// Parses what [`should_parse_as_document`] takes for a document. A source that opens with `<head>` or `<body>` is a part
/// of one (TS parses it as a fragment), and the part does not tell that the document has no DOCTYPE: it is not in quirks
/// mode.
#[must_use]
pub fn parse_document(html: &str) -> Arena {
    parse_document_in(html, !opens_with_head_or_body(html))
}

/// Parses a source that is a whole document, whatever it opens with (TS `parse` of parse5).
#[must_use]
pub fn parse_whole_document(html: &str) -> Arena {
    parse_document_in(html, true)
}

fn parse_document_in(html: &str, is_quirks_without_doctype: bool) -> Arena {
    let mut builder = TreeBuilder::new(html, false);
    builder.is_quirks_without_doctype = is_quirks_without_doctype;
    builder.run();
    builder.arena
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_source_is_a_document_when_a_line_opens_with_the_doctype_or_html() {
        for html in [
            "<!doctype html>",
            "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 4.01//EN\">",
            "<!doctype html >",
            " \n<html lang=\"en\">",
            "<HTML>",
            "\u{feff}<!doctype html>",
            "<!-- a comment -->\n<!doctype html>",
            "---\ntitle: a\n---\n\n  <html>",
        ] {
            assert!(!is_document_fragment(html), "{html:?}");
            assert!(should_parse_as_document(html), "{html:?}");
        }
    }

    #[test]
    fn a_source_that_opens_with_anything_else_is_a_fragment() {
        for html in [
            "",
            "<p>a</p>",
            "<!doctype>",
            "<!doctype html\n>",
            "<html5-player></html5-player>",
            "<html/>",
            "<p></p><!doctype html>",
            "<header></header>",
            "<body-text></body-text>",
        ] {
            assert!(is_document_fragment(html), "{html:?}");
            assert!(!should_parse_as_document(html), "{html:?}");
        }
    }

    #[test]
    fn a_fragment_that_opens_with_head_or_body_is_parsed_as_a_document() {
        for html in ["<head></head>", "\n<BODY class=\"a\">", "\u{feff}<body>"] {
            assert!(is_document_fragment(html), "{html:?}");
            assert!(should_parse_as_document(html), "{html:?}");
        }
    }
}
