//! The nodes of the MLAST as numbers, which `packages/@markuplint/jsx-parser/src/nodes.ts` reads. To make the objects from
//! here is slower: each object and each field of one is a call of N-API.
//!
//! Nothing in the numbers says which form they have, so what is loaded and `nodes.ts` have to be of the same release.
//!
//! All numbers are of 32 bits. An offset is in UTF-16 code units, an index is that of a node in the list plus one, so that
//! 0 is none, and a list has its length before it. A string is two offsets into the text that comes with the numbers:
//!
//! ```text
//! document   the comments in start tags: list of (start, end), then the nodes up to the end
//! node       kind, start, end, index of the parent, depth, then by the kind:
//!   0 start tag   name: string, element type, namespace,
//!                 namespace of the fragment: 0 when it is not asked | 1 when it is not known | 2 + namespace,
//!                 is a fragment, index of the end tag,
//!                 what it renders: 0 | 1 when it is not known | 2, string,
//!                 attributes: list of (kind, start, end, then by the kind:
//!                   0 spread
//!                   1 no value       start and end of the name
//!                   2 in quotes      start and end of the name, start and end of the value with its quotes
//!                   3 in braces      the same with its braces
//!                   4 an element     the same)
//!   1 end tag     index of the start tag
//!   2 text        references: list of (start, end, code point)
//!   3 comment
//!   4 `{a}`       whether it is a loop, whether it may render an element that is not in it,
//!                 which of its child nodes it renders: 0 when it is not told | 1 always | 2 together | 3 one,
//!                 the text that it renders: 0 when none is told | 1, list of (kind, then by the kind:
//!                   0 something that is not told
//!                   1 what the source has there   start and end
//!                   2 another text                start and end, string)
//!   5 `{...a}`
//!   6 an element that is not written, around what is given to code   namespace
//!   7 what is rendered in another place of the document   the same as 4
//!   8 the part of a `{a}` that gives elements which are written in another place   the same as 4
//! ```

use std::collections::HashMap;

use markuplint_jsx_parser::{
    Attribute, AttributeKind, AttributeValue, RendersChildNodes, Span,
    mlast::{ElementType, Expression, FragmentNamespace, Namespace, Node, NodeKind, RenderedText, StartTag},
};

#[derive(Default)]
pub struct Wire {
    pub numbers: Vec<u32>,
    /// What the strings are pieces of, in UTF-16 code units.
    pub text: Vec<u16>,
}

impl Wire {
    pub fn new(nodes: &[Node]) -> Self {
        let mut wire = Self::default();
        let mut names = HashMap::new();
        let comments = nodes
            .iter()
            .filter(|node| matches!(node.kind, NodeKind::Comment { is_in_tag: true }));
        wire.number(comments.clone().count());
        for comment in comments {
            wire.span(comment.span);
        }
        for node in nodes {
            wire.number(match node.kind {
                NodeKind::StartTag(_) => 0,
                NodeKind::EndTag { .. } => 1,
                NodeKind::Text { .. } => 2,
                NodeKind::Comment { .. } => 3,
                NodeKind::Expression(_) => 4,
                NodeKind::Spread => 5,
                NodeKind::Unknown { .. } => 6,
                NodeKind::Elsewhere(_) => 7,
                NodeKind::Value(_) => 8,
            });
            wire.span(node.span);
            wire.index(node.parent);
            wire.number(node.depth);
            match &node.kind {
                NodeKind::StartTag(tag) => wire.start_tag(tag, &mut names),
                NodeKind::EndTag { start_tag } => wire.index(Some(*start_tag)),
                NodeKind::Text { references } => {
                    wire.number(references.len());
                    for reference in references {
                        wire.number(reference.start);
                        wire.number(reference.end);
                        wire.numbers.push(reference.value);
                    }
                }
                NodeKind::Expression(expression) | NodeKind::Elsewhere(expression) | NodeKind::Value(expression) => {
                    wire.expression(expression);
                }
                NodeKind::Unknown { namespace: unknown } => wire.number(namespace(*unknown)),
                NodeKind::Comment { .. } | NodeKind::Spread => {}
            }
        }
        wire
    }

