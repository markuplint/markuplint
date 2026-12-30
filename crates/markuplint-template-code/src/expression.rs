//! What an expression in a template renders, as a description that knows of the markup in it only its number.
//!
//! What counts as rendered is that of JSX, which `markuplint-jsx-parser/src/braces.rs` has: a change of one is a change of
//! the other.

use oxc_ast::ast::{
    Argument, ArrayExpressionElement, ArrowFunctionExpression, BinaryExpression, BindingIdentifier, BindingPattern,
    CallExpression, Expression as Code, Function, IdentifierName, IdentifierReference, LabelIdentifier,
    TSIndexSignatureName, TSThisParameter, TemplateLiteral,
};
use oxc_ast_visit::{Visit, walk};
use oxc_span::Span;
use oxc_syntax::{identifier::is_identifier_part, number::ToJsString, operator::BinaryOperator, scope::ScopeFlags};
use rustc_hash::FxHashMap;

use crate::code::{Alternatives, AnyFunction, Bare, Framework, Joined, units};

/// The index of a [`Node`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NodeId(pub usize);

/// What a value renders. The numbers of the markup are those of the places between the pieces of the code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Node {
    /// Nothing, as for `null` and `false`.
    Nothing,
    /// A text that is not empty, in UTF-16 code units: an escape can give a surrogate without its other half.
    Text(Vec<u16>),
    /// What is written there.
    Markup(usize),
    /// Something that is not known. What is written in these places can be in it, or not.
    Unknown(Vec<usize>),
    /// One of these. They can say the same.
    OneOf(Vec<NodeId>),
    /// All of these, in this order. The texts that are next to each other in it, when the parts are read, are one text.
    List(Vec<NodeId>),
    /// What a call makes of the results of the functions that it is given, any number of times: that of the first one that has
    /// the children given to the component in it, and without such a one, something that is not known.
    Repeated(Vec<NodeId>),
}

/// A place of markup whose content is what an expression renders itself, not a part of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rendered {
    pub markup: usize,
    /// Whether it is rendered any number of times, as what a function given to a call returns is.
    pub is_repeated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Expression {
    /// The last one is what the expression renders. A node comes after those that it has in it, so that they can be read
    /// one after the other however deep the code is nested, and none is in two others.
    pub nodes: Vec<Node>,
    /// In the order of the code.
    pub rendered: Vec<Rendered>,
    /// The names that the functions around the markup in the code declare for it (`item` of `items.map(item => …)`). For code
    /// that cannot be read, which does not tell them, it is every name in it.
    pub declared: Vec<String>,
}

/// Reads an expression.
///
/// `code` is what is before, between and after the pieces of markup in it: there is one piece of markup less than there are
/// pieces of code. Of several expressions with a comma between them, the last one is the value.
#[must_use]
pub fn read_expression(code: &[&[u16]]) -> Expression {
    let joined = Joined::new(code);
    joined.with_values(|values| {
        let Some(values) = values else {
            return Expression {
                nodes: vec![Node::Unknown((0..joined.markups.len()).collect())],
                rendered: vec![],
                declared: names_in(&joined),
            };
        };
        let Some(value) = values.last() else {
            return nothing();
        };
        let mut names = Names {
            joined: &joined,
            markups: vec![],
            declared: vec![],
        };
        names.visit_array_expression_element(value);
        let mut rendered = vec![];
        if let Some(value) = value.as_expression() {
            find_rendered(&joined, value, false, &mut rendered);
        }
        let mut reader = Reader::new(&names.markups);
        reader.element(value);
        Expression {
            nodes: reader.nodes,
            rendered,
            declared: names.declared,
        }
    })
}

/// Reads an expression of a language that makes a string of its value, whatever it is (Vue, Svelte): what is no text is
/// unknown then. Vue gives the code to a function, for which several expressions with a comma between them are not one
/// value.
///
/// The last node is what the expression renders.
#[must_use]
pub fn read_interpolation(framework: Framework, code: &[u16]) -> Vec<Node> {
    Joined::new(&[code]).with_values(|values| {
        let unknown = vec![Node::Unknown(vec![])];
        let value = match values {
            Some([]) => return nothing().nodes,
            Some([.., _, _]) if framework == Framework::Vue => return unknown,
            Some([.., ArrayExpressionElement::Elision(_)]) | None => return unknown,
            Some([.., value]) => value,
        };
        match value.as_expression().map(Bare::of) {
            Some(
                value @ Bare::Other(
                    Code::StringLiteral(_) | Code::TemplateLiteral(_) | Code::NumericLiteral(_) | Code::NullLiteral(_),
                ),
            ) => {
                let mut reader = Reader::new(&[]);
                reader.value(value);
                reader.nodes
            }
            _ => unknown,
        }
    })
}

