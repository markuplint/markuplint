//! MLDOM builder and traversal tests.

use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::NodeId;
use markuplint_dom::builder;
use markuplint_dom::node::DomNode;

fn load_fixture(name: &str) -> String {
    let path = format!(
        "{}/tests/fixtures/{}.json",
        env!("CARGO_MANIFEST_DIR").replace("markuplint-dom", "markuplint-core"),
        name
    );
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("Failed to read fixture {path}: {e}"))
}

fn build_from_fixture(name: &str) -> markuplint_dom::arena::DomArena {
    let json = load_fixture(name);
    builder::build_from_json(&json).expect("Failed to build DOM")
}

// --- Empty document ---

#[test]
fn empty_document_has_only_root() {
    let arena = build_from_fixture("empty-document");
    // Document root + no children
    assert_eq!(arena.len(), 1);
    assert!(matches!(arena.get(0), Some(DomNode::Document(_))));
    assert!(arena.children_of(0).unwrap().is_empty());
}

// --- Single element ---

#[test]
fn simple_document_structure() {
    let arena = build_from_fixture("simple");
    // Should have Document + some nodes
    assert!(arena.len() > 1);

    // Document root
    let doc = arena.document().unwrap();
    assert!(matches!(doc, DomNode::Document(_)));

    // First child should be an element (div)
    let children = arena.children_of(0).unwrap();
    assert!(!children.is_empty());

    // Find the div element
    let div = arena.elements().find(|(_, el)| el.base.node_name == "div");
    assert!(div.is_some(), "Expected a <div> element");
}

// --- Nested elements ---

#[test]
fn nested_parent_child_links() {
    let arena = build_from_fixture("nested");

    // Find div and span
    let div = arena.elements().find(|(_, el)| el.base.node_name == "div");
    let span = arena.elements().find(|(_, el)| el.base.node_name == "span");
    assert!(div.is_some(), "Expected <div>");
    assert!(span.is_some(), "Expected <span>");

    let (div_id, _) = div.unwrap();
    let (span_id, _) = span.unwrap();

    // span's parent should be div
    let span_parent = arena.parent(span_id);
    assert!(span_parent.is_some());
    assert_eq!(span_parent.unwrap().id(), div_id);

    // div should have span as child
    let div_children = arena.children_of(div_id).unwrap();
    assert!(div_children.contains(&span_id));
}

// --- Sibling links ---

#[test]
fn sibling_links() {
    let arena = build_from_fixture("multiple-elements");

    // Find all <p> elements
    let ps: Vec<(NodeId, _)> = arena.elements().filter(|(_, el)| el.base.node_name == "p").collect();
    assert!(ps.len() >= 3, "Expected at least 3 <p> elements");

    // Check next/prev sibling links between top-level nodes
    let doc_children = arena.children_of(0).unwrap();
    if doc_children.len() >= 2 {
        let first = doc_children[0];
        let second = doc_children[1];
        assert_eq!(arena.next_sibling(first).map(|n| n.id()), Some(second));
        assert_eq!(arena.prev_sibling(second).map(|n| n.id()), Some(first));
    }
}

// --- Root parent is None ---

#[test]
fn root_has_no_parent() {
    let arena = build_from_fixture("simple");
    assert!(arena.parent(0).is_none());
}

// --- Leaf children are empty ---

#[test]
fn leaf_has_no_children() {
    let arena = build_from_fixture("simple");
    // Find a text node
    let text_node = arena.descendants(0).find(|n| matches!(n, DomNode::Text(_)));
    if let Some(text) = text_node {
        assert!(text.children().is_empty());
    }
}

// --- Invalid NodeId ---

#[test]
fn invalid_node_id_returns_none() {
    let arena = build_from_fixture("simple");
    assert!(arena.get(999_999).is_none());
}

// --- Nonexistent UUID ---

