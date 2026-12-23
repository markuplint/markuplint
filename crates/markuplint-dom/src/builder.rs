//! Path A: builds the arena from an `MLASTDocument` (the MLAST JSON path; see crate root).

use std::collections::{HashMap, HashSet};

use markuplint_core::mlast::{self, MLASTChildNode, MLASTDocument, MLASTNode, NamespaceURI};
use markuplint_core::utf16::ByteIndex;

use crate::arena::{DomArena, NodeId};
use crate::node::{
    CloseTagInfo, CommentData, DoctypeData, DocumentData, DomNode, ElementData, EndTagData, NodeBase, PSBlockData,
    TextData,
};

#[must_use]
pub fn build(doc: &MLASTDocument) -> DomArena {
    let mut arena = DomArena::new();

    // The document root is always id=0.
    let doc_id = arena.push(DomNode::Document(DocumentData {
        id: 0,
        raw: doc.raw.clone(),
        is_fragment: doc.is_fragment,
        unknown_parse_error: doc.unknown_parse_error.clone(),
        children: Vec::new(),
    }));
    debug_assert_eq!(doc_id, 0);

    // `nodeList` is a flat list of ALL nodes — children already appear inside
    // their parent's `childNodes`. We skip nodes that were already inserted
    // (by UUID) when their parent element was converted, and also skip
    // EndTag entries which are structural markers, not real DOM nodes.
    let mut top_level_ids = Vec::new();
    let uuids: HashSet<&str> = doc.node_list.iter().map(ast_node_uuid).collect();
    let mut detached: Vec<(NodeId, &str)> = Vec::new();
    let mut close_tags = close_tags_by_element(doc);
    for ast_node in &doc.node_list {
        if matches!(ast_node, MLASTNode::EndTag(_)) {
            continue;
        }

        let uuid = ast_node_uuid(ast_node);
        if arena.id_by_uuid(uuid).is_some() {
            continue;
        }

        let id = convert_node(ast_node, &mut arena);
        match parent_uuid(ast_node).filter(|parent| uuids.contains(parent)) {
            // Invalid markup in an element: no child node of it (see `convert_child_nodes`), nor of the document
            Some(parent) => detached.push((id, parent)),
            None => top_level_ids.push(id),
        }
    }

    if let Some(DomNode::Document(doc_data)) = arena.get_mut(0) {
        doc_data.children.clone_from(&top_level_ids);
    }

    resolve_parents_and_siblings(&mut arena, &top_level_ids, 0);

    // It still knows the element that it is written in, as in TS (`MLNode#parent`)
    for (id, parent) in detached {
        let parent = arena.id_by_uuid(parent);
        if let Some(base) = arena.get_mut(id).and_then(DomNode::base_mut) {
            base.parent = parent;
        }
    }

    for id in 0..arena.len() {
        if let Some(DomNode::Element(el)) = arena.get_mut(id)
            && let Some(close_tag) = close_tags.remove(el.base.uuid.as_str())
        {
            el.close_tag = Some(close_tag);
        }
    }

    arena.parse_errors.clone_from(&doc.parse_errors);
    convert_offsets_to_bytes(&mut arena, &doc.raw);
    arena.source = Some(doc.raw.clone());

    arena
}

/// The parsers of TypeScript count offsets in UTF-16 code units, and the arena holds byte offsets into its source, as
/// the HTML parser path gives them.
fn convert_offsets_to_bytes(arena: &mut DomArena, source: &str) {
    let index = ByteIndex::new(source);
    if matches!(index, ByteIndex::Ascii) {
        return;
    }
    for node in &mut arena.nodes {
        if let DomNode::Element(el) = node {
            for attr in &mut el.attributes {
                convert_attr(attr, &index);
            }
            if let Some(close_tag) = &mut el.close_tag {
                close_tag.offset = index.get(close_tag.offset);
            }
        }
        if let Some(base) = node.base_mut() {
            base.offset = index.get(base.offset);
        }
    }
    for error in &mut arena.parse_errors {
        error.start_offset = index.get(error.start_offset);
        error.end_offset = index.get(error.end_offset);
    }
}

fn convert_attr(attr: &mut mlast::MLASTAttr, index: &ByteIndex) {
    match attr {
        mlast::MLASTAttr::HTMLAttr(attr) => {
            attr.offset = index.get(attr.offset);
            for token in [
                &mut attr.spaces_before_name,
                &mut attr.name,
                &mut attr.spaces_before_equal,
                &mut attr.equal,
                &mut attr.spaces_after_equal,
                &mut attr.start_quote,
                &mut attr.value,
                &mut attr.end_quote,
            ] {
                token.offset = index.get(token.offset);
            }
        }
        mlast::MLASTAttr::Spread(attr) => attr.offset = index.get(attr.offset),
    }
}

