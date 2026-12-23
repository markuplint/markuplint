//! The pretending pass — the Rust counterpart of `MLElement#pretending()`
//! (`packages/@markuplint/ml-core/src/ml-dom/node/element.ts`) and of
//! `MLDocument#pretending`, which calls it for every element before rule mapping.
//!
//! Each matched element takes the identity of what it pretends to be in place;
//! see `markuplint_dom::pretender` for why the identity is rewritten rather than
//! delegated as in TS, and what that changes.

mod attrs;

use std::collections::HashSet;
use std::sync::Arc;

use markuplint_core::literal::LiteralRendering;
use markuplint_core::mlast::{
    AttrNameRoute, DocumentSettings, ElementType, IntegrationPoints, MLASTAttr, MLASTHTMLAttr, NamespaceURI,
};
use markuplint_core::namespace::{NamespaceParent, get_child_namespace};
use markuplint_core::pretender::{
    OriginalNode, Pretender, PretenderAs, PretenderAttr, PretenderContent, PretenderNamespace, Slot, Slots,
};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{attr_value, find_deciding_attr, get_attr_node_from_el, is_named_by};
use markuplint_dom::node::{DomNode, ElementData, NodeBase};
use markuplint_dom::pretender::{OriginalIdentity, Pretended, PretenderContext, SlotContent, SlotEntry};
use markuplint_dom::tree::{local_name_of, without_prefix};
use markuplint_selector::ast::SelectorList;
use markuplint_types::spec::types::MLMLSpec;
use markuplint_types::whatwg::custom_element_name::is_custom_element_name;

use crate::diagnostic::{ConfigFailure, parse_config_selector};
use crate::helpers::renders_what_is_not_known;
use crate::matching::MatchState;

use self::attrs::{AttrEnv, AttrOwner, create_pretender_attrs, inherited_attrs, take_over};
pub(crate) use self::attrs::{is_pretended_attr, is_pretended_html_attr};

/// Whether [`apply_pretenders`] can change anything: a pretender is configured, or a non-HTML
/// element has an `as` attribute (which makes it pretend with no pretender at all). Lets a
/// document without either skip the copy of its arena.
#[must_use]
pub fn may_pretend(arena: &DomArena, pretenders: &[Pretender]) -> bool {
    !pretenders.is_empty()
        || arena
            .elements()
            .any(|(_, el)| el.element_type != ElementType::Html && get_attr_node_from_el(el, "as").is_some())
}

/// Applies `pretenders` to every element of `arena`, in document order.
///
/// The first pretender whose selector matches wins. An element matched by none
/// pretends to be the element named by its `as` attribute, unless it is an
/// HTML element. A recognized HTML element never pretends (issue #3740: letting
/// `<marquee>` pretend to be a `div` would hide the rules keyed on `marquee`).
///
/// Selectors see the elements processed before as what they pretend to be, as
/// in TS, so `ul > x-item` matches an `x-item` whose parent `x-list` pretends to
/// be a `ul`, and `x-list > x-item` no longer does.
///
/// # Errors
///
/// When an element comes to a pretender whose selector cannot be read (TS throws an
/// `InvalidSelectorError` while it builds the document). The elements before it pretend.
pub(crate) fn apply_pretenders(
    arena: &mut DomArena,
    pretenders: &[Pretender],
    literals: &LiteralRendering,
    spec: &MLMLSpec,
) -> Result<(), ConfigFailure> {
    let env = AttrEnv {
        literals,
        settings: arena.settings(),
    };
    let selectors: Vec<_> = pretenders
        .iter()
        .map(|pretender| parse_config_selector(&pretender.selector, spec))
        .collect();
    let ids: Vec<NodeId> = arena.elements().map(|(id, _)| id).collect();
    let mut reresolved = HashSet::new();
    for id in ids {
        let rendered = rendered_in(arena, id);
        resolve_namespace(arena, id, rendered, &mut reresolved);
        pretend(arena, id, pretenders, &selectors, spec, &env, rendered)?;
    }
    Ok(())
}

/// Where an element is rendered (TS `#getRenderedParent`).
#[derive(Debug, Clone, Copy)]
enum RenderedIn {
    /// At the top level.
    TopLevel,
    /// In the element that it is written in.
    Parent(NodeId),
    /// In the element that the component that it is written in renders the children in.
    Component(NodeId),
    /// In one of the slots of a component that give the children different namespaces.
    Unknown,
}

