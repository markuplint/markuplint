//! Holds the source tree to what `@markuplint/jsx-parser` gives for the inputs of `scripts/jsx-baseline`.
//!
//! The nodes of the MLAST are made from the tree here as far as it has them: their kind, place, parent, children, depth,
//! attributes and text. What a parser adds to that (the namespace, the tokens around a name) is not in the source tree.

use std::{collections::HashMap, fs, path::PathBuf};

use markuplint_jsx_parser::{
    AttributeKind, AttributeValue, Element, Kind, NodeId, Place, SourceTree, Span, references,
};
use markuplint_utf16::Utf16Index;
use serde_json::{Value, json};

/// The inputs that `typescript-estree` refuses and Oxc does not.
const READ_HERE_ONLY: &[&str] = &["08", "\"\\08\"", "declare let a = 1", "import.source(\"a\")"];

/// The inputs that Oxc refuses and `typescript-estree` does not.
const REFUSED_HERE_ONLY: &[&str] = &["a?.b = 1", "/a/gg"];

/// The inputs that `@markuplint/jsx-parser` misreads. What the tree has for each kind is in `tree.rs`.
const MISREAD: &[&str] = &["<div a=<b/>/>", "<A<string> b/>", "<A<B>>c</A>"];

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

struct Projection<'a> {
    source: &'a str,
    tree: &'a SourceTree,
    index: Utf16Index,
}

impl Projection<'_> {
    fn range(&self, span: Span) -> Value {
        let start = self.index.get(span.start);
        json!([start, self.index.get(span.end) - start])
    }

    /// The parent in the MLAST: a node that is apart from its place, or in an attribute, starts a tree of its own there,
    /// and so does an element in one whose content is raw text.
    fn parent(&self, id: NodeId) -> Option<NodeId> {
        let node = &self.tree.nodes[id];
        match node.place {
            Place::Child(parent) | Place::Expression(parent) if !node.is_apart => {
                (!self.is_raw_text(parent) && !self.is_left_out(parent)).then_some(parent)
            }
            _ => None,
        }
    }

    fn is_raw_text(&self, id: NodeId) -> bool {
        self.is_named(id, &["script", "style"]) && !self.is_foreign(id)
    }

    fn is_foreign(&self, id: NodeId) -> bool {
        self.parent(id).is_some_and(|parent| {
            !self.is_named(parent, &["foreignobject"])
                && (self.is_named(parent, &["svg", "math"]) || self.is_foreign(parent))
        })
    }

    /// Whatever the case is, as `@markuplint/jsx-parser` asks it: a component `<Script>` is a raw-text element too.
    fn is_named(&self, id: NodeId, names: &[&str]) -> bool {
        match &self.tree.nodes[id].kind {
            Kind::Element(Element { name: Some(name), .. }) => names.contains(&name.to_lowercase().as_str()),
            _ => false,
        }
    }

    /// The MLAST has no node for the content of a raw-text element but for the elements in it: the text is in the
    /// `renderedRawText` of the element.
    fn is_left_out(&self, id: NodeId) -> bool {
        let node = &self.tree.nodes[id];
        node.is_overlooked
            || !matches!(node.kind, Kind::Element(_))
                && matches!(node.place, Place::Child(parent) if self.is_raw_text(parent))
    }

    fn depth(&self, id: NodeId) -> usize {
        self.parent(id).map_or(0, |parent| self.depth(parent) + 1)
    }

    fn text(&self, span: Span) -> String {
        let raw = &self.source[span.start..span.end];
        let mut text: Vec<u16> = Vec::new();
        let mut end = 0;
        for reference in references(raw) {
            text.extend(raw[end..reference.start].encode_utf16());
            match char::from_u32(reference.value) {
                Some(ch) => text.extend_from_slice(ch.encode_utf16(&mut [0; 2])),
                None => text.push(u16::try_from(reference.value).unwrap()),
            }
            end = reference.end;
        }
        text.extend(raw[end..].encode_utf16());
        String::from_utf16_lossy(&text)
    }

    /// The text that all the children of an element render together. An element without a child has none.
    fn rendered_text(&self, element: NodeId) -> Value {
        let children: Vec<NodeId> = (0..self.tree.nodes.len())
            .filter(|id| self.tree.nodes[*id].place == Place::Child(element))
            .collect();
        if children.is_empty() {
            return Value::Null;
        }
        let texts: Option<Vec<Vec<u16>>> = children
            .into_iter()
            .map(|id| self.tree.rendered_text(id, self.source))
            .collect();
        json!([texts.map(|texts| String::from_utf16_lossy(&texts.concat()))])
    }

    /// Every node with the place that it starts at, in the order of the code.
    fn nodes(&self) -> Vec<Value> {
        let mut nodes: Vec<(usize, Option<NodeId>, bool, Value)> = Vec::new();
        for (id, node) in self
            .tree
            .nodes
            .iter()
            .enumerate()
            .filter(|(id, _)| !self.is_left_out(*id))
        {
            let (span, fields) = match &node.kind {
                Kind::Element(element) => (
                    element.opening,
                    json!({
                        "type": "starttag",
                        "nodeName": element.name.as_deref().unwrap_or("#jsx-fragment"),
                        "renderedRawText": self.rendered_text(id),
                        "attributes": element.attributes.iter().map(|attribute| match attribute.kind {
                            AttributeKind::Spread => json!([self.range(attribute.span)]),
                            AttributeKind::Named { name, value } => json!([
                                self.range(attribute.span),
                                self.range(name),
                                value.map(|value| match value {
                                    AttributeValue::Quoted(span) | AttributeValue::Expression(span) | AttributeValue::Element(span) => self.range(span),
                                }),
                                matches!(value, Some(AttributeValue::Expression(_))),
                            ]),
                        }).collect::<Vec<_>>(),
                    }),
                ),
                Kind::Text => (
                    node.span,
                    json!({ "type": "text", "nodeName": "#text", "data": self.text(node.span) }),
                ),
                Kind::Expression(braces) => (
                    node.span,
                    json!({ "type": "psblock", "nodeName": "#ps:JSXExpressionContainer", "isEach": braces.is_map }),
                ),
                Kind::Spread => (
                    node.span,
                    json!({ "type": "psblock", "nodeName": "#ps:JSXSpreadChild", "isEach": false }),
                ),
            };
            nodes.push((span.start, Some(id), true, self.with_place(fields, span, Some(id))));
            if let Kind::Element(element) = &node.kind
                && let Some(closing) = element.closing
            {
                let name = element.name.as_deref().unwrap_or("#jsx-fragment");
                let fields = json!({ "type": "endtag", "nodeName": name });
                nodes.push((
                    closing.start,
                    Some(id),
                    false,
                    self.with_place(fields, closing, Some(id)),
                ));
            }
        }
        for comment in &self.tree.comments {
            let fields = json!({ "type": "comment", "nodeName": "#comment" });
            nodes.push((comment.start, None, true, self.with_place(fields, *comment, None)));
        }
        nodes.sort_by_key(|(start, ..)| *start);

        let mut starts = HashMap::new();
        let mut ends = HashMap::new();
        for (index, (_, id, is_start, _)) in nodes.iter().enumerate() {
            if let Some(id) = id {
                if *is_start { &mut starts } else { &mut ends }.insert(*id, index);
            }
        }
        let parents: Vec<Option<usize>> = nodes
            .iter()
            .map(|(_, id, ..)| id.and_then(|id| self.parent(id)).map(|parent| starts[&parent]))
            .collect();
        nodes
            .into_iter()
            .enumerate()
            .map(|(index, (_, id, is_start, mut fields))| {
                fields["parent"] = json!(parents[index]);
                if matches!(fields["type"].as_str(), Some("starttag" | "psblock")) {
                    fields["children"] = json!(
                        (0..parents.len())
                            .filter(|child| parents[*child] == Some(index))
                            .collect::<Vec<_>>()
                    );
                }
                if let Some(id) = id
                    && matches!(fields["type"].as_str(), Some("starttag" | "endtag"))
                {
                    fields["pair"] = json!(if is_start { &ends } else { &starts }.get(&id));
                }
                fields
            })
            .collect()
    }

    fn with_place(&self, mut fields: Value, span: Span, id: Option<NodeId>) -> Value {
        fields["range"] = self.range(span);
        fields["depth"] = json!(id.map_or(0, |id| self.depth(id)));
        fields
    }
}

