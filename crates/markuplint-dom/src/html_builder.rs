//! Path B: builds the arena straight from the HTML parser's internal tree (see crate
//! root). Bypasses MLAST JSON entirely to minimize String allocation. Gated on the
//! `html-parser` feature.

use markuplint_core::mlast::{ElementType, MLASTParseError, NamespaceURI};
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

    let mut lifted = Vec::new();
    for &child_id in &parser_doc.children {
        convert_into(
            source,
            parser_arena,
            child_id,
            &mut dom,
            0,
            &mut text_tags,
            as_fragment_of_ts,
            &mut top_level_ids,
            &mut lifted,
        );
    }
    // A text after the end tag of an element that was not converted (an implied element skipped for a fragment)
    // stays where it is
    top_level_ids.extend(lifted.into_iter().map(|(_, id)| id));

    if let Some(DomNode::Document(doc_data)) = dom.get_mut(0) {
        doc_data.children.clone_from(&top_level_ids);
    }

    resolve_links(&mut dom, &top_level_ids, 0);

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
        .tokenizer_errors
        .iter()
        .map(|e| MLASTParseError {
            code: e.code.to_owned(),
            start_offset: e.position.offset,
            start_line: e.position.line,
            start_col: e.position.col,
            end_offset: e.position.offset,
            end_line: e.position.line,
            end_col: e.position.col,
            raw: extract_raw_for_parse_error(source, e.position.offset, e.position.offset),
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
fn kept_end_tag_span(
    node: &markuplint_html_parser::tree::node::TreeNode,
) -> Option<markuplint_html_parser::input::Span> {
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
fn orphaned_end_tags(parser_arena: &ParserArena) -> Vec<(String, markuplint_html_parser::input::Span)> {
    let mut tags: Vec<(String, markuplint_html_parser::input::Span)> = parser_arena.orphaned_end_tags.clone();
    for (_, node) in parser_arena.iter() {
        if let (Some(span), None, Some(name)) = (node.end_tag_span, kept_end_tag_span(node), node.tag_name()) {
            tags.push((name.to_owned(), span));
        }
    }
    // The tree builder records some of them twice (`</p>` with no `p` open makes a `p` and is orphaned too)
    tags.sort_by_key(|(_, span)| span.start.offset);
    tags.dedup_by_key(|(_, span)| span.start.offset);
    tags
}

/// The line and the column of the byte offset `offset`, counted from `from` (a position at or before it) as the
/// tokenizer counts them (`input.rs` of `markuplint-html-parser`: CR and CRLF are one line break).
fn position_at(source: &str, from: markuplint_html_parser::input::Position, offset: usize) -> (u32, u32) {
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
            col += 1;
        }
    }
    (line, col)
}

/// Port of TS `extractRawForParseError` (`@markuplint/html-parser`). parse5 reports
/// most errors as a point, which would leave `raw` empty, so a point is widened to the
/// surrounding run of characters up to a delimiter (whitespace, `<>"'/=&`), looking at
/// most 32 characters ahead.
fn extract_raw_for_parse_error(source: &str, start: usize, end: usize) -> String {
    let is_delimiter = |c: char| c.is_whitespace() || matches!(c, '<' | '>' | '"' | '\'' | '/' | '=' | '&');
    if end > start {
        return slice_span(source, start, end);
    }
    let start = start.min(source.len());
    let begin = source[..start]
        .char_indices()
        .rev()
        .find(|&(_, c)| is_delimiter(c))
        .map_or(0, |(i, c)| i + c.len_utf8());
    let end = source[start..]
        .char_indices()
        .take(32)
        .find(|&(_, c)| is_delimiter(c))
        .map_or_else(
            || {
                source[start..]
                    .char_indices()
                    .nth(32)
                    .map_or(source.len(), |(i, _)| start + i)
            },
            |(i, _)| start + i,
        );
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
    out: &mut Vec<NodeId>,
    lifted: &mut Vec<(ParserNodeId, NodeId)>,
) {
    let node = parser_arena.get(parser_id);
    if matches!(node.kind, NodeKind::Text { .. }) {
        for (start, end, closed) in text_tags.segments(node.span.start.offset, node.span.end.offset) {
            for (start, end) in text_tags.pieces(source, start, end) {
                let dom_id = dom.len();
                let uuid = dom_id.to_string();
                let mut base = make_base(dom_id, &uuid, source, node, depth);
                let start_pos = position_at(source, node.span.start, start);
                base.offset = start;
                base.line = start_pos.0;
                base.col = start_pos.1;
                source[start..end].clone_into(&mut base.raw);
                let text_id = dom.push(DomNode::Text(TextData { base, is_bogus: false }));
                // The part after the end tag of an ancestor is not in it (TS makes a node of the end tag, and the
                // text after it is a node of the level of the element that it closes)
                match closed.filter(|&element| is_ancestor(parser_arena, element, parser_id)) {
                    Some(element) => lifted.push((element, text_id)),
                    None => out.push(text_id),
                }
            }
        }
        return;
    }
    if skip_implied && matches!(node.kind, NodeKind::Element { .. }) && node.is_implicit {
        let mut child_lifted = Vec::new();
        for &child_id in &node.children {
            convert_into(
                source,
                parser_arena,
                child_id,
                dom,
                depth,
                text_tags,
                skip_implied,
                out,
                &mut child_lifted,
            );
        }
        for (element, id) in child_lifted {
            if element == parser_id {
                out.push(id);
            } else {
                lifted.push((element, id));
            }
        }
        return;
    }
    let mut after = Vec::new();
    out.push(convert_parser_node(
        source,
        parser_arena,
        parser_id,
        dom,
        depth,
        text_tags,
        skip_implied,
        &mut after,
        lifted,
    ));
    out.extend(after);
}

/// Whether `ancestor` is an ancestor of `node` in the tree of the parser.
fn is_ancestor(parser_arena: &ParserArena, ancestor: ParserNodeId, node: ParserNodeId) -> bool {
    let mut current = parser_arena.get(node).parent;
    while let Some(id) = current {
        if id == ancestor {
            return true;
        }
        current = parser_arena.get(id).parent;
    }
    false
}

/// Sets the depth of a node that is moved to another level.
fn set_depth(dom: &mut DomArena, id: NodeId, depth: u32) {
    if let Some(DomNode::Text(text)) = dom.get_mut(id) {
        text.base.depth = depth;
    }
}

#[allow(clippy::too_many_lines, clippy::too_many_arguments)]
fn convert_parser_node(
    source: &str,
    parser_arena: &ParserArena,
    parser_id: ParserNodeId,
    dom: &mut DomArena,
    depth: u32,
    text_tags: &mut TextTags,
    skip_implied: bool,
    after: &mut Vec<NodeId>,
    lifted: &mut Vec<(ParserNodeId, NodeId)>,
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

            let mlast_attrs = attributes
                .iter()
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
                        equal: make_token(
                            source,
                            attr.equal_span
                                .unwrap_or(markuplint_html_parser::input::Span::empty(attr.name_span.end)),
                        ),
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
                            attr.quote_start_span
                                .unwrap_or(markuplint_html_parser::input::Span::empty(attr.value_span.map_or_else(
                                    || attr.equal_span.map_or(attr.name_span.end, |e| e.end),
                                    |v| v.start,
                                ))),
                        ),
                        value: make_token(
                            source,
                            attr.value_span.unwrap_or(markuplint_html_parser::input::Span::empty(
                                attr.quote_start_span
                                    .map_or(attr.equal_span.map_or(attr.name_span.end, |e| e.end), |q| q.end),
                            )),
                        ),
                        end_quote: make_token(
                            source,
                            attr.quote_end_span
                                .unwrap_or(markuplint_html_parser::input::Span::empty(
                                    attr.value_span.map_or(attr.name_span.end, |v| v.end),
                                )),
                        ),
                        is_dynamic_value: None,
                        is_expression_value: None,
                        is_absent: None,
                        not_deciding: None,
                        value_decoded: None,
                        is_spread: None,
                        spread_overrides_written: None,
                        is_inner_html: None,
                        literal_expression: None,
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

            let pushed_id = dom.push(DomNode::Element(ElementData {
                pretender_context: None,
                base: make_base(dom_id, &uuid, source, node, depth),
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
                pair_node_id: None,
                tag_open_char: "<".to_owned(),
                tag_close_char: if *self_closing { "/>".to_owned() } else { ">".to_owned() },
                is_ghost: node.is_implicit,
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
            let mut child_lifted = Vec::new();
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
                    &mut child_ids,
                    &mut child_lifted,
                );
            }
            // A text after the end tag of this element follows it in its parent element; after the end tag of the
            // root element, which has no parent element, it stays in it (where TS puts it)
            let has_parent_element = node
                .parent
                .is_some_and(|parent| matches!(parser_arena.get(parent).kind, NodeKind::Element { .. }));
            for (element, id) in child_lifted {
                if element != parser_id {
                    lifted.push((element, id));
                } else if has_parent_element {
                    set_depth(dom, id, depth);
                    after.push(id);
                } else {
                    set_depth(dom, id, depth + 1);
                    child_ids.push(id);
                }
            }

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
fn valueless_token_span(name: markuplint_html_parser::input::Span) -> markuplint_html_parser::input::Span {
    markuplint_html_parser::input::Span::empty(name.end)
}

fn make_token(source: &str, span: markuplint_html_parser::input::Span) -> markuplint_core::mlast::MLASTToken {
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
/// consumed.
struct TextTags {
    /// `(start, end)` byte offsets of every end tag the parser consumed (the end tag
    /// of an element or an orphaned one), sorted.
    end_tags: Vec<(usize, usize)>,
    /// `(start, end)` byte offsets of the text nodes kept whole.
    kept_whole: Vec<(usize, usize)>,
    /// `(start, end)` byte offsets of the end tags that an element keeps ([`kept_end_tag_span`]), sorted. TS makes
    /// a node of each, so a text that the tree builder made across one is two texts.
    element_end_tags: Vec<(usize, usize, ParserNodeId)>,
}

impl TextTags {
    fn new(parser_arena: &ParserArena) -> Self {
        let mut end_tags: Vec<(usize, usize)> = parser_arena
            .orphaned_end_tags
            .iter()
            .map(|(_, span)| span)
            .chain(parser_arena.iter().filter_map(|(_, node)| node.end_tag_span.as_ref()))
            .map(|span| (span.start.offset, span.end.offset))
            .collect();
        end_tags.sort_unstable();
        end_tags.dedup();
        let mut element_end_tags: Vec<(usize, usize, ParserNodeId)> = parser_arena
            .iter()
            .filter_map(|(id, node)| kept_end_tag_span(node).map(|span| (span.start.offset, span.end.offset, id)))
            .collect();
        element_end_tags.sort_unstable();
        element_end_tags.dedup_by_key(|&mut (start, _, _)| start);
        Self {
            end_tags,
            kept_whole: Vec::new(),
            element_end_tags,
        }
    }

    /// The parts of the text at `start..end` between the end tags of elements that lie in it (TS splits the text at
    /// each, as each is a node of its own), the empty ones left out, each with the element whose end tag is the last
    /// one before it.
    fn segments(&self, start: usize, end: usize) -> Vec<(usize, usize, Option<ParserNodeId>)> {
        let mut segments = Vec::new();
        let mut pos = start;
        let mut closed = None;
        let first = self.element_end_tags.partition_point(|&(s, _, _)| s < start);
        for &(s, e, element) in &self.element_end_tags[first..] {
            if e > end {
                break;
            }
            if s > pos {
                segments.push((pos, s, closed));
            }
            pos = e;
            closed = Some(element);
        }
        if end > pos {
            segments.push((pos, end, closed));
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

    /// Whether the tag at `start..end` lies in a text node kept whole.
    fn is_kept_in_text(&self, start: usize, end: usize) -> bool {
        self.kept_whole.iter().any(|&(s, e)| s <= start && end <= e)
    }
}

fn resolve_links(dom: &mut DomArena, child_ids: &[NodeId], parent_id: NodeId) {
    for (i, &child_id) in child_ids.iter().enumerate() {
        let prev = if i > 0 { Some(child_ids[i - 1]) } else { None };
        let next = child_ids.get(i + 1).copied();

        let grandchild_ids: Vec<NodeId> = dom.get(child_id).map_or_default(|n| n.children().to_vec());

        if let Some(node) = dom.get_mut(child_id)
            && let Some(base) = match node {
                DomNode::Document(_) => None,
                DomNode::Element(d) => Some(&mut d.base),
                DomNode::Text(d) => Some(&mut d.base),
                DomNode::Comment(d) => Some(&mut d.base),
                DomNode::Doctype(d) => Some(&mut d.base),
                DomNode::PSBlock(d) => Some(&mut d.base),
                DomNode::Invalid(d) => Some(&mut d.base),
                DomNode::EndTag(d) => Some(&mut d.base),
            }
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
}
