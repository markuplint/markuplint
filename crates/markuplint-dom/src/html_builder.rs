//! Path B: builds the arena straight from the HTML parser's internal tree (see crate
//! root). Bypasses MLAST JSON entirely to minimize String allocation. Gated on the
//! `html-parser` feature.

use std::collections::HashSet;

use markuplint_core::mlast::{ElementType, MLASTParseError, NamespaceURI};
use markuplint_html_parser::input::{Position, Span};
use markuplint_html_parser::tree::Arena as ParserArena;
use markuplint_html_parser::tree::node::{Namespace, NodeId as ParserNodeId, NodeKind};

use crate::arena::{DomArena, NodeId};
use crate::node::{CommentData, DoctypeData, DocumentData, DomNode, ElementData, NodeBase, TextData};

/// `is_fragment` says the parser did not take `source` for a document. A source that opens with
/// `<head` or `<body` is parsed as a document here (the tree builder would drop those tags in a
/// fragment), but is a fragment for TS (`isDocumentFragment`): its DOM has no `html`, `head` or
/// `body` that the source does not write, and its `isFragment` is `true`. It is built the same way.
#[must_use]
pub fn build_from_html_arena(source: &str, parser_arena: &ParserArena, is_fragment: bool) -> DomArena {
    let as_fragment_of_ts = !is_fragment && markuplint_html_parser::is_document_fragment(source);
    build(
        source,
        parser_arena,
        is_fragment || as_fragment_of_ts,
        as_fragment_of_ts,
    )
}

/// [`build_from_html_arena`] of a source that the configuration says is the whole document (TS
/// `parserOptions.documentMode: 'document'`), parsed as a document: its `isFragment` is `false`, whatever it
/// opens with, and the `html`, `head` and `body` that the parser implies are in its DOM, as they are in TS.
#[must_use]
pub fn build_document_from_html_arena(source: &str, parser_arena: &ParserArena) -> DomArena {
    build(source, parser_arena, false, false)
}

fn build(source: &str, parser_arena: &ParserArena, is_fragment: bool, as_fragment_of_ts: bool) -> DomArena {
    let mut dom = DomArena::new();
    dom.source = Some(source.to_owned());

    // Document root is always id=0. The HTML parser builds a tree of every document, so it has no
    // unknown parse error (the TS parser no longer fails on misnested formatting elements either: it
    // takes the tree of parse5)
    let doc_id = dom.push(DomNode::Document(DocumentData {
        id: 0,
        raw: source.to_owned(),
        is_fragment,
        unknown_parse_error: None,
        children: Vec::new(),
    }));
    debug_assert_eq!(doc_id, 0);

    let parser_doc = parser_arena.get(parser_arena.document_id());
    let mut top_level_ids = Vec::new();
    let mut text_tags = TextTags::new(parser_arena);

    for &child_id in &parser_doc.children {
        convert_into(
            source,
            parser_arena,
            child_id,
            &mut dom,
            0,
            &mut text_tags,
            as_fragment_of_ts,
            None,
            &mut top_level_ids,
        );
    }
    sort_by_source(&dom, &mut top_level_ids);
    if let Some(DomNode::Document(doc_data)) = dom.get_mut(0) {
        doc_data.children.clone_from(&top_level_ids);
    }

    resolve_links(&mut dom, &top_level_ids, 0);

    text_tags.expose_dropped_source(source, &mut dom);

    // Add orphaned end tags as bogus Text nodes (matching TS behavior where
    // orphaned end tags become text nodes with isBogus=true). An orphaned end tag
    // inside a text node kept whole stays part of that text, as in TS.
    for (tag_name, span) in &orphaned_end_tags(parser_arena) {
        if text_tags.is_kept_in_text(span.start.offset, span.end.offset) {
            continue;
        }
        let bogus_id = dom.len();
        let raw = slice_span(source, span.start.offset, span.end.offset);
        dom.push(DomNode::Text(TextData {
            base: NodeBase {
                id: bogus_id,
                uuid: bogus_id.to_string(),
                raw,
                offset: span.start.offset,
                line: span.start.line,
                col: span.start.col,
                node_name: format!("</{tag_name}>"),
                parent: None,
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 0,
            },
            is_bogus: true,
        }));
    }

    dom.parse_errors = parser_arena
        .parse_errors
        .iter()
        // A fragment is not required to have a doctype, and this one is parsed as a document only to keep its tags
        .filter(|e| !(as_fragment_of_ts && e.code == "missing-doctype"))
        .map(|e| MLASTParseError {
            code: e.code.to_owned(),
            start_offset: e.span.start.offset,
            start_line: e.span.start.line,
            start_col: e.span.start.col,
            end_offset: e.span.end.offset,
            end_line: e.span.end.line,
            end_col: e.span.end.col,
            raw: extract_raw_for_parse_error(source, e.span.start.offset, e.span.end.offset),
        })
        .collect();

    dom
}

/// The elements whose start tag the HTML Standard lets the author omit, and which the tree builder inserts when it is
/// omitted (TS `ELEMENTS_WITH_OPTIONAL_START_TAG` of `@markuplint/html-parser`). The end tag that the source writes for
/// such an element closes it, so it belongs to it. An element that the tree builder inserts and whose start tag the
/// Standard does not let be omitted (`tr` for a bare `td`, `p` for `</p>`, a formatting element made again) keeps no
/// end tag: its end tag stays orphaned.
///
/// @see <https://html.spec.whatwg.org/multipage/syntax.html#optional-tags>
const ELEMENTS_WITH_OPTIONAL_START_TAG: [&str; 5] = ["html", "head", "body", "tbody", "colgroup"];

/// The end tag of the element, when the element keeps it: an element written in the source, or one that the tree
/// builder inserted for an omitted start tag ([`ELEMENTS_WITH_OPTIONAL_START_TAG`]).
fn kept_end_tag_span(node: &markuplint_html_parser::tree::node::TreeNode) -> Option<Span> {
    let span = node.end_tag_span?;
    if !node.is_implicit
        || ELEMENTS_WITH_OPTIONAL_START_TAG
            .iter()
            .any(|name| node.is_html_element(name))
    {
        Some(span)
    } else {
        None
    }
}

/// The end tags that close nothing: the orphaned ones of the tree builder, and the end tags of the implied elements
/// that keep none ([`kept_end_tag_span`]), in the order of the source.
fn orphaned_end_tags(parser_arena: &ParserArena) -> Vec<(String, Span)> {
    let mut tags: Vec<(String, Span)> = parser_arena.orphaned_end_tags.clone();
    for (_, node) in parser_arena.iter() {
        if let (Some(span), None, Some(name)) = (node.end_tag_span, kept_end_tag_span(node), node.tag_name()) {
            tags.push((name.to_owned(), span));
        }
    }
    tags.extend(nameless_end_tags(parser_arena).map(|span| (String::new(), span)));
    tags.sort_by_key(|(_, span)| span.start.offset);
    tags
}

