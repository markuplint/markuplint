use markuplint_core::mlast::{DocumentSettings, ElementType, MLASTAttr, MLASTBlockBehavior, NamespaceURI, SlotTarget};

use crate::arena::NodeId;
use crate::pretender::PretenderContext;
use crate::tree::local_name_of;

#[derive(Debug, Clone)]
pub enum DomNode {
    Document(DocumentData),
    Element(ElementData),
    Text(TextData),
    Comment(CommentData),
    Doctype(DoctypeData),
    PSBlock(PSBlockData),
    EndTag(EndTagData),
}

impl DomNode {
    /// `Document` has no `NodeBase` (its fields are inlined into `DocumentData`), so it returns `None`.
    #[must_use]
    pub fn base(&self) -> Option<&NodeBase> {
        match self {
            Self::Document(_) => None,
            Self::Element(d) => Some(&d.base),
            Self::Text(d) => Some(&d.base),
            Self::Comment(d) => Some(&d.base),
            Self::Doctype(d) => Some(&d.base),
            Self::PSBlock(d) => Some(&d.base),
            Self::EndTag(d) => Some(&d.base),
        }
    }

    pub(crate) fn base_mut(&mut self) -> Option<&mut NodeBase> {
        match self {
            Self::Document(_) => None,
            Self::Element(d) => Some(&mut d.base),
            Self::Text(d) => Some(&mut d.base),
            Self::Comment(d) => Some(&mut d.base),
            Self::Doctype(d) => Some(&mut d.base),
            Self::PSBlock(d) => Some(&mut d.base),
            Self::EndTag(d) => Some(&mut d.base),
        }
    }

    #[must_use]
    pub fn uuid(&self) -> Option<&str> {
        match self {
            Self::Document(_) => None,
            _ => self.base().map(|b| b.uuid.as_str()),
        }
    }

    #[must_use]
    pub fn id(&self) -> NodeId {
        match self {
            Self::Document(d) => d.id,
            Self::Element(d) => d.base.id,
            Self::Text(d) => d.base.id,
            Self::Comment(d) => d.base.id,
            Self::Doctype(d) => d.base.id,
            Self::PSBlock(d) => d.base.id,
            Self::EndTag(d) => d.base.id,
        }
    }

    #[must_use]
    pub fn parent_id(&self) -> Option<NodeId> {
        match self {
            Self::Document(_) => None,
            Self::Element(d) => d.base.parent,
            Self::Text(d) => d.base.parent,
            Self::Comment(d) => d.base.parent,
            Self::Doctype(d) => d.base.parent,
            Self::PSBlock(d) => d.base.parent,
            Self::EndTag(d) => d.base.parent,
        }
    }

    #[must_use]
    pub fn children(&self) -> &[NodeId] {
        match self {
            Self::Document(d) => &d.children,
            Self::Element(d) => &d.base.children,
            Self::Text(_) | Self::Comment(_) | Self::Doctype(_) | Self::EndTag(_) => &[],
            Self::PSBlock(d) => &d.base.children,
        }
    }

    #[must_use]
    pub fn as_element(&self) -> Option<&ElementData> {
        match self {
            Self::Element(d) => Some(d),
            _ => None,
        }
    }

    /// Mirrors TS `pureChildren()` filtering: `EndTag`
    /// and nodes with `is_bogus = true` (`Text`, `Comment`, `PSBlock`) are excluded
    /// from pure child iteration.
    #[must_use]
    pub fn is_bogus(&self) -> bool {
        match self {
            Self::EndTag(_) => true,
            Self::Text(d) => d.is_bogus,
            Self::Comment(d) => d.is_bogus,
            Self::PSBlock(d) => d.is_bogus,
            Self::Document(_) | Self::Element(_) | Self::Doctype(_) => false,
        }
    }
}

#[derive(Debug, Clone)]
pub struct NodeBase {
    pub id: NodeId,
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    /// Of an element, its name in the DOM ([`crate::tree::local_name_of`]), which a name of a spec, a selector or another
    /// element is compared with as it is. The name in the source is
    /// [`crate::helpers::get_raw_tag_name`].
    pub node_name: String,
    pub parent: Option<NodeId>,
    pub children: Vec<NodeId>,
    pub next_sibling: Option<NodeId>,
    pub prev_sibling: Option<NodeId>,
    pub depth: u32,
}

#[derive(Debug, Clone)]
pub struct DocumentData {
    pub id: NodeId,
    pub raw: String,
    pub is_fragment: bool,
    pub unknown_parse_error: Option<String>,
    pub children: Vec<NodeId>,
}