/// TS `#getRenderedParent`: when the parent is a component, the element the component
/// renders its children in; otherwise the parent. A custom element puts its children in its
/// light DOM, where they keep the namespace they are parsed in, so it is the parent. The
/// parent has pretended already, as the elements are visited in document order.
fn rendered_in(arena: &DomArena, id: NodeId) -> RenderedIn {
    let Some(parent_id) = arena.parent_element(id) else {
        return RenderedIn::TopLevel;
    };
    match arena
        .get(parent_id)
        .and_then(DomNode::as_element)
        .and_then(ElementData::pretended)
    {
        Some(p) if p.original.element_type != ElementType::WebComponent => {
            p.children_in.map_or(RenderedIn::Unknown, RenderedIn::Component)
        }
        _ => RenderedIn::Parent(parent_id),
    }
}

/// TS `#getChildNamespace` of the element `id`: the namespace that it gives a child named `name`, or with no name any
/// element. With `original`, it is read as it is written, not as what it pretends to be. A component is no integration
/// point, whatever its name. The names are those that are written, as a parser reads them: with a prefix (`svg:svg`), a
/// name is that of no element that has a namespace of its own.
fn child_namespace(arena: &DomArena, id: NodeId, original: bool, name: Option<&str>) -> NamespaceURI {
    let Some(el) = arena.get(id).and_then(DomNode::as_element) else {
        return NamespaceURI::XHTML;
    };
    let identity = el.identity(original);
    let encoding = find_deciding_attr(identity.element_type, identity.attributes, |attr| {
        is_named_by(el, attr, "encoding")
    });
    get_child_namespace(
        name,
        NamespaceParent {
            namespace: identity.namespace,
            name: (*identity.element_type != ElementType::Authored).then_some(identity.written_name),
            encoding: encoding.map(attr_value),
        },
        arena.settings().integration_points,
    )
}

/// TS `#resolveNamespace`: the parser gives the children written inside a component the
/// namespace of where the component is written, as it does not know what the component
/// renders (in `<Icon><path /></Icon>`, where `Icon` renders `<svg>`, `path` is HTML to it).
/// An element is re-resolved for the element it is rendered in, unless its parent is where
/// the parser put it. A component is given no name, as its own name is not an element's.
fn resolve_namespace(arena: &mut DomArena, id: NodeId, rendered: RenderedIn, reresolved: &mut HashSet<NodeId>) {
    let (parent_id, original) = match rendered {
        RenderedIn::Parent(parent_id) if reresolved.contains(&parent_id) => (parent_id, true),
        RenderedIn::Component(wrapper) => (wrapper, false),
        RenderedIn::Parent(_) | RenderedIn::TopLevel | RenderedIn::Unknown => return,
    };
    let Some(el) = arena.get(id).and_then(DomNode::as_element) else {
        return;
    };
    let name = (el.element_type != ElementType::Authored).then_some(el.identity(false).written_name);
    let namespace = child_namespace(arena, parent_id, original, name);
    if namespace == el.namespace {
        return;
    }
    let settings = arena.settings();
    if let Some(el) = arena.element_mut(id) {
        el.namespace = namespace;
        el.settle(&settings);
        reresolved.insert(id);
    }
}

/// TS `#getNamespaceInPlace`: the namespace of an element named `name` rendered where `el` is,
/// for the element `el` pretends to be. For a component it is taken from where the component
/// is rendered, as a parser may have taken the name of the component for an element.
fn namespace_in_place(arena: &DomArena, el: &ElementData, name: Option<&str>, rendered: RenderedIn) -> NamespaceURI {
    let here = match (&el.element_type, rendered) {
        (ElementType::Authored, RenderedIn::TopLevel) => NamespaceURI::XHTML,
        (ElementType::Authored, RenderedIn::Parent(parent)) => child_namespace(arena, parent, true, None),
        (ElementType::Authored, RenderedIn::Component(wrapper)) => child_namespace(arena, wrapper, false, None),
        _ => el.namespace.clone(),
    };
    let place = NamespaceParent {
        namespace: &here,
        name: None,
        encoding: None,
    };
    get_child_namespace(name, place, IntegrationPoints::Html)
}

