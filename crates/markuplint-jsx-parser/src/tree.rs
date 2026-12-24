//! The JSX of a file as it is written.

use std::{fmt, mem};

use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrowFunctionBody, ArrowFunctionExpression, AssignmentTargetPattern, BinaryExpression, BindingPattern,
    CallExpression, ChainElement, Class, ClassBody, Expression, ForStatementLeft, FormalParameters, Function,
    FunctionBody, ImportExpression, JSXAttributeItem, JSXAttributeValue, JSXChild, JSXElement, JSXExpression,
    JSXFragment, ObjectMethodProperty, ObjectProperty, Program, ReturnStatement, TSInterfaceDeclaration, TSType,
    TemplateLiteral,
};
use oxc_ast_visit::{Visit, walk};
use oxc_span::GetSpan;
use oxc_syntax::{number::ToJsString, operator::BinaryOperator, scope::ScopeFlags};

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
    /// Whether the code between the node and its [`Place`] leaves open where the node is rendered:
    ///
    /// - The body of a function or of a class, as in `{() => { return <b/> }}` and not in `{() => <b/>}`. What a function
    ///   returns is not apart when its result is rendered where it is called: `{(() => { return <b/> })()}` and
    ///   `{a.map(() => { return <b/> })}`.
    /// - What is called, when it is no such function: `{[<b/>].map(a)}`.
    ///
    /// `recursiveSearchJSXElements` of `@markuplint/jsx-parser` takes such a node for the root of a tree of its own.
    pub is_apart: bool,
    /// Whether `recursiveSearchJSXElements` does not find the node, for it does not look into every place of the grammar
    /// that an expression can be in: the default of a parameter or of a pattern, the computed key of an object, what a
    /// class extends, the decorators of the class itself, the argument of `import()`, the left side of `for`-`in` and
    /// `for`-`of`, and every type.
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
    /// The text that it renders, in UTF-16 code units: that of a literal or of strings that are put together, which is
    /// empty for `{null}` and for a comment. `None` when the code does not tell it, or not all of it.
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
            is_apart: false,
            is_overlooked: false,
            called: None,
            returned: None,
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
    is_apart: bool,
    is_overlooked: bool,
    /// The function whose result the innermost call around renders where it is.
    called: Option<oxc_span::Span>,
    /// `is_apart` of what the innermost function around returns, when a call renders it.
    returned: Option<bool>,
}

impl Reader {
    fn add(&mut self, span: impl Into<Span>, kind: Kind) -> NodeId {
        self.tree.nodes.push(Node {
            span: span.into(),
            place: self.place,
            is_apart: self.is_apart,
            is_overlooked: self.is_overlooked,
            kind,
        });
        self.tree.nodes.len() - 1
    }

    fn within(&mut self, place: Place, visit: impl FnOnce(&mut Self)) {
        let outer = (self.place, self.is_apart);
        (self.place, self.is_apart) = (place, false);
        visit(self);
        (self.place, self.is_apart) = outer;
    }

    fn apart(&mut self, is_apart: bool, visit: impl FnOnce(&mut Self)) {
        let outer = mem::replace(&mut self.is_apart, is_apart);
        visit(self);
        self.is_apart = outer;
    }