/// Whether the start tag ends with a solidus of its own: the one of `<a href=x/>` is in the value.
fn is_self_closing_tag(
    raw_tag: &str,
    span: Span,
    attributes: &[markuplint_html_parser::tree::node::Attribute],
) -> bool {
    raw_tag.ends_with("/>")
        && attributes
            .last()
            .and_then(|attr| attr.value_span)
            .is_none_or(|value| value.end.offset <= span.end.offset - "/>".len())
}

/// `</>`, which the tokenizer drops with an error at its `>`. It closes nothing, so it is an orphaned end tag, as in
/// TS (which takes the `</` alone for one, and leaves the `>` to the text after it).
fn nameless_end_tags(parser_arena: &ParserArena) -> impl Iterator<Item = Span> + '_ {
    parser_arena
        .parse_errors
        .iter()
        .filter(|error| error.code == "missing-end-tag-name")
        .map(|error| {
            let close = error.span.start;
            Span::new(
                Position {
                    offset: close.offset - "</".len(),
                    col: close.col - 2,
                    ..close
                },
                Position {
                    offset: close.offset + ">".len(),
                    col: close.col + 1,
                    ..close
                },
            )
        })
}

/// The position of the byte offset `offset`, counted from `from` (a position at or before it) as the tokenizer counts
/// it (`input.rs` of `markuplint-html-parser`: CR and CRLF are one line break, a column is a UTF-16 code unit).
fn position_at(source: &str, from: Position, offset: usize) -> Position {
    let (mut line, mut col) = (from.line, from.col);
    let mut chars = source[from.offset..offset].chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\r' && chars.peek() == Some(&'\n') {
            chars.next();
        }
        if ch == '\n' || ch == '\r' {
            line += 1;
            col = 1;
        } else {
            col += markuplint_core::utf16::units(ch);
        }
    }
    Position { offset, line, col }
}

/// Where a node of the DOM ends: at the end of its end tag, or else of its `raw` (the start tag of an element).
fn end_position(source: &str, dom: &DomArena, id: NodeId) -> Option<Position> {
    let node = dom.get(id)?;
    let (offset, line, col, raw) = if let DomNode::Element(ElementData {
        close_tag: Some(close), ..
    }) = node
    {
        (close.offset, close.line, close.col, close.raw.as_str())
    } else {
        let base = node.base()?;
        (base.offset, base.line, base.col, base.raw.as_str())
    };
    Some(position_at(source, Position { offset, line, col }, offset + raw.len()))
}

/// The position of an element that has no start tag of its own in the source (TS `#visitGhostElement`): where the
/// sibling before it ends, or else where the start tag of its parent does.
fn ghost_position(source: &str, dom: &DomArena, prev_sibling: Option<NodeId>, parent: Option<NodeId>) -> Position {
    if let Some(end) = prev_sibling.and_then(|id| end_position(source, dom, id)) {
        return end;
    }
    let Some(parent) = parent.and_then(|id| dom.get(id)).and_then(DomNode::base) else {
        return Position {
            offset: 0,
            line: 1,
            col: 1,
        };
    };
    let start = Position {
        offset: parent.offset,
        line: parent.line,
        col: parent.col,
    };
    position_at(source, start, parent.offset + parent.raw.len())
}

/// Port of TS `extractRawForParseError` (`@markuplint/html-parser`). A tokenizer error is a point, which would leave
/// `raw` empty, so a point is widened to the run of characters around it up to a delimiter (white space, `<>"'/=&`),
/// looking at most 32 UTF-16 code units ahead.
fn extract_raw_for_parse_error(source: &str, start: usize, end: usize) -> String {
    let is_delimiter =
        |c: char| markuplint_core::js::is_js_whitespace(c) || matches!(c, '<' | '>' | '"' | '\'' | '/' | '=' | '&');
    if end > start {
        return slice_span(source, start, end);
    }
    let start = start.min(source.len());
    let begin = source[..start]
        .char_indices()
        .rev()
        .find(|&(_, c)| is_delimiter(c))
        .map_or(0, |(i, c)| i + c.len_utf8());
    let mut end = start;
    let mut units = 0;
    for c in source[start..].chars() {
        units += c.len_utf16();
        if units > 32 || is_delimiter(c) {
            break;
        }
        end += c.len_utf8();
    }
    source[begin..end].to_owned()
}

/// Converts `parser_id` and appends it to `out`. With `skip_implied`, an element that the tree
/// builder implied is not a node: its children take its place.
#[allow(clippy::too_many_arguments)]
fn convert_into(
    source: &str,
    parser_arena: &ParserArena,
    parser_id: ParserNodeId,
    dom: &mut DomArena,
    depth: u32,
    text_tags: &mut TextTags,
    skip_implied: bool,
    parent: Option<NodeId>,
    out: &mut Vec<NodeId>,
) {
    let node = parser_arena.get(parser_id);
    // The DOM is what the source writes
    if node.is_clone {
        return;
    }
    if matches!(node.kind, NodeKind::Text { .. }) {
        let mut last_pos = node.span.start;
        for (start, end) in text_tags.segments(node.span.start.offset, node.span.end.offset) {
            for (start, end) in text_tags.pieces(source, start, end) {
                let dom_id = dom.len();
                let uuid = dom_id.to_string();
                let mut base = make_base(dom_id, &uuid, source, node, depth);
                let start_pos = position_at(source, last_pos, start);
                last_pos = start_pos;
                base.offset = start;
                base.line = start_pos.line;
                base.col = start_pos.col;
                source[start..end].clone_into(&mut base.raw);
                let text_id = dom.push(DomNode::Text(TextData { base, is_bogus: false }));
                out.push(text_id);
            }
        }
        return;
    }
    if skip_implied
        && node.is_implicit
        && node.namespace() == Some(Namespace::Html)
        && matches!(node.tag_name(), Some("html" | "head" | "body"))
    {
        for &child_id in &node.children {
            convert_into(
                source,
                parser_arena,
                child_id,
                dom,
                depth,
                text_tags,
                skip_implied,
                parent,
                out,
            );
        }
        return;
    }
    // The tree builder makes an element again for a misnested formatting element, from the same start tag. The one that
    // comes later in the tree has no source of its own
    let is_ghost = matches!(node.kind, NodeKind::Element { .. })
        && (node.is_implicit || !text_tags.started.insert(node.span.start.offset));
    let ghost_at = is_ghost.then(|| ghost_position(source, dom, out.last().copied(), parent));
    out.push(convert_parser_node(
        source,
        parser_arena,
        parser_id,
        dom,
        depth,
        text_tags,
        skip_implied,
        ghost_at,
    ));
}