#[derive(Debug, Clone)]
#[allow(clippy::struct_excessive_bools)] // one flag per field of the TS `MLElement` it mirrors
pub struct ElementData {
    pub base: NodeBase,
    pub namespace: NamespaceURI,
    pub element_type: ElementType,
    pub is_fragment: bool,
    pub attributes: Vec<MLASTAttr>,
    pub has_spread_attr: bool,
    pub block_behavior: Option<MLASTBlockBehavior>,
    /// TS `MLElement#renderedAway`: what the parser says of whether the framework renders the element away
    /// (see [`crate::tree::is_rendered_away`], which is what a caller reads).
    pub rendered_away: Option<bool>,
    /// TS `MLElement#renderedRawText`: the text that the element renders as a raw-text element, when its language
    /// writes it otherwise than as the source between the tags (see `MLASTElement::rendered_raw_text`).
    pub rendered_raw_text: Option<markuplint_core::mlast::RenderedRawText>,
    /// TS `MLElement#slotTarget`: the slot of the parent component that the children of a `v-slot` template
    /// are passed to.
    pub slot_target: Option<SlotTarget>,
    /// TS `MLDocument#isPassThroughComponent` of the name as written (see `MLASTElement::is_pass_through_component`).
    pub is_pass_through_component: bool,
    /// TS `MLParser#isNativeTag` of the name as written (see `MLASTElement::is_native_tag`).
    pub is_native_tag: Option<bool>,
    /// The name as the parser gives it, when the name in the DOM (`base.node_name`) is another
    /// ([`Self::settle`]).
    pub written_name: Option<String>,
    pub pair_node_id: Option<NodeId>,
    pub tag_open_char: String,
    pub tag_close_char: String,
    /// Whether no start tag in the source is this element's own: its tag is omitted, or the tree builder made a
    /// misnested formatting element again, which has no `raw` and no attributes. It is an element of the document all
    /// the same, so a rule does not skip it (`require-attr` on `html` asks the one whose tag is omitted too), except
    /// for a rule about how a tag is written.
    pub is_ghost: bool,
    pub close_tag: Option<CloseTagInfo>,
    /// Set by the pretending pass; see [`crate::pretender`].
    pub pretender_context: Option<PretenderContext>,
}

impl ElementData {
    /// Makes of the element what the DOM has under `settings`: its name ([`crate::tree::local_name_of`]), from the name
    /// that the parser gave it, and each of its attributes
    /// ([`belong_to`](markuplint_core::mlast::MLASTHTMLAttr::belong_to)). They are up to its namespace and its type, so
    /// what changes one of the two calls it again.
    pub fn settle(&mut self, settings: &DocumentSettings) {
        let written = self
            .written_name
            .take()
            .unwrap_or_else(|| std::mem::take(&mut self.base.node_name));
        let name = local_name_of(&written, &self.element_type, &self.namespace, settings).into_owned();
        self.written_name = (name != written).then_some(written);
        self.base.node_name = name;
        for attr in &mut self.attributes {
            if let MLASTAttr::HTMLAttr(attr) = attr {
                attr.belong_to(&self.element_type, &self.namespace, settings);
            }
        }
    }
}

#[derive(Debug, Clone)]
pub struct CloseTagInfo {
    pub raw: String,
    /// Offset of the `<` that starts the close tag in [`DomArena::source`](crate::arena::DomArena::source)
    /// (TS `closeTag.startOffset`).
    pub offset: usize,
    /// 1-based line number.
    pub line: u32,
    /// 1-based column number.
    pub col: u32,
}

#[derive(Debug, Clone)]
pub struct TextData {
    pub base: NodeBase,
    /// `true` when this text node originates from a bogus/orphaned end tag.
    pub is_bogus: bool,
}

#[derive(Debug, Clone)]
pub struct CommentData {
    pub base: NodeBase,
    pub is_bogus: bool,
}

#[derive(Debug, Clone)]
pub struct DoctypeData {
    pub base: NodeBase,
    pub name: String,
    pub public_id: String,
    pub system_id: String,
}

/// Preprocessor-specific block (`PSBlock`) node data.
#[derive(Debug, Clone)]
pub struct PSBlockData {
    pub base: NodeBase,
    pub is_fragment: bool,
    pub block_behavior: Option<MLASTBlockBehavior>,
    pub is_bogus: bool,
}

/// End tags carry no semantic content but are preserved for position tracking.
#[derive(Debug, Clone)]
pub struct EndTagData {
    pub base: NodeBase,
}
