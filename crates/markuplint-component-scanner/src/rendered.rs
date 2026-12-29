//! What a component renders, as a tree.
//!
//! Whatever the component can render is in it, for what `markuplint-js-analysis` takes for granted. What is not known says so
//! ([`Node::Unknown`]), with the elements and the given children that can be in it.

use std::cell::Cell;

use markuplint_js_analysis::{
    Analysis, Attribute as Part, Element as Made, Function, Imported, Ingredient, Item, Literal, Origin, Outside, Tag,
    Value,
};
use oxc_allocator::Allocator;
use oxc_ast::{
    AstKind,
    ast::{
        BindingPattern, Expression, IdentifierReference, JSXAttributeItem, JSXAttributeValue, JSXElement,
        JSXElementName, JSXExpression, LogicalOperator, VariableDeclarator,
    },
};
use oxc_semantic::{NodeId as AstId, Semantic, SymbolId};
use oxc_span::{GetSpan, Span};
use oxc_syntax::number::ToJsString;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::find::wrapped;

/// The index of a [`Node`]. One node can be in several others, but never in itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct NodeId(pub u32);

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Node {
    /// Nothing, as for `null` and `false`.
    Nothing,
    Text(String),
    /// The children that the component is given.
    Children,
    /// Something that is not known. These can be in it, or not.
    Unknown(Vec<NodeId>),
    /// One of these.
    OneOf(Vec<NodeId>),
    /// All of these, in this order. None of them is nothing or a list, and no text is next to another one.
    List(Vec<NodeId>),
    /// This one any number of times, or not at all.
    Repeated(NodeId),
    Element(Element),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Element {
    /// The name of an element, or of a component: as it is called in the file, when the tag is another name for it.
    /// With [`Self::tag_prop`], it is the tag as written.
    pub tag: String,
    /// The tag as written, when that is not [`Self::tag`].
    pub written: Option<String>,
    pub tag_prop: Option<TagProp>,
    pub declared: Declared,
    /// Those of an object that is spread are among them, where the object is known. No two have the same name.
    pub attributes: Vec<Attribute>,
    /// The children written in it, and without any, those that its attributes give it. It says nothing of whether the
    /// element can have children: an element such as `<br {...props} />` has them here too.
    pub content: NodeId,
}

/// Where the component that a tag names is declared.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Declared {
    /// Not in the file: an import, a name that the file does not declare, or no component at all.
    Elsewhere,
    /// In the file: the index in [`Scan::components`](crate::Scan::components), or `None` for what is none of these, such as
    /// a component that is opted out, or what a function gives. A component with the same name in another file is not it.
    Here(Option<usize>),
}

