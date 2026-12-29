//! The JSX of a file as it is written.

use std::{fmt, mem};

use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrowFunctionExpression, AssignmentTargetPattern, CallExpression, Class, Expression, FormalParameters, Function,
    FunctionBody, ImportExpression, JSXAttributeItem, JSXAttributeValue, JSXChild, JSXElement, JSXFragment,
    NewExpression, Program, PropertyKey, ReturnStatement, TaggedTemplateExpression,
};
use oxc_ast_visit::{Visit, walk};
use oxc_span::GetSpan;
use oxc_syntax::scope::ScopeFlags;

use crate::{
    braces::{Braces, RendersChildNodes, holds_element},
    calls::{FunctionInPlace, InPlace, functions_of_table, functions_written_in, portal},
    parse::{Language, parse, with_stack_for},
    syntax_error::SyntaxError,
    values,
};

/// A piece of the source: in bytes in a [`SourceTree`], in UTF-16 code units in
/// [`mlast`](crate::mlast) and [`templates`](crate::templates).
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Span {
    pub start: usize,
    pub end: usize,
}

impl fmt::Debug for Span {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}..{}", self.start, self.end)
    }
}

impl From<oxc_span::Span> for Span {
    fn from(span: oxc_span::Span) -> Self {
        Self {
            start: span.start as usize,
            end: span.end as usize,
        }
    }
}

/// The index of a node in [`SourceTree::nodes`].
pub type NodeId = usize;

/// All the JSX of a file, wherever it is written: what never runs is as much a part of the markup as what does.
#[derive(Debug, Default)]
pub struct SourceTree {
    /// A node comes before what is in it. Those in one node are in the order of the code.
    pub nodes: Vec<Node>,
    /// Every comment of the file, in the order of the code.
    pub comments: Vec<Span>,
}

#[derive(Debug)]
pub struct Node {
    pub span: Span,
    pub place: Place,
    /// Whether the code between the node and its [`Place`] leaves open where the node is rendered:
    ///
    /// - A class, and the body of a function, as in `{() => { return <b/> }}` and not in `{() => <b/>}`. What a function
    ///   returns is not apart when its result is rendered where it is called: `{(() => { return <b/> })()}` and
    ///   `{a.map(() => { return <b/> })}`.
    /// - What is called, when it is no such function, and what a method is called of, unless the method gives its items:
    ///   `{[<b/>].map(a)}`, and not `{[<b/>].filter(a)}`.
    /// - The default of a parameter or of a pattern, a computed key, and the argument of `import()`.
    ///
    /// In the MLAST such a node is the root of a tree of its own.
    pub is_apart: bool,
    pub kind: Kind,
}

/// What a node is written in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Place {
    /// In no other JSX, or in the type arguments of an element, which are no part of the markup.
    Root,
    /// Between the tags of the element.
    Child(NodeId),
    /// In the braces of the [`Kind::Expression`] or the [`Kind::Spread`], or in the [`Kind::Unknown`] or the
    /// [`Kind::Elsewhere`] that is in them.
    Expression(NodeId),
    /// In an attribute of the element, which is given by its index.
    Attribute(NodeId, usize),
}

#[derive(Debug)]
pub enum Kind {
    Element(Element),
    Text,
    /// `{a}` between the tags of an element. One without an expression has only white space and comments.
    Expression(Braces),
    /// `{...a}` between the tags of an element.
    Spread,
    /// What stands around an element that code is given, when it is not known what that code does with it: `<a/>` of
    /// `{f(<a/>)}` can be rendered in an element that `f` makes, or not at all. It has the span of the element, which is all
    /// that is in it.
    Unknown,
    /// What `createPortal` is given to render in another place of the document: the first argument. Only one with JSX in it
    /// is a node.
    Elsewhere(Braces),
    /// The part of an expression that gives elements which are written in another place: `a` of `{a}` after
    /// `const a = <b/>`. Those are in it, and not where they are written. See [`crate::values`].
    Value(Value),
}