/// The element that a pretender makes of a component.
struct Target {
    /// The name as the definition writes it, or as the document folds the one at the usage site
    /// ([`name_at_usage_site`]).
    written_name: String,
    /// The name in the DOM.
    name: String,
    element_type: ElementType,
    namespace: NamespaceURI,
}

/// The entry of the pretenders that an element is to have.
enum Found<'a> {
    Entry(&'a Pretender),
    Nothing,
    /// The markup does not say whether an entry applies (`type={t}`, a spread attribute): the element is neither that one
    /// nor one of the entries after it, so it stays a component that no pretender resolved.
    NotKnown,
}

fn find_pretender<'a>(
    arena: &DomArena,
    id: NodeId,
    pretenders: &'a [Pretender],
    selectors: &[Result<Option<Arc<SelectorList>>, ConfigFailure>],
    spec: &MLMLSpec,
) -> Result<Found<'a>, ConfigFailure> {
    for (pretender, selector) in pretenders.iter().zip(selectors) {
        let Some(selector) = selector.as_ref().map_err(Clone::clone)? else {
            continue;
        };
        match crate::matching::match_state(selector, arena, id, spec) {
            MatchState::Matched => return Ok(Found::Entry(pretender)),
            MatchState::Unknown => return Ok(Found::NotKnown),
            MatchState::Unmatched => {}
        }
    }
    Ok(Found::Nothing)
}

/// TS `MLElement#pretending()`.
fn pretend(
    arena: &mut DomArena,
    id: NodeId,
    pretenders: &[Pretender],
    selectors: &[Result<Option<Arc<SelectorList>>, ConfigFailure>],
    spec: &MLMLSpec,
    env: &AttrEnv<'_>,
    rendered: RenderedIn,
) -> Result<(), ConfigFailure> {
    let Some(el) = arena.get(id).and_then(DomNode::as_element) else {
        return Ok(());
    };
    // TS `MLDocument#isNativeTag`: the rule of the parser when it has one, else the specification
    if el.element_type == ElementType::Html
        && el
            .is_native_tag
            .unwrap_or_else(|| crate::aria_check::spec_of(spec, el).is_some())
    {
        return Ok(());
    }

    let matched = match find_pretender(arena, id, pretenders, selectors, spec)? {
        Found::Entry(pretender) => Some(pretender),
        Found::Nothing => None,
        Found::NotKnown => return Ok(()),
    };

    // `pretenderConfig?.as ?? <the as attribute>`: the first pretender that matches decides, and
    // when it has no `as`, the later ones are not tried.
    let as_of_attribute;
    let (as_, as_is_component, from_as_attribute) = if let Some((as_, as_is_component)) =
        matched.and_then(|pretender| Some((pretender.as_.as_ref()?, pretender.as_is_component)))
    {
        (as_, as_is_component, false)
    } else {
        // Without a pretender given for it, a component that has the `as` attribute stands for the
        // element that it names. That is a guess from one attribute: what is rendered is the element,
        // and nothing of its attributes is known (`from_as_attribute`). Not so for a custom element,
        // which is the element that it is written as, with the attributes it is written with: its `as`
        // is still what tells the element, so it is not one of those attributes either.
        let Some(node) = as_attribute_pretender(el) else {
            return Ok(());
        };
        as_of_attribute = PretenderAs::Node(node);
        (&as_of_attribute, false, renders_what_is_not_known(el, &env.settings))
    };

    let origin = el.clone();
    let Some(target) = target_of(arena, &origin, as_, as_is_component, rendered, &env.settings) else {
        return Ok(());
    };

    // A bare name has no attributes: TS builds the `as` element with an empty
    // attribute list, whatever the matched element has.
    let mut attributes = Vec::new();
    let mut aria = None;
    let mut inherit_attrs = false;
    let mut renders_children = true;
    if let PretenderAs::Node(node) = as_ {
        let owner = AttrOwner {
            element_type: &target.element_type,
            namespace: &target.namespace,
            name: &target.name,
        };
        inherit_attrs = node.inherit_attrs == Some(true);
        if inherit_attrs {
            attributes = inherited_attrs(&origin, node);
            take_over(&mut attributes, &owner, env);
        }
        if let Some(attrs) = &node.attrs {
            attributes.extend(create_pretender_attrs(&origin, attrs, &origin.base.uuid, &owner, env));
        }
        aria.clone_from(&node.aria);
        renders_children = node.slots != Slots::Null;
    }

    let Some(el) = arena.element_mut(id) else {
        return Ok(());
    };
    let written_name = (target.written_name != target.name).then_some(target.written_name);
    let original = OriginalIdentity {
        node_name: std::mem::replace(&mut el.base.node_name, target.name),
        written_name: std::mem::replace(&mut el.written_name, written_name),
        namespace: std::mem::replace(&mut el.namespace, target.namespace),
        element_type: std::mem::replace(&mut el.element_type, target.element_type),
        attributes: std::mem::replace(&mut el.attributes, attributes),
        has_spread_attr: el.has_spread_attr,
    };
    el.pretender_context = Some(PretenderContext::Pretender(Box::new(Pretended {
        original,
        aria,
        slot_content: None,
        renders_children,
        children_in: Some(id),
        from_as_attribute,
        inherit_attrs,
    })));
    if from_as_attribute {
        // TS `hasSpreadAttr`: the component may set attributes of its own
        el.has_spread_attr = true;
    }

    // The virtual elements are rendered in the element that is made above
    let PretenderAs::Node(node) = as_ else {
        return Ok(());
    };
    let (slot_content, children_in) = create_slot_content(arena, &origin, id, node, env);
    if let Some(PretenderContext::Pretender(pretended)) =
        arena.element_mut(id).and_then(|el| el.pretender_context.as_mut())
    {
        pretended.slot_content = slot_content;
        pretended.children_in = children_in;
    }
    Ok(())
}