/// The prop that says which element it is (`as` of `{ as: Tag = 'p' }`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TagProp {
    pub name: String,
    /// The element that is rendered when the prop is not given (`p`).
    pub default: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Attribute {
    Named { name: String, value: AttributeValue },
    Spread(Spread),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AttributeValue {
    /// `<a name>`
    None,
    String(String),
    /// Code as it is written, in UTF-16 code units of the source.
    Code {
        start: usize,
        end: usize,
    },
    /// Code that gives the value that it has.
    Expression(String),
    /// What the prop with this name has.
    Prop(String),
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Spread {
    /// The props of the component, but for these.
    Props {
        omitted: Vec<String>,
    },
    Unknown,
}

const NOTHING: NodeId = NodeId(0);
const CHILDREN: NodeId = NodeId(1);
const UNKNOWN: NodeId = NodeId(2);
/// Something that is not known, which can have the given children in it.
const UNKNOWN_WITH_CHILDREN: NodeId = NodeId(3);

/// How many nodes a node can come to when each is written out in each place that has it. What is made of the tree is a tree
/// in which nothing is shared, and a component can double it with each line (`x = <a>{x}{x}</a>`).
const MAX_SIZE: usize = 10_000;
/// How many nodes can be in each other: JavaScript reads them on the stack that it has.
const MAX_DEPTH: usize = 500;
/// How many objects are read for the attributes of one element: each can have the one before it twice.
const MAX_SPREADS: usize = 10_000;
/// How many constants can be read for each other, as each takes its part of the stack.
const MAX_OPEN: usize = 50;
/// How many names can stand for each other (`const A = B; const B = C;`).
const MAX_NAMES: usize = 8;

/// The nodes of all components of a file.
#[derive(Debug)]
pub struct Nodes {
    all: Vec<Node>,
    /// The size of each when it is written out, how deep it is, and whether the given children are in it.
    said: Vec<(usize, usize, bool)>,
    /// The elements whose tags name variables of the file.
    of_variables: Vec<(NodeId, SymbolId)>,
    constants: Constants,
}

type Read<T> = FxHashMap<SymbolId, Option<T>>;

/// What was read of the constants of the module. Nothing is there for one that says nothing, and for one that is being read:
/// that is in itself.
#[derive(Debug, Default)]
struct Constants {
    nodes: Read<NodeId>,
    values: Read<AttributeValue>,
    spreads: Read<Vec<Given>>,
    /// How many are being read.
    open: usize,
}

impl Nodes {
    pub fn new() -> Self {
        let mut nodes = Self {
            all: vec![],
            said: vec![],
            of_variables: vec![],
            constants: Constants::default(),
        };
        nodes.push(Node::Nothing);
        nodes.push(Node::Children);
        nodes.push(Node::Unknown(vec![]));
        nodes.push(Node::Unknown(vec![UNKNOWN, CHILDREN]));
        nodes
    }

    /// The nodes, when it is known which variables are the components of the file.
    pub fn into_vec(mut self, components: &FxHashMap<SymbolId, usize>) -> Vec<Node> {
        for (id, variable) in self.of_variables {
            if let Node::Element(element) = &mut self.all[id.0 as usize] {
                element.declared = Declared::Here(components.get(&variable).copied());
            }
        }
        self.all
    }

    fn push(&mut self, node: Node) -> NodeId {
        let parts: &[NodeId] = match &node {
            Node::Nothing | Node::Text(_) | Node::Children => &[],
            Node::Unknown(parts) | Node::OneOf(parts) | Node::List(parts) => parts,
            Node::Repeated(part) | Node::Element(Element { content: part, .. }) => std::slice::from_ref(part),
        };
        let mut size = 1_usize;
        let mut depth = 0;
        let mut has_children = matches!(node, Node::Children);
        for part in parts {
            let (size_of_part, depth_of_part, part_has_children) = self.said[part.0 as usize];
            size += size_of_part;
            depth = depth.max(depth_of_part + 1);
            has_children |= part_has_children;
        }
        if size > MAX_SIZE || depth > MAX_DEPTH {
            return if has_children { UNKNOWN_WITH_CHILDREN } else { UNKNOWN };
        }
        let id = NodeId(u32::try_from(self.all.len()).expect("a file has fewer nodes"));
        self.all.push(node);
        self.said.push((size, depth, has_children));
        id
    }

    fn one_of(&mut self, mut nodes: Vec<NodeId>) -> NodeId {
        let mut seen = FxHashSet::default();
        nodes.retain(|node| seen.insert(*node));
        match *nodes {
            [] => NOTHING,
            [only] => only,
            _ => self.push(Node::OneOf(nodes)),
        }
    }

    /// All of these, without what is nothing, and with the texts that are next to each other as one.
    fn list(&mut self, nodes: Vec<NodeId>) -> NodeId {
        if let [only] = *nodes {
            return only;
        }
        let mut items = vec![];
        let mut text = String::new();
        for id in nodes {
            let within = match &self.all[id.0 as usize] {
                Node::List(within) => within.clone(),
                _ => vec![id],
            };
            for id in within {
                match &self.all[id.0 as usize] {
                    Node::Nothing => {}
                    Node::Text(part) => text += part,
                    _ => {
                        items.extend(self.text(&mut text));
                        items.push(id);
                    }
                }
            }
        }
        items.extend(self.text(&mut text));
        match *items {
            [] => NOTHING,
            [only] => only,
            _ => self.push(Node::List(items)),
        }
    }

    fn text(&mut self, text: &mut String) -> Option<NodeId> {
        (!text.is_empty()).then(|| self.push(Node::Text(std::mem::take(text))))
    }

    /// Something that is not known, with what can be in it.
    fn unknown(&mut self, mut parts: Vec<NodeId>) -> NodeId {
        let mut seen = FxHashSet::default();
        parts.retain(|part| *part != NOTHING && seen.insert(*part));
        match *parts {
            [] => UNKNOWN,
            _ => self.push(Node::Unknown(parts)),
        }
    }
}

/// What a file says of the names and the elements in it.
pub struct File<'s> {
    pub analysis: &'s Analysis<'s>,
    pub semantic: &'s Semantic<'s>,
    pub source: &'s str,
    /// Where a byte is in UTF-16 code units.
    pub index: markuplint_utf16::Utf16Index,
    pub elements: FxHashMap<Span, &'s JSXElement<'s>>,
    /// The names that an import has in the file.
    pub imports: FxHashMap<(&'s str, Imported<'s>), Vec<&'s str>>,
}

/// The function that says what a component renders.
#[derive(Debug, Clone, Copy)]
pub struct Rendering {
    pub node: AstId,
    /// Whether it is the `render` of a class, whose props are `this.props`.
    pub is_render: bool,
    /// Whether the component has `defaultProps`: a prop that is not given can have a value then.
    pub has_defaults: bool,
}

/// What the function of a component returns. `None` when that is not known, or when it returns nothing that is written as
/// JSX: many a function returns a string, or what another one makes.
pub fn render(file: &File<'_>, rendering: Rendering, nodes: &mut Nodes) -> Option<NodeId> {
    let memory = Allocator::default();
    let function = file.analysis.function(rendering.node, &memory)?.ok()?.given_an_object();
    let mut renderer = Renderer {
        file,
        function: &function,
        node: Some(rendering.node),
        is_render: rendering.is_render,
        has_defaults: rendering.has_defaults,
        nodes,
        nodes_of: FxHashMap::default(),
        spreads: Cell::new(0),
    };
    let result = function.result();
    if !renderer.has_markup(result, &mut FxHashSet::default()) {
        return None;
    }
    Some(renderer.node(result))
}

struct Renderer<'f, 'a, 's> {
    file: &'f File<'s>,
    function: &'f Function<'a>,
    /// The function of the component. There is none for a constant.
    node: Option<AstId>,
    is_render: bool,
    has_defaults: bool,
    nodes: &'f mut Nodes,
    /// The nodes of the values, or nothing for one that is being read.
    nodes_of: FxHashMap<Value, Option<NodeId>>,
    /// How many objects were read for the attributes of the element.
    spreads: Cell<usize>,
}