#[test]
fn nonexistent_uuid_returns_none() {
    let arena = build_from_fixture("simple");
    assert!(arena.get_by_uuid("nonexistent-uuid").is_none());
}

// --- UUID lookup ---

#[test]
fn uuid_lookup_works() {
    let arena = build_from_fixture("simple");
    // All non-Document nodes should have UUIDs that resolve
    for node in arena.descendants(0) {
        if let Some(uuid) = node.uuid() {
            let found = arena.get_by_uuid(uuid);
            assert!(found.is_some(), "UUID {uuid} not found in arena");
            assert_eq!(found.unwrap().id(), node.id());
        }
    }
}

// --- Ancestors iterator ---

#[test]
fn ancestors_terminate_at_root() {
    let arena = build_from_fixture("nested");

    // Find the deepest text node
    let text = arena.descendants(0).find(|n| matches!(n, DomNode::Text(_)));
    if let Some(text_node) = text {
        let ancestor_count = arena.ancestors(text_node.id()).count();
        // Should have at least Document > div > span > text (3 ancestors for text)
        assert!(
            ancestor_count >= 1,
            "Expected at least 1 ancestor, got {ancestor_count}"
        );

        // Last ancestor should be Document
        let last = arena.ancestors(text_node.id()).last();
        assert!(matches!(last, Some(DomNode::Document(_))));
    }
}

// --- Descendants iterator (document order) ---

#[test]
fn descendants_document_order() {
    let arena = build_from_fixture("nested");
    let descendants: Vec<_> = arena.descendants(0).collect();
    // Should visit nodes in depth-first pre-order
    assert!(!descendants.is_empty());

    // First descendant should be the first child of document
    let first_child_id = arena.children_of(0).unwrap()[0];
    assert_eq!(descendants[0].id(), first_child_id);
}

// --- Elements iterator ---

#[test]
fn elements_iterator() {
    let arena = build_from_fixture("multiple-elements");
    let elements: Vec<_> = arena.elements().collect();
    assert!(elements.len() >= 3, "Expected at least 3 elements");
}

// --- Doctype node ---

#[test]
fn doctype_node_in_dom() {
    let arena = build_from_fixture("doctype");
    let has_doctype = arena.descendants(0).any(|n| matches!(n, DomNode::Doctype(_)));
    assert!(has_doctype, "Expected a doctype node in DOM");
}

// --- Comment node ---

#[test]
fn comment_node_in_dom() {
    let arena = build_from_fixture("comment");
    let has_comment = arena.descendants(0).any(|n| matches!(n, DomNode::Comment(_)));
    assert!(has_comment, "Expected a comment node in DOM");
}

// --- Deep nesting ---

