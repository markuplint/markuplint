//! The parse errors of WHATWG HTML §13.2.2, in the order in which they are found.
//!
//! The codes are those of the Standard and, for the tree construction (whose errors the Standard does not name), those
//! of parse5, the parser of the TS engine: a code is what a user writes in `severity.parseError`, so both engines
//! report the same code at the same place. parse5 names only some of the tree construction's errors, and only those
//! are recorded. `surrogate-in-input-stream` is never recorded, as a `str` holds no surrogate.
//!
//! @see <https://html.spec.whatwg.org/multipage/parsing.html#parse-errors>

use crate::input::{Position, Span};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ParseError {
    /// e.g. `unknown-named-character-reference`
    pub code: &'static str,
    /// Empty for an error of the tokenizer or of the input stream, which is at a character; the token for an error of
    /// the tree construction.
    pub span: Span,
}

impl ParseError {
    #[must_use]
    pub fn at(code: &'static str, position: Position) -> Self {
        Self {
            code,
            span: Span::empty(position),
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::tree::node::NodeKind;
    use crate::{parse_document, parse_fragment};

    type Found = (&'static str, usize, usize);

    /// `(code, start, end)` of each error, in the order they are recorded. Expected values are those of parse5, the parser of
    /// the TS engine, on the same input.
    fn errors(html: &str, is_document: bool) -> Vec<Found> {
        let arena = if is_document {
            parse_document(html)
        } else {
            parse_fragment(html)
        };
        arena
            .parse_errors
            .iter()
            .map(|error| (error.code, error.span.start.offset, error.span.end.offset))
            .collect()
    }

    #[test]
    fn an_error_of_the_tokenizer_is_a_point() {
        assert_eq!(errors("<p a a>", false), [("duplicate-attribute", 6, 6)]);
        assert_eq!(errors("a</>b", false), [("missing-end-tag-name", 3, 3)]);
    }

    #[test]
    fn an_error_of_the_tree_construction_spans_its_token() {
        assert_eq!(
            errors("<div/>", false),
            [("non-void-html-element-start-tag-with-trailing-solidus", 0, 6)]
        );
        assert_eq!(errors("<br/><svg/>", false), []);
        assert_eq!(
            errors("a</template>", false),
            [("end-tag-without-matching-open-element", 1, 12)]
        );
    }

    #[test]
    fn a_missing_doctype_is_missed_where_the_first_token_starts() {
        assert_eq!(errors("<html>", true), [("missing-doctype", 0, 0)]);
        assert_eq!(errors("<html>", false), []);
    }

    /// The elements whose content is text: `script` has a code of its own.
    #[test]
    fn the_end_of_the_file_in_an_element_of_text() {
        assert_eq!(
            errors("<title>a", false),
            [("eof-in-element-that-can-contain-only-text", 8, 8)]
        );
        assert_eq!(
            errors("<script><!--", false),
            [
                ("eof-in-script-html-comment-like-text", 12, 12),
                ("eof-in-element-that-can-contain-only-text", 12, 12),
            ]
        );
    }

    #[test]
    fn a_character_after_the_less_than_sign_in_a_script_may_be_of_any_width() {
        for html in ["<script><é", "<script>a <日本</script>", "<script><", "<script><\n"] {
            let arena = parse_fragment(html);
            let text: String = arena
                .iter()
                .filter_map(|(_, node)| match &node.kind {
                    NodeKind::Text { data } => Some(data.as_str()),
                    _ => None,
                })
                .collect();
            let expected = html.trim_start_matches("<script>").trim_end_matches("</script>");
            assert_eq!(text, expected, "{html}");
        }
    }

    #[test]
    fn a_line_break_of_two_characters_is_one() {
        let found: Vec<_> = parse_fragment("a\r\n<p>\r\n&xyz;")
            .parse_errors
            .iter()
            .map(|error| (error.span.start.offset, error.span.start.line, error.span.start.col))
            .collect();
        assert_eq!(found, [(12, 3, 5)]);
    }

    #[test]
    fn a_text_ends_after_its_last_character() {
        let end = |html: &str| {
            let arena = parse_fragment(html);
            let (_, text) = arena
                .iter()
                .find(|(_, node)| matches!(node.kind, NodeKind::Text { .. }))
                .unwrap();
            (text.span.end.offset, text.span.end.line, text.span.end.col)
        };
        assert_eq!(end("a\r\n"), (3, 2, 1));
        assert_eq!(end("a\n"), (2, 2, 1));
        assert_eq!(end("a\u{1f600}"), (5, 1, 4));
        assert_eq!(end("a\u{65e5}"), (4, 1, 3));
    }

    #[test]
    fn an_error_of_the_tree_construction_at_a_text_spans_the_text() {
        let code = "disallowed-content-in-noscript-in-head";
        let start = "<!doctype html><head><noscript>".len();
        for rest in ["ab", "ab<p>", "ab</noscript>"] {
            assert_eq!(
                errors(&format!("<!doctype html><head><noscript>{rest}"), true).first(),
                Some(&(code, start, start + 2)),
                "{rest}"
            );
        }
    }

    #[test]
    fn a_character_that_the_source_does_not_write_as_it_is_ends_where_it_is_written() {
        let html = "<textarea>\0";
        let arena = parse_fragment(html);
        let ends: Vec<usize> = arena.iter().map(|(_, node)| node.span.end.offset).collect();
        assert_eq!(ends.iter().max(), Some(&html.len()));
    }
}
