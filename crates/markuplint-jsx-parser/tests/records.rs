//! Holds the nodes of the MLAST to what `@markuplint/jsx-parser` gives for the inputs of `scripts/jsx-baseline`.
//!
//! What only JavaScript makes of them, such as the tokens of an attribute, is held to the same records there.

use std::{fs, path::PathBuf};

use markuplint_jsx_parser::{
    Attribute, AttributeKind, AttributeValue, Reader, Reference, RendersChildNodes, Span,
    mlast::{self, ElementType, Expression, Namespace, Node, NodeKind, RenderedText},
};
use serde_json::{Value, json};

const ROOT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
const EXPECTED: &str = "scripts/jsx-baseline/fixtures/expected";

struct Record {
    name: String,
    source: String,
    error: Option<Value>,
    nodes: Vec<Value>,
}

/// JSON of JavaScript can have a surrogate without its other half, always as an escape. In Rust it is U+FFFD, which is
/// what a source that comes from JavaScript has in its place too, and takes as many code units.
fn parse_json(line: &str) -> Value {
    let mut text = String::with_capacity(line.len());
    let mut rest = line;
    while let Some(at) = rest.find('\\') {
        let is_surrogate = rest[at..].starts_with("\\ud") && !matches!(rest.as_bytes()[at + 3], b'0'..=b'7');
        let end = at + if is_surrogate { 6 } else { 2 };
        text.push_str(&rest[..at]);
        text.push_str(if is_surrogate { "\\ufffd" } else { &rest[at..end] });
        rest = &rest[end..];
    }
    text.push_str(rest);
    serde_json::from_str(&text).unwrap()
}

/// Reads the records of a group. The input is the source itself, or a file in `base`.
fn read_records(file: &str, base: Option<&str>) -> Vec<Record> {
    let path: PathBuf = [ROOT, EXPECTED, file].iter().collect();
    let mut records: Vec<Record> = Vec::new();
    for line in fs::read_to_string(path).unwrap().lines() {
        match parse_json(line) {
            Value::Array(mut items) => records.last_mut().unwrap().nodes.push(items.remove(0)),
            head => {
                let name = head["input"].as_str().unwrap().to_owned();
                records.push(Record {
                    source: base.map_or_else(
                        || name.clone(),
                        |base| fs::read_to_string([ROOT, base, &name].iter().collect::<PathBuf>()).unwrap(),
                    ),
                    name,
                    error: head.get("error").cloned(),
                    nodes: Vec::new(),
                });
            }
        }
    }
    // The last item says something of the document and not of a node
    for record in &mut records {
        record.nodes.retain(|node| node["type"] != "document");
    }
    records
}

fn range(span: Span) -> Value {
    json!([span.start, span.end - span.start])
}

/// The text of a node, in which only what cannot be in a Rust string is lost.
fn data(source: &[u16], span: Span, references: &[Reference]) -> String {
    let mut text = Vec::new();
    let mut end = span.start;
    for reference in references {
        text.extend_from_slice(&source[end..reference.start]);
        match char::from_u32(reference.value) {
            Some(ch) => text.extend_from_slice(ch.encode_utf16(&mut [0; 2])),
            None => text.push(u16::try_from(reference.value).unwrap()),
        }
        end = reference.end;
    }
    text.extend_from_slice(&source[end..span.end]);
    String::from_utf16_lossy(&text)
}