#[derive(Debug)]
pub struct Value {
    /// Which of the elements in it are rendered, as [`Braces::renders_child_nodes`].
    pub renders_child_nodes: Option<RendersChildNodes>,
    /// Whether they are rendered for each item of a list.
    pub is_each: bool,
    /// Whether it may give an element that is not in it.
    pub renders_unknown_element: bool,
    /// Whether it may give a text.
    pub renders_text: bool,
}

/// What the code between a node and its [`Place`] does with the node.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Given {
    /// It is rendered there, if it is.
    InPlace,
    /// It is given to code that is not known: see [`Kind::Unknown`].
    ToUnknown,
}

/// An element or a fragment.
#[derive(Debug)]
pub struct Element {
    /// The name without the white space and the comments that it can have at its `.` and `:`. `<>` has none.
    pub name: Option<String>,
    /// The start tag.
    pub opening: Span,
    /// In the order of the code, repeated ones included.
    pub attributes: Vec<Attribute>,
    /// The end tag. `<a/>` has none.
    pub closing: Option<Span>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Attribute {
    pub span: Span,
    pub kind: AttributeKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AttributeKind {
    /// `a`, `a="b"`, `a={b}` or `a=<b/>`.
    Named { name: Span, value: Option<AttributeValue> },
    /// `{...a}`.
    Spread,
}

/// The value of an attribute, with its quotes or braces.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AttributeValue {
    Quoted(Span),
    Expression(Span),
    Element(Span),
}

impl SourceTree {
    /// Reads the JSX of a source.
    ///
    /// # Errors
    ///
    /// When the source has a syntax error, the first one.
    pub fn read(source: &str) -> Result<Self, SyntaxError> {
        with_stack_for(source, || Self::read_here(source))
    }

    /// Reads a source on the stack of the caller, which has to be large enough ([`stack_for`](crate::parse::stack_for)).
    pub(crate) fn read_here(source: &str) -> Result<Self, SyntaxError> {
        let allocator = Allocator::default();
        let program = parse(&allocator, source, Language::Jsx)?;
        let mut tree = Self::new(&program);
        values::place(&mut tree, &program);
        Ok(tree)
    }

    fn new(program: &Program<'_>) -> Self {
        let mut reader = Reader {
            source: program.source_text,
            tree: Self {
                nodes: Vec::new(),
                comments: program.comments.iter().map(|comment| comment.span.into()).collect(),
            },
            place: Place::Root,
            is_apart: false,
            given: Given::InPlace,
            called: vec![],
            returned: None,
        };
        reader.visit_program(program);
        reader.tree
    }
}

struct Reader<'s> {
    source: &'s str,
    tree: SourceTree,
    /// These three are of what is visited next, the first two as in [`Node`].
    place: Place,
    is_apart: bool,
    given: Given,
    /// The functions whose results the innermost call around renders where it is.
    called: Vec<oxc_span::Span>,
    /// `is_apart` of what the innermost function around returns, when a call renders it.
    returned: Option<bool>,
}

