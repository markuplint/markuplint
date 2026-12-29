//! What the components of a source are, and what they render. Each test has the source and the tree as text:
//!
//! - `-` is nothing, `'text'` a text, `children` those given to the component
//! - `?` is not known, and `?(a, b)` neither, but it can have these in it
//! - `a|b` is one of several, `[a, b]` all of them, `a*` any number of them
//! - `<tag name='value'>content</tag>` is an element. A value is `{code}`, `={value}` for what code gives, `props.name` or `?`,
//!   and a spread is `...props`, `...props-taken` or `...?`

mod components;
mod elements;
mod limits;
mod roots;

use markuplint_component_scanner::{
    Attribute, AttributeValue, Element, Language, Node, NodeId, Scan, Spread, TagProp, scan,
};

pub fn scanned(source: &str) -> (Vec<u16>, Scan) {
    let units: Vec<u16> = source.encode_utf16().collect();
    let scan = scan(&units, Language::Jsx, true);
    (units, scan)
}

/// What the last component of a source renders.
pub fn rendered(source: &str) -> String {
    let (units, scan) = scanned(source);
    let root = scan.components.last().and_then(|component| component.rendered);
    root.map_or_else(|| "no component".to_owned(), |root| write(&units, &scan, root))
}

/// The same, for a component with this body.
pub fn rendered_by(body: &str) -> String {
    rendered(&format!("function A(props) {{ {body} }}"))
}

fn write(units: &[u16], scan: &Scan, id: NodeId) -> String {
    let all = |ids: &[NodeId], separator: &str| {
        let parts: Vec<String> = ids.iter().map(|id| write(units, scan, *id)).collect();
        parts.join(separator)
    };
    match &scan.nodes[id.0 as usize] {
        Node::Nothing => "-".to_owned(),
        Node::Text(text) => format!("'{text}'"),
        Node::Children => "children".to_owned(),
        Node::Unknown(parts) if parts.is_empty() => "?".to_owned(),
        Node::Unknown(parts) => format!("?({})", all(parts, ", ")),
        Node::OneOf(parts) => format!("({})", all(parts, "|")),
        Node::List(parts) => format!("[{}]", all(parts, ", ")),
        Node::Repeated(part) => format!("{}*", write(units, scan, *part)),
        Node::Element(element) => write_element(units, scan, element),
    }
}

fn write_element(units: &[u16], scan: &Scan, element: &Element) -> String {
    let mut text = format!("<{}", element.tag);
    if let Some(TagProp { name, default }) = &element.tag_prop {
        text += &[":props.", name].concat();
        text.extend(default.iter().map(|default| format!("={default}")));
    }
    for attribute in &element.attributes {
        text.push(' ');
        let attribute = match attribute {
            Attribute::Named { name, value } => match value {
                AttributeValue::None => name.clone(),
                AttributeValue::String(value) => format!("{name}='{value}'"),
                AttributeValue::Code { start, end } => {
                    format!("{name}={{{}}}", String::from_utf16_lossy(&units[*start..*end]))
                }
                AttributeValue::Expression(code) => format!("{name}=={{{code}}}"),
                AttributeValue::Prop(prop) => format!("{name}=props.{prop}"),
                AttributeValue::Unknown => format!("{name}=?"),
            },
            Attribute::Spread(Spread::Unknown) => "...?".to_owned(),
            Attribute::Spread(Spread::Props { omitted }) => {
                let omitted: Vec<String> = omitted.iter().map(|name| format!("-{name}")).collect();
                format!("...props{}", omitted.concat())
            }
        };
        text += &attribute;
    }
    match write(units, scan, element.content).as_str() {
        "-" => text + "/>",
        content => format!("{text}>{content}</>"),
    }
}
