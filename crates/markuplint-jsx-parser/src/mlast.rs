//! The nodes of the MLAST, which is what `@markuplint/jsx-parser` gives for a source.
//!
//! Two things are left to JavaScript: cutting the pieces out of the source, because a Rust string cannot hold all of them
//! ([`read`]), and splitting an attribute into its tokens, which follow from the offsets given here.

use std::collections::HashMap;

use markuplint_utf16::Utf16Index;

use crate::{
    braces::{Braces, PieceText, RendersChildNodes},
    reader::Reader,
    syntax_error::SyntaxError,
    text::{Reference, collapse, decode, references},
    tree::{Attribute, AttributeKind, AttributeValue, Kind, NodeId, Place, SourceTree, Span},
};

/// Whose name a tag has (`ElementType` of `@markuplint/ml-ast`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ElementType {
    Html,
    WebComponent,
    /// A component.
    Authored,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Namespace {
    Html,
    Svg,
    MathMl,
}

/// A node of the `nodeList`, whose order is that of the code. Every offset is in UTF-16 code units.
#[derive(Debug)]
pub struct Node {
    pub span: Span,
    /// The index of the element or the block that the node is a child of. It comes before the node.
    pub parent: Option<usize>,
    pub depth: usize,
    pub kind: NodeKind,
}

#[derive(Debug)]
pub enum NodeKind {
    StartTag(StartTag),
    EndTag {
        /// The index of the node.
        start_tag: usize,
    },
    Text {
        /// Given instead of the decoded text, because the source can have a surrogate without its other half. Their
        /// offsets are from the start of the source.
        references: Vec<Reference>,
    },
    Comment {
        /// Whether it is between the `<` and the `>` of a start tag, of which it is no part: neither the tag nor its
        /// attributes have it in their source.
        is_in_tag: bool,
    },
    /// `{a}` between the tags of an element.
    Expression(Expression),
    /// `{...a}` between the tags of an element.
    Spread,
}

#[derive(Debug)]
pub struct StartTag {
    /// `<>` has none.
    pub name: Option<String>,
    pub element_type: ElementType,
    pub namespace: Namespace,
    /// Whether React renders nothing for it but its children.
    pub is_fragment: bool,
    /// The index of the node. `<a/>` has none.
    pub end_tag: Option<usize>,
    pub attributes: Vec<Attribute>,
    /// `None` when the element has no children.
    pub rendered_text: Option<RenderedText>,
}

/// What is known of `{a}` without running it: the fields are those of [`Braces`].
#[derive(Debug)]
pub struct Expression {
    /// Whether what is in it is rendered for each item of a list.
    pub is_each: bool,
    pub renders_unknown_element: bool,
    pub renders_child_nodes: Option<RendersChildNodes>,
    pub text: Option<Vec<Option<TextPiece>>>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct TextPiece {
    /// The part of the source that gives it.
    pub span: Span,
    /// `None` when it is what the source has there.
    pub text: Option<Vec<u16>>,
}

/// What the children of an element render when its content is text (`<style>`, `<title>`). The specification of JSX does
/// not say what anything renders, so this is what React does.
#[derive(Debug, PartialEq, Eq)]
pub enum RenderedText {
    Known(Vec<u16>),
    /// Some of it is code, or an element.
    Unknown,
}

/// A source that is read. What is left is to give its nodes, which does not need the [`Reader`].
pub struct Parsed<'a> {
    source: &'a [u16],
    /// The source as [`to_utf8`] gives it.
    text: String,
    index: Utf16Index,
    tree: SourceTree,
}

/// Reads a source as JavaScript has it: a string that can have a surrogate without its other half.
///
/// # Errors
///
/// When the source has a syntax error, the first one. Its offset is in UTF-16 code units too.
pub fn read<'a>(reader: &Reader, source: &'a [u16]) -> Result<Parsed<'a>, SyntaxError> {
    let text = to_utf8(source);
    let index = Utf16Index::new(&text);
    match reader.read(&text) {
        Ok(tree) => Ok(Parsed {
            source,
            text,
            index,
            tree,
        }),
        Err(error) => Err(SyntaxError {
            offset: index.get(error.offset),
            ..error
        }),
    }
}

/// U+FFFD, which stands for a surrogate without its other half, is one code unit as well: every offset stays the same.
fn to_utf8(source: &[u16]) -> String {
    let ascii: Option<Vec<u8>> = source
        .iter()
        .map(|unit| u8::try_from(*unit).ok().filter(u8::is_ascii))
        .collect();
    ascii
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .unwrap_or_else(|| String::from_utf16_lossy(source))
}

/// What a node of the source tree is in the MLAST.
struct Placed {
    parent: Option<NodeId>,
    depth: usize,
    /// Whether the MLAST has no such node.
    is_left_out: bool,
    /// Whether the content of the element is text whatever is written in it.
    is_raw_text: bool,
    element_type: ElementType,
    namespace: Namespace,
    /// The namespace of a child that does not enter another one.
    inner_namespace: Namespace,
    rendered_text: Option<RenderedText>,
}