fn nothing() -> Expression {
    Expression {
        nodes: vec![Node::Nothing],
        rendered: vec![],
        declared: vec![],
    }
}

/// Everything in the code that can be a name.
fn names_in(joined: &Joined) -> Vec<String> {
    let mut names = vec![];
    let mut start = 0;
    let end = u32::try_from(joined.source.len()).unwrap_or(u32::MAX);
    for markup in joined.markups.iter().copied().chain([Span::empty(end)]) {
        let piece = &joined.source[start as usize..markup.start as usize];
        names.extend(
            piece
                .split(|ch| !is_identifier_part(ch))
                .filter(|name| !name.is_empty())
                .map(str::to_owned),
        );
        start = markup.end;
    }
    names
}

/// Finds the names that the code declares around markup, and those that stand for markup. A name in a comment or a string stands for none.
struct Names<'j> {
    joined: &'j Joined,
    /// The places of the markup, with where they are, in the order of the code.
    markups: Vec<(u32, usize)>,
    declared: Vec<String>,
}

impl Names<'_> {
    fn name(&mut self, span: Span) {
        if let Some(index) = markup_at(self.joined, span) {
            self.markups.push((span.start, index));
        }
    }

    /// Reads a function, whose names are none of the markup's when it has none in it.
    fn function(&mut self, read: impl FnOnce(&mut Self)) {
        let (markups, declared) = (self.markups.len(), self.declared.len());
        read(self);
        if self.markups.len() == markups {
            self.declared.truncate(declared);
        }
    }
}

impl<'a> Visit<'a> for Names<'_> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        self.name(it.span);
    }

    fn visit_identifier_name(&mut self, it: &IdentifierName<'a>) {
        self.name(it.span);
    }

    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        self.name(it.span);
    }

    fn visit_label_identifier(&mut self, it: &LabelIdentifier<'a>) {
        self.name(it.span);
    }

    fn visit_function(&mut self, it: &Function<'a>, flags: ScopeFlags) {
        self.function(|names| walk::walk_function(names, it, flags));
    }

    fn visit_arrow_function_expression(&mut self, it: &ArrowFunctionExpression<'a>) {
        self.function(|names| walk::walk_arrow_function_expression(names, it));
    }

    fn visit_binding_pattern(&mut self, it: &BindingPattern<'a>) {
        if let BindingPattern::BindingIdentifier(name) = it {
            self.declared.push(name.name.to_string());
        }
        walk::walk_binding_pattern(self, it);
    }

    fn visit_ts_this_parameter(&mut self, it: &TSThisParameter<'a>) {
        self.declared.push("this".to_owned());
        walk::walk_ts_this_parameter(self, it);
    }

    fn visit_ts_index_signature_name(&mut self, it: &TSIndexSignatureName<'a>) {
        self.declared.push(it.name.to_string());
        walk::walk_ts_index_signature_name(self, it);
    }
}

fn markup_at(joined: &Joined, span: Span) -> Option<usize> {
    joined
        .markups
        .binary_search_by_key(&span.start, |markup| markup.start)
        .ok()
        // A letter before or after it makes another name of it
        .filter(|index| joined.markups[*index] == span)
}

fn find_rendered<'a>(joined: &Joined, value: &'a Code<'a>, is_repeated: bool, found: &mut Vec<Rendered>) {
    let value = Bare::of(value);
    match value {
        Bare::Other(Code::Identifier(name)) => {
            found.extend(markup_at(joined, name.span).map(|markup| Rendered { markup, is_repeated }));
        }
        Bare::Call(call) => {
            let (functions, is_called_here) = functions_of(call);
            for returned in functions.into_iter().flat_map(AnyFunction::returned) {
                find_rendered(joined, returned, is_repeated || !is_called_here, found);
            }
        }
        _ => {
            for alternative in value.alternatives().iter() {
                find_rendered(joined, alternative, is_repeated, found);
            }
        }
    }
}