impl Reader<'_> {
    fn add(&mut self, span: impl Into<Span>, kind: Kind) -> NodeId {
        self.tree.nodes.push(Node {
            span: span.into(),
            place: self.place,
            is_apart: self.is_apart,
            kind,
        });
        self.tree.nodes.len() - 1
    }

    /// Adds an element, in the node that stands for what is around it when that is not known.
    fn add_element(&mut self, span: oxc_span::Span, element: Element) -> NodeId {
        let is_in_code = matches!(self.place, Place::Expression(_)) && !self.is_apart;
        if self.given == Given::InPlace || !is_in_code {
            return self.add(span, Kind::Element(element));
        }
        let outer = self.place;
        self.place = Place::Expression(self.add(span, Kind::Unknown));
        let id = self.add(span, Kind::Element(element));
        self.place = outer;
        id
    }

    fn within(&mut self, place: Place, visit: impl FnOnce(&mut Self)) {
        let outer = (self.place, self.is_apart, self.given);
        (self.place, self.is_apart, self.given) = (place, false, Given::InPlace);
        visit(self);
        (self.place, self.is_apart, self.given) = outer;
    }

    fn given_to_unknown(&mut self, visit: impl FnOnce(&mut Self)) {
        let outer = mem::replace(&mut self.given, Given::ToUnknown);
        visit(self);
        self.given = outer;
    }

    fn apart(&mut self, is_apart: bool, visit: impl FnOnce(&mut Self)) {
        let outer = mem::replace(&mut self.is_apart, is_apart);
        visit(self);
        self.is_apart = outer;
    }

    /// Reads what `createPortal` renders in another place.
    fn elsewhere<'a>(&mut self, content: &Expression<'a>)
    where
        Self: Visit<'a>,
    {
        let is_in_code = matches!(self.place, Place::Expression(_)) && !self.is_apart;
        if !is_in_code || !holds_element(|finder| finder.visit_expression(content)) {
            self.visit_expression(content);
            return;
        }
        let braces = Braces::of(content, self.source);
        let id = self.add(content.span(), Kind::Elsewhere(braces));
        self.within(Place::Expression(id), |reader| reader.visit_expression(content));
    }

    fn function(&mut self, span: oxc_span::Span, visit: impl FnOnce(&mut Self)) {
        let returned = self.called.contains(&span).then_some(self.is_apart);
        let outer = mem::replace(&mut self.returned, returned);
        visit(self);
        self.returned = outer;
    }
}