    fn start_tag<'a>(&mut self, tag: &'a StartTag, names: &mut HashMap<&'a str, Span>) {
        let name = tag.name.as_deref().unwrap_or_default();
        let name = *names.entry(name).or_insert_with(|| self.string(name.encode_utf16()));
        self.span(name);
        self.number(match tag.element_type {
            ElementType::Html => 0,
            ElementType::WebComponent => 1,
            ElementType::Authored => 2,
        });
        self.number(namespace(tag.namespace));
        self.number(match tag.fragment_namespace {
            FragmentNamespace::NotAsked => 0,
            FragmentNamespace::Unknown => 1,
            FragmentNamespace::Known(known) => 2 + namespace(known),
        });
        self.number(usize::from(tag.is_fragment));
        self.index(tag.end_tag);
        match &tag.rendered_text {
            None => self.number(0),
            Some(RenderedText::Unknown) => self.number(1),
            Some(RenderedText::Known(text)) => {
                self.number(2);
                let text = self.string(text.iter().copied());
                self.span(text);
            }
        }
        self.number(tag.attributes.len());
        for attribute in &tag.attributes {
            self.attribute(attribute);
        }
    }

    fn expression(&mut self, expression: &Expression) {
        self.number(usize::from(expression.is_each));
        self.number(usize::from(expression.renders_unknown_element));
        self.number(match expression.renders_child_nodes {
            None => 0,
            Some(RendersChildNodes::Always) => 1,
            Some(RendersChildNodes::Together) => 2,
            Some(RendersChildNodes::One) => 3,
        });
        let Some(pieces) = &expression.text else {
            self.number(0);
            return;
        };
        self.number(1);
        self.number(pieces.len());
        for piece in pieces {
            let Some(piece) = piece else {
                self.number(0);
                continue;
            };
            self.number(if piece.text.is_none() { 1 } else { 2 });
            self.span(piece.span);
            if let Some(text) = &piece.text {
                let text = self.string(text.iter().copied());
                self.span(text);
            }
        }
    }

    fn attribute(&mut self, attribute: &Attribute) {
        let (kind, name, value) = match attribute.kind {
            AttributeKind::Spread => (0, None, None),
            AttributeKind::Named { name, value } => match value {
                None => (1, Some(name), None),
                Some(AttributeValue::Quoted(value)) => (2, Some(name), Some(value)),
                Some(AttributeValue::Expression(value)) => (3, Some(name), Some(value)),
                Some(AttributeValue::Element(value)) => (4, Some(name), Some(value)),
            },
        };
        self.number(kind);
        self.span(attribute.span);
        for span in name.into_iter().chain(value) {
            self.span(span);
        }
    }

    pub(crate) fn string(&mut self, units: impl Iterator<Item = u16>) -> Span {
        let start = self.text.len();
        self.text.extend(units);
        Span {
            start,
            end: self.text.len(),
        }
    }

    pub(crate) fn span(&mut self, span: Span) {
        self.number(span.start);
        self.number(span.end);
    }

    pub(crate) fn index(&mut self, index: Option<usize>) {
        self.number(index.map_or(0, |index| index + 1));
    }

    pub(crate) fn number(&mut self, number: usize) {
        self.numbers.push(to_u32(number));
    }
}

/// An offset, a length or a count, for JavaScript.
pub(crate) fn to_u32(number: usize) -> u32 {
    u32::try_from(number).expect("no engine has a string of 4 GB")
}

fn namespace(namespace: Namespace) -> usize {
    match namespace {
        Namespace::Html => 0,
        Namespace::Svg => 1,
        Namespace::MathMl => 2,
    }
}

#[cfg(test)]
mod tests {
    use markuplint_jsx_parser::{Reader, mlast};

    use super::*;

