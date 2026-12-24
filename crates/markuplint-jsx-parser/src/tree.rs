//! The JSX of a file as it is written.

use std::fmt;

use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrowFunctionBody, ArrowFunctionExpression, AssignmentTargetPattern, BindingPattern, CallExpression, ChainElement,
    Class, ClassBody, Expression, ForStatementLeft, FormalParameters, FunctionBody, ImportExpression, JSXAttributeItem,
    JSXAttributeValue, JSXChild, JSXElement, JSXExpression, JSXFragment, ObjectMethodProperty, ObjectProperty, Program,
    TSInterfaceDeclaration, TSType,
};
use oxc_ast_visit::{Visit, walk};
use oxc_span::GetSpan;
use oxc_syntax::{number::ToJsString, scope::ScopeFlags};

use crate::{
    parse::{parse, with_stack_for},
    syntax_error::SyntaxError,
    text::{collapse, decode},
};

/// A piece of the source, in bytes.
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
    /// In the order of the code: a node comes before what is in it.
    pub nodes: Vec<Node>,
    /// Every comment of the file, in the order of the code.
    pub comments: Vec<Span>,
}

#[derive(Debug)]
pub struct Node {
    pub span: Span,
    pub place: Place,
    /// Whether the body of a function or of a class is between the node and its [`Place`], as in
    /// `{() => { return <b/> }}` and not in `{() => <b/>}`. `recursiveSearchJSXElements` of `@markuplint/jsx-parser` takes
    /// such a node for the root of a tree of its own.
    pub in_body: bool,
    /// Whether `recursiveSearchJSXElements` does not find the node, for it does not look into every place of the grammar
    /// that an expression can be in: what is called, the default of a parameter or of a pattern, the computed key of an
    /// object, what a class extends, the decorators of the class itself, the argument of `import()`, the left side of
    /// `for`-`in` and `for`-`of`, and every type.
    pub is_overlooked: bool,
    pub kind: Kind,
}

/// What a node is written in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Place {
    /// In no other JSX, or in the type arguments of an element, which are no part of the markup.
    Root,
    /// Between the tags of the element.
    Child(NodeId),
    /// In the braces of the [`Kind::Expression`] or the [`Kind::Spread`].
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

/// What the expression between braces says without being run.
#[derive(Debug, PartialEq, Eq)]
pub struct Braces {
    /// The text that it renders, in UTF-16 code units: that of a literal, which is empty for `{null}` and for a comment.
    /// `None` when it is code.
    pub text: Option<Vec<u16>>,
    /// Whether it is a call of `map` that is given an arrow function which returns JSX and has no body. `a?.map()` is one
    /// too, which `@markuplint/jsx-parser` misses: without `a` it renders what an empty array does.
    pub is_map: bool,
}

impl SourceTree {
    /// Reads the JSX of a source.
    ///
    /// # Errors
    ///
    /// When the source has a syntax error, the first one.
    pub fn read(source: &str) -> Result<Self, SyntaxError> {
        with_stack_for(source, || {
            let allocator = Allocator::default();
            parse(&allocator, source).map(|program| Self::new(&program))
        })
    }

    fn new(program: &Program<'_>) -> Self {
        let mut reader = Reader {
            tree: Self {
                nodes: Vec::new(),
                comments: program.comments.iter().map(|comment| comment.span.into()).collect(),
            },
            place: Place::Root,
            in_body: false,
            is_overlooked: false,
        };
        reader.visit_program(program);
        reader.tree
    }

    /// The text that a node renders as the child of an element whose content is text (`<title>`, `<style>`), in UTF-16
    /// code units. `None` when the markup does not tell it. The specification of JSX does not say what anything renders, so
    /// this is what React does.
    ///
    /// A surrogate without its other half in `source` is U+FFFD here.
    pub fn rendered_text(&self, id: NodeId, source: &str) -> Option<Vec<u16>> {
        let node = &self.nodes[id];
        match &node.kind {
            Kind::Text => Some(collapse(&decode(&source[node.span.start..node.span.end]))),
            Kind::Expression(braces) => braces.text.clone(),
            Kind::Element(_) | Kind::Spread => None,
        }
    }
}

struct Reader {
    tree: SourceTree,
    /// These three are of what is visited next, as in [`Node`].
    place: Place,
    in_body: bool,
    is_overlooked: bool,
}

impl Reader {
    fn add(&mut self, span: impl Into<Span>, kind: Kind) -> NodeId {
        self.tree.nodes.push(Node {
            span: span.into(),
            place: self.place,
            in_body: self.in_body,
            is_overlooked: self.is_overlooked,
            kind,
        });
        self.tree.nodes.len() - 1
    }

    fn within(&mut self, place: Place, visit: impl FnOnce(&mut Self)) {
        let outer = (self.place, self.in_body);
        (self.place, self.in_body) = (place, false);
        visit(self);
        (self.place, self.in_body) = outer;
    }

    fn body(&mut self, visit: impl FnOnce(&mut Self)) {
        let outer = self.in_body;
        self.in_body = true;
        visit(self);
        self.in_body = outer;
    }

    fn overlooked(&mut self, visit: impl FnOnce(&mut Self)) {
        let outer = self.is_overlooked;
        self.is_overlooked = true;
        visit(self);
        self.is_overlooked = outer;
    }
}