/// The end tag of each element, by the element's uuid. An element learns its end tag through
/// its own `pairNodeUuid`, as TS `MLElement.closeTag` does from `pairNode`; `nodeList` holds
/// every node of the document, nested ones included.
fn close_tags_by_element(doc: &MLASTDocument) -> HashMap<&str, CloseTagInfo> {
    let end_tags: HashMap<&str, &mlast::MLASTElementCloseTag> = doc
        .node_list
        .iter()
        .filter_map(|node| match node {
            MLASTNode::EndTag(et) => Some((et.uuid.as_str(), et)),
            _ => None,
        })
        .collect();

    doc.node_list
        .iter()
        .filter_map(|node| match node {
            MLASTNode::Element(el) => {
                let et = end_tags.get(el.pair_node_uuid.as_deref()?)?;
                Some((
                    el.uuid.as_str(),
                    CloseTagInfo {
                        raw: et.raw.clone(),
                        offset: et.offset,
                        line: et.line,
                        col: et.col,
                    },
                ))
            }
            _ => None,
        })
        .collect()
}

fn convert_node(ast_node: &MLASTNode, arena: &mut DomArena) -> NodeId {
    match ast_node {
        MLASTNode::Element(el) => convert_element(el, arena),
        MLASTNode::EndTag(et) => convert_end_tag(et, arena),
        MLASTNode::Text(t) => convert_text_node(t, arena),
        MLASTNode::Comment(c) => convert_comment_node(c, arena),
        MLASTNode::Doctype(dt) => convert_doctype(dt, arena),
        MLASTNode::PSBlock(ps) => convert_psblock(ps, arena),
        MLASTNode::OmittedTag(ot) => convert_omitted_tag(ot, arena),
        MLASTNode::Invalid(inv) => convert_invalid(inv, arena),
    }
}

/// The children of an element or a block. Some parsers (Vue) list an end tag among them; it is not
/// a node (see [`close_tags_by_element`]), as TS `createNode` has none for an `endtag`. Invalid markup is a node of the
/// document, but no child node of the element that it is in (TS `MLNode#pureChildren`).
fn convert_child_nodes(children: &[MLASTChildNode], arena: &mut DomArena) -> Vec<NodeId> {
    children
        .iter()
        .filter(|child| !matches!(child, MLASTChildNode::EndTag(_) | MLASTChildNode::Invalid(_)))
        .map(|child| convert_child_node(child, arena))
        .collect()
}

/// Convert a child node (same as top-level but uses `MLASTChildNode` enum).
fn convert_child_node(child: &MLASTChildNode, arena: &mut DomArena) -> NodeId {
    match child {
        MLASTChildNode::Element(el) => convert_element(el, arena),
        MLASTChildNode::EndTag(et) => convert_end_tag(et, arena),
        MLASTChildNode::Text(t) => convert_text_node(t, arena),
        MLASTChildNode::Comment(c) => convert_comment_node(c, arena),
        MLASTChildNode::PSBlock(ps) => convert_psblock(ps, arena),
        MLASTChildNode::Invalid(inv) => convert_invalid(inv, arena),
    }
}

#[allow(clippy::too_many_arguments)]
fn make_base(
    id: NodeId,
    uuid: &str,
    raw: &str,
    offset: usize,
    line: u32,
    col: u32,
    node_name: &str,
    depth: u32,
) -> NodeBase {
    NodeBase {
        id,
        uuid: uuid.to_owned(),
        raw: raw.to_owned(),
        offset,
        line,
        col,
        node_name: node_name.to_owned(),
        parent: None,
        children: Vec::new(),
        next_sibling: None,
        prev_sibling: None,
        depth,
    }
}

/// TS `attr.nodeName` is `attr.name`: the name the parser resolved (`potentialName`) — Vue's
/// `:href` is `href`, JSX's `htmlFor` is `for` — else the one as written. The rules read an
/// attribute's `node_name` where the TS rules read `attr.name`, so the DOM calls it by that; the
/// name as written stays in the `name` token.
fn with_resolved_node_name(attr: &mlast::MLASTAttr) -> mlast::MLASTAttr {
    match attr {
        mlast::MLASTAttr::HTMLAttr(html_attr) => {
            let mut html_attr = html_attr.clone();
            if let Some(potential_name) = &html_attr.potential_name {
                html_attr.node_name.clone_from(potential_name);
            }
            mlast::MLASTAttr::HTMLAttr(html_attr)
        }
        mlast::MLASTAttr::Spread(_) => attr.clone(),
    }
}

