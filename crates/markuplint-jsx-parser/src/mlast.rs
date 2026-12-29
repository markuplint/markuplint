//! The nodes of the MLAST, which is what `@markuplint/jsx-parser` gives for a source.
//!
//! Two things are left to JavaScript: cutting the pieces out of the source, because a Rust string cannot hold all of them
//! ([`read`]), and splitting an attribute into its tokens, which follow from the offsets given here.

use std::collections::HashMap;

use markuplint_utf16::Utf16Index;

use crate::{
    braces::{Braces, PieceText, RendersChildNodes},
    reader::Reader,
    svg::{NAMES_IN_ANY_FRAGMENT, SVG_ELEMENTS},
    syntax_error::SyntaxError,
    text::{Reference, collapse, decode, references},
    tree::{self, Attribute, AttributeKind, AttributeValue, Element, Kind, NodeId, Place, SourceTree, Span},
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
    /// An element that is not written, around what is given to code: [`Kind::Unknown`].
    Unknown {
        namespace: Namespace,
    },
    /// See [`Kind::Elsewhere`].
    Elsewhere(Expression),
    /// See [`Kind::Value`].
    Value(Expression),
}

#[derive(Debug)]
pub struct StartTag {
    /// `<>` has none.
    pub name: Option<String>,
    pub element_type: ElementType,
    pub namespace: Namespace,
    /// What the names of the elements beside it tell of the namespace, where nothing around them tells it.
    pub fragment_namespace: FragmentNamespace,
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
#[must_use]
pub fn to_utf8(source: &[u16]) -> String {
    let ascii: Option<Vec<u8>> = source
        .iter()
        .map(|unit| u8::try_from(*unit).ok().filter(u8::is_ascii))
        .collect();
    ascii
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .unwrap_or_else(|| String::from_utf16_lossy(source))
}

/// What the names of the elements that are written side by side tell of their namespace.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FragmentNamespace {
    /// They are not asked, as an element around them tells it.
    NotAsked,
    Unknown,
    Known(Namespace),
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
    fragment_namespace: FragmentNamespace,
    /// The namespace of a child that does not enter another one.
    inner_namespace: Namespace,
    /// The namespace that the innermost element around a child gives it. A component and a fragment are no such element.
    known_namespace: Namespace,
    /// Whether no element around a child tells its namespace: there is none, or what is written there is given to a
    /// component.
    is_open: bool,
    rendered_text: Option<RenderedText>,
}

/// The names of the elements that are rendered side by side, a component left out.
#[derive(Debug, Clone, Copy, Default)]
struct Names {
    /// Whether one of them is of HTML only.
    has_html: bool,
    /// Whether one of them is of SVG only.
    has_svg: bool,
}

impl Names {
    fn of(name: &str) -> Self {
        if NAMES_IN_ANY_FRAGMENT.contains(&name) {
            return Self::default();
        }
        let has_svg = SVG_ELEMENTS.contains(&name);
        Self {
            has_html: !has_svg,
            has_svg,
        }
    }