/// `ghost_at` is the position of an element that has no start tag of its own in the source, which has no `raw` and no
/// attributes: a rule that reads the attributes of a repeated formatting element would report each of them twice.
#[allow(clippy::too_many_lines, clippy::too_many_arguments)]
fn convert_parser_node(
    source: &str,
    parser_arena: &ParserArena,
    parser_id: ParserNodeId,
    dom: &mut DomArena,
    depth: u32,
    text_tags: &mut TextTags,
    skip_implied: bool,
    ghost_at: Option<Position>,
) -> NodeId {
    let node = parser_arena.get(parser_id);

    match &node.kind {
        NodeKind::Document => {
            // Should not happen in children.
            unreachable!("Document node should not appear as child")
        }
        NodeKind::Doctype {
            name,
            public_id,
            system_id,
        } => {
            let dom_id = dom.len();
            let uuid = dom_id.to_string();
            dom.push(DomNode::Doctype(DoctypeData {
                base: make_base(dom_id, &uuid, source, node, depth),
                name: name.clone(),
                public_id: public_id.clone(),
                system_id: system_id.clone(),
            }))
        }
        NodeKind::Element {
            tag_name,
            namespace,
            attributes,
            self_closing,
        } => {
            let dom_id = dom.len();
            let uuid = dom_id.to_string();
            let mut base = make_base(dom_id, &uuid, source, node, depth);
            if let Some(position) = ghost_at {
                base.raw.clear();
                base.offset = position.offset;
                base.line = position.line;
                base.col = position.col;
            }

            let ns_uri = match namespace {
                Namespace::Html => NamespaceURI::XHTML,
                Namespace::Svg => NamespaceURI::SVG,
                Namespace::MathML => NamespaceURI::MathML,
            };
            let in_html_namespace = matches!(ns_uri, NamespaceURI::XHTML);
            // TS `detectElementType`, on the name as written: the tree builder lower-cases
            // `tag_name`, and `<XXX-hoge>` is not a custom element name. An implied element
            // has no raw tag.
            let raw_tag = slice_span_str(source, node.span.start.offset, node.span.end.offset);
            let written_name = crate::helpers::extract_tag_name_from_raw(raw_tag).unwrap_or(tag_name);
            let element_type = if markuplint_types::whatwg::custom_element_name::is_custom_element_name(written_name) {
                ElementType::WebComponent
            } else {
                ElementType::Html
            };

            let mut mlast_attrs: Vec<_> = attributes
                .iter()
                .filter(|_| ghost_at.is_none())
                .map(|attr| {
                    let attr_uuid = (dom.len() + 1).to_string(); // placeholder
                    markuplint_core::mlast::MLASTAttr::HTMLAttr(Box::new(markuplint_core::mlast::MLASTHTMLAttr {
                        uuid: attr_uuid,
                        raw: slice_span(
                            source,
                            attr.name_span.start.offset,
                            attr.quote_end_span.map_or(
                                attr.value_span.map_or(attr.name_span.end.offset, |v| v.end.offset),
                                |q| q.end.offset,
                            ),
                        ),
                        offset: attr.name_span.start.offset,
                        line: attr.name_span.start.line,
                        col: attr.name_span.start.col,
                        // WHATWG §13.2.6.5 adjusts foreign attributes:
                        // "xlink:href" → "xlink href" (space-separated for
                        // namespace handling). Restore the colon form to match
                        // TS parser behavior where node_name = "xlink:href".
                        // Only restore for WHATWG-defined foreign attr prefixes.
                        node_name: restore_foreign_attr_colon(&attr.name),
                        spaces_before_name: make_token(source, attr.spaces_before_span),
                        name: make_token(source, attr.name_span),
                        spaces_before_equal: make_token(
                            source,
                            if attr.equal_span.is_some() {
                                attr.spaces_before_eq_span
                            } else {
                                valueless_token_span(attr.name_span)
                            },
                        ),
                        equal: make_token(source, attr.equal_span.unwrap_or(Span::empty(attr.name_span.end))),
                        spaces_after_equal: make_token(
                            source,
                            if attr.equal_span.is_some() {
                                attr.spaces_after_eq_span
                            } else {
                                valueless_token_span(attr.name_span)
                            },
                        ),
                        // Without a quote the token has no width; it sits where the value starts,
                        // after any whitespace that follows the equal sign.
                        start_quote: make_token(
                            source,
                            attr.quote_start_span.unwrap_or(Span::empty(
                                attr.value_span
                                    .map_or_else(|| attr.equal_span.map_or(attr.name_span.end, |e| e.end), |v| v.start),
                            )),
                        ),
                        value: make_token(
                            source,
                            attr.value_span.unwrap_or(Span::empty(
                                attr.quote_start_span
                                    .map_or(attr.equal_span.map_or(attr.name_span.end, |e| e.end), |q| q.end),
                            )),
                        ),
                        end_quote: make_token(
                            source,
                            attr.quote_end_span
                                .unwrap_or(Span::empty(attr.value_span.map_or(attr.name_span.end, |v| v.end))),
                        ),
                        is_dynamic_value: None,
                        is_expression_value: None,
                        is_absent: None,
                        is_set_through_dom_api: false,
                        keeps_last: false,
                        value_decoded: None,
                        is_spread: None,
                        spread_overrides_written: None,
                        is_inner_html: None,
                        literal_expression: None,
                        is_component_name: None,
                        decoded_value: None,
                        value_decoding: markuplint_core::attr_value::AttrValueDecoding::default(),
                        is_unescaped_value: None,
                        is_directive: None,
                        potential_name: None,
                        potential_value: None,
                        value_type: None,
                        candidate: None,
                        is_duplicatable: false,
                        name_fold: None,
                        directive_key: None,
                    }))
                })
                .collect();
            for attr in &mut mlast_attrs {
                if let markuplint_core::mlast::MLASTAttr::HTMLAttr(attr) = attr {
                    attr.decode_value(markuplint_core::attr_value::AttrValueDecoding::Html);
                }
            }

            let pushed_id = dom.push(DomNode::Element(ElementData {
                pretender_context: None,
                base,
                namespace: ns_uri,
                element_type,
                is_fragment: false,
                attributes: mlast_attrs,
                has_spread_attr: false,
                block_behavior: None,
                rendered_away: None,
                rendered_raw_text: None,
                slot_target: None,
                is_pass_through_component: false,
                is_native_tag: None,
                written_name: None,
                pair_node_id: None,
                tag_open_char: "<".to_owned(),
                tag_close_char: if *self_closing
                    || (ghost_at.is_none() && is_self_closing_tag(raw_tag, node.span, attributes))
                {
                    "/>".to_owned()
                } else {
                    ">".to_owned()
                },
                is_ghost: ghost_at.is_some(),
                close_tag: kept_end_tag_span(node).map(|s| crate::node::CloseTagInfo {
                    raw: slice_span(source, s.start.offset, s.end.offset),
                    offset: s.start.offset,
                    line: s.start.line,
                    col: s.start.col,
                }),
            }));
            debug_assert_eq!(pushed_id, dom_id);

            // Recursively convert children. The body of a raw-text element (`rawTextElements` of TS: `style`,
            // `script`, `xmp`) is CSS or JavaScript, not markup, so TS gives it no node: the text between the
            // start tag and the end tag is read from the source (`element_inner_source`). Only in the HTML namespace
            // (TS `Parser#isRawTextElement`): the tree construction reads the content of `style` and `script` as raw
            // text there, and in SVG and MathML (foreign content) they are ordinary elements whose content is markup
            // and text (`<svg><script><circle></circle></script></svg>` holds a `circle`).
            //
            // > Any other start tag: ... Insert a foreign element for the token, with adjusted current node's
            // > namespace
            // https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign
            let mut child_ids: Vec<NodeId> = Vec::new();
            let drops_children = in_html_namespace && crate::helpers::is_raw_text_element_name(tag_name);
            for &child_id in node.children.iter().filter(|_| !drops_children) {
                convert_into(
                    source,
                    parser_arena,
                    child_id,
                    dom,
                    depth + 1,
                    text_tags,
                    skip_implied,
                    Some(dom_id),
                    &mut child_ids,
                );
            }
            sort_by_source(dom, &mut child_ids);
            if let Some(DomNode::Element(data)) = dom.get_mut(dom_id) {
                data.base.children = child_ids;
            }

            dom_id
        }
        NodeKind::Text { .. } => {
            unreachable!("a text node is converted by convert_into")
        }
        NodeKind::Comment { .. } => {
            let dom_id = dom.len();
            let uuid = dom_id.to_string();
            dom.push(DomNode::Comment(CommentData {
                base: make_base(dom_id, &uuid, source, node, depth),
                is_bogus: false,
            }))
        }
    }
}

