//! The components of a file as numbers, which `packages/@markuplint/pretenders/src/jsx/read-scan.ts` reads. What `wire.rs`
//! says of its numbers and strings holds for these too. The index of a node is not one more here, but where it can be none.
//!
//! ```text
//! document   components: list, nodes: list
//! component  name: 0 | 1, string
//!            offset
//!            index of the node plus one, or 0
//!            tags of template literals: list of (start, end)
//!            calls: list of (start and end of the callee, arguments: list of (start, end))
//! node       kind, then by the kind:
//!   0 nothing
//!   1 text       string
//!   2 the given children
//!   3 unknown    list of index
//!   4 one of     list of index
//!   5 all of     list of index
//!   6 repeated   index
//!   7 element    tag: string, the tag as written if it is another: 0 | 1, string,
//!                prop of the tag: 0 | 1, string and the default: 0 | 1, string,
//!                where the component that it names is declared: 0 not in the file, 1 in it, as none of the components, or
//!                the index of the component plus two,
//!                index of the content,
//!                attributes: list of (kind, then by the kind:
//!                  0 a spread that is not known
//!                  1 a spread of the props   those that are not in it: list of string
//!                  2 no value                name
//!                  3 a string                name, string
//!                  4 code of the source      name, start, end
//!                  5 other code              name, string
//!                  6 a prop                  name, string
//!                  7 not known               name)
//! ```

use std::ops::Range;

use markuplint_component_scanner::{
    Attribute, AttributeValue, Component, Declared, Element, Node, NodeId, Scan, Spread,
};
use markuplint_jsx_parser::Span;

use crate::wire::Wire;

pub fn components(scan: &Scan) -> Wire {
    let mut wire = Wire::default();
    wire.number(scan.components.len());
    for component in &scan.components {
        wire.component(component);
    }
    wire.number(scan.nodes.len());
    for node in &scan.nodes {
        wire.component_node(node);
    }
    wire
}

impl Wire {
    fn component(&mut self, component: &Component) {
        self.optional(component.name.as_deref());
        self.number(component.offset);
        self.index(component.rendered.map(|node| node.0 as usize));
        self.ranges(&component.template_tags);
        self.number(component.calls.len());
        for call in &component.calls {
            self.range(&call.callee);
            self.ranges(&call.arguments);
        }
    }

    fn component_node(&mut self, node: &Node) {
        match node {
            Node::Nothing => self.number(0),
            Node::Text(text) => {
                self.number(1);
                self.text_of(text);
            }
            Node::Children => self.number(2),
            Node::Unknown(nodes) => self.node_ids(3, nodes),
            Node::OneOf(nodes) => self.node_ids(4, nodes),
            Node::List(nodes) => self.node_ids(5, nodes),
            Node::Repeated(node) => {
                self.number(6);
                self.number(node.0 as usize);
            }
            Node::Element(element) => {
                self.number(7);
                self.element(element);
            }
        }
    }

    fn element(&mut self, element: &Element) {
        self.text_of(&element.tag);
        self.optional(element.written.as_deref());
        self.optional(element.tag_prop.as_ref().map(|prop| &*prop.name));
        if let Some(prop) = &element.tag_prop {
            self.optional(prop.default.as_deref());
        }
        self.number(match element.declared {
            Declared::Elsewhere => 0,
            Declared::Here(None) => 1,
            Declared::Here(Some(component)) => component + 2,
        });
        self.number(element.content.0 as usize);
        self.number(element.attributes.len());
        for attribute in &element.attributes {
            match attribute {
                Attribute::Spread(Spread::Unknown) => self.number(0),
                Attribute::Spread(Spread::Props { omitted }) => {
                    self.number(1);
                    self.number(omitted.len());
                    for name in omitted {
                        self.text_of(name);
                    }
                }
                Attribute::Named { name, value } => self.named(name, value),
            }
        }
    }