fn convert_element(el: &mlast::MLASTElement, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::Element(ElementData {
        pretender_context: None,
        base: make_base(
            id,
            &el.uuid,
            &el.raw,
            el.offset,
            el.line,
            el.col,
            &el.node_name,
            el.depth,
        ),
        namespace: el.namespace.clone(),
        element_type: el.element_type.clone(),
        is_fragment: el.is_fragment,
        attributes: el.attributes.iter().map(with_resolved_node_name).collect(),
        // TS `MLElement#hasSpreadAttr`: a spread attribute (`MLAttr#isSpread`: one of the syntax tree, or a
        // directive that the spec says is one) is among the attributes, whatever the parser says in the AST
        has_spread_attr: el.has_spread_attr.unwrap_or(false) || el.attributes.iter().any(mlast::MLASTAttr::is_spread),
        block_behavior: el.block_behavior.clone(),
        rendered_away: el.rendered_away,
        rendered_raw_text: el.rendered_raw_text.clone(),
        slot_target: el.slot_target.clone(),
        is_pass_through_component: el.is_pass_through_component,
        is_native_tag: el.is_native_tag,
        written_name: None,
        pair_node_id: None,
        tag_open_char: el.tag_open_char.clone(),
        tag_close_char: el.tag_close_char.clone(),
        is_ghost: el.is_ghost,
        close_tag: None,
    });
    let pushed_id = arena.push(node);
    debug_assert_eq!(pushed_id, id);

    let child_ids = convert_child_nodes(&el.child_nodes, arena);

    if let Some(DomNode::Element(data)) = arena.get_mut(id) {
        data.base.children = child_ids;
    }

    id
}

fn convert_end_tag(et: &mlast::MLASTElementCloseTag, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::EndTag(EndTagData {
        base: make_base(
            id,
            &et.uuid,
            &et.raw,
            et.offset,
            et.line,
            et.col,
            &et.node_name,
            et.depth,
        ),
    });
    arena.push(node)
}

fn convert_text_node(t: &mlast::MLASTText, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::Text(TextData {
        base: make_base(id, &t.uuid, &t.raw, t.offset, t.line, t.col, &t.node_name, t.depth),
        is_bogus: false,
    });
    let id = arena.push(node);
    if let Some(data) = &t.data {
        arena.text_data.insert(id, data.clone());
    }
    id
}

fn convert_comment_node(c: &mlast::MLASTComment, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::Comment(CommentData {
        base: make_base(id, &c.uuid, &c.raw, c.offset, c.line, c.col, &c.node_name, c.depth),
        is_bogus: c.is_bogus,
    });
    arena.push(node)
}

fn convert_doctype(dt: &mlast::MLASTDoctype, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::Doctype(DoctypeData {
        base: make_base(
            id,
            &dt.uuid,
            &dt.raw,
            dt.offset,
            dt.line,
            dt.col,
            &dt.node_name,
            dt.depth,
        ),
        name: dt.name.clone(),
        public_id: dt.public_id.clone(),
        system_id: dt.system_id.clone(),
    });
    arena.push(node)
}

fn convert_psblock(ps: &mlast::MLASTPSBlock, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::PSBlock(PSBlockData {
        base: make_base(
            id,
            &ps.uuid,
            &ps.raw,
            ps.offset,
            ps.line,
            ps.col,
            &ps.node_name,
            ps.depth,
        ),
        is_fragment: ps.is_fragment,
        block_behavior: ps.block_behavior.clone(),
        is_bogus: ps.is_bogus,
    });
    let pushed_id = arena.push(node);
    debug_assert_eq!(pushed_id, id);

    let child_ids = convert_child_nodes(&ps.child_nodes, arena);

    if let Some(DomNode::PSBlock(data)) = arena.get_mut(id) {
        data.base.children = child_ids;
    }

    id
}

fn convert_omitted_tag(ot: &mlast::MLASTOmittedTag, arena: &mut DomArena) -> NodeId {
    let id = arena.len();
    let node = DomNode::Element(ElementData {
        pretender_context: None,
        base: make_base(
            id,
            &ot.uuid,
            &ot.raw,
            ot.offset,
            ot.line,
            ot.col,
            &ot.node_name,
            ot.depth,
        ),
        namespace: NamespaceURI::XHTML,
        element_type: markuplint_core::mlast::ElementType::Html,
        is_fragment: false,
        attributes: Vec::new(),
        has_spread_attr: false,
        block_behavior: None,
        rendered_away: None,
        rendered_raw_text: None,
        slot_target: None,
        is_pass_through_component: false,
        is_native_tag: None,
        written_name: None,
        pair_node_id: None,
        tag_open_char: String::new(),
        tag_close_char: String::new(),
        is_ghost: true,
        close_tag: None,
    });
    arena.push(node)
}