impl<'a> Visit<'a> for Reader {
    fn visit_jsx_element(&mut self, it: &JSXElement<'a>) {
        let opening = &it.opening_element;
        let id = self.add(
            it.span,
            Kind::Element(Element {
                name: Some(opening.name.to_string()),
                opening: opening.span.into(),
                attributes: opening.attributes.iter().map(attribute).collect(),
                closing: it.closing_element.as_ref().map(|closing| closing.span.into()),
            }),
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
        let id = self.add(
            it.span,
            Kind::Element(Element {
                name: None,
                opening: it.opening_fragment.span.into(),
                attributes: Vec::new(),
                closing: Some(it.closing_fragment.span.into()),
            }),
        );
        self.within(Place::Child(id), |reader| reader.visit_jsx_children(&it.children));
    }

    fn visit_jsx_child(&mut self, it: &JSXChild<'a>) {
        match it {
            JSXChild::Text(text) => {
                self.add(text.span, Kind::Text);
            }
            JSXChild::ExpressionContainer(container) => {
                let id = self.add(container.span, Kind::Expression(braces(&container.expression)));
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

    fn visit_function_body(&mut self, it: &FunctionBody<'a>) {
        self.body(|reader| walk::walk_function_body(reader, it));
    }

    fn visit_class_body(&mut self, it: &ClassBody<'a>) {
        self.body(|reader| walk::walk_class_body(reader, it));
    }

    fn visit_class(&mut self, it: &Class<'a>) {
        self.overlooked(|reader| {
            reader.visit_decorators(&it.decorators);
            if let Some(parameters) = &it.type_parameters {
                reader.visit_ts_type_parameter_declaration(parameters);
            }
            if let Some(heritage) = &it.heritage {
                reader.visit_class_heritage(heritage);
            }
            reader.visit_ts_class_implements_list(&it.implements);
        });
        self.visit_class_body(&it.body);
    }

    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        self.overlooked(|reader| {
            reader.visit_expression(&it.callee);
            if let Some(arguments) = &it.type_arguments {
                reader.visit_ts_type_parameter_instantiation(arguments);
            }
        });
        self.visit_arguments(&it.arguments);
    }

    fn visit_import_expression(&mut self, it: &ImportExpression<'a>) {
        self.overlooked(|reader| walk::walk_import_expression(reader, it));
    }

    fn visit_object_property(&mut self, it: &ObjectProperty<'a>) {
        self.overlooked(|reader| reader.visit_property_key(&it.key));
        self.visit_expression(&it.value);
    }

    fn visit_object_method_property(&mut self, it: &ObjectMethodProperty<'a>) {
        self.overlooked(|reader| reader.visit_property_key(&it.key));
        self.visit_function(&it.value, ScopeFlags::Function);
    }

    fn visit_formal_parameters(&mut self, it: &FormalParameters<'a>) {
        self.overlooked(|reader| walk::walk_formal_parameters(reader, it));
    }

    fn visit_binding_pattern(&mut self, it: &BindingPattern<'a>) {
        self.overlooked(|reader| walk::walk_binding_pattern(reader, it));
    }

    fn visit_assignment_target_pattern(&mut self, it: &AssignmentTargetPattern<'a>) {
        self.overlooked(|reader| walk::walk_assignment_target_pattern(reader, it));
    }

    fn visit_for_statement_left(&mut self, it: &ForStatementLeft<'a>) {
        self.overlooked(|reader| walk::walk_for_statement_left(reader, it));
    }

    // A type has an expression only in the computed name of a member
    fn visit_ts_type(&mut self, it: &TSType<'a>) {
        self.overlooked(|reader| walk::walk_ts_type(reader, it));
    }

    fn visit_ts_interface_declaration(&mut self, it: &TSInterfaceDeclaration<'a>) {
        self.overlooked(|reader| walk::walk_ts_interface_declaration(reader, it));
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

fn braces(expression: &JSXExpression<'_>) -> Braces {
    match expression.as_expression() {
        Some(expression) => {
            let expression = expression.without_parentheses();
            Braces {
                text: literal_text(expression),
                is_map: match expression {
                    Expression::CallExpression(call) => is_map(call),
                    Expression::ChainExpression(chain) => {
                        matches!(&chain.expression, ChainElement::CallExpression(call) if is_map(call))
                    }
                    _ => false,
                },
            }
        }
        None => Braces {
            text: Some(Vec::new()),
            is_map: false,
        },
    }
}

/// The text that React renders for a literal: a number is written as JavaScript writes it, and nothing for the others
/// that are no text.
fn literal_text(expression: &Expression<'_>) -> Option<Vec<u16>> {
    match expression {
        Expression::StringLiteral(literal) => Some(literal.value.encode_utf16().collect()),
        Expression::NumericLiteral(literal) => Some(literal.value.to_js_string().encode_utf16().collect()),
        Expression::BooleanLiteral(_) | Expression::NullLiteral(_) => Some(Vec::new()),
        Expression::TemplateLiteral(template) if template.expressions.is_empty() => {
            Some(template.quasis.first()?.value.cooked?.encode_utf16().collect())
        }
        _ => None,
    }
}

fn is_map(call: &CallExpression<'_>) -> bool {
    let is_named = match call.callee.without_parentheses() {
        Expression::StaticMemberExpression(member) => member.property.name == "map",
        // `a[map]()`, which `@markuplint/jsx-parser` does not tell from `a.map()`
        Expression::ComputedMemberExpression(member) => {
            matches!(member.expression.without_parentheses(), Expression::Identifier(name) if name.name == "map")
        }
        _ => false,
    };
    let Some(Expression::ArrowFunctionExpression(callback)) = call
        .arguments
        .first()
        .and_then(|argument| argument.as_expression())
        .map(Expression::without_parentheses)
    else {
        return false;
    };
    is_named && returns_jsx(callback)
}

fn returns_jsx(function: &ArrowFunctionExpression<'_>) -> bool {
    match &function.body {
        ArrowFunctionBody::FunctionBody(_) => false,
        body => body.as_expression().is_some_and(|returned| {
            matches!(
                returned.without_parentheses(),
                Expression::JSXElement(_) | Expression::JSXFragment(_)
            )
        }),
    }
}
