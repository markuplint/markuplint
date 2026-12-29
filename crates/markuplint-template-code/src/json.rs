//! The results as JSON, in the form that `packages/@markuplint/pretenders` has them in.

use std::fmt::Write;

use crate::{Called, Expression, Node, ScriptProps};

impl ScriptProps {
    /// The maps are lists of pairs, in their order.
    #[must_use]
    pub fn to_json(&self) -> String {
        object(&[
            (
                "locals",
                list(&self.locals, |(name, prop)| list(&[name, prop], |text| string(text))),
            ),
            ("objects", strings(&self.objects)),
            ("rests", strings(&self.rests)),
            (
                "omitted",
                list(&self.omitted, |(rest, props)| {
                    format!("[{},{}]", string(rest), or_null(props.as_deref()))
                }),
            ),
            (
                "names",
                list(&self.names, |(name, prop)| {
                    let prop = object(&[
                        ("prop", string(&prop.prop)),
                        ("hasDefault", prop.has_default.to_string()),
                    ]);
                    format!("[{},{prop}]", string(name))
                }),
            ),
            ("others", strings(&self.others)),
            ("imported", strings(&self.imported)),
            ("declared", or_null(self.declared.as_deref())),
        ])
    }
}

impl Expression {
    #[must_use]
    pub fn to_json(&self) -> String {
        object(&[
            ("nodes", nodes_to_json(&self.nodes)),
            (
                "rendered",
                list(&self.rendered, |rendered| {
                    format!("[{},{}]", rendered.markup, rendered.is_repeated)
                }),
            ),
            ("declared", strings(&self.declared)),
        ])
    }
}

/// A list of `{ type, … }`, as `packages/@markuplint/pretenders/src/jsx/read-scan.ts` has the nodes of JSX.
#[must_use]
pub fn nodes_to_json(nodes: &[Node]) -> String {
    list(nodes, |node| {
        let (name, content) = match node {
            Node::Nothing => return r#"{"type":"nothing"}"#.to_owned(),
            Node::Text(text) => ("text", ("text", string_of_units(text.iter().copied()))),
            Node::Markup(markup) => ("markup", ("markup", markup.to_string())),
            Node::Unknown(markups) => ("unknown", ("markups", list(markups, usize::to_string))),
            Node::OneOf(nodes) => ("one-of", ("nodes", list(nodes, |id| id.0.to_string()))),
            Node::List(nodes) => ("list", ("nodes", list(nodes, |id| id.0.to_string()))),
            Node::Repeated(nodes) => ("repeated", ("nodes", list(nodes, |id| id.0.to_string()))),
        };
        object(&[("type", string(name)), content])
    })
}

/// A list of the names, with `null` for what is not known.
#[must_use]
pub fn called_to_json(called: &[Called]) -> String {
    list(called, |called| match called {
        Called::Name(name) => list(&[name], |text| string(text)),
        Called::Member { object, name } => list(&[object, name], |text| string(text)),
        Called::Unknown => "null".to_owned(),
    })
}

fn object(fields: &[(&str, String)]) -> String {
    let fields: Vec<_> = fields
        .iter()
        .map(|(name, value)| format!("\"{name}\":{value}"))
        .collect();
    format!("{{{}}}", fields.join(","))
}

fn list<T>(items: &[T], to_json: impl Fn(&T) -> String) -> String {
    let items: Vec<_> = items.iter().map(to_json).collect();
    format!("[{}]", items.join(","))
}

fn strings(items: &[String]) -> String {
    list(items, |item| string(item))
}

fn or_null(items: Option<&[String]>) -> String {
    items.map_or_else(|| "null".to_owned(), strings)
}

fn string(text: &str) -> String {
    string_of_units(text.encode_utf16())
}

/// A surrogate without its other half is written as an escape, as `JSON.stringify` does.
fn string_of_units(units: impl IntoIterator<Item = u16>) -> String {
    let mut json = String::from('"');
    for unit in char::decode_utf16(units) {
        // Writing to a string never fails
        let _ = match unit {
            Ok(ch @ ('"' | '\\')) => write!(json, "\\{ch}"),
            Ok(ch) if ch >= ' ' => write!(json, "{ch}"),
            Ok(ch) => write!(json, "\\u{:04x}", u32::from(ch)),
            Err(lone) => write!(json, "\\u{:04x}", lone.unpaired_surrogate()),
        };
    }
    json.push('"');
    json
}