fn convert_invalid(inv: &mlast::MLASTInvalid, arena: &mut DomArena) -> NodeId {
    // TS `createNode`: a start tag is an element (`x-invalid`), and anything else a bogus text
    if inv.kind.as_deref() == Some("starttag") {
        let id = arena.len();
        let node = DomNode::Element(ElementData {
            pretender_context: None,
            base: make_base(
                id,
                &inv.uuid,
                &inv.raw,
                inv.offset,
                inv.line,
                inv.col,
                "x-invalid",
                inv.depth,
            ),
            namespace: NamespaceURI::XHTML,
            element_type: markuplint_core::mlast::ElementType::WebComponent,
            is_fragment: false,
            attributes: Vec::new(),
            has_spread_attr: false,
            block_behavior: None,
            rendered_away: None,
            rendered_raw_text: None,
            slot_target: None,
            is_pass_through_component: false,
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: String::new(),
            tag_close_char: String::new(),
            is_ghost: false,
            close_tag: None,
        });
        arena.push(node)
    } else {
        let id = arena.len();
        let node = DomNode::Text(TextData {
            base: make_base(
                id, &inv.uuid, &inv.raw, inv.offset, inv.line, inv.col, "#text", inv.depth,
            ),
            is_bogus: inv.is_bogus,
        });
        arena.push(node)
    }
}

fn parent_uuid(node: &MLASTNode) -> Option<&str> {
    match node {
        MLASTNode::Element(el) => el.parent_node_uuid.as_deref(),
        MLASTNode::EndTag(et) => et.parent_node_uuid.as_deref(),
        MLASTNode::Text(t) => t.parent_node_uuid.as_deref(),
        MLASTNode::Comment(c) => c.parent_node_uuid.as_deref(),
        MLASTNode::PSBlock(ps) => ps.parent_node_uuid.as_deref(),
        MLASTNode::OmittedTag(ot) => ot.parent_node_uuid.as_deref(),
        MLASTNode::Invalid(inv) => inv.parent_node_uuid.as_deref(),
        MLASTNode::Doctype(_) => None,
    }
}

fn ast_node_uuid(node: &MLASTNode) -> &str {
    match node {
        MLASTNode::Element(el) => &el.uuid,
        MLASTNode::EndTag(et) => &et.uuid,
        MLASTNode::Text(t) => &t.uuid,
        MLASTNode::Comment(c) => &c.uuid,
        MLASTNode::Doctype(dt) => &dt.uuid,
        MLASTNode::PSBlock(ps) => &ps.uuid,
        MLASTNode::OmittedTag(ot) => &ot.uuid,
        MLASTNode::Invalid(inv) => &inv.uuid,
    }
}

fn resolve_parents_and_siblings(arena: &mut DomArena, child_ids: &[NodeId], parent_id: NodeId) {
    for (i, &child_id) in child_ids.iter().enumerate() {
        let prev = if i > 0 { Some(child_ids[i - 1]) } else { None };
        let next = child_ids.get(i + 1).copied();

        // Collect grandchild IDs before mutating.
        let grandchild_ids: Vec<NodeId> = arena.get(child_id).map_or_default(|n| n.children().to_vec());

        if let Some(node) = arena.get_mut(child_id)
            && let Some(base) = node.base_mut()
        {
            base.parent = Some(parent_id);
            base.prev_sibling = prev;
            base.next_sibling = next;
        }

        if !grandchild_ids.is_empty() {
            resolve_parents_and_siblings(arena, &grandchild_ids, child_id);
        }
    }
}

/// # Errors
///
/// Returns an error if the JSON cannot be parsed as an `MLASTDocument`, or it is nested more than
/// [`markuplint_core::mlast::MAX_JSON_DEPTH`] levels: a document that deep is refused before it is read, as the
/// native stack does not survive it.
pub fn build_from_json(json: &str) -> Result<DomArena, markuplint_core::ParseError> {
    // An element is two levels of JSON (the node and its `childNodes`), so the default limit of 128 refuses a
    // document that is nested 64 elements deep, which the rules can judge. `parse_mlast_deep` reads up to
    // `MAX_JSON_DEPTH` levels (about 256 elements), and refuses what is deeper than a native stack survives
    let doc = markuplint_core::mlast::parse_mlast_deep(json)?;
    // A second read of the same text, for three fields next to the nodes. It skips every node
    // without building one, which costs far less than the pass above, and keeps `MLASTDocument`
    // as the TS type is; folding them into one struct would buffer the whole document (`flatten`).
    let settings = markuplint_core::mlast::parse_document_settings(json)?;
    let mut arena = build(&doc);
    arena.set_settings(settings);
    Ok(arena)
}