impl<'a> Visit<'a> for Reader<'_> {
    fn visit_jsx_element(&mut self, it: &JSXElement<'a>) {
        let opening = &it.opening_element;
        let id = self.add_element(
            it.span,
            Element {
                name: Some(opening.name.to_string()),
                opening: opening.span.into(),
                attributes: opening.attributes.iter().map(attribute).collect(),
                closing: it.closing_element.as_ref().map(|closing| closing.span.into()),
            },
        );
        if let Some(arguments) = &opening.type_arguments {
            self.within(Place::Root, |reader| {
                reader.visit_ts_type_parameter_instantiation(arguments);
            });
        }
        for (index, attribute) in opening.attributes.iter().enumerate() {
            self.within(Place::Attribute(id, index), |reader| {
                walk::walk_jsx_attribute_item(reader, attribute);
            });
        }
        self.within(Place::Child(id), |reader| reader.visit_jsx_children(&it.children));
    }

    fn visit_jsx_fragment(&mut self, it: &JSXFragment<'a>) {
        let id = self.add_element(
            it.span,
            Element {
                name: None,
                opening: it.opening_fragment.span.into(),
                attributes: Vec::new(),
                closing: Some(it.closing_fragment.span.into()),
            },
        );
        self.within(Place::Child(id), |reader| reader.visit_jsx_children(&it.children));
    }

    fn visit_jsx_child(&mut self, it: &JSXChild<'a>) {
        match it {
            JSXChild::Text(text) => {
                self.add(text.span, Kind::Text);
            }
            JSXChild::ExpressionContainer(container) => {
                let braces = Braces::new(&container.expression, self.source);
                let id = self.add(container.span, Kind::Expression(braces));
                self.within(Place::Expression(id), |reader| {
                    reader.visit_jsx_expression(&container.expression);
                });
            }
            JSXChild::Spread(spread) => {
                let id = self.add(spread.span, Kind::Spread);
                self.within(Place::Expression(id), |reader| {
                    reader.visit_expression(&spread.expression);
                });
            }
            JSXChild::Element(_) | JSXChild::Fragment(_) => walk::walk_jsx_child(self, it),
        }
    }

    fn visit_function(&mut self, it: &Function<'a>, flags: ScopeFlags) {
        self.function(it.span, |reader| walk::walk_function(reader, it, flags));
    }

    fn visit_arrow_function_expression(&mut self, it: &ArrowFunctionExpression<'a>) {
        self.function(it.span, |reader| walk::walk_arrow_function_expression(reader, it));
    }

    fn visit_function_body(&mut self, it: &FunctionBody<'a>) {
        self.apart(true, |reader| walk::walk_function_body(reader, it));
    }

    fn visit_return_statement(&mut self, it: &ReturnStatement<'a>) {
        self.apart(self.returned.unwrap_or(self.is_apart), |reader| {
            walk::walk_return_statement(reader, it);
        });
    }

    fn visit_class(&mut self, it: &Class<'a>) {
        self.apart(true, |reader| walk::walk_class(reader, it));
    }

    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        let in_place = InPlace::of(it);
        let mut functions = functions_written_in(&it.callee);
        functions.extend(functions_of_table(&it.callee));
        let gives_callee = in_place.is_list || !functions.is_empty();
        let callback = in_place.callback(it).map(|(index, callbacks)| {
            functions.extend(callbacks);
            index
        });
        let of_result = functions.into_iter().map(FunctionInPlace::span).collect();
        let outer = mem::replace(&mut self.called, of_result);
        self.apart(self.is_apart || !gives_callee, |reader| {
            reader.visit_expression(&it.callee);
        });
        if let Some(arguments) = &it.type_arguments {
            self.visit_ts_type_parameter_instantiation(arguments);
        }
        let portal = portal(it);
        for (index, argument) in it.arguments.iter().enumerate() {
            if index == 0
                && let Some(content) = portal
            {
                self.elsewhere(content);
            } else if callback == Some(index) || in_place.has(index) {
                self.visit_argument(argument);
            } else {
                self.given_to_unknown(|reader| reader.visit_argument(argument));
            }
        }
        self.called = outer;
    }

    fn visit_new_expression(&mut self, it: &NewExpression<'a>) {
        self.given_to_unknown(|reader| walk::walk_new_expression(reader, it));
    }

    fn visit_tagged_template_expression(&mut self, it: &TaggedTemplateExpression<'a>) {
        self.given_to_unknown(|reader| walk::walk_tagged_template_expression(reader, it));
    }

    fn visit_import_expression(&mut self, it: &ImportExpression<'a>) {
        self.apart(true, |reader| walk::walk_import_expression(reader, it));
    }

    // Only a computed key has an expression, and in a type, nothing else has one
    fn visit_property_key(&mut self, it: &PropertyKey<'a>) {
        self.apart(true, |reader| walk::walk_property_key(reader, it));
    }

    fn visit_formal_parameters(&mut self, it: &FormalParameters<'a>) {
        self.apart(true, |reader| walk::walk_formal_parameters(reader, it));
    }

    fn visit_assignment_target_pattern(&mut self, it: &AssignmentTargetPattern<'a>) {
        self.apart(true, |reader| walk::walk_assignment_target_pattern(reader, it));
    }
}

fn attribute(item: &JSXAttributeItem<'_>) -> Attribute {
    match item {
        JSXAttributeItem::SpreadAttribute(spread) => Attribute {
            span: spread.span.into(),
            kind: AttributeKind::Spread,
        },
        JSXAttributeItem::Attribute(named) => Attribute {
            span: named.span.into(),
            kind: AttributeKind::Named {
                name: named.name.span().into(),
                value: named.value.as_ref().map(|value| {
                    let span = value.span().into();
                    match value {
                        JSXAttributeValue::StringLiteral(_) => AttributeValue::Quoted(span),
                        JSXAttributeValue::ExpressionContainer(_) => AttributeValue::Expression(span),
                        JSXAttributeValue::Element(_) | JSXAttributeValue::Fragment(_) => AttributeValue::Element(span),
                    }
                }),
            },
        },
    }
}