fn make_base(
    id: NodeId,
    uuid: &str,
    source: &str,
    node: &markuplint_html_parser::tree::node::TreeNode,
    depth: u32,
) -> NodeBase {
    let raw = slice_span(source, node.span.start.offset, node.span.end.offset);
    let node_name = match &node.kind {
        NodeKind::Document => "#document".to_owned(),
        NodeKind::Doctype { .. } => "#doctype".to_owned(),
        // The tree builder turns `<image>` into `img` (a parse error of the HTML standard), while
        // the TS parser keeps the name as written: `<image>` is no `img`, and a rule that reads
        // the spec of it (`permitted-contents`: the obsolete element) must see the former.
        NodeKind::Element { tag_name, .. }
            if tag_name == "img"
                && crate::helpers::extract_tag_name_from_raw(&raw).is_some_and(|n| n.eq_ignore_ascii_case("image")) =>
        {
            "image".to_owned()
        }
        NodeKind::Element { tag_name, .. } => tag_name.clone(),
        NodeKind::Text { .. } => "#text".to_owned(),
        NodeKind::Comment { .. } => "#comment".to_owned(),
    };

    NodeBase {
        id,
        uuid: uuid.to_owned(),
        raw,
        offset: node.span.start.offset,
        line: node.span.start.line,
        col: node.span.start.col,
        node_name,
        parent: None,
        children: Vec::new(),
        next_sibling: None,
        prev_sibling: None,
        depth,
    }
}

/// Where the tokens around the equal sign of an attribute that has no equal sign sit, as the TS
/// parser puts them: empty, at the end of the name.
fn valueless_token_span(name: Span) -> Span {
    Span::empty(name.end)
}

fn make_token(source: &str, span: Span) -> markuplint_core::mlast::MLASTToken {
    static COUNTER: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(1_000_000);
    let id = COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    markuplint_core::mlast::MLASTToken {
        uuid: id.to_string(),
        raw: slice_span(source, span.start.offset, span.end.offset),
        offset: span.start.offset,
        line: span.start.line,
        col: span.start.col,
    }
}

fn slice_span(source: &str, start: usize, end: usize) -> String {
    slice_span_str(source, start, end).to_owned()
}

fn slice_span_str(source: &str, start: usize, end: usize) -> &str {
    let end = end.min(source.len());
    let start = start.min(end);
    &source[start..end]
}

/// Restore colon form for WHATWG §13.2.6.5 foreign attributes.
///
/// Only converts the specific prefixes defined in the spec:
/// `xlink`, `xml`, `xmlns`. Other attributes with spaces are left as-is.
fn restore_foreign_attr_colon(name: &str) -> String {
    if name.starts_with("xlink ") || name.starts_with("xml ") || name.starts_with("xmlns ") {
        name.replacen(' ', ":", 1)
    } else {
        name.to_string()
    }
}

/// The tags a text node's source span can contain, and what TS makes of them.
///
/// The WHATWG tree builder appends the characters before and after a tag it consumes
/// without creating a node — an orphaned end tag, an end tag of an element whose end
/// was already handled (`</html>` after `</body>`, say), an ignored start tag such as a
/// second `<body>` — to the same text node, so the text node's span covers that tag.
/// TS (`@markuplint/parser-utils` `visitText` with `researchTags` and
/// `invalidTagAsText`) re-tokenizes such a span: when it contains a start tag the text
/// node is kept whole, tags included; otherwise the end tags are split out of it, each a
/// node of its own between the texts. The texts here follow that: one kept whole when it
/// contains a start tag, and otherwise one per part between the end tags the parser
/// consumed. A tag, a comment or a text that is another node of the tree is a boundary in either case, and what no node
/// has at all becomes a text ([`Self::expose_dropped_source`]).
struct TextTags {
    /// `(start, end)` byte offsets of every end tag the parser consumed (the end tag
    /// of an element or an orphaned one), sorted.
    end_tags: Vec<(usize, usize)>,
    /// `(start, end)` byte offsets of the text nodes kept whole.
    kept_whole: Vec<(usize, usize)>,
    /// `(start, end)` byte offsets of what the other nodes are written with, sorted: the end tags that an element keeps
    /// ([`kept_end_tag_span`]), and start tags, comments and texts, which the tree builder puts
    /// somewhere else than the text around them in a table. A text that the tree builder made across one is two texts.
    others: Vec<(usize, usize)>,
    /// The offsets of the start tags that an element of the DOM has already.
    started: HashSet<usize>,
}

impl TextTags {
    fn new(parser_arena: &ParserArena) -> Self {
        let mut end_tags: Vec<(usize, usize)> = parser_arena
            .orphaned_end_tags
            .iter()
            .map(|(_, span)| span)
            .chain(parser_arena.iter().filter_map(|(_, node)| node.end_tag_span.as_ref()))
            .copied()
            .chain(nameless_end_tags(parser_arena))
            .map(|span| (span.start.offset, span.end.offset))
            .collect();
        end_tags.sort_unstable();
        end_tags.dedup();
        let mut others: Vec<(usize, usize)> = Vec::new();
        for (_, node) in parser_arena.iter() {
            if let Some(span) = kept_end_tag_span(node) {
                others.push((span.start.offset, span.end.offset));
            }
            if !node.is_implicit && !matches!(node.kind, NodeKind::Document) && !node.span.is_empty() {
                others.push((node.span.start.offset, node.span.end.offset));
            }
        }
        others.sort_unstable();
        others.dedup_by_key(|&mut (start, _)| start);
        Self {
            end_tags,
            kept_whole: Vec::new(),
            others,
            started: HashSet::new(),
        }
    }