/// `None` when the attribute that names the element has a value that is not known until it is rendered (`as={tag}`), or
/// an empty one: the component is not resolved.
fn target_of(
    arena: &DomArena,
    origin: &ElementData,
    as_: &PretenderAs,
    as_is_component: bool,
    rendered: RenderedIn,
    settings: &DocumentSettings,
) -> Option<Target> {
    let (written, is_stated, is_component, stated_namespace) = match as_ {
        PretenderAs::Name(name) => (name.clone(), true, as_is_component, None),
        PretenderAs::Node(node) => {
            let naming_attr = node
                .element_from_attr
                .as_deref()
                .and_then(|name| get_attr_node_from_el(origin, name));
            if let Some(attr) = naming_attr {
                let value = known_value(attr)?;
                let (name, is_component) =
                    name_at_usage_site(arena, origin, value, attr.is_component_name, rendered, settings);
                (name, false, is_component, node.namespace)
            } else {
                (node.element.clone(), true, node.is_component, node.namespace)
            }
        }
    };
    // A component is given no name for the namespace (`Svg` would enter SVG), and is `authored`
    let namespace = stated_namespace.map_or_else(
        || namespace_in_place(arena, origin, (!is_component).then_some(written.as_str()), rendered),
        PretenderNamespace::uri,
    );
    let element_type = if is_component {
        ElementType::Authored
    } else {
        ElementType::Html
    };
    // In a configuration a prefix is how the specs tell an element of SVG (`svg:rect`), and no part of the name, whatever
    // the language of the document makes of one ([`local_name_of`]). It gives the element no namespace: that is the one of
    // where the element is.
    let name = if is_stated { without_prefix(&written) } else { &written };
    Some(Target {
        name: local_name_of(name, &element_type, &namespace, settings).into_owned(),
        written_name: written,
        element_type,
        namespace,
    })
}

/// The value of an attribute that names an element (TS `#readKnownAttrValue`): `None` when it is known only when it is
/// rendered (`as={tag}`), or empty. A literal written as code (`as={"p"}`) is a value.
fn known_value(attr: &MLASTHTMLAttr) -> Option<&str> {
    let value = attr_value(attr);
    (attr.is_dynamic_value != Some(true) && !value.is_empty()).then_some(value)
}