/// A `#3` of a record as a number.
fn place(value: &Value) -> Option<usize> {
    value.as_str().map(|name| name[1..].parse().unwrap())
}

fn range_of(raw: &Value, offset: &Value) -> Value {
    json!([offset, raw.as_str().unwrap().encode_utf16().count()])
}

/// The fields of a recorded node that [`Projection::nodes`] gives.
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
        "psblock" => fields["isEach"] = json!(node["blockBehavior"]["type"] == "each"),
        "starttag" => {
            let attributes = node["attributes"].as_array().unwrap().iter();
            fields["attributes"] = attributes.map(recorded_attribute).collect();
            fields["renderedRawText"] = node.get("renderedRawText").map_or(Value::Null, |text| json!([text]));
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

fn faults(record: &Record) -> Option<String> {
    let name = record.name.as_str();
    let result = SourceTree::read(&record.source);
    let verdicts = (result.is_ok(), record.error.is_none());
    let is_expected = if READ_HERE_ONLY.contains(&name) {
        verdicts == (true, false)
    } else if REFUSED_HERE_ONLY.contains(&name) {
        verdicts == (false, true)
    } else {
        verdicts.0 == verdicts.1
    };
    if !is_expected {
        return Some(format!("{name}: {:?} and {:?}", result.err(), record.error));
    }
    let (Ok(tree), None) = (result, &record.error) else {
        return None;
    };
    let projection = Projection {
        source: &record.source,
        tree: &tree,
        index: Utf16Index::new(&record.source),
    };
    let nodes = projection.nodes();
    let expected: Vec<Value> = record.nodes.iter().map(recorded).collect();
    if (nodes == expected) != MISREAD.contains(&name) {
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
fn the_tree_is_what_the_records_have() {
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
    let unknown: Vec<_> = [READ_HERE_ONLY, REFUSED_HERE_ONLY, MISREAD]
        .concat()
        .into_iter()
        .filter(|name| records.iter().all(|record| record.name != *name))
        .collect();
    assert!(unknown.is_empty(), "no record has {unknown:?}");
    let faults: Vec<_> = records.iter().filter_map(faults).collect();
    assert!(faults.is_empty(), "{} faults\n{}", faults.len(), faults.join("\n"));
}