    fn namespace(self) -> Option<Namespace> {
        match self {
            Self { has_html: true, .. } => Some(Namespace::Html),
            Self { has_svg: true, .. } => Some(Namespace::Svg),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct Fragment {
    /// What the node is among the ones beside it: what is in it when it is rendered away.
    of_itself: Names,
    of_children: Names,
}

/// The node that this one is directly in, unless it is the root of a tree of its own.
fn place_of(node: &tree::Node) -> Option<NodeId> {
    match node.place {
        Place::Child(outer) | Place::Expression(outer) if !node.is_apart => Some(outer),
        _ => None,
    }
}

/// Whether React renders nothing for an element but its children.
fn is_fragment(element: &Element) -> bool {
    element
        .name
        .as_deref()
        .is_none_or(|name| matches!(name, "Fragment" | "React.Fragment"))
}

impl Parsed<'_> {
    /// Gives the nodes in the order of the source. A node can come before the one that it is in: an element that is rendered
    /// where a variable is ([`Kind::Value`]).
    ///
    /// The type of an element is asked for once for each name, since the user can say what a component is by a function.
    /// The name of `<>` is empty.
    #[must_use]
    pub fn nodes(&self, element_type: impl FnMut(&str) -> ElementType) -> Vec<Node> {
        let mut placed = self.place(element_type);
        let mut entries = self.entries(&placed);
        // One that stands around another one starts where that does, and is before it
        entries.sort_by_key(|entry| entry.span.start);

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
        let element_types: Vec<ElementType> = self
            .tree
            .nodes
            .iter()
            .map(|node| match &node.kind {
                Kind::Element(element) => {
                    let name = element.name.as_deref().unwrap_or_default();
                    *types.entry(name).or_insert_with(|| element_type(name))
                }
                _ => ElementType::Html,
            })
            .collect();
        let fragments = self.fragments(&element_types);
        let mut placed: Vec<Placed> = Vec::with_capacity(self.tree.nodes.len());
        for (id, node) in self.tree.nodes.iter().enumerate() {
            let element = match &node.kind {
                Kind::Element(element) => Some(element),
                _ => None,
            };
            let is_unknown = matches!(node.kind, Kind::Unknown);
            let is_elsewhere = matches!(node.kind, Kind::Elsewhere(_));
            // A node that is apart from its place or in an attribute is the root of a tree of its own, and so is an element
            // in one whose content is text
            let parent = place_of(node).filter(|outer| !placed[*outer].is_raw_text && !placed[*outer].is_left_out);
            let is_text_of_raw_text =
                element.is_none() && matches!(node.place, Place::Child(outer) if placed[outer].is_raw_text);
            // At a root, the names of what is there are all that tells, and so they are in another place of the document
            let (outer_namespace, known_namespace, is_in_open) = parent.filter(|_| !is_elsewhere).map_or_else(
                || {
                    let names = if is_elsewhere {
                        fragments[id].of_children
                    } else {
                        fragments[id].of_itself
                    };
                    let namespace = names.namespace().unwrap_or(Namespace::Html);
                    (namespace, Namespace::Html, true)
                },
                |parent| {
                    let parent = &placed[parent];
                    (parent.inner_namespace, parent.known_namespace, parent.is_open)
                },
            );
            let name = element.and_then(|element| element.name.as_deref()).unwrap_or_default();
            let element_type = element_types[id];
            // What a component renders is not known, so its name says nothing: `<Svg>`
            let known_name = if element_type == ElementType::Authored {
                ""
            } else {
                name
            };
            let can_enter = is_in_open || outer_namespace == Namespace::Html;
            let namespace = if can_enter && known_name.eq_ignore_ascii_case("svg") {
                Namespace::Svg
            } else if can_enter && known_name.eq_ignore_ascii_case("math") {
                Namespace::MathMl
            } else {
                outer_namespace
            };
            let fragment_namespace = if is_in_open {
                let names = parent.map_or(fragments[id].of_itself, |parent| fragments[parent].of_children);
                names
                    .namespace()
                    .map_or(FragmentNamespace::Unknown, FragmentNamespace::Known)
            } else {
                FragmentNamespace::NotAsked
            };
            let is_rendered_away = !is_unknown && element.is_none_or(is_fragment);
            let is_component = is_unknown || (!is_rendered_away && element_type == ElementType::Authored);
            // A component that is written in an `svg` is taken to render there what it is given
            let is_open = if is_component {
                known_namespace == Namespace::Html
            } else {
                is_rendered_away && is_in_open
            };
            let inner_namespace = if is_open {
                fragments[id].of_children.namespace().unwrap_or(namespace)
            } else if namespace == Namespace::Svg && known_name == "foreignObject" {
                Namespace::Html
            } else {
                namespace
            };
            if let Place::Child(outer) = node.place {
                self.render(id, &mut placed[outer].rendered_text);
            }
            placed.push(Placed {
                parent,
                depth: parent.map_or(0, |parent| placed[parent].depth + 1),
                is_left_out: is_text_of_raw_text,
                // A component can be one too, as the name is all that is asked: `<Script>`
                is_raw_text: namespace == Namespace::Html
                    && ["script", "style"].iter().any(|raw| name.eq_ignore_ascii_case(raw)),
                element_type,
                namespace,
                fragment_namespace,
                inner_namespace,
                known_namespace: if is_component || is_rendered_away {
                    known_namespace
                } else {
                    inner_namespace
                },
                is_open,
                rendered_text: None,
            });
        }
        placed
    }

    /// What each node tells of the namespace of the ones around it, by the same rule as `inferFragmentNamespace` of
    /// `@markuplint/parser-utils`.
    fn fragments(&self, element_types: &[ElementType]) -> Vec<Fragment> {
        let mut fragments = vec![Fragment::default(); self.tree.nodes.len()];
        // What is in a node comes after it
        for (id, node) in self.tree.nodes.iter().enumerate().rev() {
            let of_children = fragments[id].of_children;
            let of_itself = match &node.kind {
                Kind::Text | Kind::Unknown | Kind::Elsewhere(_) => Names::default(),
                Kind::Expression(_) | Kind::Spread | Kind::Value(_) => of_children,
                Kind::Element(element) => match element.name.as_deref() {
                    _ if is_fragment(element) => of_children,
                    // It is of HTML or of SVG as what is in it is
                    Some("a") => of_children,
                    Some(name) if element_types[id] != ElementType::Authored => Names::of(name),
                    _ => Names::default(),
                },
            };
            fragments[id].of_itself = of_itself;
            if let Some(outer) = place_of(node) {
                let names = &mut fragments[outer].of_children;
                names.has_html |= of_itself.has_html;
                names.has_svg |= of_itself.has_svg;
            }
        }
        fragments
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
            Kind::Element(_) | Kind::Spread | Kind::Unknown | Kind::Elsewhere(_) | Kind::Value(_) => None,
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
                Kind::Unknown => Span {
                    start: node.span.start,
                    end: node.span.start,
                },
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
                fragment_namespace: place.fragment_namespace,
                is_fragment: is_fragment(element),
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
            Kind::Unknown => NodeKind::Unknown {
                namespace: place.namespace,
            },
            Kind::Elsewhere(braces) => NodeKind::Elsewhere(self.expression(braces)),
            Kind::Value(value) => NodeKind::Value(Expression {
                is_each: value.is_each,
                renders_unknown_element: value.renders_unknown_element,
                renders_child_nodes: value.renders_child_nodes,
                text: value.renders_text.then(|| vec![None]),
            }),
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