/// The name that `written` at the usage site (`as="METER"`, the `elementFromAttr` of a pretender) gives the
/// element, as the document folds a tag name that is written (TS `MLElement#pretending`), and whether it is a
/// component's.
///
/// Where the HTML parser names every element, no capital makes a component of a name: it is lower-cased and then restored
/// for SVG, so `as="METER"` is `meter` and `as="foreignobject"` in an `<svg>` is `foreignObject`. A language whose tag
/// names are not case-sensitive but that has components (Vue) creates the element through the DOM API: it keeps the name
/// of a component (`as="RouterLink"`), lower-cases that of an element of HTML, and keeps a foreign name as it is written
/// (`createElementNS` does not restore its case, so `as="clippath"` in an `<svg>` is `clippath`, as a written
/// `<clippath>` is).
///
/// `is_component` is the answer of the parser of the document, a function that the TS side asks
/// ([`MLASTHTMLAttr::is_component_name`]).
fn name_at_usage_site(
    arena: &DomArena,
    origin: &ElementData,
    written: &str,
    is_component: Option<bool>,
    rendered: RenderedIn,
    settings: &DocumentSettings,
) -> (String, bool) {
    if settings.tag_name_case_sensitive {
        return (
            written.to_owned(),
            is_component.unwrap_or_else(|| is_component_name(written)),
        );
    }
    let lower = written.to_ascii_lowercase();
    let namespace = namespace_in_place(arena, origin, Some(&lower), rendered);
    if settings.attr_name_route == AttrNameRoute::HtmlParser {
        let is_component = is_component.unwrap_or_else(|| is_component_name(&lower));
        let name = local_name_of(&lower, &ElementType::Html, &namespace, settings).into_owned();
        return (name, is_component);
    }
    let is_component = is_component.unwrap_or_else(|| is_component_name(written));
    if is_component || namespace != NamespaceURI::XHTML {
        return (written.to_owned(), is_component);
    }
    (lower, false)
}

/// The default of TS `MLParser#isComponentName` (`isComponentName` of `@markuplint/parser-utils`, which has the
/// reasons): a capital initial or a `.`, in a name that is not a custom element's.
fn is_component_name(name: &str) -> bool {
    (name.starts_with(|c: char| c.is_ascii_uppercase()) || name.contains('.')) && !is_custom_element_name(name)
}

/// The pretender that the `as` attribute of `el` makes, when no pretender is given for it (TS
/// `{ element: asName, inheritAttrs: true, elementFromAttr: 'as' }`): `None` for an element of
/// HTML, and when the attribute is not written or its value is not known (`as={tag}`) or empty.
fn as_attribute_pretender(el: &ElementData) -> Option<OriginalNode> {
    if el.element_type == ElementType::Html {
        return None;
    }
    known_value(get_attr_node_from_el(el, "as")?).map(|value| OriginalNode {
        element: value.to_owned(),
        // `element_from_attr` reads the attribute, so this is not
        is_component: false,
        slots: Slots::Omitted,
        contents: None,
        namespace: None,
        attrs: None,
        inherit_attrs: Some(true),
        // `as` is what makes the element, never an attribute of it
        element_from_attr: Some("as".to_owned()),
        omit_inherited_attrs: None,
        aria: None,
    })
}

/// What a virtual element is made from: a `Slot` or an element entry of `contents`.
struct VirtualSpec<'a> {
    element: &'a str,
    is_component: bool,
    is_pass_through_component: bool,
    namespace: Option<PretenderNamespace>,
    attrs: Option<&'a [PretenderAttr]>,
    inherit_attrs: bool,
}

impl<'a> VirtualSpec<'a> {
    fn of_slot(slot: &'a Slot) -> Self {
        Self {
            element: &slot.element,
            is_component: slot.is_component,
            is_pass_through_component: slot.is_pass_through_component,
            namespace: slot.namespace,
            attrs: slot.attrs.as_deref(),
            inherit_attrs: slot.inherit_attrs == Some(true),
        }
    }

    /// `None` for an entry that is no element.
    fn of_content(entry: &'a PretenderContent) -> Option<Self> {
        let PretenderContent::Element {
            element,
            is_component,
            is_pass_through_component,
            attrs,
            ..
        } = entry
        else {
            return None;
        };
        Some(Self {
            element,
            is_component: *is_component,
            is_pass_through_component: *is_pass_through_component,
            namespace: None,
            attrs: attrs.as_deref(),
            inherit_attrs: false,
        })
    }
}