    fn named(&mut self, name: &str, value: &AttributeValue) {
        self.number(match value {
            AttributeValue::None => 2,
            AttributeValue::String(_) => 3,
            AttributeValue::Code { .. } => 4,
            AttributeValue::Expression(_) => 5,
            AttributeValue::Prop(_) => 6,
            AttributeValue::Unknown => 7,
        });
        self.text_of(name);
        match value {
            AttributeValue::None | AttributeValue::Unknown => {}
            AttributeValue::String(text) | AttributeValue::Expression(text) | AttributeValue::Prop(text) => {
                self.text_of(text);
            }
            AttributeValue::Code { start, end } => self.range(&(*start..*end)),
        }
    }

    fn node_ids(&mut self, kind: usize, nodes: &[NodeId]) {
        self.number(kind);
        self.number(nodes.len());
        for node in nodes {
            self.number(node.0 as usize);
        }
    }

    fn optional(&mut self, text: Option<&str>) {
        self.number(usize::from(text.is_some()));
        if let Some(text) = text {
            self.text_of(text);
        }
    }

    fn text_of(&mut self, text: &str) {
        let text = self.string(text.encode_utf16());
        self.span(text);
    }

    fn ranges(&mut self, ranges: &[Range<usize>]) {
        self.number(ranges.len());
        for range in ranges {
            self.range(range);
        }
    }

    fn range(&mut self, range: &Range<usize>) {
        self.span(Span {
            start: range.start,
            end: range.end,
        });
    }
}

#[cfg(test)]
mod tests {
    use markuplint_component_scanner::{Language, scan};

    use super::*;

    /// `packages/@markuplint/pretenders/src/jsx/read-scan.spec.ts` has the same source and the same numbers, and says what
    /// is read of them. A change here is one there.
    #[test]
    #[rustfmt::skip]
    fn the_numbers_of_each_kind_of_node() {
        let source: Vec<u16> = r#"const A = memo(({ as: T = "p", k, children, ...r }) => <T {...r} a b="c" d={1+e} f={k} {...{ g: h, i: 2 }} {...j}>{l ? "m" : children}{n(<o/>)}{q.map(() => "s")}</T>);
styled.u`v`; export default t.w`x`"#.encode_utf16().collect();
        let wire = components(&scan(&source, Language::Jsx, true));
        let numbers = wire.numbers;
        let expected: &[&[u32]] = &[
            &[2],
            // `A`, which renders the node 11, and has the call `memo(…)`
            &[1, 0, 1, 5, 12, 0, 1, 10, 14, 1, 15, 165],
            // The default export, with the tag `t.w`
            &[0, 181, 0, 1, 196, 199, 0],
            &[12],
            // The first four are the same in each file: nothing, the children, something unknown, and one that can have them
            &[0],
            &[2],
            &[3, 0],
            &[3, 2, 2, 1],
            // `"m"`, and `l ? "m" : children`
            &[1, 1, 2],
            &[4, 2, 4, 1],
            // `<o/>`, and `n(<o/>)`
            &[7, 2, 3, 0, 0, 0, 0, 0],
            &[3, 1, 6],
            // `"s"`, and `q.map(() => "s")`
            &[1, 3, 4],
            &[6, 8],
            // What `<T>` has in it
            &[5, 3, 5, 7, 9],
            // `<T>`, which is `p` without the prop `as`, and has 8 attributes
            &[7, 4, 5, 0, 1, 5, 7, 1, 7, 8, 0, 10, 8],
            // `{...r}`, without `as` and `k`
            &[1, 2, 8, 10, 10, 11],
            // `a b="c" d={1+e} f={k}`
            &[2, 11, 12],
            &[3, 12, 13, 13, 14],
            &[4, 14, 15, 76, 79],
            &[6, 15, 16, 16, 17],
            // `{...{ g: h, i: 2 }}`
            &[7, 17, 18],
            &[5, 18, 19, 19, 20],
            // `{...j}`
            &[0],
        ];
        assert_eq!(numbers, expected.concat());
        assert_eq!(String::from_utf16(&wire.text).unwrap(), "AmosTaspaskabcdfkgi2");
    }
}