impl Parsed<'_> {
    /// Gives the nodes in the order of the source.
    ///
    /// The type of an element is asked for once for each name, since the user can say what a component is by a function.
    /// The name of `<>` is empty.
    #[must_use]
    pub fn nodes(&self, element_type: impl FnMut(&str) -> ElementType) -> Vec<Node> {
        let mut placed = self.place(element_type);
        let mut entries = self.entries(&placed);
        entries.sort_unstable_by_key(|entry| entry.span.start);

        let mut starts = vec![0; placed.len()];
        let mut ends = vec![None; placed.len()];
        for (index, entry) in entries.iter().enumerate() {
            match entry.part {
                Part::Start(id) => starts[id] = index,
                Part::End(id) => ends[id] = Some(index),
                Part::Comment => {}
            }
        }

        let mut nodes = Vec::with_capacity(entries.len());
        let mut end_of_tags = 0;
        // An end tag takes the parent and the depth of its start tag, which is in the list already
        for Entry { span, part } in entries {
            let node = match part {
                Part::Comment => Node {
                    span: self.units(span),
                    parent: None,
                    depth: 0,
                    kind: NodeKind::Comment {
                        is_in_tag: span.start < end_of_tags,
                    },
                },
                Part::End(id) => {
                    let start_tag: &Node = &nodes[starts[id]];
                    Node {
                        span: self.units(span),
                        parent: start_tag.parent,
                        depth: start_tag.depth,
                        kind: NodeKind::EndTag { start_tag: starts[id] },
                    }
                }
                Part::Start(id) => {
                    let place = &mut placed[id];
                    if matches!(self.tree.nodes[id].kind, Kind::Element(_)) {
                        end_of_tags = end_of_tags.max(span.end);
                    }
                    Node {
                        span: self.units(span),
                        parent: place.parent.map(|parent| starts[parent]),
                        depth: place.depth,
                        kind: self.kind(id, place, ends[id]),
                    }
                }
            };
            nodes.push(node);
        }
        nodes
    }

    /// Goes through the tree once: a node comes after what it is written in.
    fn place(&self, mut element_type: impl FnMut(&str) -> ElementType) -> Vec<Placed> {
        let mut types: HashMap<&str, ElementType> = HashMap::new();
        let mut placed: Vec<Placed> = Vec::with_capacity(self.tree.nodes.len());
        for (id, node) in self.tree.nodes.iter().enumerate() {
            let element = match &node.kind {
                Kind::Element(element) => Some(element),
                _ => None,
            };
            // A node that is apart from its place or in an attribute is the root of a tree of its own, and so is an element
            // in one whose content is text
            let parent = match node.place {
                Place::Child(outer) | Place::Expression(outer) if !node.is_apart => {
                    Some(outer).filter(|outer| !placed[*outer].is_raw_text && !placed[*outer].is_left_out)
                }
                _ => None,
            };
            let is_text_of_raw_text =
                element.is_none() && matches!(node.place, Place::Child(outer) if placed[outer].is_raw_text);
            let outer_namespace = parent.map_or(Namespace::Html, |parent| placed[parent].inner_namespace);
            let name = element.and_then(|element| element.name.as_deref()).unwrap_or_default();
            let element_type = match element {
                Some(_) => *types.entry(name).or_insert_with(|| element_type(name)),
                None => ElementType::Html,
            };
            // What a component renders is not known, so its name says nothing: `<Svg>`
            let known_name = if element_type == ElementType::Authored {
                ""
            } else {
                name
            };
            let namespace = match outer_namespace {
                Namespace::Html if known_name.eq_ignore_ascii_case("svg") => Namespace::Svg,
                Namespace::Html if known_name.eq_ignore_ascii_case("math") => Namespace::MathMl,
                outer => outer,
            };
            if let Place::Child(outer) = node.place {
                self.render(id, &mut placed[outer].rendered_text);
            }
            placed.push(Placed {
                parent,
                depth: parent.map_or(0, |parent| placed[parent].depth + 1),
                is_left_out: node.is_overlooked || is_text_of_raw_text,
                // A component can be one too, as the name is all that is asked: `<Script>`
                is_raw_text: namespace == Namespace::Html
                    && ["script", "style"].iter().any(|raw| name.eq_ignore_ascii_case(raw)),
                element_type,
                namespace,
                inner_namespace: if namespace == Namespace::Svg && known_name == "foreignObject" {
                    Namespace::Html
                } else {
                    namespace
                },
                rendered_text: None,
            });
        }
        placed
    }

    /// Adds what a child renders to what the ones before it do.
    fn render(&self, id: NodeId, rendered: &mut Option<RenderedText>) {
        let node = &self.tree.nodes[id];
        let text = match &node.kind {
            Kind::Text => Some(collapse(&decode(
                self.source,
                self.units(node.span),
                &self.references(node.span),
            ))),
            Kind::Expression(braces) => self.rendered_text(braces),
            Kind::Element(_) | Kind::Spread => None,
        };
        match (text, rendered) {
            (_, Some(RenderedText::Unknown)) => {}
            (None, rendered) => *rendered = Some(RenderedText::Unknown),
            (Some(text), Some(RenderedText::Known(before))) => before.extend(text),
            (Some(text), rendered) => *rendered = Some(RenderedText::Known(text)),
        }
    }

    /// The text of an expression that renders nothing but a text.
    fn rendered_text(&self, braces: &Braces) -> Option<Vec<u16>> {
        let mut text = Vec::new();
        for piece in braces.text.as_ref()? {
            text.extend_from_slice(self.units_of(&piece.as_ref()?.text));
        }
        Some(text)
    }

    fn units_of<'b>(&'b self, text: &'b PieceText) -> &'b [u16] {
        match text {
            PieceText::Source(span) => {
                let Span { start, end } = self.units(*span);
                &self.source[start..end]
            }
            PieceText::Other(text) => text,
        }
    }

    fn entries(&self, placed: &[Placed]) -> Vec<Entry> {
        let mut entries: Vec<Entry> = Vec::with_capacity(self.tree.nodes.len() * 2 + self.tree.comments.len());
        for (id, node) in self.tree.nodes.iter().enumerate() {
            if placed[id].is_left_out {
                continue;
            }
            let span = match &node.kind {
                Kind::Element(element) => {
                    entries.extend(element.closing.map(|span| Entry {
                        span,
                        part: Part::End(id),
                    }));
                    element.opening
                }
                _ => node.span,
            };
            entries.push(Entry {
                span,
                part: Part::Start(id),
            });
        }
        entries.extend(self.tree.comments.iter().map(|span| Entry {
            span: *span,
            part: Part::Comment,
        }));
        entries
    }

    fn kind(&self, id: NodeId, place: &mut Placed, end_tag: Option<usize>) -> NodeKind {
        let node = &self.tree.nodes[id];
        match &node.kind {
            Kind::Element(element) => NodeKind::StartTag(StartTag {
                name: element.name.clone(),
                element_type: place.element_type,
                namespace: place.namespace,
                is_fragment: element
                    .name
                    .as_deref()
                    .is_none_or(|name| matches!(name, "Fragment" | "React.Fragment")),
                end_tag,
                attributes: element
                    .attributes
                    .iter()
                    .map(|attribute| self.attribute(*attribute))
                    .collect(),
                rendered_text: place.rendered_text.take(),
            }),
            Kind::Text => NodeKind::Text {
                references: self.references(node.span),
            },
            Kind::Expression(braces) => NodeKind::Expression(self.expression(braces)),
            Kind::Spread => NodeKind::Spread,
        }
    }

    fn expression(&self, braces: &Braces) -> Expression {
        Expression {
            is_each: braces.is_map,
            renders_unknown_element: braces.renders_unknown_element,
            renders_child_nodes: braces.renders_child_nodes,
            text: braces.text.as_ref().map(|pieces| {
                pieces
                    .iter()
                    .map(|piece| {
                        piece.as_ref().map(|piece| TextPiece {
                            span: self.units(piece.span),
                            text: (piece.text != PieceText::Source(piece.span))
                                .then(|| self.units_of(&piece.text).to_vec()),
                        })
                    })
                    .collect()
            }),
        }
    }

    fn attribute(&self, attribute: Attribute) -> Attribute {
        Attribute {
            span: self.units(attribute.span),
            kind: match attribute.kind {
                AttributeKind::Spread => AttributeKind::Spread,
                AttributeKind::Named { name, value } => AttributeKind::Named {
                    name: self.units(name),
                    value: value.map(|value| match value {
                        AttributeValue::Quoted(span) => AttributeValue::Quoted(self.units(span)),
                        AttributeValue::Expression(span) => AttributeValue::Expression(self.units(span)),
                        AttributeValue::Element(span) => AttributeValue::Element(self.units(span)),
                    }),
                },
            },
        }
    }

    fn references(&self, span: Span) -> Vec<Reference> {
        references(&self.text[span.start..span.end])
            .into_iter()
            .map(|reference| Reference {
                start: self.index.get(span.start + reference.start),
                end: self.index.get(span.start + reference.end),
                ..reference
            })
            .collect()
    }

    fn units(&self, span: Span) -> Span {
        Span {
            start: self.index.get(span.start),
            end: self.index.get(span.end),
        }
    }
}

/// A node before it has its place in the list. Its offsets are in bytes.
struct Entry {
    span: Span,
    part: Part,
}

#[derive(Clone, Copy)]
enum Part {
    /// The node, or its start tag when it is an element.
    Start(NodeId),
    /// The end tag of the element.
    End(NodeId),
    Comment,
}