/// The props that a value has: all of those that the component is given but for some.
#[derive(Debug, Clone)]
struct Props {
    omitted: Vec<String>,
}

const CHILDREN_PROP: &str = "children";

impl Props {
    fn has_children(&self) -> bool {
        !self.omitted.iter().any(|name| name == CHILDREN_PROP)
    }
}

/// An attribute of an element, after the objects that are spread are put in its place.
#[derive(Debug, Clone)]
enum Given {
    Named {
        name: String,
        value: AttributeValue,
    },
    /// `children`, or what stands for them, by what is rendered of it.
    Content(NodeId),
    Props(Props),
    /// Something that is not known, with what it can have as `children`.
    Unknown(NodeId),
}

impl<'a, 's> Renderer<'_, 'a, 's> {
    /// Whether there is JSX among what a function returns.
    fn has_markup(&self, value: Value, seen: &mut FxHashSet<Value>) -> bool {
        seen.insert(value)
            && self.function.origins(value).into_iter().any(|origin| match origin {
                Origin::Element(_) | Origin::Fragment { .. } => true,
                Origin::List(items) => items.into_iter().any(|item| {
                    let (Item::One(value) | Item::Each(value) | Item::Any(value)) = item;
                    self.has_markup(value, seen)
                }),
                _ => false,
            })
    }

    /// What a value renders.
    fn node(&mut self, value: Value) -> NodeId {
        match self.nodes_of.get(&value) {
            Some(Some(node)) => return *node,
            // It is in itself, and what it is made of is in the node that is being made
            Some(None) => return UNKNOWN,
            None => {}
        }
        self.nodes_of.insert(value, None);
        let mut nodes = vec![];
        for origin in self.function.origins(value) {
            nodes.push(self.node_of(origin, value));
        }
        let node = self.nodes.one_of(nodes);
        self.nodes_of.insert(value, Some(node));
        node
    }

    fn node_of(&mut self, origin: Origin<'a>, value: Value) -> NodeId {
        if self.is_children(&origin) {
            return CHILDREN;
        }
        match origin {
            Origin::Element(element) => {
                let (element, variable) = self.element(element);
                let id = self.nodes.push(Node::Element(element));
                self.nodes.of_variables.extend(variable.map(|variable| (id, variable)));
                id
            }
            Origin::Fragment { children, .. } => self.all(children),
            Origin::List(items) => {
                let items = items.into_iter().map(|item| match item {
                    Item::One(value) | Item::Each(value) => self.node(value),
                    Item::Any(value) => match self.node(value) {
                        NOTHING => NOTHING,
                        node => self.nodes.push(Node::Repeated(node)),
                    },
                });
                let items = items.collect();
                self.nodes.list(items)
            }
            Origin::Literal(Literal::String("") | Literal::Boolean(_) | Literal::Null | Literal::Undefined)
            | Origin::Falsy => NOTHING,
            Origin::Literal(Literal::String(text)) => self.nodes.push(Node::Text(text.to_owned())),
            Origin::Literal(Literal::Number(number)) => self.nodes.push(Node::Text(number.value().to_js_string())),
            Origin::Text(values) => {
                let parts = values.into_iter().map(|value| self.in_string(value)).collect();
                self.nodes.list(parts)
            }
            Origin::Outside(Outside::Variable(symbol)) => {
                #[allow(
                    clippy::redundant_closure_for_method_calls,
                    reason = "the method itself is of one lifetime"
                )]
                let node = self.of_variable(
                    symbol,
                    |read| &mut read.nodes,
                    |renderer, value| Some(renderer.node(value)),
                );
                node.unwrap_or(UNKNOWN)
            }
            Origin::Unknown | Origin::Function(_) => self.unknown(value, false),
            Origin::Rest { .. } if self.is_of_children(&origin) => self.nodes.unknown(vec![CHILDREN]),
            Origin::Rest { .. } if self.props(&origin).is_none() => self.unknown(value, false),
            Origin::Param(_)
            | Origin::Property { .. }
            | Origin::Rest { .. }
            | Origin::Object(_)
            | Origin::This
            | Origin::Outside(_) => UNKNOWN,
        }
    }

    fn all(&mut self, values: Vec<Value>) -> NodeId {
        let nodes = values.into_iter().map(|value| self.node(value)).collect();
        self.nodes.list(nodes)
    }

    /// What is rendered of a value in a string that the code makes, where `null` is the word `null`.
    fn in_string(&mut self, value: Value) -> NodeId {
        let mut nodes = vec![];
        for origin in self.function.origins(value) {
            nodes.push(match origin {
                Origin::Literal(Literal::Boolean(is_true)) => self.nodes.push(Node::Text(is_true.to_string())),
                Origin::Literal(Literal::Null) => self.nodes.push(Node::Text("null".to_owned())),
                Origin::Literal(Literal::Undefined) => self.nodes.push(Node::Text("undefined".to_owned())),
                Origin::Literal(_) | Origin::Text(_) => self.node_of(origin, value),
                origin if self.is_children(&origin) => CHILDREN,
                _ => UNKNOWN,
            });
        }
        self.nodes.one_of(nodes)
    }

    /// Reads the value of a constant of the module, which is made without any props. There is nothing for one that is another
    /// variable: that can be this one again.
    ///
    /// Each is read once in a file. One can have another twice, and that the next one (`const b = <p>{a}{a}</p>`).
    fn of_variable<T: Clone>(
        &mut self,
        symbol: SymbolId,
        of: fn(&mut Constants) -> &mut Read<T>,
        read: impl FnOnce(&mut Renderer<'_, '_, 's>, Value) -> Option<T>,
    ) -> Option<T> {
        if let Some(known) = of(&mut self.nodes.constants).get(&symbol) {
            return known.clone();
        }
        if self.nodes.constants.open == MAX_OPEN {
            return None;
        }
        of(&mut self.nodes.constants).insert(symbol, None);
        self.nodes.constants.open += 1;
        let found = self.read_variable(symbol, read);
        self.nodes.constants.open -= 1;
        of(&mut self.nodes.constants).insert(symbol, found.clone());
        found
    }

    fn read_variable<T>(
        &mut self,
        symbol: SymbolId,
        read: impl FnOnce(&mut Renderer<'_, '_, 's>, Value) -> Option<T>,
    ) -> Option<T> {
        let memory = Allocator::default();
        let function = self.file.analysis.variable(symbol, &memory)?.ok()?;
        let result = function.result();
        if function
            .returned()
            .iter()
            .any(|origin| matches!(origin, Origin::Outside(_)))
        {
            return None;
        }
        let mut renderer = Renderer {
            file: self.file,
            function: &function,
            node: None,
            is_render: false,
            has_defaults: false,
            nodes: self.nodes,
            nodes_of: FxHashMap::default(),
            spreads: Cell::new(0),
        };
        read(&mut renderer, result)
    }

    /// Something that is not known, with the elements and the given children that it is made of. An object that is made of the
    /// props has the children (`is_object`). What is rendered of them is not known to have them (`JSON.stringify(props)`).
    fn unknown(&mut self, value: Value, is_object: bool) -> NodeId {
        let mut parts = vec![];
        for Ingredient { value, is_input } in self.function.ingredients(value) {
            for origin in self.function.origins(value) {
                let is_made = matches!(origin, Origin::Element(_) | Origin::Fragment { .. });
                if is_made {
                    parts.push(self.node(value));
                } else if is_input {
                    // The children are where the function puts them, which can be in an element
                } else if self.is_of_children(&origin) {
                    parts.push(CHILDREN);
                } else if is_object && self.props(&origin).is_some_and(|props| props.has_children()) {
                    parts.push(UNKNOWN_WITH_CHILDREN);
                }
            }
        }
        self.nodes.unknown(parts)
    }

    /// An element, and the variable of the file that its tag is the name of.
    fn element(&mut self, element: Made<'a>) -> (Element, Option<SymbolId>) {
        let written = element.span.and_then(|span| self.file.elements.get(&span).copied());
        let Named {
            name: tag,
            prop: tag_prop,
            variable,
        } = match element.tag {
            Tag::Name(name) => Named::elsewhere(name),
            Tag::Value(value) => self.tag(value, written),
        };
        let mut given = vec![];
        self.spreads.set(0);
        self.add_attributes(&element.attributes, written, &mut vec![], &mut given);
        let content = if element.children.is_empty() {
            self.content_of_attributes(&given)
        } else {
            self.all(element.children)
        };
        let mut names = FxHashSet::default();
        let mut attributes: Vec<Attribute> = vec![];
        for given in given.into_iter().rev() {
            attributes.push(match given {
                Given::Named { name, value } if names.insert(name.clone()) => Attribute::Named { name, value },
                Given::Named { .. } | Given::Content(_) => continue,
                Given::Props(Props { mut omitted }) => {
                    omitted.retain(|name| name != CHILDREN_PROP);
                    Attribute::Spread(Spread::Props { omitted })
                }
                Given::Unknown(_) => Attribute::Spread(Spread::Unknown),
            });
        }
        attributes.reverse();
        let as_written = written.map(|element| element.opening_element.name.span().source_text(self.file.source));
        let element = Element {
            written: as_written.filter(|name| *name != tag).map(str::to_owned),
            tag,
            tag_prop,
            declared: Declared::Elsewhere,
            attributes,
            content,
        };
        (element, variable)
    }

    /// What the element is that a value is as a tag.
    fn tag(&self, value: Value, element: Option<&JSXElement<'_>>) -> Named {
        let tag = element.map(|element| &element.opening_element.name);
        let written = tag.map_or("", |tag| tag.span().source_text(self.file.source));
        // What the function itself gives has no other name than the one that the tag has
        let as_written = || Named {
            name: written.to_owned(),
            prop: None,
            variable: tag.and_then(|tag| match tag {
                JSXElementName::IdentifierReference(name) => {
                    let scoping = self.file.semantic.scoping();
                    scoping.get_reference(name.reference_id()).symbol_id()
                }
                _ => None,
            }),
        };
        let of_prop = |prop: String, default: Option<&str>| Named {
            name: written.to_owned(),
            prop: Some(TagProp {
                name: prop,
                default: default.map(str::to_owned),
            }),
            variable: None,
        };
        let origins = self.function.origins(value);
        let is_prop = |origin: &Origin<'a>| self.prop(origin).map(str::to_owned);
        match &*origins {
            [prop] if let Some(prop) = is_prop(prop) => of_prop(prop, None),
            [prop, Origin::Literal(Literal::String(default))] | [Origin::Literal(Literal::String(default)), prop]
                if let Some(prop) = is_prop(prop)
                    && matches!(tag, Some(JSXElementName::IdentifierReference(name)) if self.is_default(name)) =>
            {
                of_prop(prop, Some(default))
            }
            [origin] => name_of(self.file, self.function, origin, written).unwrap_or_else(as_written),
            _ => as_written(),
        }
    }

    /// Whether a name that is a prop or a string is the string only when it is not given the prop: `{ as: Tag = 'p' }`,
    /// `props.as ?? 'p'`. With `inline ? 'span' : props.as`, it can be the string though it is given one.
    fn is_default(&self, name: &IdentifierReference<'_>) -> bool {
        let scoping = self.file.semantic.scoping();
        let nodes = self.file.semantic.nodes();
        let Some(symbol) = scoping.get_reference(name.reference_id()).symbol_id() else {
            return false;
        };
        if scoping.symbol_is_mutated(symbol) {
            return false;
        }
        let declaration = scoping.symbol_declaration(symbol);
        match nodes.kind(declaration) {
            // A parameter of another function is what that is called with
            AstKind::FormalParameter(_) => self.node.is_some() && nodes.ancestor_ids(declaration).nth(1) == self.node,
            AstKind::VariableDeclarator(declarator) if declarator.id.is_binding_identifier() => declarator
                .init
                .as_ref()
                .is_some_and(|init| self.is_prop_or_default(init)),
            AstKind::VariableDeclarator(_) => true,
            _ => false,
        }
    }

    fn is_prop_or_default(&self, expression: &Expression<'_>) -> bool {
        match expression.get_inner_expression() {
            Expression::Identifier(name) => self.is_default(name),
            Expression::StaticMemberExpression(_) | Expression::ChainExpression(_) => true,
            Expression::LogicalExpression(logical) => {
                logical.operator != LogicalOperator::And && self.is_prop_or_default(&logical.left)
            }
            // `as ? as : 'p'`
            Expression::ConditionalExpression(conditional) => {
                let code = |expression: &Expression<'_>| expression.span().source_text(self.file.source);
                code(&conditional.test) == code(&conditional.consequent)
                    && self.is_prop_or_default(&conditional.consequent)
            }
            _ => false,
        }
    }

    /// Adds the attributes in their order, with those of the objects that are spread in the places of these. `around` has the
    /// objects that these are in.
    fn add_attributes(
        &mut self,
        parts: &[Part<'a>],
        element: Option<&JSXElement<'_>>,
        around: &mut Vec<Value>,
        given: &mut Vec<Given>,
    ) {
        let written = element.map_or(&[][..], |element| &element.opening_element.attributes);
        // One without a value between its braces is not valid, and is none of the parts
        let (empty, written): (Vec<_>, Vec<_>) = written.iter().partition(|item| is_empty(item));
        given.extend(empty.into_iter().filter_map(|item| {
            Some(Given::Named {
                name: item
                    .as_attribute()?
                    .name
                    .span()
                    .source_text(self.file.source)
                    .to_owned(),
                value: AttributeValue::Unknown,
            })
        }));
        for (index, part) in parts.iter().enumerate() {
            let written = written.get(index).copied().filter(|_| written.len() == parts.len());
            match *part {
                Part::Named { name, value } if name == CHILDREN_PROP => {
                    let node = self.node(value);
                    given.push(Given::Content(node));
                }
                Part::Named { name, value } => given.push(Given::Named {
                    name: name.to_owned(),
                    value: self.attribute_value(value, written),
                }),
                Part::Spread(value) => self.spread(value, around, given),
            }
        }
    }

    fn spread(&mut self, value: Value, around: &mut Vec<Value>, given: &mut Vec<Given>) {
        let origins = self.function.origins(value);
        let is_nothing = |origin: &Origin<'_>| matches!(origin, Origin::Literal(_) | Origin::Falsy);
        if origins.iter().all(is_nothing) {
            return;
        }
        if !self.count_spread() {
            given.push(Given::Unknown(UNKNOWN_WITH_CHILDREN));
            return;
        }
        // Of several that are the props, it has each prop that one of them has
        let props: Option<Vec<Props>> = origins.iter().map(|origin| self.props(origin)).collect();
        let shared = props.and_then(|props| {
            props.into_iter().reduce(|a, b| Props {
                omitted: a.omitted.into_iter().filter(|name| b.omitted.contains(name)).collect(),
            })
        });
        match (shared, &*origins) {
            (Some(props), _) => {
                given.extend(self.has_defaults.then_some(Given::Unknown(NOTHING)));
                given.push(Given::Props(props));
            }
            (None, [Origin::Object(parts)]) if !around.contains(&value) && !self.is_lost(parts) => {
                around.push(value);
                self.add_attributes(parts, None, around, given);
                around.pop();
            }
            (None, [Origin::Outside(Outside::Variable(symbol))])
                if let Some(of_variable) = self.of_variable(
                    *symbol,
                    |read| &mut read.spreads,
                    |renderer, value| {
                        let mut given = vec![];
                        renderer.spread(value, &mut vec![], &mut given);
                        (given.len() <= MAX_SPREADS).then_some(given)
                    },
                ) =>
            {
                given.extend(of_variable);
            }
            _ => {
                let children = if self.may_have_children(value, &mut vec![]) {
                    self.children_of(value)
                } else {
                    NOTHING
                };
                given.push(Given::Unknown(children));
            }
        }
    }

    /// Whether one more object can be read for the element.
    fn count_spread(&self) -> bool {
        self.spreads.set(self.spreads.get() + 1);
        self.spreads.get() <= MAX_SPREADS
    }

    /// Whether these are the parts of an object that is changed after it is made. What it is made of is told of the object
    /// itself only.
    fn is_lost(&self, parts: &[Part<'a>]) -> bool {
        matches!(*parts, [Part::Spread(value)]
            if self.function.origins(value) == [Origin::Unknown] && self.function.ingredients(value).is_empty())
    }

    /// The children that the attributes of an element give it. The last one that has `children` does, and whether the props
    /// have some is told only where the component is used: what is before them can be what is rendered.
    fn content_of_attributes(&mut self, given: &[Given]) -> NodeId {
        let mut nodes = vec![];
        for given in given.iter().rev() {
            match given {
                Given::Named { name, .. } if name == "dangerouslySetInnerHTML" => return UNKNOWN,
                Given::Named { .. } => {}
                Given::Content(node) => {
                    nodes.push(*node);
                    break;
                }
                Given::Props(props) => nodes.extend(props.has_children().then_some(CHILDREN)),
                Given::Unknown(node) => nodes.extend((*node != NOTHING).then_some(*node)),
            }
        }
        self.nodes.one_of(nodes)
    }

    /// Whether an object that is spread can have `children`, for one that is not known to be the props or one object.
    fn may_have_children(&self, value: Value, around: &mut Vec<Value>) -> bool {
        if around.contains(&value) || !self.count_spread() {
            return true;
        }
        around.push(value);
        let may_have = self.function.origins(value).iter().any(|origin| match origin {
            Origin::Object(parts) => parts.iter().any(|part| match *part {
                Part::Named { name, .. } => name == CHILDREN_PROP,
                Part::Spread(value) => self.may_have_children(value, around),
            }),
            Origin::Literal(_) | Origin::Falsy => false,
            origin => self.props(origin).is_none_or(|props| props.has_children()),
        });
        around.pop();
        may_have
    }

    /// What such an object can have as `children`.
    fn children_of(&mut self, value: Value) -> NodeId {
        let origins = self.function.origins(value);
        if origins
            .iter()
            .any(|origin| self.props(origin).is_some_and(|props| props.has_children()))
        {
            return UNKNOWN_WITH_CHILDREN;
        }
        self.unknown(value, true)
    }

    fn attribute_value(&mut self, value: Value, written: Option<&JSXAttributeItem<'_>>) -> AttributeValue {
        let origins = self.function.origins(value);
        let origin = match &*origins {
            [origin] => origin,
            // `props?.a`: a component is always given an object
            [origin, Origin::Literal(Literal::Undefined)] if is_chain(written) && self.prop(origin).is_some() => origin,
            _ => return self.code_of(written),
        };
        let is_written_as_it_is = match written {
            Some(JSXAttributeItem::Attribute(attribute)) => match &attribute.value {
                None => return AttributeValue::None,
                Some(JSXAttributeValue::ExpressionContainer(container)) => {
                    container.expression.as_expression().is_some_and(is_literal)
                }
                Some(_) => false,
            },
            _ => false,
        };
        if is_written_as_it_is {
            return self.code_of(written);
        }
        match origin {
            Origin::Literal(Literal::String(text)) => AttributeValue::String((*text).to_owned()),
            Origin::Literal(Literal::Number(number)) => AttributeValue::Expression(number.value().to_js_string()),
            Origin::Literal(Literal::Boolean(is_true)) => AttributeValue::Expression(is_true.to_string()),
            Origin::Literal(Literal::Null) => AttributeValue::Expression("null".to_owned()),
            Origin::Literal(Literal::Undefined) => AttributeValue::Expression("undefined".to_owned()),
            Origin::Outside(Outside::Variable(symbol)) => {
                let value = self.of_variable(
                    *symbol,
                    |read| &mut read.values,
                    |renderer, value| match renderer.attribute_value(value, None) {
                        AttributeValue::Unknown => None,
                        value => Some(value),
                    },
                );
                value.unwrap_or_else(|| self.code_of(written))
            }
            origin => match self.prop(origin) {
                Some(name) if name != CHILDREN_PROP && !self.has_defaults => AttributeValue::Prop(name.to_owned()),
                _ => self.code_of(written),
            },
        }
    }

    /// The code between the braces of an attribute.
    fn code_of(&self, written: Option<&JSXAttributeItem<'_>>) -> AttributeValue {
        if let Some(expression) = written.and_then(code_in).and_then(JSXExpression::as_expression) {
            let Span { start, end, .. } = expression.span();
            return AttributeValue::Code {
                start: self.file.index.get(start as usize),
                end: self.file.index.get(end as usize),
            };
        }
        AttributeValue::Unknown
    }

    /// The props that something is, or the rest of them.
    fn props(&self, origin: &Origin<'a>) -> Option<Props> {
        match origin {
            Origin::Param(0) if !self.is_render => Some(Props { omitted: vec![] }),
            Origin::Property { object, name: "props" } if self.is_render => {
                matches!(*self.function.origins(*object), [Origin::This]).then(|| Props { omitted: vec![] })
            }
            Origin::Rest { object, taken } => {
                let mut props = self.props_of(*object)?;
                props.omitted.extend(taken.iter().map(|name| (*name).to_owned()));
                Some(props)
            }
            _ => None,
        }
    }

    fn props_of(&self, value: Value) -> Option<Props> {
        match &*self.function.origins(value) {
            [origin] => self.props(origin),
            _ => None,
        }
    }

    /// The name of the prop that something is.
    fn prop(&self, origin: &Origin<'a>) -> Option<&'a str> {
        let Origin::Property { object, name } = origin else {
            return None;
        };
        let props = self.props_of(*object)?;
        (!props.omitted.iter().any(|omitted| omitted == name)).then_some(*name)
    }

    fn is_children(&self, origin: &Origin<'a>) -> bool {
        self.prop(origin) == Some(CHILDREN_PROP)
    }

    /// Whether something is the given children, one of them (`children[0]`), or some of them
    /// (`const [first, ...rest] = children`). All of these are places of the children: with one left out, the others would be
    /// taken to have the children that are in it.
    fn is_of_children(&self, origin: &Origin<'a>) -> bool {
        let object = match origin {
            Origin::Property { object, name } if name.bytes().all(|byte| byte.is_ascii_digit()) => *object,
            Origin::Rest { object, .. } => *object,
            _ => return self.is_children(origin),
        };
        self.is_children(origin) || matches!(&*self.function.origins(object), [object] if self.is_of_children(object))
    }
}

fn code_in<'a>(item: &'a JSXAttributeItem<'a>) -> Option<&'a JSXExpression<'a>> {
    match &item.as_attribute()?.value {
        Some(JSXAttributeValue::ExpressionContainer(container)) => Some(&container.expression),
        _ => None,
    }
}

fn is_empty(item: &JSXAttributeItem<'_>) -> bool {
    matches!(code_in(item), Some(JSXExpression::EmptyExpression(_)))
}

fn is_chain(written: Option<&JSXAttributeItem<'_>>) -> bool {
    let code = written.and_then(code_in).and_then(JSXExpression::as_expression);
    code.is_some_and(|code| matches!(code.get_inner_expression(), Expression::ChainExpression(_)))
}

/// What a tag names.
struct Named {
    name: String,
    prop: Option<TagProp>,
    /// The variable of the file that has the name.
    variable: Option<SymbolId>,
}

impl Named {
    fn elsewhere(name: &str) -> Self {
        Self {
            name: name.to_owned(),
            prop: None,
            variable: None,
        }
    }
}

/// The name that a component has in the file, or the element that a constant is.
fn name_of<'a>(file: &File<'_>, function: &Function<'a>, origin: &Origin<'a>, written: &str) -> Option<Named> {
    match origin {
        Origin::Literal(Literal::String(name)) | Origin::Outside(Outside::Global(name)) => Some(Named::elsewhere(name)),
        Origin::Outside(Outside::Import { module, name }) => {
            let mut imports = file.imports.iter();
            let names = imports.find(|((of, imported), _)| of == module && imported == name)?.1;
            let name = names.iter().find(|name| **name == written).or_else(|| names.first())?;
            Some(Named::elsewhere(name))
        }
        Origin::Outside(Outside::Variable(symbol)) => Some(name_of_variable(file, *symbol)),
        Origin::Property { object, name } => match &*function.origins(*object) {
            [object @ Origin::Outside(_)] => {
                let object = name_of(file, function, object, written)?;
                Some(Named::elsewhere(&[&object.name, ".", name].concat()))
            }
            _ => None,
        },
        _ => None,
    }
}

/// The name of a variable outside of the component, or what that is another name for, as a constant is for all time. A call
/// that is given a component gives one that renders it (`memo(Item)`, `connect(map)(Item)`), as `function_of` has it.
fn name_of_variable(file: &File<'_>, symbol: SymbolId) -> Named {
    let scoping = file.semantic.scoping();
    let mut symbol = symbol;
    for _ in 0..MAX_NAMES {
        let declaration = file.semantic.nodes().kind(scoping.symbol_declaration(symbol));
        let AstKind::VariableDeclarator(declarator) = declaration else {
            break;
        };
        let Some(init) = &declarator.init else {
            break;
        };
        // The module is one that the scanner of the imports does not follow
        if is_required(init) {
            return Named::elsewhere(scoping.symbol_name(symbol));
        }
        if !scoping.symbol_flags(symbol).is_const_variable() {
            break;
        }
        if let Some(name) = name_of_member(file, declarator, symbol) {
            return Named::elsewhere(&name);
        }
        if !declarator.id.is_binding_identifier() {
            break;
        }
        match wrapped(init) {
            Expression::StringLiteral(name) if let Some(name) = name.value.as_str() => {
                return Named::elsewhere(name);
            }
            Expression::Identifier(name) => match scoping.get_reference(name.reference_id()).symbol_id() {
                Some(of) => symbol = of,
                None if matches!(init.get_inner_expression(), Expression::Identifier(_)) => {
                    return Named::elsewhere(&name.name);
                }
                None => break,
            },
            _ => break,
        }
    }
    Named {
        // One that is imported is not of the file
        variable: (!scoping.symbol_flags(symbol).is_import()).then_some(symbol),
        ..Named::elsewhere(scoping.symbol_name(symbol))
    }
}

/// The name with which a member of an import, or of what no file declares, is a tag: `const Item = UI.Item`,
/// `const { Item } = UI`.
fn name_of_member(file: &File<'_>, declarator: &VariableDeclarator<'_>, symbol: SymbolId) -> Option<String> {
    let scoping = file.semantic.scoping();
    let init = declarator.init.as_ref()?;
    let (object, member) = match (&declarator.id, wrapped(init)) {
        (BindingPattern::BindingIdentifier(_), Expression::StaticMemberExpression(it)) => {
            (it.object.get_inner_expression(), it.property.name.as_str().to_owned())
        }
        (BindingPattern::ObjectPattern(pattern), object) => {
            let property = pattern.properties.iter().find(|property| {
                matches!(&property.value, BindingPattern::BindingIdentifier(name) if name.symbol_id() == symbol)
            })?;
            (object, property.key.static_name()?.as_str()?.to_owned())
        }
        _ => return None,
    };
    let Expression::Identifier(object) = object else {
        return None;
    };
    let is_of_file = scoping
        .get_reference(object.reference_id())
        .symbol_id()
        .is_some_and(|symbol| !scoping.symbol_flags(symbol).is_import());
    (!is_of_file).then(|| [&object.name, ".", &member].concat())
}

/// Whether the code is a module of `CommonJS`, or something in one: `require('./a').b`.
fn is_required(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::CallExpression(call) => {
            matches!(&call.callee, Expression::Identifier(name) if name.name == "require")
        }
        Expression::StaticMemberExpression(member) => is_required(&member.object),
        _ => false,
    }
}

/// Whether the code is a value itself, and not a name of one.
fn is_literal(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::StringLiteral(_)
        | Expression::NumericLiteral(_)
        | Expression::BooleanLiteral(_)
        | Expression::NullLiteral(_) => true,
        Expression::TemplateLiteral(template) => template.expressions.is_empty(),
        Expression::Identifier(identifier) => identifier.name == "undefined",
        _ => false,
    }
}