/// The fields of the nodes that are of a recorded one too.
fn given(nodes: &[Node], source: &[u16]) -> Vec<Value> {
    nodes
        .iter()
        .enumerate()
        .map(|(index, node)| {
            let mut fields = match &node.kind {
                NodeKind::StartTag(tag) => json!({
                    "type": "starttag",
                    "nodeName": tag.name.as_deref().unwrap_or("#jsx-fragment"),
                    "elementType": match tag.element_type {
                        ElementType::Html => "html",
                        ElementType::WebComponent => "web-component",
                        ElementType::Authored => "authored",
                    },
                    "namespace": name_of(tag.namespace),
                    "isFragment": tag.is_fragment,
                    "pair": tag.end_tag,
                    "renderedRawText": tag.rendered_text.as_ref().map(|text| match text {
                        RenderedText::Known(text) => json!([String::from_utf16_lossy(text)]),
                        RenderedText::Unknown => json!([null]),
                    }),
                    "attributes": tag.attributes.iter().map(attribute).collect::<Vec<_>>(),
                }),
                NodeKind::EndTag { start_tag } => {
                    let NodeKind::StartTag(tag) = &nodes[*start_tag].kind else {
                        panic!("{start_tag} is no start tag")
                    };
                    json!({
                        "type": "endtag",
                        "nodeName": tag.name.as_deref().unwrap_or("#jsx-fragment"),
                        "pair": start_tag,
                    })
                }
                NodeKind::Text { references } => json!({
                    "type": "text",
                    "nodeName": "#text",
                    "data": data(source, node.span, references),
                }),
                NodeKind::Comment { .. } => json!({ "type": "comment", "nodeName": "#comment" }),
                NodeKind::Expression(code) => expression("#ps:JSXExpressionContainer", code, node.span.start, source),
                NodeKind::Value(code) => expression("#ps:JSXValue", code, node.span.start, source),
                NodeKind::Elsewhere(code) => {
                    let mut fields = expression("#ps:JSXPortal", code, node.span.start, source);
                    fields["rendersElsewhere"] = json!(true);
                    fields["rendersUnknownElement"] = json!(false);
                    fields["renderedText"] = json!([]);
                    fields
                }
                NodeKind::Unknown { namespace } => json!({
                    "type": "starttag",
                    "nodeName": "#unknown",
                    "elementType": "authored",
                    "namespace": name_of(*namespace),
                    "isFragment": false,
                    "pair": null,
                    "renderedRawText": null,
                    "attributes": [],
                }),
                NodeKind::Spread => json!({
                    "type": "psblock",
                    "nodeName": "#ps:JSXSpreadChild",
                    "isEach": false,
                    "rendersUnknownElement": true,
                    "rendersChildNodes": null,
                    "renderedText": null,
                }),
            };
            fields["range"] = range(node.span);
            fields["depth"] = json!(node.depth);
            fields["parent"] = json!(node.parent);
            if matches!(fields["type"].as_str(), Some("starttag" | "psblock")) {
                let children = nodes
                    .iter()
                    .enumerate()
                    .filter(|(_, child)| child.parent == Some(index));
                fields["children"] = json!(children.map(|(child, _)| child).collect::<Vec<_>>());
            }
            fields
        })
        .collect()
}

fn name_of(namespace: Namespace) -> &'static str {
    match namespace {
        Namespace::Html => "http://www.w3.org/1999/xhtml",
        Namespace::Svg => "http://www.w3.org/2000/svg",
        Namespace::MathMl => "http://www.w3.org/1998/Math/MathML",
    }
}

fn expression(name: &str, expression: &Expression, start: usize, source: &[u16]) -> Value {
    json!({
        "type": "psblock",
        "nodeName": name,
        "isEach": expression.is_each,
        "rendersUnknownElement": expression.renders_unknown_element,
        "rendersChildNodes": expression.renders_child_nodes.map(|rendered| match rendered {
            RendersChildNodes::Always => "always",
            RendersChildNodes::Together => "together",
            RendersChildNodes::One => "one",
        }),
        "renderedText": rendered_text(expression, start, source),
    })
}

/// The pieces of the text, whose offsets are from the start of the expression.
fn rendered_text(expression: &Expression, start: usize, source: &[u16]) -> Value {
    let pieces = expression.text.as_ref().map(|pieces| {
        let pieces = pieces.iter().map(|piece| {
            piece.as_ref().map(|piece| {
                let text = piece
                    .text
                    .as_deref()
                    .unwrap_or(&source[piece.span.start..piece.span.end]);
                json!({
                    "text": String::from_utf16_lossy(text),
                    "start": piece.span.start - start,
                    "end": piece.span.end - start,
                })
            })
        });
        pieces.collect::<Vec<_>>()
    });
    json!(pieces)
}

fn attribute(attribute: &Attribute) -> Value {
    match attribute.kind {
        AttributeKind::Spread => json!([range(attribute.span)]),
        AttributeKind::Named { name, value } => json!([
            range(attribute.span),
            range(name),
            value.map(|value| match value {
                AttributeValue::Quoted(span) | AttributeValue::Expression(span) | AttributeValue::Element(span) =>
                    range(span),
            }),
            matches!(value, Some(AttributeValue::Expression(_) | AttributeValue::Element(_))),
        ]),
    }
}

/// A `#3` of a record as a number.
fn place(value: &Value) -> Option<usize> {
    value.as_str().map(|name| name[1..].parse().unwrap())
}

fn range_of(raw: &Value, offset: &Value) -> Value {
    json!([offset, raw.as_str().unwrap().encode_utf16().count()])
}