/// TS `#createVirtualElement`: a childless element linked into no child list, standing for `origin` and rendered in the
/// element `rendered_in`. Its namespace is the one its definition states, or the one an element of its name gets there.
fn push_virtual_element(
    arena: &mut DomArena,
    (origin, origin_id): (&ElementData, NodeId),
    spec: &VirtualSpec<'_>,
    uuid: String,
    rendered_in: NodeId,
    env: &AttrEnv<'_>,
) -> NodeId {
    let namespace = spec.namespace.map_or_else(
        || child_namespace(arena, rendered_in, false, (!spec.is_component).then_some(spec.element)),
        PretenderNamespace::uri,
    );
    let element_type = if spec.is_component {
        ElementType::Authored
    } else if spec.element.contains('-') {
        ElementType::WebComponent
    } else {
        ElementType::Html
    };
    let name = local_name_of(without_prefix(spec.element), &element_type, &namespace, &env.settings).into_owned();
    let owner = AttrOwner {
        element_type: &element_type,
        namespace: &namespace,
        name: &name,
    };
    let mut attributes = Vec::new();
    if spec.inherit_attrs {
        attributes.extend(origin.attributes.iter().cloned());
        take_over(&mut attributes, &owner, env);
    }
    if let Some(attrs) = spec.attrs {
        attributes.extend(create_pretender_attrs(origin, attrs, &uuid, &owner, env));
    }
    arena.push_virtual_element(ElementData {
        base: NodeBase {
            id: 0,
            raw: format!("<{}>", spec.element),
            uuid,
            offset: origin.base.offset,
            line: origin.base.line,
            col: origin.base.col,
            node_name: name.clone(),
            parent: Some(rendered_in),
            children: Vec::new(),
            next_sibling: None,
            prev_sibling: None,
            depth: origin.base.depth,
        },
        namespace,
        element_type,
        is_fragment: origin.is_fragment,
        has_spread_attr: attributes.iter().any(MLASTAttr::is_spread),
        attributes,
        block_behavior: origin.block_behavior.clone(),
        rendered_away: None,
        rendered_raw_text: None,
        slot_target: None,
        is_pass_through_component: spec.is_pass_through_component,
        is_native_tag: None,
        written_name: (name != spec.element).then(|| spec.element.to_owned()),
        pair_node_id: None,
        tag_open_char: origin.tag_open_char.clone(),
        tag_close_char: origin.tag_close_char.clone(),
        is_ghost: origin.is_ghost,
        close_tag: None,
        pretender_context: Some(PretenderContext::Origin { origin: origin_id }),
    })
}

/// TS `#createSlotContent`. `None` when the pretender says nothing about what
/// surrounds the children. With it, the element the children are rendered in
/// ([`Pretended::children_in`]).
fn create_slot_content(
    arena: &mut DomArena,
    origin: &ElementData,
    origin_id: NodeId,
    node: &OriginalNode,
    env: &AttrEnv<'_>,
) -> (Option<SlotContent>, Option<NodeId>) {
    let mut wrapper = origin_id;
    let mut contents = node.contents.as_deref();

    if let Slots::List(slots) = &node.slots
        && let Some(slot) = slots.first()
    {
        if slots.len() > 1 {
            // The wrapper of each child is unknown, so the children are not
            // validated, but a slot may still render unknown content (which may
            // be a name). Where the given children go among them is not known: every element the slots declare
            // is taken to come before them.
            let (wrappers, declared_before) = declare_slots(arena, (origin, origin_id), slots, env);
            return (
                Some(SlotContent {
                    wrapper: None,
                    mutable: slots
                        .iter()
                        .any(|s| s.contents.as_ref().is_some_and(|c| c.iter().any(has_dynamic_key))),
                    entries: Vec::new(),
                    declared_before,
                    declared_after: Vec::new(),
                }),
                shared_wrapper(arena, &wrappers),
            );
        }
        // The elements between the root and the wrapper are not known, so the wrapper is
        // taken to be a child of the root unless the definition states its namespace.
        wrapper = push_virtual_element(
            arena,
            (origin, origin_id),
            &VirtualSpec::of_slot(slot),
            format!("{}_pretender_slot", origin.base.uuid),
            origin_id,
            env,
        );
        contents = Some(
            slot.contents
                .as_deref()
                .unwrap_or(&[PretenderContent::Slot { dynamic: false }]),
        );
    }

    let Some(contents) = contents else {
        return (None, Some(wrapper));
    };
    // TS asks `'dynamic' in entry` of what is not an element it made, so `{ slot: true, dynamic: true }`
    // places the children and makes the content mutable
    let mutable = contents.iter().any(|entry| {
        matches!(
            entry,
            PretenderContent::Dynamic | PretenderContent::Slot { dynamic: true }
        )
    });
    let entries: Vec<SlotEntry> = contents
        .iter()
        .enumerate()
        .filter_map(|(i, entry)| match entry {
            PretenderContent::Element { .. } => VirtualSpec::of_content(entry).map(|spec| {
                SlotEntry::Element(push_virtual_element(
                    arena,
                    (origin, origin_id),
                    &spec,
                    format!("{}_pretender_content_{i}", origin.base.uuid),
                    wrapper,
                    env,
                ))
            }),
            PretenderContent::Slot { .. } => Some(SlotEntry::Slot),
            PretenderContent::Dynamic => Some(SlotEntry::Dynamic),
            // TS keeps it as it is and `fill` skips it; the index of the others stays the one it has
            PretenderContent::Inert => None,
        })
        .collect();

    let (declared_before, declared_after) = split_declared(&entries, (wrapper != origin_id).then_some(wrapper));

    (
        Some(SlotContent {
            wrapper: Some(wrapper),
            mutable,
            entries,
            declared_before,
            declared_after,
        }),
        Some(wrapper),
    )
}