/// The function that is called where it is written, or those that the call is given. The other value is whether it is the
/// first.
fn functions_of<'a>(call: &'a CallExpression<'a>) -> (Vec<AnyFunction<'a>>, bool) {
    if let Some(function) = Bare::of(&call.callee).function() {
        return (vec![function], true);
    }
    let given = call.arguments.iter().filter_map(Argument::as_expression);
    (
        given.filter_map(|argument| Bare::of(argument).function()).collect(),
        false,
    )
}

struct Reader<'m> {
    nodes: Vec<Node>,
    markups: &'m [(u32, usize)],
    /// What is known of each sum, by its place. A long one is asked about at each of its signs.
    strings: FxHashMap<Span, bool>,
}

/// The parts of a list, with the texts that are next to each other as one.
#[derive(Default)]
struct Parts {
    nodes: Vec<NodeId>,
    text: Vec<u16>,
}

impl<'m> Reader<'m> {
    fn new(markups: &'m [(u32, usize)]) -> Self {
        Self {
            nodes: vec![],
            markups,
            strings: FxHashMap::default(),
        }
    }

    fn push(&mut self, node: Node) -> NodeId {
        self.nodes.push(node);
        NodeId(self.nodes.len() - 1)
    }

    fn unknown(&mut self, code: Span) -> NodeId {
        let start = self.markups.partition_point(|(at, _)| *at < code.start);
        let end = self.markups.partition_point(|(at, _)| *at < code.end);
        let within = self.markups[start..end].iter().map(|(_, markup)| *markup).collect();
        self.push(Node::Unknown(within))
    }

    fn element(&mut self, element: &ArrayExpressionElement<'_>) -> NodeId {
        let mut parts = Parts::default();
        self.element_into(element, &mut parts);
        self.list(parts)
    }

    fn value(&mut self, value: Bare<'_>) -> NodeId {
        match value.alternatives() {
            Alternatives::None => {
                let mut parts = Parts::default();
                self.value_into(value, &mut parts);
                self.list(parts)
            }
            Alternatives::Only(only) => self.value(Bare::of(only)),
            Alternatives::OrNothing(value) => {
                let value = self.value(Bare::of(value));
                let nothing = self.push(Node::Nothing);
                self.push(Node::OneOf(vec![value, nothing]))
            }
            Alternatives::Either(first, second) => {
                let nodes = vec![self.value(Bare::of(first)), self.value(Bare::of(second))];
                self.push(Node::OneOf(nodes))
            }
        }
    }

    fn list(&mut self, mut parts: Parts) -> NodeId {
        self.end_text(&mut parts);
        match *parts.nodes {
            [] => self.push(Node::Nothing),
            [only] => only,
            _ => self.push(Node::List(parts.nodes)),
        }
    }

    fn end_text(&mut self, parts: &mut Parts) {
        if !parts.text.is_empty() {
            let text = self.push(Node::Text(std::mem::take(&mut parts.text)));
            parts.nodes.push(text);
        }
    }

    fn part(&mut self, parts: &mut Parts, read: impl FnOnce(&mut Self) -> NodeId) {
        self.end_text(parts);
        let node = read(self);
        parts.nodes.push(node);
    }

    fn element_into(&mut self, element: &ArrayExpressionElement<'_>, parts: &mut Parts) {
        match element {
            ArrayExpressionElement::Elision(_) => {}
            ArrayExpressionElement::SpreadElement(spread) => self.part(parts, |reader| reader.unknown(spread.span)),
            element => {
                if let Some(value) = element.as_expression() {
                    self.value_into(Bare::of(value), parts);
                }
            }
        }
    }

    /// Adds what a value renders to a list, by its parts when it is a list itself.
    fn value_into(&mut self, value: Bare<'_>, parts: &mut Parts) {
        match value {
            Bare::Other(Code::StringLiteral(literal)) => parts.text.extend(units(literal.value)),
            Bare::Other(Code::NumericLiteral(literal)) => {
                parts.text.extend(literal.value.to_js_string().encode_utf16());
            }
            Bare::Other(Code::TemplateLiteral(template)) => self.template_into(template, parts),
            Bare::Other(Code::ArrayExpression(array)) => {
                for element in &array.elements {
                    self.element_into(element, parts);
                }
            }
            Bare::Other(Code::BinaryExpression(sum)) if self.is_string_sum(sum) => self.sum_into(sum, parts),
            value if is_rendered_as_nothing(value) => {}
            value => match value.alternatives() {
                Alternatives::None => self.part(parts, |reader| reader.other(value)),
                Alternatives::Only(only) => self.value_into(Bare::of(only), parts),
                _ => self.part(parts, |reader| reader.value(value)),
            },
        }
    }