    /// The parts of the text at `start..end` between the other nodes that lie in it, the empty ones left out.
    fn segments(&self, start: usize, end: usize) -> Vec<(usize, usize)> {
        let mut segments = Vec::new();
        let mut pos = start;
        // Not the text itself
        let first = self.others.partition_point(|&(s, _)| s <= start);
        for &(s, e) in &self.others[first..] {
            if s >= end {
                break;
            }
            if e > end || s < pos {
                continue;
            }
            if s > pos {
                segments.push((pos, s));
            }
            pos = e;
        }
        if end > pos {
            segments.push((pos, end));
        }
        segments
    }

    /// The texts that TS makes of the part `start..end` of a text node of the tree builder: the whole part when it
    /// contains a start tag (TS keeps such a text whole, tags included), and otherwise the parts between the end tags
    /// that the parser consumed in it (each of which TS makes a node of its own: an orphaned one is an `#invalid`
    /// node, which splits the text), the empty ones left out.
    fn pieces(&mut self, source: &str, start: usize, end: usize) -> Vec<(usize, usize)> {
        // The tokenizer reads `<` followed by an ASCII letter as a tag open, so in the
        // span of a text node it is a start tag the tree builder consumed — or the
        // content of a raw text or RCDATA element, which has no end tag to split at.
        let has_start_tag = source.as_bytes()[start..end]
            .windows(2)
            .any(|w| w[0] == b'<' && w[1].is_ascii_alphabetic());
        if has_start_tag {
            self.kept_whole.push((start, end));
            return vec![(start, end)];
        }
        let first = self.end_tags.partition_point(|&(s, _)| s < start);
        let mut pieces = Vec::new();
        let mut pos = start;
        for &(s, e) in &self.end_tags[first..] {
            if e > end {
                break;
            }
            if s < pos {
                continue;
            }
            if s > pos {
                pieces.push((pos, s));
            }
            pos = e;
        }
        if end > pos {
            pieces.push((pos, end));
        }
        pieces
    }

    /// Makes a text of the source that the tree builder dropped: an ignored start tag (a second `<body>`), a tag that
    /// the end of the file cuts off, characters where none may be. TS does it too (`#exposeRemnantNodes` of
    /// `@markuplint/parser-utils`), so that a rule can report what the document has and the tree does not. A text next
    /// to such source takes it in; otherwise the text is in no list of child nodes, as it is no content of an element.
    /// White space is left out, which no rule reports.
    fn expose_dropped_source(&mut self, source: &str, dom: &mut DomArena) {
        let mut tokens = tokens_in_source(source, dom);
        tokens.sort_by_key(|token| (token.start.offset, token.end));
        let mut end = Position {
            offset: 0,
            line: 1,
            col: 1,
        };
        let mut before: Option<NodeId> = None;
        for token in tokens {
            if token.start.offset > end.offset {
                let next = token.text;
                for (start, stop) in self.pieces(source, end.offset, token.start.offset) {
                    if source[start..stop].chars().all(markuplint_core::js::is_js_whitespace) {
                        continue;
                    }
                    let previous = before.filter(|_| start == end.offset);
                    let following = next.filter(|_| stop == token.start.offset);
                    let start = position_at(source, end, start);
                    expose_text(source, dom, start, stop, previous, following);
                }
            }
            if token.end >= end.offset {
                end = position_at(source, token.start, token.end);
                before = token.text;
            }
        }
    }

    /// Whether the tag at `start..end` lies in a text node kept whole.
    fn is_kept_in_text(&self, start: usize, end: usize) -> bool {
        self.kept_whole.iter().any(|&(s, e)| s <= start && end <= e)
    }
}

/// What a node of the DOM is written with in the source.
struct SourceToken {
    start: Position,
    end: usize,
    /// The text that it is, when it is one.
    text: Option<NodeId>,
}

/// The tokens of the source that a node of the DOM is made of, and the end of the source as an empty one. The body of a
/// raw-text element, which has no node, is a part of its start tag here.
fn tokens_in_source(source: &str, dom: &DomArena) -> Vec<SourceToken> {
    let mut tokens = Vec::new();
    for node in &dom.nodes {
        let Some(base) = node.base() else {
            continue;
        };
        let start = Position {
            offset: base.offset,
            line: base.line,
            col: base.col,
        };
        let mut end = base.offset + base.raw.len();
        if let DomNode::Element(el) = node {
            if let Some(close) = &el.close_tag {
                tokens.push(SourceToken {
                    start: Position {
                        offset: close.offset,
                        line: close.line,
                        col: close.col,
                    },
                    end: close.offset + close.raw.len(),
                    text: None,
                });
            }
            if !el.is_ghost
                && el.namespace == NamespaceURI::XHTML
                && crate::helpers::is_raw_text_element_name(&base.node_name)
            {
                end = el.close_tag.as_ref().map_or(source.len(), |close| close.offset);
            }
        }
        if end > start.offset {
            let text = matches!(node, DomNode::Text(_)).then_some(base.id);
            tokens.push(SourceToken { start, end, text });
        }
    }
    let end = tokens.iter().max_by_key(|token| token.end).map_or(
        (
            Position {
                offset: 0,
                line: 1,
                col: 1,
            },
            0,
        ),
        |last| (last.start, last.end),
    );
    tokens.push(SourceToken {
        start: position_at(source, position_at(source, end.0, end.1), source.len()),
        end: source.len(),
        text: None,
    });
    tokens
}

/// Puts the source `start..end` in the text it is next to (the one before it, or else the one after it), or makes a
/// text of its own.
fn expose_text(
    source: &str,
    dom: &mut DomArena,
    start: Position,
    end: usize,
    previous: Option<NodeId>,
    following: Option<NodeId>,
) {
    if let Some(DomNode::Text(text)) = previous.and_then(|id| dom.get_mut(id)) {
        source[text.base.offset..end].clone_into(&mut text.base.raw);
        return;
    }
    if let Some(DomNode::Text(text)) = following.and_then(|id| dom.get_mut(id)) {
        source[start.offset..end + text.base.raw.len()].clone_into(&mut text.base.raw);
        text.base.offset = start.offset;
        text.base.line = start.line;
        text.base.col = start.col;
        return;
    }
    let id = dom.len();
    dom.push(DomNode::Text(TextData {
        base: NodeBase {
            id,
            uuid: id.to_string(),
            raw: source[start.offset..end].to_owned(),
            offset: start.offset,
            line: start.line,
            col: start.col,
            node_name: "#text".to_owned(),
            parent: None,
            children: Vec::new(),
            next_sibling: None,
            prev_sibling: None,
            depth: 0,
        },
        is_bogus: false,
    }));
}