/// The elements the component renders (TS `PretenderSlotContent#declared`), split at the position of the children
/// given at the usage site: `fill` puts them at the first `slot` entry, and after every entry when there is none. A
/// single slot wrapper comes first.
fn split_declared(entries: &[SlotEntry], wrapper: Option<NodeId>) -> (Vec<NodeId>, Vec<NodeId>) {
    let slot_index = entries.iter().position(|entry| *entry == SlotEntry::Slot);
    let element_of = |entry: &SlotEntry| match entry {
        SlotEntry::Element(id) => Some(*id),
        SlotEntry::Slot | SlotEntry::Dynamic => None,
    };
    let declared: Vec<NodeId> = entries.iter().filter_map(element_of).collect();
    let before: Vec<NodeId> = entries[..slot_index.unwrap_or(entries.len())]
        .iter()
        .filter_map(element_of)
        .collect();
    let after = declared[before.len()..].to_vec();
    (wrapper.into_iter().chain(before).collect(), after)
}

/// The virtual elements of several slots (TS `#createSlotContent`): the wrappers of the slots, and what is declared, the
/// wrapper of each slot and then the element entries of its `contents`, all taken to come before the children given at
/// the usage site.
fn declare_slots(
    arena: &mut DomArena,
    (origin, origin_id): (&ElementData, NodeId),
    slots: &[Slot],
    env: &AttrEnv<'_>,
) -> (Vec<NodeId>, Vec<NodeId>) {
    let mut wrappers = Vec::new();
    let mut declared = Vec::new();
    for (i, slot) in slots.iter().enumerate() {
        let wrapper = push_virtual_element(
            arena,
            (origin, origin_id),
            &VirtualSpec::of_slot(slot),
            format!("{}_pretender_slot_{i}", origin.base.uuid),
            origin_id,
            env,
        );
        wrappers.push(wrapper);
        declared.push(wrapper);
        for (j, entry) in slot.contents.iter().flatten().enumerate() {
            if let Some(spec) = VirtualSpec::of_content(entry) {
                declared.push(push_virtual_element(
                    arena,
                    (origin, origin_id),
                    &spec,
                    format!("{}_pretender_slot_{i}_content_{j}", origin.base.uuid),
                    wrapper,
                    env,
                ));
            }
        }
    }
    (wrappers, declared)
}

/// TS `#findSharedWrapper`: for a component with more than one slot, whose wrapper of each
/// child is unknown, the first wrapper when every wrapper gives a child the namespace the
/// others do, so that the children can still be resolved. `None` when they differ (`<svg>`
/// and the `<div>` inside its `foreignObject`).
fn shared_wrapper(arena: &DomArena, wrappers: &[NodeId]) -> Option<NodeId> {
    let first = *wrappers.first()?;
    let namespace = child_namespace(arena, first, false, None);
    wrappers
        .iter()
        .all(|&wrapper| child_namespace(arena, wrapper, false, None) == namespace)
        .then_some(first)
}

/// TS `'dynamic' in entry`, which `#createSlotContent` asks of every entry of the slots when there
/// are several of them.
fn has_dynamic_key(entry: &PretenderContent) -> bool {
    matches!(
        entry,
        PretenderContent::Dynamic
            | PretenderContent::Slot { dynamic: true }
            | PretenderContent::Element { dynamic: true, .. }
    )
}

#[cfg(test)]
mod tests;