/// The fields of a recorded node that [`given`] has.
fn recorded(node: &Value) -> Value {
    let kind = node["type"].as_str().unwrap();
    let mut fields = json!({
        "type": kind,
        "nodeName": node["nodeName"],
        "range": range_of(&node["raw"], &node["offset"]),
        "depth": node["depth"],
        "parent": place(&node["parentNodeUuid"]),
    });
    if matches!(kind, "starttag" | "psblock") {
        let children = node["childNodes"].as_array().unwrap();
        fields["children"] = json!(children.iter().map(place).collect::<Vec<_>>());
    }
    if matches!(kind, "starttag" | "endtag") {
        fields["pair"] = json!(place(&node["pairNodeUuid"]));
    }
    match kind {
        "text" => fields["data"] = node["data"].clone(),
        "psblock" => {
            fields["isEach"] = json!(node["blockBehavior"]["type"] == "each");
            // One that is not there is `null` here
            for name in ["rendersUnknownElement", "rendersChildNodes", "renderedText"] {
                fields[name] = node[name].clone();
            }
            if let Some(is_elsewhere) = node.get("rendersElsewhere") {
                fields["rendersElsewhere"] = is_elsewhere.clone();
            }
        }
        "starttag" => {
            let attributes = node["attributes"].as_array().unwrap().iter();
            fields["attributes"] = attributes.map(recorded_attribute).collect();
            fields["renderedRawText"] = node.get("renderedRawText").map_or(Value::Null, |text| json!([text]));
            for name in ["elementType", "namespace", "isFragment"] {
                fields[name] = node[name].clone();
            }
        }
        _ => {}
    }
    fields
}

fn recorded_attribute(attribute: &Value) -> Value {
    let span = range_of(&attribute["raw"], &attribute["offset"]);
    if attribute["type"] == "spread" {
        return json!([span]);
    }
    let token = |name: &str| {
        let token = &attribute[name];
        (
            token[1].as_u64().unwrap(),
            token[0].as_str().unwrap().encode_utf16().count() as u64,
        )
    };
    let ((start, _), (end, end_length)) = (token("startQuote"), token("endQuote"));
    let value = (token("equal").1 > 0).then(|| json!([start, end + end_length - start]));
    json!([
        span,
        range_of(&attribute["name"][0], &attribute["name"][1]),
        value,
        attribute["isDynamicValue"] == true
    ])
}

/// The directory that the inputs of a group are in. Those of the other groups are the sources themselves.
const BASES: &[(&str, &str)] = &[
    ("components", "scripts/jsx-baseline/fixtures/components"),
    ("pretenders", "packages/@markuplint/pretenders/test/fixtures"),
    ("jsx", "test/fixture/jsx"),
];

fn faults(reader: &Reader, record: &Record) -> Option<String> {
    let name = record.name.as_str();
    let source: Vec<u16> = record.source.encode_utf16().collect();
    // What the parser takes for a component is not decided here, so the field `elementType` says only that each node has
    // the answer for its own name
    let element_type = |name: &str| {
        let name = if name.is_empty() { "#jsx-fragment" } else { name };
        let node = record.nodes.iter().find(|node| node["nodeName"] == name);
        match node.and_then(|node| node["elementType"].as_str()) {
            Some("html") => ElementType::Html,
            Some("web-component") => ElementType::WebComponent,
            _ => ElementType::Authored,
        }
    };
    let result = mlast::read(reader, &source);
    if result.is_ok() != record.error.is_none() {
        return Some(format!("{name}: {:?} and {:?}", result.err(), record.error));
    }
    let (Ok(parsed), None) = (result, &record.error) else {
        return None;
    };
    let nodes = given(&parsed.nodes(element_type), &source);
    let expected: Vec<Value> = record.nodes.iter().map(recorded).collect();
    if nodes == expected {
        return None;
    }
    let at = (0..nodes.len()).find(|at| nodes.get(*at) != expected.get(*at));
    let at = at.unwrap_or(nodes.len());
    Some(format!(
        "{name}: node {at}\n  is  {:?}\n  not {:?}",
        nodes.get(at),
        expected.get(at)
    ))
}

#[test]
fn the_nodes_are_what_the_records_have() {
    let mut records = Vec::new();
    for entry in fs::read_dir([ROOT, EXPECTED].iter().collect::<PathBuf>()).unwrap() {
        let file = entry.unwrap().file_name().into_string().unwrap();
        if let Some(group) = file.strip_suffix(".parse.ndjson") {
            let base = BASES.iter().find(|(name, _)| *name == group).map(|(_, base)| *base);
            let of_group = read_records(&file, base);
            assert!(!of_group.is_empty(), "{file} is empty");
            records.extend(of_group);
        }
    }
    let reader = Reader::new();
    let faults: Vec<_> = records.iter().filter_map(|record| faults(&reader, record)).collect();
    assert!(faults.is_empty(), "{} faults\n{}", faults.len(), faults.join("\n"));
}