    /// `packages/@markuplint/jsx-parser/src/nodes.spec.ts` has the same source and the same numbers, and says what the nodes
    /// of them are. `scripts/js-native/smoke.mjs`, which only CI runs, has them too. A change here is one in both.
    #[test]
    #[rustfmt::skip]
    fn the_numbers_of_each_kind_of_node() {
        let source: Vec<u16> = r#"<A b c="d" e={f} g=<h/> {...i}/* j */>&lt;k{l.map(m => <n:o/>)}{...p}{`q\n${r}`}</A>/**/"#.encode_utf16().collect();
        let nodes = mlast::read(&Reader::new(), &source).unwrap().nodes(|name| match name {
            "A" => ElementType::Authored,
            _ => ElementType::Html,
        });
        let wire = Wire::new(&nodes);
        assert_eq!(wire.numbers, [
            // the comment in the start tag
            1, 30, 37,
            // `<A>`, which has 5 attributes and ends at the node 9
            0, 0, 38, 0, 0, 0, 1, 2, 0, 1, 0, 9, 1, 5,
            // `b`
            1, 3, 4, 3, 4,
            // `c="d"`
            2, 5, 10, 5, 6, 7, 10,
            // `e={f}`
            3, 11, 16, 11, 12, 13, 16,
            // `g=<h/>`
            4, 17, 23, 17, 18, 19, 23,
            // `{...i}`
            0, 24, 30,
            // `<h/>`, which is the root of a tree of its own
            0, 19, 23, 0, 0, 1, 2, 0, 0, 2, 0, 0, 0, 0,
            // `/* j */`
            3, 30, 37, 0, 0,
            // `&lt;k`
            2, 38, 43, 1, 1, 1, 38, 42, 60,
            // `{l.map()}`, which renders all of its child nodes in each turn, or none
            4, 43, 63, 1, 1, 1, 0, 2, 0,
            // `<n:o/>`, which is in the node 5
            0, 55, 61, 5, 2, 2, 5, 0, 0, 2, 0, 0, 0, 0,
            // `{...p}`
            5, 63, 69, 1, 1,
            // `{`q\n${r}`}`, which renders `q`, a line break and something else
            4, 69, 80, 1, 1, 0, 0, 0, 1, 3, 1, 71, 72, 2, 72, 74, 5, 6, 0,
            // `</A>`, of the node 1
            1, 80, 84, 0, 0, 1,
            // `/**/`
            3, 84, 88, 0, 0,
        ]);
        assert_eq!(String::from_utf16(&wire.text).unwrap(), "Ahn:o\n");
    }

    #[test]
    #[rustfmt::skip]
    fn the_numbers_of_the_nodes_that_say_where_an_element_is_rendered() {
        let source: Vec<u16> = "const d=a?<i/>:<u/>;const e=<p>{f(<a/>)}{createPortal(<b/>,c)}{d}</p>".encode_utf16().collect();
        let nodes = mlast::read(&Reader::new(), &source).unwrap().nodes(|_| ElementType::Html);
        assert_eq!(Wire::new(&nodes).numbers, [
            0,
            // `<i/>` and `<u/>`, which are in the node 11
            0, 10, 14, 11, 3, 0, 1, 0, 0, 0, 0, 0, 0, 0,
            0, 15, 19, 11, 3, 1, 2, 0, 0, 0, 0, 0, 0, 0,
            // `<p>`
            0, 28, 31, 0, 0, 2, 3, 0, 0, 2, 0, 12, 1, 0,
            // `{f(<a/>)}`, and what is not known around the `<a/>`
            4, 31, 40, 3, 1, 0, 1, 0, 0,
            6, 34, 34, 4, 2, 0,
            0, 34, 38, 5, 3, 3, 4, 0, 0, 1, 0, 0, 0, 0,
            // `{createPortal(<b/>,c)}`, which renders nothing, and its first argument, which is rendered in another place
            4, 40, 62, 3, 1, 0, 0, 0, 1, 0,
            7, 54, 58, 7, 2, 0, 0, 1, 0,
            0, 54, 58, 8, 3, 4, 5, 0, 0, 2, 0, 0, 0, 0,
            // `{d}`, and the `d` in it, which gives one of the nodes 1 and 2
            4, 62, 65, 3, 1, 0, 0, 1, 0,
            8, 63, 64, 10, 2, 0, 0, 3, 0,
            // `</p>`
            1, 65, 69, 0, 0, 3,
        ]);
    }

    #[test]
    fn a_name_is_in_the_text_once_and_a_rendered_text_is_in_it() {
        let source: Vec<u16> = "<a>b<a/>c</a>;<title>d{'e'}</title>".encode_utf16().collect();
        let nodes = mlast::read(&Reader::new(), &source)
            .unwrap()
            .nodes(|_| ElementType::Html);
        assert_eq!(String::from_utf16(&Wire::new(&nodes).text).unwrap(), "atitlede");
    }
}