    fn template_into(&mut self, template: &TemplateLiteral<'_>, parts: &mut Parts) {
        let mut values = template.expressions.iter();
        for piece in &template.quasis {
            match piece.value.cooked {
                Some(text) => parts.text.extend(units(text)),
                // An escape that is none
                None => self.part(parts, |reader| reader.push(Node::Unknown(vec![]))),
            }
            if let Some(value) = values.next() {
                self.string_into(value, parts);
            }
        }
    }

    /// The left side of a long sum is the rest of it, so it is gone through without a call for each of its signs.
    fn sum_into(&mut self, sum: &BinaryExpression<'_>, parts: &mut Parts) {
        let mut rights = vec![&sum.right];
        let mut left = &sum.left;
        while let Bare::Other(Code::BinaryExpression(sum)) = Bare::of(left) {
            if !self.is_string_sum(sum) {
                break;
            }
            rights.push(&sum.right);
            left = &sum.left;
        }
        self.string_into(left, parts);
        for right in rights.into_iter().rev() {
            self.string_into(right, parts);
        }
    }

    /// Adds what a value is in a string that code makes of it, where `null` is the word `null`.
    fn string_into(&mut self, value: &Code<'_>, parts: &mut Parts) {
        let value = Bare::of(value);
        if is_rendered_as_nothing(value) {
            self.part(parts, |reader| reader.push(Node::Unknown(vec![])));
        } else {
            self.value_into(value, parts);
        }
    }

    /// Whether `+` puts a string together, and does not add numbers.
    fn is_string_sum(&mut self, sum: &BinaryExpression<'_>) -> bool {
        if sum.operator != BinaryOperator::Addition {
            return false;
        }
        if let Some(known) = self.strings.get(&sum.span) {
            return *known;
        }
        let is_string = self.is_string(&sum.right) || self.is_string(&sum.left);
        self.strings.insert(sum.span, is_string);
        is_string
    }

    fn is_string(&mut self, value: &Code<'_>) -> bool {
        match Bare::of(value) {
            Bare::Other(Code::StringLiteral(_) | Code::TemplateLiteral(_)) => true,
            Bare::Other(Code::BinaryExpression(sum)) => self.is_string_sum(sum),
            _ => false,
        }
    }

    /// What code renders that is no text, no list and no condition.
    fn other(&mut self, value: Bare<'_>) -> NodeId {
        match value {
            Bare::Call(call) => self.call(call),
            Bare::Other(Code::Identifier(name)) => match self.unknown(name.span) {
                // The name is the markup, and not only has it in it
                id if let Node::Unknown(within) = &self.nodes[id.0]
                    && let [markup] = **within =>
                {
                    self.nodes[id.0] = Node::Markup(markup);
                    id
                }
                id => id,
            },
            value => self.unknown(value.span()),
        }
    }

    /// A function that is called where it is written gives what it returns. What a function given to the call returns is
    /// what is rendered of it, any number of times (`xs.map(x => <li><slot /></li>)`).
    fn call(&mut self, call: &CallExpression<'_>) -> NodeId {
        let (functions, is_called_here) = functions_of(call);
        match *functions {
            [] => self.unknown(call.span),
            [function] if is_called_here => self.result(function),
            _ => {
                let results = functions.into_iter().map(|function| self.result(function)).collect();
                self.push(Node::Repeated(results))
            }
        }
    }

    fn result(&mut self, function: AnyFunction<'_>) -> NodeId {
        let mut results: Vec<_> = (function.returned().into_iter())
            .map(|returned| self.value(Bare::of(returned)))
            .collect();
        if function.may_return_nothing() {
            results.push(self.push(Node::Nothing));
        }
        match *results {
            [only] => only,
            _ => self.push(Node::OneOf(results)),
        }
    }
}

/// Whether nothing is rendered for a value: `null`, `undefined` or a boolean.
fn is_rendered_as_nothing(value: Bare<'_>) -> bool {
    match value {
        Bare::Other(Code::NullLiteral(_) | Code::BooleanLiteral(_)) => true,
        Bare::Other(Code::Identifier(name)) => name.name == "undefined",
        _ => false,
    }
}