/// Puts sibling nodes in the order of the source, as TS does (`sortNodes`): the tree builder puts what may not be in a
/// table before the table that it is written in.
fn sort_by_source(dom: &DomArena, ids: &mut [NodeId]) {
    ids.sort_by_key(|&id| {
        dom.get(id)
            .and_then(DomNode::base)
            .map(|base| (base.offset, base.offset + base.raw.len()))
    });
}

fn resolve_links(dom: &mut DomArena, child_ids: &[NodeId], parent_id: NodeId) {
    for (i, &child_id) in child_ids.iter().enumerate() {
        let prev = if i > 0 { Some(child_ids[i - 1]) } else { None };
        let next = child_ids.get(i + 1).copied();

        let grandchild_ids: Vec<NodeId> = dom.get(child_id).map_or_default(|n| n.children().to_vec());

        if let Some(node) = dom.get_mut(child_id)
            && let Some(base) = node.base_mut()
        {
            base.parent = Some(parent_id);
            base.prev_sibling = prev;
            base.next_sibling = next;
        }

        if !grandchild_ids.is_empty() {
            resolve_links(dom, &grandchild_ids, child_id);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use markuplint_core::mlast::MLASTAttr;

    fn build(html: &str) -> DomArena {
        let parser_arena = markuplint_html_parser::parse_fragment(html);
        build_from_html_arena(html, &parser_arena, true)
    }

    /// A source that opens with `<body` is parsed as a document, and built as the fragment it is
    /// for TS: no `html` or `head` that it does not write.
    #[test]
    fn a_source_opening_with_body_has_no_implied_html_or_head() {
        let html = "<body><p></p></body>";
        let parser_arena = markuplint_html_parser::parse_document(html);
        let arena = build_from_html_arena(html, &parser_arena, false);
        let names: Vec<String> = (1..arena.len())
            .filter_map(|id| arena.get(id).and_then(DomNode::as_element))
            .map(|el| el.base.node_name.clone())
            .collect();
        assert_eq!(names, ["body", "p"]);
        assert!(arena.is_fragment());
    }

    /// Only the tags of the page are left out: an element that an end tag makes, or a `tbody`, is there as in any other
    /// fragment.
    #[test]
    fn an_implied_element_of_the_content_is_there_in_a_source_opening_with_body() {
        let html = "<body><p>a</br>b</p><table><tr><td></table></body>";
        let parser_arena = markuplint_html_parser::parse_document(html);
        let arena = build_from_html_arena(html, &parser_arena, false);
        let names: Vec<&str> = arena.elements().map(|(_, el)| el.base.node_name.as_str()).collect();
        assert_eq!(names, ["body", "p", "br", "table", "tbody", "tr", "td"]);
    }

    /// The browser copies the selected option into `selectedcontent`: the copy is not in the source.
    #[test]
    fn the_copy_in_selectedcontent_is_no_node() {
        let html = concat!(
            "<select><button><selectedcontent></selectedcontent></button>",
            r#"<option><img src="a.png" alt="x">A</option></select>"#
        );
        let arena = build(html);
        let images: Vec<&ElementData> = arena
            .elements()
            .map(|(_, el)| el)
            .filter(|el| el.base.node_name == "img")
            .collect();
        assert_eq!(images.len(), 1);
        assert_eq!(images[0].attributes.len(), 2);
        assert_eq!(images[0].base.offset, html.find("<img").unwrap());
    }

    #[test]
    fn what_the_tree_moves_before_a_table_stays_after_its_start_tag() {
        let arena = build("<table><b>x</b></table>");
        let names: Vec<&str> = arena
            .children_of(0)
            .unwrap()
            .iter()
            .filter_map(|&id| arena.get(id).and_then(DomNode::base))
            .map(|base| base.node_name.as_str())
            .collect();
        assert_eq!(names, ["table", "b"]);
    }

    #[test]
    fn a_source_that_is_a_fragment_misses_no_doctype() {
        let codes = |html: &str| -> Vec<String> {
            let parser_arena = markuplint_html_parser::parse_document(html);
            let arena = build_from_html_arena(html, &parser_arena, false);
            arena.parse_errors().iter().map(|error| error.code.clone()).collect()
        };
        assert_eq!(codes("<body>a</body>"), [""; 0]);
        assert_eq!(codes("<html><body>a</body></html>"), ["missing-doctype"]);
    }

    #[test]
    fn the_character_reference_without_a_semicolon_ends_before_the_next_tag() {
        let arena = build("<div>&#10<style></style></div>");
        let raws: Vec<String> = (1..arena.len())
            .filter_map(|id| match arena.get(id) {
                Some(DomNode::Text(t)) => Some(t.base.raw.clone()),
                _ => None,
            })
            .collect();
        assert_eq!(raws, ["&#10"]);
    }

    #[test]
    fn parse_errors_carry_the_tokenizer_errors() {
        let arena = build("<p>\n  a &xyz; b &amp c</p>");
        let errors = arena.parse_errors();
        assert_eq!(errors.len(), 2);
        assert_eq!(errors[0].code, "unknown-named-character-reference");
        assert_eq!(
            (errors[0].start_line, errors[0].start_col, errors[0].start_offset),
            (2, 9, 12)
        );
        assert_eq!(
            (errors[0].end_line, errors[0].end_col, errors[0].end_offset),
            (2, 9, 12)
        );
        assert_eq!(errors[0].raw, "xyz;");
        assert_eq!(errors[1].code, "missing-semicolon-after-character-reference");
        assert_eq!(errors[1].raw, "amp");
    }

    /// TS `detectElementType`: an element is a web component when its name, as written, is a
    /// valid custom element name — lower-case start, a hyphen, not one of the reserved names. The
    /// tree builder lower-cases `tag_name`, so the raw tag is what tells `<XXX-hoge>` from `<x-hoge>`.
    #[test]
    fn element_type_follows_the_custom_element_name_of_the_raw_tag() {
        // As in TS, the namespace does not matter: `<my-shape>` in an SVG is a web component too.
        let arena = build(
            "<x-hoge></x-hoge><XXX-hoge></XXX-hoge><font-face></font-face><div></div><svg><my-shape></my-shape></svg>",
        );
        let types: Vec<_> = arena.elements().map(|(_, el)| el.element_type.clone()).collect();
        assert_eq!(
            types,
            [
                ElementType::WebComponent,
                ElementType::Html,
                ElementType::Html,
                ElementType::Html,
                ElementType::Html,
                ElementType::WebComponent,
            ]
        );
    }

    /// Port of TS `extractRawForParseError` (`@markuplint/html-parser`).
    #[test]
    fn extract_raw_for_parse_error_expands_a_point() {
        assert_eq!(extract_raw_for_parse_error("<p>&xyz;</p>", 7, 7), "xyz;");
        assert_eq!(extract_raw_for_parse_error("<p>&amp text</p>", 7, 7), "amp");
        assert_eq!(extract_raw_for_parse_error("<p>&#x110000</p>", 12, 12), "#x110000");
        assert_eq!(extract_raw_for_parse_error("abcdef", 1, 4), "bcd");
        // The forward scan stops 32 characters after the point.
        let long = format!("&{}", "a".repeat(40));
        assert_eq!(extract_raw_for_parse_error(&long, 1, 1), "a".repeat(32));
    }

    fn build_document(html: &str) -> DomArena {
        let parser_arena = markuplint_html_parser::parse_document(html);
        build_from_html_arena(html, &parser_arena, false)
    }

    fn texts(dom: &DomArena) -> Vec<(&str, bool)> {
        (0..dom.len())
            .filter_map(|id| match dom.get(id) {
                Some(DomNode::Text(text)) => Some((text.base.raw.as_str(), text.is_bogus)),
                _ => None,
            })
            .collect()
    }

    /// `</html>` after `</body>` closes the `html` element whose start tag is omitted; the tree
    /// builder makes one text node in `<body>` of the whitespace around it, which is two texts on
    /// either side of the end tag.
    #[test]
    fn text_is_split_at_a_consumed_end_tag() {
        let dom = build_document("<!doctype html><body><p>x</p></body>\n</html>\n");
        assert_eq!(texts(&dom), [("x", false), ("\n", false), ("\n", false)]);
    }

    /// The text after `</math>` spans a stray `</head>` (orphaned), an ignored second `<body>`
    /// and the `</body>` of the `body` whose start tag is omitted. The part before `</body>`
    /// contains a start tag, so it is kept whole and the orphaned end tag is not a bogus node of
    /// its own.
    #[test]
    fn text_is_kept_whole_when_it_contains_a_start_tag() {
        let dom = build_document("<!doctype html><head><math></math>\n</head>\n<body></body>\n");
        assert_eq!(texts(&dom), [("\n</head>\n<body>", false), ("\n", false)]);
    }

    /// The end tag of an element that the tree builder inserted and whose start tag the Standard
    /// does not let be omitted (`tr` for a bare `td`) is orphaned; the one of an element whose
    /// start tag may be omitted (`tbody`) belongs to it.
    #[test]
    fn v6_an_implied_element_keeps_its_end_tag_only_when_its_start_tag_may_be_omitted() {
        let dom = build_document("<!doctype html><table><td>x</td></tr></tbody></table>");
        assert_eq!(texts(&dom), [("x", false), ("</tr>", true)]);
        let close = |name: &str| {
            dom.elements()
                .find(|(_, el)| el.base.node_name == name)
                .and_then(|(_, el)| el.close_tag.as_ref())
                .map(|close| close.raw.clone())
        };
        assert_eq!(close("tr"), None);
        assert_eq!(close("tbody").as_deref(), Some("</tbody>"));
    }

    /// An orphaned end tag in a text without a start tag splits the text, as TS makes an `#invalid`
    /// node of it, and becomes a bogus node.
    #[test]
    fn text_is_split_at_an_orphaned_end_tag() {
        let dom = build("<p>a</span>b</p>");
        assert_eq!(texts(&dom), [("a", false), ("b", false), ("</span>", true)]);
    }

    #[test]
    fn element_inner_source_is_the_text_between_the_tags() {
        let html = "<p>x</p><script type=\"importmap\">\n {\"a\": \"<b>\"} </script><br><i></i><em>";
        let dom = build(html);
        let inner = |name: &str| {
            let (id, _) = dom.elements().find(|(_, el)| el.base.node_name == name).unwrap();
            dom.element_inner_source(id)
        };
        assert_eq!(inner("script"), Some("\n {\"a\": \"<b>\"} "));
        assert_eq!(inner("p"), Some("x"));
        assert_eq!(inner("i"), Some(""));
        // No close tag.
        assert_eq!(inner("br"), None);
        assert_eq!(inner("em"), None);
    }

    /// TS `[permitted-contents-300]` (`svg-script.spec.ts`): the tree builder of the HTML standard makes
    /// an element of what looks like one in an SVG `script`, and TS keeps it (`Parser#isRawTextElement` drops the
    /// body of `style`, `script` and `xmp` in the HTML namespace only). In the HTML namespace the body has no node; it
    /// is read from the source (`element_inner_source`).
    #[test]
    fn the_body_of_a_raw_text_element_has_no_node() {
        let dom = build("<svg><script><circle r=\"1\"></circle></script><style>a { }</style></svg>");
        let names: Vec<String> = dom.elements().map(|(_, el)| el.base.node_name.clone()).collect();
        assert_eq!(names, ["svg", "script", "circle", "style"]);
        assert_eq!(texts(&dom), [("a { }", false)]);

        for html in [
            "<script>var a = 1;</script>",
            "<style>a { }</style>",
            "<xmp><b>x</b></xmp>",
        ] {
            let dom = build(html);
            assert!(texts(&dom).is_empty(), "{html}");
            assert_eq!(dom.elements().count(), 1, "{html}");
        }
    }

    /// What `title` and `textarea` hold is text of the page, not code: TS keeps it as a node.
    #[test]
    fn the_body_of_an_rcdata_element_is_a_text() {
        let dom = build("<title>a &amp; b</title><textarea>c</textarea>");
        assert_eq!(texts(&dom), [("a &amp; b", false), ("c", false)]);
    }

    /// TS tells a raw-text element of the HTML namespace by its name in any case, so the case of the name and the end
    /// of the file closing the element do not give its body a node. In foreign content the elements and the text that
    /// the tree builder makes are kept.
    #[test]
    fn the_body_of_a_raw_text_element_has_no_node_whatever_its_case_or_end() {
        let cases: [(&str, &[&str]); 4] = [
            // the tokenizer lower-cases the name of an HTML element
            ("<SCRIPT>x</SCRIPT>", &["script"]),
            ("<Style>a { }</Style>", &["style"]),
            ("<script>a<b>", &["script"]),
            ("<script>a<b></script>", &["script"]),
        ];
        for (html, expected) in cases {
            let dom = build(html);
            let names: Vec<&str> = dom.elements().map(|(_, el)| el.base.node_name.as_str()).collect();
            assert_eq!(names, expected, "{html}");
            let kept: Vec<_> = texts(&dom).into_iter().filter(|(_, is_bogus)| !is_bogus).collect();
            assert!(kept.is_empty(), "{html}: {kept:?}");
        }
        for (html, expected, text) in [
            ("<math><script>x</script></math>", &["math", "script"][..], "x"),
            ("<svg><xmp>x</xmp></svg>", &["svg", "xmp"][..], "x"),
        ] {
            let dom = build(html);
            let names: Vec<&str> = dom.elements().map(|(_, el)| el.base.node_name.as_str()).collect();
            assert_eq!(names, expected, "{html}");
            assert_eq!(texts(&dom), [(text, false)], "{html}");
        }
    }

    #[test]
    fn close_tag_carries_its_byte_offset() {
        let dom = build("<p>é</p>");
        let (_, p) = dom.elements().find(|(_, el)| el.base.node_name == "p").unwrap();
        let close_tag = p.close_tag.as_ref().unwrap();
        assert_eq!(close_tag.raw, "</p>");
        // `é` is two bytes in UTF-8.
        assert_eq!(close_tag.offset, 5);
        assert_eq!((close_tag.line, close_tag.col), (1, 5));
    }

    #[test]
    fn restore_foreign_attr_colon_xlink_href() {
        assert_eq!(restore_foreign_attr_colon("xlink href"), "xlink:href");
    }

    #[test]
    fn restore_foreign_attr_colon_xml_lang() {
        assert_eq!(restore_foreign_attr_colon("xml lang"), "xml:lang");
    }

    #[test]
    fn restore_foreign_attr_colon_xmlns_xlink() {
        assert_eq!(restore_foreign_attr_colon("xmlns xlink"), "xmlns:xlink");
    }

    #[test]
    fn restore_foreign_attr_colon_non_foreign_unchanged() {
        // Non-foreign attributes with spaces should not be converted
        assert_eq!(restore_foreign_attr_colon("foo bar"), "foo bar");
    }

    #[test]
    fn restore_foreign_attr_colon_regular_attr_unchanged() {
        assert_eq!(restore_foreign_attr_colon("class"), "class");
    }

    /// TS puts the tokens around the equal sign of an attribute that has none (empty) at the end of
    /// its name, which is where the debug map of a document shows them.
    #[test]
    fn v6_the_empty_tokens_of_a_valueless_attribute_sit_at_the_end_of_its_name() {
        let dom = build("<input  disabled >");
        let (_, input) = dom.elements().find(|(_, el)| el.base.node_name == "input").unwrap();
        let Some(MLASTAttr::HTMLAttr(attr)) = input.attributes.first() else {
            panic!("the attribute should exist");
        };
        let name_end = attr.name.offset + attr.name.raw.len();
        for token in [
            &attr.spaces_before_equal,
            &attr.equal,
            &attr.spaces_after_equal,
            &attr.start_quote,
            &attr.value,
            &attr.end_quote,
        ] {
            assert_eq!((token.raw.as_str(), token.offset), ("", name_end));
        }
    }

    #[test]
    fn unquoted_attribute_value_preserved() {
        let html = "<meta charset=UTF-8>";
        let arena = markuplint_html_parser::parse_fragment(html);
        let dom = build_from_html_arena(html, &arena, true);

        // Find the meta element
        let meta = dom.elements().find(|(_, el)| el.base.node_name == "meta");
        assert!(meta.is_some(), "meta element should exist");
        let (_, meta_el) = meta.unwrap();

        // Check charset attribute value
        let charset_attr = meta_el
            .attributes
            .iter()
            .find(|a| matches!(a, MLASTAttr::HTMLAttr(h) if h.node_name == "charset"));
        assert!(charset_attr.is_some(), "charset attribute should exist");
        if let Some(MLASTAttr::HTMLAttr(h)) = charset_attr {
            assert_eq!(
                h.value.raw, "UTF-8",
                "Unquoted attribute value should be 'UTF-8', got '{}'",
                h.value.raw
            );
        }
    }

    fn element<'a>(dom: &'a DomArena, name: &str) -> &'a ElementData {
        dom.elements().find(|(_, el)| el.base.node_name == name).unwrap().1
    }

    /// The names of the child nodes of an element.
    fn children(dom: &DomArena, name: &str) -> Vec<String> {
        element(dom, name)
            .base
            .children
            .iter()
            .filter_map(|&id| dom.get(id).and_then(DomNode::base))
            .map(|base| base.node_name.clone())
            .collect()
    }

    /// The tree builder makes `b` again in the second `p`: the one written keeps the tag, the other is a ghost.
    #[test]
    fn a_formatting_element_made_again_has_no_source_of_its_own() {
        let dom = build("<p><b class=\"x\">a<p>b</b>");
        let found: Vec<(&str, usize, bool, usize)> = dom
            .elements()
            .filter(|(_, el)| el.base.node_name == "b")
            .map(|(_, el)| (el.base.raw.as_str(), el.base.offset, el.is_ghost, el.attributes.len()))
            .collect();
        assert_eq!(found, [("<b class=\"x\">", 3, false, 1), ("", 20, true, 0)]);
    }

    #[test]
    fn source_that_the_tree_builder_drops_is_a_text_that_no_element_holds() {
        let dom = build("<p>a</p><td>b");
        assert_eq!(texts(&dom), [("a", false), ("<td>b", false)]);
        let dom = build("<p>a</p><body><p></p>");
        assert_eq!(texts(&dom), [("a", false), ("<body>", false)]);
        assert_eq!(dom.texts_in_source_order().len(), 2);
    }

    #[test]
    fn a_nameless_end_tag_is_orphaned() {
        assert_eq!(texts(&build("a</>b")), [("a", false), ("b", false), ("</>", true)]);
    }

    #[test]
    fn a_text_moved_out_of_a_table_ends_at_the_next_node() {
        assert_eq!(texts(&build("<table>x<!--c-->y")), [("x", false), ("y", false)]);
    }

    #[test]
    fn child_nodes_are_in_the_order_of_the_source() {
        assert_eq!(
            children(&build("<h1><table></table><table><img>"), "h1"),
            ["table", "table", "img"]
        );
    }

    #[test]
    fn a_text_after_the_end_tag_of_body_stays_in_body() {
        let dom = build_document("<!doctype html><body>a</body>b");
        assert_eq!(children(&dom, "body"), ["#text", "#text"]);
    }

    #[test]
    fn a_solidus_in_a_value_does_not_close_the_tag() {
        assert_eq!(element(&build("<svg/>"), "svg").tag_close_char, "/>");
        assert_eq!(element(&build("<svg id=a/>"), "svg").tag_close_char, ">");
        assert_eq!(element(&build("<svg id=\"a\"/>"), "svg").tag_close_char, "/>");
    }

    #[test]
    fn columns_count_utf16_code_units_and_offsets_bytes() {
        let dom = build("\u{1f600}<p a a>");
        let p = element(&dom, "p");
        assert_eq!((p.base.offset, p.base.col), (4, 3));
        let error = &dom.parse_errors()[0];
        assert_eq!((error.start_offset, error.start_col), (10, 9));
    }
}