/// Generate a minimal MLAST JSON document with `depth` levels of nested `<div>` elements.
/// The innermost element contains a text node "leaf".
/// This produces deeply nested `childNodes` that exercise serde's recursion limit.
fn generate_deep_nested_json(depth: u32) -> String {
    use std::fmt::Write;

    let mut json = String::with_capacity(depth as usize * 512);

    let raw_html = format!(
        "{}leaf{}",
        "<div>".repeat(depth as usize),
        "</div>".repeat(depth as usize)
    );

    write!(json, r#"{{"raw":"{}","nodeList":["#, raw_html).unwrap();

    for i in 0..depth {
        if i > 0 {
            json.push(',');
        }
        let parent = if i == 0 {
            "null".to_owned()
        } else {
            format!(r#""el-{}""#, i - 1)
        };
        write!(
            json,
            r#"{{"type":"starttag","uuid":"el-{i}","raw":"<div>","offset":{offset},"line":1,"col":{col},"nodeName":"div","depth":{i},"namespace":"http://www.w3.org/1999/xhtml","elementType":"html","isFragment":false,"attributes":[],"childNodes":[],"blockBehavior":null,"pairNodeUuid":"end-{i}","tagOpenChar":"<","tagCloseChar":">","isGhost":false,"parentNodeUuid":{parent}}}"#,
            offset = i * 5,
            col = i * 5 + 1,
        )
        .unwrap();
    }

    let text_offset = depth * 5;
    write!(
        json,
        r##",{{"type":"text","uuid":"txt","raw":"leaf","offset":{text_offset},"line":1,"col":{col},"nodeName":"#text","depth":{depth},"parentNodeUuid":"el-{parent}"}}"##,
        col = text_offset + 1,
        parent = depth - 1,
    )
    .unwrap();

    for i in (0..depth).rev() {
        let end_offset = text_offset + 4 + (depth - 1 - i) * 6;
        let parent = if i == 0 {
            "null".to_owned()
        } else {
            format!(r#""el-{}""#, i - 1)
        };
        write!(
            json,
            r#",{{"type":"endtag","uuid":"end-{i}","raw":"</div>","offset":{end_offset},"line":1,"col":{col},"nodeName":"div","depth":{i},"pairNodeUuid":"el-{i}","tagOpenChar":"</","tagCloseChar":">","parentNodeUuid":{parent}}}"#,
            col = end_offset + 1,
        )
        .unwrap();
    }

    json.push_str(r#"],"isFragment":true}"#);

    let mut doc: serde_json::Value = serde_json::from_str(&json).unwrap();
    let node_list = doc["nodeList"].as_array().unwrap().clone();

    let mut starttags: Vec<serde_json::Value> = node_list.iter().filter(|n| n["type"] == "starttag").cloned().collect();
    let text_node: serde_json::Value = node_list.iter().find(|n| n["type"] == "text").cloned().unwrap();

    let mut inner_child = text_node;
    for i in (0..starttags.len()).rev() {
        starttags[i]["childNodes"] = serde_json::json!([inner_child]);
        inner_child = starttags[i].clone();
    }

    let node_list_mut = doc["nodeList"].as_array_mut().unwrap();
    node_list_mut[0] = inner_child;

    serde_json::to_string(&doc).unwrap()
}

#[test]
fn deep_nesting_builds_successfully() {
    let json = generate_deep_nested_json(130);
    let doc = markuplint_core::mlast::parse_mlast_deep(&json).expect("Failed to parse deep JSON");
    let arena = builder::build(&doc);
    // 130 elements + 1 text + 1 document root = 132 nodes
    assert!(arena.len() > 130, "Expected many nodes for deep nesting");
}

// --- OmittedTag (ghost element) ---

#[test]
fn omitted_tag_is_ghost_element() {
    use markuplint_core::mlast::{MLASTDocument, MLASTNode, MLASTOmittedTag};

    let doc = MLASTDocument {
        node_list: vec![MLASTNode::OmittedTag(MLASTOmittedTag {
            uuid: "omitted-1".to_owned(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
            node_name: "tbody".to_owned(),
            depth: 1,
            parent_node_uuid: None,
        })],
        raw: String::new(),
        is_fragment: false,
        unknown_parse_error: None,
        parse_errors: Vec::new(),
    };
    let arena = builder::build(&doc);

    let (_, el) = arena.elements().next().expect("should have one element");
    assert_eq!(el.base.node_name, "tbody");
    assert!(el.is_ghost, "OmittedTag should produce is_ghost = true");
    assert!(el.attributes.is_empty());
}

// --- Invalid node with kind=starttag ---

#[test]
fn invalid_starttag_becomes_element() {
    use markuplint_core::mlast::{MLASTDocument, MLASTInvalid, MLASTNode};

    let doc = MLASTDocument {
        node_list: vec![MLASTNode::Invalid(MLASTInvalid {
            uuid: "invalid-1".to_owned(),
            raw: "<bad>".to_owned(),
            offset: 0,
            line: 1,
            col: 1,
            node_name: "#invalid".to_owned(),
            depth: 1,
            kind: Some("starttag".to_owned()),
            is_bogus: false,
            parent_node_uuid: None,
        })],
        raw: String::new(),
        is_fragment: false,
        unknown_parse_error: None,
        parse_errors: Vec::new(),
    };
    let arena = builder::build(&doc);

    let (_, el) = arena.elements().next().expect("should have one element");
    assert_eq!(el.base.node_name, "x-invalid");
    assert!(!el.is_ghost);
}

// --- Invalid node without starttag ---

#[test]
fn invalid_non_starttag_becomes_text_node() {
    use markuplint_core::mlast::{MLASTDocument, MLASTInvalid, MLASTNode};

    let doc = MLASTDocument {
        node_list: vec![MLASTNode::Invalid(MLASTInvalid {
            uuid: "invalid-2".to_owned(),
            raw: "garbage".to_owned(),
            offset: 0,
            line: 1,
            col: 1,
            node_name: "#invalid".to_owned(),
            depth: 1,
            kind: Some("other".to_owned()),
            is_bogus: false,
            parent_node_uuid: None,
        })],
        raw: String::new(),
        is_fragment: false,
        unknown_parse_error: None,
        parse_errors: Vec::new(),
    };
    let arena = builder::build(&doc);

    assert!(matches!(arena.get(1), Some(DomNode::Text(text)) if text.base.raw == "garbage"));
    // No elements should exist
    assert_eq!(arena.elements().count(), 0);
}

// --- Source location is preserved ---

#[test]
fn source_location_preserved() {
    let arena = build_from_fixture("simple");
    let (_, div) = arena
        .elements()
        .find(|(_, el)| el.base.node_name == "div")
        .expect("Expected <div>");

    assert!(div.base.line >= 1, "line should be at least 1");
    assert!(div.base.col >= 1, "col should be at least 1");
    assert_eq!(div.base.offset, 0, "first element offset should be 0");
    // MLAST parser sets top-level element depth to 0
    assert_eq!(div.base.depth, 0, "top-level element depth should be 0");
}

// --- Ancestor strict bottom-up order ---

#[test]
fn ancestors_are_strictly_bottom_up() {
    let arena = build_from_fixture("nested");

    // Find the text node inside span
    let text = arena
        .descendants(0)
        .find(|n| matches!(n, DomNode::Text(t) if t.base.raw == "text"))
        .expect("Expected text node");

    let ancestors: Vec<_> = arena.ancestors(text.id()).collect();

    // Each ancestor[i] must be the parent of ancestor[i-1]
    for i in 1..ancestors.len() {
        let parent = arena.parent(ancestors[i - 1].id());
        assert_eq!(
            parent.map(|p| p.id()),
            Some(ancestors[i].id()),
            "ancestors[{i}] should be parent of ancestors[{}]",
            i - 1
        );
    }
}

// --- Insta snapshot for simple document tree ---

#[test]
fn snapshot_simple_tree() {
    let arena = build_from_fixture("simple");
    let mut output = String::new();
    format_tree(&arena, 0, 0, &mut output);
    insta::assert_snapshot!(output);
}

fn format_tree(arena: &markuplint_dom::arena::DomArena, id: NodeId, indent: usize, output: &mut String) {
    let Some(node) = arena.get(id) else { return };
    let prefix = "  ".repeat(indent);
    match node {
        DomNode::Document(_) => output.push_str(&format!("{prefix}Document\n")),
        DomNode::Element(d) => output.push_str(&format!("{prefix}Element({})\n", d.base.node_name)),
        DomNode::Text(d) => {
            let raw = d.base.raw.replace('\n', "\\n");
            output.push_str(&format!("{prefix}Text({raw})\n"));
        }
        DomNode::Comment(d) => output.push_str(&format!("{prefix}Comment({})\n", d.base.raw)),
        DomNode::Doctype(d) => output.push_str(&format!("{prefix}Doctype({})\n", d.name)),
        DomNode::PSBlock(d) => output.push_str(&format!("{prefix}PSBlock({})\n", d.base.node_name)),
        DomNode::EndTag(d) => output.push_str(&format!("{prefix}EndTag({})\n", d.base.node_name)),
    }
    for &child_id in node.children() {
        format_tree(arena, child_id, indent + 1, output);
    }
}

// --- End tag pairing and document settings ---

#[test]
fn element_knows_its_end_tag_from_the_pair_uuid() {
    let arena = build_from_fixture("simple");
    let (_, div) = arena.elements().next().unwrap();
    let close_tag = div.close_tag.as_ref().expect("the end tag the element is paired with");
    assert_eq!(close_tag.raw, "</div>");
    assert_eq!(close_tag.offset, 21);
    assert_eq!((close_tag.line, close_tag.col), (1, 22));
}

#[test]
fn element_without_an_end_tag_has_none() {
    let json = load_fixture("simple").replace(r#""pairNodeUuid": "5ff079ff","#, r#""pairNodeUuid": null,"#);
    let arena = builder::build_from_json(&json).unwrap();
    let (_, div) = arena.elements().next().unwrap();
    assert!(div.close_tag.is_none());
}

/// Parsers such as Vue's list an end tag among the child nodes of the element that holds it.
/// TS `createNode` has no node for an `endtag`, and the children of an element skip them, so the
/// DOM has none; the element knows its end tag only as `close_tag`.
#[test]
fn end_tag_among_the_child_nodes_is_not_a_node() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    let end_tag = value["nodeList"][2].clone();
    value["nodeList"][0]["childNodes"].as_array_mut().unwrap().push(end_tag);
    let arena = builder::build_from_json(&value.to_string()).unwrap();

    let (div_id, div) = arena.elements().next().unwrap();
    assert_eq!(arena.children_of(div_id).unwrap().len(), 1, "only the text");
    assert!(div.close_tag.is_some());
    assert!((0..arena.len()).all(|id| !matches!(arena.get(id), Some(DomNode::EndTag(_)))));
}

/// TS `childNodes` reads through a block with an `each` or `end` behavior (Svelte's `{#each}`
/// and `{/each}`) to the nodes inside it, while the pure child nodes keep the blocks.
#[test]
fn child_nodes_read_through_each_blocks() {
    let arena = build_from_fixture("svelte-each-block");
    let (main_id, _) = arena.elements().next().unwrap();

    let names = |ids: Vec<NodeId>| -> Vec<String> {
        ids.into_iter()
            .map(|id| arena.get(id).unwrap().base().unwrap().node_name.clone())
            .collect()
    };
    assert_eq!(names(arena.pure_children_of(main_id)), ["#ps:each", "#ps:/each"]);
    assert_eq!(names(arena.child_nodes(main_id)), ["li"]);
}

/// TS `getAttrValue()` compares `attr.name`, the name the parser resolved, and answers with
/// `attr.value`, the value it resolved: JSX's `htmlFor` is `for`.
#[test]
fn attribute_lookup_goes_by_the_resolved_name_and_value() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    let attr = &mut value["nodeList"][0]["attributes"][0];
    attr["potentialName"] = "id".into();
    attr["potentialValue"] = "resolved".into();
    let arena = builder::build_from_json(&value.to_string()).unwrap();
    let (_, div) = arena.elements().next().unwrap();

    assert_eq!(
        markuplint_dom::helpers::get_attr_value_from_el(div, "id"),
        Some("resolved")
    );
    assert_eq!(
        markuplint_dom::helpers::get_attr_value_from_el(div, "ID"),
        Some("resolved")
    );
    assert_eq!(markuplint_dom::helpers::get_attr_value_from_el(div, "class"), None);
}

/// TS `attr.nodeName` is `attr.name`, the name the parser resolved, so that is what the DOM
/// calls the attribute; the name as written stays in the `name` token.
#[test]
fn attribute_node_name_is_the_resolved_name() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    value["nodeList"][0]["attributes"][0]["potentialName"] = "id".into();
    let arena = builder::build_from_json(&value.to_string()).unwrap();
    let (_, div) = arena.elements().next().unwrap();
    let markuplint_core::mlast::MLASTAttr::HTMLAttr(attr) = &div.attributes[0] else {
        panic!("an HTML attribute");
    };
    assert_eq!(attr.node_name, "id");
    assert_eq!(attr.name.raw, "class");

    // Without a resolved name the name as written stays.
    let arena = build_from_fixture("simple");
    let (_, div) = arena.elements().next().unwrap();
    let markuplint_core::mlast::MLASTAttr::HTMLAttr(attr) = &div.attributes[0] else {
        panic!("an HTML attribute");
    };
    assert_eq!(attr.node_name, "class");
}

#[test]
fn an_unknown_end_tag_type_is_an_error() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    value["endTag"] = "bogus".into();
    assert!(builder::build_from_json(&value.to_string()).is_err());
}

#[test]
fn document_settings_default_to_those_of_html() {
    let arena = build_from_fixture("simple");
    assert_eq!(arena.settings(), markuplint_core::mlast::DocumentSettings::default());
}

#[test]
fn document_settings_are_read_from_the_json() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    let object = value.as_object_mut().unwrap();
    object.insert("endTag".into(), "never".into());
    object.insert("booleanish".into(), true.into());
    object.insert("tagNameCaseSensitive".into(), true.into());
    let json = value.to_string();
    let settings = builder::build_from_json(&json).unwrap().settings();
    assert_eq!(settings.end_tag, markuplint_core::mlast::EndTagType::Never);
    assert!(settings.booleanish);
    assert!(settings.tag_name_case_sensitive);
}

#[test]
fn document_settings_read_attr_name_case_sensitive_from_the_json() {
    let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
    value
        .as_object_mut()
        .unwrap()
        .insert("attrNameCaseSensitive".into(), true.into());
    let settings = builder::build_from_json(&value.to_string()).unwrap().settings();
    assert!(settings.attr_name_case_sensitive);
    assert!(!settings.tag_name_case_sensitive);
}

#[test]
fn document_settings_read_the_attr_name_route_and_the_component_name_variants_from_the_json() {
    use markuplint_core::mlast::AttrNameRoute;

    let read = |route: Option<&str>, variants: Option<bool>| {
        let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
        let object = value.as_object_mut().unwrap();
        if let Some(route) = route {
            object.insert("attrNameRoute".into(), route.into());
        }
        if let Some(variants) = variants {
            object.insert("componentNameVariants".into(), variants.into());
        }
        builder::build_from_json(&value.to_string()).unwrap().settings()
    };

    let absent = read(None, None);
    assert_eq!(absent.attr_name_route, AttrNameRoute::HtmlParser);
    assert!(!absent.component_name_variants);
    assert_eq!(
        read(Some("html-parser"), None).attr_name_route,
        AttrNameRoute::HtmlParser
    );
    assert_eq!(read(Some("dom-api"), None).attr_name_route, AttrNameRoute::DomApi);
    assert_eq!(
        read(Some("dom-api-when-dynamic"), None).attr_name_route,
        AttrNameRoute::DomApiWhenDynamic
    );
    assert!(read(None, Some(true)).component_name_variants);
}

#[test]
fn document_settings_read_the_slot_element_from_the_json() {
    use markuplint_core::mlast::SlotElement;

    let read = |slot_element: Option<&str>| {
        let mut value: serde_json::Value = serde_json::from_str(&load_fixture("simple")).unwrap();
        if let Some(slot_element) = slot_element {
            value
                .as_object_mut()
                .unwrap()
                .insert("slotElement".into(), slot_element.into());
        }
        builder::build_from_json(&value.to_string())
            .unwrap()
            .settings()
            .slot_element
    };

    assert_eq!(read(None), SlotElement::Html);
    assert_eq!(read(Some("html")), SlotElement::Html);
    assert_eq!(read(Some("framework")), SlotElement::Framework);
}

// --- Deeply nested document ---

/// `<div>` nested `depth` elements deep, as a framework parser's AST nests it: an element is two levels of JSON, the node
/// and its `childNodes`.
fn nested_divs(depth: usize) -> String {
    let mut inner = serde_json::json!([]);
    for level in (0..depth).rev() {
        inner = serde_json::json!([{
            "type": "starttag", "uuid": format!("el-{level}"), "raw": "<div>", "offset": level * 5, "line": 1,
            "col": level * 5 + 1, "nodeName": "div", "depth": level,
            "namespace": "http://www.w3.org/1999/xhtml", "elementType": "html", "isFragment": false,
            "attributes": [], "childNodes": inner, "blockBehavior": null, "pairNodeUuid": null,
            "tagOpenChar": "<", "tagCloseChar": ">", "isGhost": false, "parentNodeUuid": null
        }]);
    }
    serde_json::json!({ "raw": "", "nodeList": inner, "isFragment": true }).to_string()
}

/// The default recursion limit of `serde_json` is 128 levels, which is 64 elements deep: a document that the rules
/// can judge is not refused by how deep it is. The thread has the stack that a debug build needs (about 12 KB per
/// element), which the test thread of 2 MB may lack on a platform whose frames are larger.
#[test]
fn v6_build_from_json_reads_a_document_nested_deeper_than_the_default_limit() {
    let count = std::thread::Builder::new()
        .stack_size(32 << 20)
        .spawn(|| {
            builder::build_from_json(&nested_divs(100))
                .expect("Failed to build a deeply nested DOM")
                .elements()
                .count()
        })
        .unwrap()
        .join()
        .unwrap();
    assert_eq!(count, 100);
}

/// The document and its `nodeList` are two levels, and each element is two more: 255 elements are 512 levels, which
/// `MAX_JSON_DEPTH` allows, and one more is refused instead of overflowing the stack. The thread has the stack that
/// a debug build needs for the deepest document (about 12 KB per element), which the test thread of 2 MB lacks.
#[test]
fn v6_build_from_json_reads_a_document_up_to_the_limit_and_refuses_a_deeper_one() {
    let deepest = (markuplint_core::mlast::MAX_JSON_DEPTH - 2) / 2;
    let (built, refused) = std::thread::Builder::new()
        .stack_size(32 << 20)
        .spawn(move || {
            let built = builder::build_from_json(&nested_divs(deepest)).map(|arena| arena.elements().count());
            let refused = builder::build_from_json(&nested_divs(deepest + 1)).map(|_| ());
            (built, refused)
        })
        .unwrap()
        .join()
        .unwrap();
    assert_eq!(built.expect("Failed to build a document at the limit"), deepest);
    let error = refused.unwrap_err();
    assert!(error.to_string().contains("nested too deeply"), "{error}");
}

// --- Offsets ---

/// The offsets of an MLAST count UTF-16 code units; those of the DOM are bytes, so that a slice of the source at them is
/// the raw source of the node.
#[test]
fn offsets_are_converted_to_bytes() {
    let raw = "\u{65e5}\u{1f600}<p>a</p>";
    let base = |uuid: &str, raw: &str, offset: usize| serde_json::json!({ "uuid": uuid, "raw": raw, "offset": offset, "line": 1, "col": offset + 1 });
    let mut p = base("p", "<p>", 3);
    p.as_object_mut().unwrap().extend(
        serde_json::json!({
            "type": "starttag", "nodeName": "p", "depth": 0, "parentNodeUuid": null, "elementType": "html",
            "namespace": "http://www.w3.org/1999/xhtml", "attributes": [], "childNodes": [], "blockBehavior": null,
            "pairNodeUuid": null, "tagOpenChar": "<", "tagCloseChar": ">", "isGhost": false, "isFragment": false
        })
        .as_object()
        .unwrap()
        .clone(),
    );
    let json = serde_json::json!({
        "raw": raw, "isFragment": true, "nodeList": [p],
        "parseErrors": [{
            "code": "x", "raw": "a", "startOffset": 6, "startLine": 1, "startCol": 7,
            "endOffset": 7, "endLine": 1, "endCol": 8
        }]
    });
    let arena = builder::build_from_json(&json.to_string()).unwrap();
    let (_, el) = arena.elements().next().unwrap();
    assert_eq!(el.base.offset, 7);
    assert_eq!(&raw[el.base.offset..el.base.offset + 3], "<p>");
    let error = &arena.parse_errors()[0];
    assert_eq!((error.start_offset, error.end_offset, error.start_col), (10, 11, 7));
}

/// The offsets inside a start tag, and that of the end tag, which only `nodeList` has.
#[test]
fn offsets_of_attributes_and_end_tags_are_converted_to_bytes() {
    let raw = "\u{65e5}<p a=\"\u{e9}\" {b}></p>";
    let token = |raw: &str, offset: usize| serde_json::json!({ "uuid": format!("t{offset}"), "raw": raw, "offset": offset, "line": 1, "col": offset + 1 });
    let attributes = serde_json::json!([
        {
            "type": "attr", "uuid": "a", "raw": "a=\"\u{e9}\"", "offset": 4, "line": 1, "col": 5, "nodeName": "a",
            "spacesBeforeName": token(" ", 3), "name": token("a", 4), "spacesBeforeEqual": token("", 5),
            "equal": token("=", 5), "spacesAfterEqual": token("", 6), "startQuote": token("\"", 6),
            "value": token("\u{e9}", 7), "endQuote": token("\"", 8), "isDuplicatable": false
        },
        { "type": "spread", "uuid": "b", "raw": "{b}", "offset": 10, "line": 1, "col": 11, "nodeName": "#spread" }
    ]);
    let start = serde_json::json!({
        "uuid": "p", "raw": "<p a=\"\u{e9}\" {b}>", "offset": 1, "line": 1, "col": 2,
        "type": "starttag", "nodeName": "p", "depth": 0, "parentNodeUuid": null, "elementType": "html",
        "namespace": "http://www.w3.org/1999/xhtml", "childNodes": [], "blockBehavior": null, "pairNodeUuid": "e",
        "tagOpenChar": "<", "tagCloseChar": ">", "isGhost": false, "isFragment": false, "attributes": attributes
    });
    let end = serde_json::json!({
        "uuid": "e", "raw": "</p>", "offset": 14, "line": 1, "col": 15, "type": "endtag", "nodeName": "p",
        "depth": 0, "parentNodeUuid": null, "elementType": "html", "namespace": "http://www.w3.org/1999/xhtml",
        "attributes": [], "blockBehavior": null, "pairNodeUuid": "p", "tagOpenChar": "</", "tagCloseChar": ">"
    });
    let json = serde_json::json!({ "raw": raw, "isFragment": true, "nodeList": [start, end] });
    let arena = builder::build_from_json(&json.to_string()).unwrap();
    assert_eq!(arena.source(), Some(raw));
    let (_, el) = arena.elements().next().unwrap();
    let at = |offset: usize, expected: &str| assert_eq!(&raw[offset..offset + expected.len()], expected);
    at(el.close_tag.as_ref().unwrap().offset, "</p>");
    let [MLASTAttr::HTMLAttr(attr), MLASTAttr::Spread(spread)] = el.attributes.as_slice() else {
        panic!("{:?}", el.attributes);
    };
    at(attr.offset, "a=");
    for token in [
        &attr.spaces_before_name,
        &attr.name,
        &attr.equal,
        &attr.start_quote,
        &attr.value,
        &attr.end_quote,
    ] {
        at(token.offset, &token.raw);
    }
    at(spread.offset, "{b}");
}