    fn function(&mut self, span: oxc_span::Span, visit: impl FnOnce(&mut Self)) {
        let returned = (self.called == Some(span)).then_some(self.is_apart);
        let outer = mem::replace(&mut self.returned, returned);
        visit(self);
        self.returned = outer;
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

    fn visit_class_body(&mut self, it: &ClassBody<'a>) {
        self.apart(true, |reader| walk::walk_class_body(reader, it));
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
        let called = function_in_place(&it.callee);
        let outer = mem::replace(&mut self.called, called.or_else(|| callback_of_map(it)));
        self.apart(self.is_apart || called.is_none(), |reader| {
            reader.visit_expression(&it.callee);
        });
        if let Some(arguments) = &it.type_arguments {
            self.overlooked(|reader| reader.visit_ts_type_parameter_instantiation(arguments));
        }
        self.visit_arguments(&it.arguments);
        self.called = outer;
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
                text: text_of(expression, false),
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

/// The text that React renders for an expression, or that JavaScript puts in a string for it: a number is written as
/// JavaScript writes it, and what is no text (`null`, `true`) is nothing for React and a word in a string. Nothing is
/// computed but strings that are put together.
fn text_of(expression: &Expression<'_>, is_in_string: bool) -> Option<Vec<u16>> {
    let nothing = || (!is_in_string).then(Vec::new);
    match expression.without_parentheses() {
        Expression::StringLiteral(literal) => Some(literal.value.encode_utf16().collect()),
        Expression::NumericLiteral(literal) => Some(literal.value.to_js_string().encode_utf16().collect()),
        Expression::BooleanLiteral(_) | Expression::NullLiteral(_) => nothing(),
        Expression::Identifier(name) if name.name == "undefined" => nothing(),
        Expression::ArrayExpression(array) if array.elements.is_empty() => nothing(),
        Expression::TemplateLiteral(template) => text_of_template(template),
        Expression::BinaryExpression(binary) if is_concatenation(binary) => {
            Some([text_of(&binary.left, true)?, text_of(&binary.right, true)?].concat())
        }
        Expression::SequenceExpression(sequence) => text_of(sequence.expressions.last()?, is_in_string),
        Expression::TSAsExpression(typed) => text_of(&typed.expression, is_in_string),
        Expression::TSSatisfiesExpression(typed) => text_of(&typed.expression, is_in_string),
        Expression::TSNonNullExpression(typed) => text_of(&typed.expression, is_in_string),
        _ => None,
    }
}

fn text_of_template(template: &TemplateLiteral<'_>) -> Option<Vec<u16>> {
    let mut text = Vec::new();
    for (index, quasi) in template.quasis.iter().enumerate() {
        text.extend(quasi.value.cooked?.encode_utf16());
        if let Some(expression) = template.expressions.get(index) {
            text.extend(text_of(expression, true)?);
        }
    }
    Some(text)
}

/// Whether `+` puts a string together, and does not add numbers.
fn is_concatenation(binary: &BinaryExpression<'_>) -> bool {
    binary.operator == BinaryOperator::Addition && (is_string(&binary.right) || is_string(&binary.left))
}

fn is_string(expression: &Expression<'_>) -> bool {
    match expression.without_parentheses() {
        Expression::StringLiteral(_) | Expression::TemplateLiteral(_) => true,
        Expression::BinaryExpression(binary) => is_concatenation(binary),
        Expression::ConditionalExpression(condition) => {
            is_string(&condition.consequent) && is_string(&condition.alternate)
        }
        Expression::TSAsExpression(typed) => is_string(&typed.expression),
        Expression::TSSatisfiesExpression(typed) => is_string(&typed.expression),
        Expression::TSNonNullExpression(typed) => is_string(&typed.expression),
        _ => false,
    }
}

/// The place of a function that is written there and gives its result itself. An `async` one gives a promise, and a
/// generator an iterator.
fn function_in_place(expression: &Expression<'_>) -> Option<oxc_span::Span> {
    match expression.without_parentheses() {
        Expression::ArrowFunctionExpression(function) if !function.r#async => Some(function.span),
        Expression::FunctionExpression(function) if !function.r#async && !function.generator => Some(function.span),
        _ => None,
    }
}

/// The function whose results `map` or `flatMap` gives. `React.Children.map` takes it after the children.
fn callback_of_map(call: &CallExpression<'_>) -> Option<oxc_span::Span> {
    if !["map", "flatMap"].contains(&name_of_method(call)?) {
        return None;
    }
    call.arguments
        .iter()
        .take(2)
        .filter_map(|argument| argument.as_expression())
        .find(|argument| {
            matches!(
                argument.without_parentheses(),
                Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
            )
        })
        .and_then(function_in_place)
}

/// The name of the method that is called. It is that of the variable in `a[map]()`, which `@markuplint/jsx-parser` does
/// not tell from `a.map()`.
fn name_of_method<'a>(call: &'a CallExpression<'_>) -> Option<&'a str> {
    match call.callee.without_parentheses() {
        Expression::StaticMemberExpression(member) => Some(member.property.name.as_str()),
        Expression::ComputedMemberExpression(member) => match member.expression.without_parentheses() {
            Expression::Identifier(name) => Some(name.name.as_str()),
            _ => None,
        },
        _ => None,
    }
}

fn is_map(call: &CallExpression<'_>) -> bool {
    let Some(Expression::ArrowFunctionExpression(callback)) = call
        .arguments
        .first()
        .and_then(|argument| argument.as_expression())
        .map(Expression::without_parentheses)
    else {
        return false;
    };
    name_of_method(call) == Some("map") && returns_jsx(callback)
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
