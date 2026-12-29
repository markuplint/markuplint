//! What the readers of this crate share: how code is parsed, and what an expression is without what only wraps it.

use markuplint_js_analysis::stack_for;
use markuplint_jsx_parser::{to_utf8, with_stack_of};
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrayExpressionElement, ArrowFunctionBody, ArrowFunctionExpression, CallExpression, ChainElement, Class,
    Expression, Function, FunctionBody, Program, ReturnStatement, Statement, StaticMemberExpression,
};
use oxc_ast_visit::Visit;
use oxc_parser::{ParseOptions, Source};
use oxc_span::{GetSpan, SourceType, Span};
use oxc_str::JSStr;
use oxc_syntax::{operator::LogicalOperator, scope::ScopeFlags};

/// The language of a component file.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Framework {
    Vue,
    Svelte,
    Astro,
}

/// How a script is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Language {
    /// TypeScript without JSX, where `<T>a` is a type assertion. JavaScript without JSX is read so as well.
    TypeScript,
    /// JavaScript, or TypeScript with JSX.
    Jsx,
}

/// Parses a source and reads it on a stack that is large enough for it. A source that the parser gives up on is `None`.
pub fn with_program<T: Send>(source: &str, language: Language, read: impl Fn(Option<&Program<'_>>) -> T + Sync) -> T {
    with_stack_of(stack_for(source.len()), || {
        let source_type = match language {
            Language::TypeScript => SourceType::ts(),
            Language::Jsx => SourceType::tsx(),
        };
        let allocator = Allocator::default();
        let options = ParseOptions {
            // The script of an Astro component can have one
            allow_return_outside_function: true,
            ..ParseOptions::default()
        };
        let parsed = Source::from_str(source, source_type, &allocator).parse_with_options(options);
        read((!parsed.fatal_error).then_some(&parsed.program))
    })
}

/// The code of an expression in a template, with a name in the place of each markup.
pub struct Joined {
    pub source: String,
    /// Where the names are, in bytes. Only these stand for markup: the code can have the same name of its own.
    pub markups: Vec<Span>,
}

/// The code is read as what an array holds: that is a script even when it starts with a brace, and when it is a comment
/// only. The line break ends a comment of one line.
const OPENING: &str = "[";
const CLOSING: &str = "\n]";

impl Joined {
    pub fn new(code: &[&[u16]]) -> Self {
        let mut source = String::from(OPENING);
        let mut markups = vec![];
        for (i, piece) in code.iter().enumerate() {
            if let Some(index) = i.checked_sub(1) {
                let start = source.len();
                source.extend(["__markup", &index.to_string(), "__"]);
                markups.push(span(start, source.len()));
            }
            source += &to_utf8(piece);
        }
        source += CLOSING;
        Self { source, markups }
    }

    /// Reads the values that the code has, with commas between them. It is `None` for code that is no list of values.
    pub fn with_values<T: Send>(&self, read: impl Fn(Option<&[ArrayExpressionElement<'_>]>) -> T + Sync) -> T {
        with_program(&self.source, Language::TypeScript, |program| {
            read(program.and_then(|program| self.values_of(program)))
        })
    }

    fn values_of<'a>(&self, program: &'a Program<'a>) -> Option<&'a [ArrayExpressionElement<'a>]> {
        let [Statement::ExpressionStatement(statement)] = program.body.as_slice() else {
            return None;
        };
        match &statement.expression {
            // Code that closes the array and opens another one (`a], [b`) is none
            Expression::ArrayExpression(array) if array.span == span(0, self.source.len()) => Some(&array.elements),
            _ => None,
        }
    }
}

fn span(start: usize, end: usize) -> Span {
    let offset = |offset: usize| u32::try_from(offset).unwrap_or(u32::MAX);
    Span::new(offset(start), offset(end))
}

/// An expression without the parentheses, the types and the `!` around it, and without what Oxc has around `a?.b`.
#[derive(Clone, Copy)]
pub enum Bare<'a> {
    Call(&'a CallExpression<'a>),
    Member(&'a StaticMemberExpression<'a>),
    /// A property of a chain that code names, or a private one.
    UnnamedMember(Span),
    Other(&'a Expression<'a>),
}

impl<'a> Bare<'a> {
    pub fn of(mut expression: &'a Expression<'a>) -> Self {
        loop {
            expression = match expression {
                Expression::ParenthesizedExpression(wrapper) => &wrapper.expression,
                Expression::TSAsExpression(wrapper) => &wrapper.expression,
                Expression::TSSatisfiesExpression(wrapper) => &wrapper.expression,
                Expression::TSNonNullExpression(wrapper) => &wrapper.expression,
                Expression::ChainExpression(chain) => match &chain.expression {
                    ChainElement::CallExpression(call) => return Self::Call(call),
                    ChainElement::StaticMemberExpression(member) => return Self::Member(member),
                    ChainElement::TSNonNullExpression(wrapper) => &wrapper.expression,
                    member => return Self::UnnamedMember(member.span()),
                },
                Expression::CallExpression(call) => return Self::Call(call),
                Expression::StaticMemberExpression(member) => return Self::Member(member),
                _ => return Self::Other(expression),
            };
        }
    }

    pub fn span(self) -> Span {
        match self {
            Self::Call(call) => call.span,
            Self::Member(member) => member.span,
            Self::UnnamedMember(span) => span,
            Self::Other(expression) => expression.span(),
        }
    }

    pub fn function(self) -> Option<AnyFunction<'a>> {
        match self {
            Self::Other(Expression::ArrowFunctionExpression(function)) => Some(AnyFunction::Arrow(function)),
            Self::Other(Expression::FunctionExpression(function)) => Some(AnyFunction::Function(function)),
            _ => None,
        }
    }

    /// The expressions of which one is the value of this one. What is before `&&` is that only when it is falsy.
    pub fn alternatives(self) -> Alternatives<'a> {
        match self {
            Self::Other(Expression::ConditionalExpression(it)) => Alternatives::Either(&it.consequent, &it.alternate),
            Self::Other(Expression::LogicalExpression(it)) => match it.operator {
                LogicalOperator::And => Alternatives::OrNothing(&it.right),
                LogicalOperator::Or | LogicalOperator::Coalesce => Alternatives::Either(&it.left, &it.right),
            },
            Self::Other(Expression::SequenceExpression(it)) => {
                it.expressions.last().map_or(Alternatives::None, Alternatives::Only)
            }
            _ => Alternatives::None,
        }
    }
}

#[derive(Clone, Copy)]
pub enum Alternatives<'a> {
    /// The expression is no condition.
    None,
    Only(&'a Expression<'a>),
    OrNothing(&'a Expression<'a>),
    Either(&'a Expression<'a>, &'a Expression<'a>),
}

impl<'a> Alternatives<'a> {
    pub fn iter(self) -> impl Iterator<Item = &'a Expression<'a>> {
        let (first, second) = match self {
            Self::None => (None, None),
            Self::Only(only) | Self::OrNothing(only) => (Some(only), None),
            Self::Either(first, second) => (Some(first), Some(second)),
        };
        first.into_iter().chain(second)
    }
}

/// A function that is written as a value.
#[derive(Clone, Copy)]
pub enum AnyFunction<'a> {
    Arrow(&'a ArrowFunctionExpression<'a>),
    Function(&'a Function<'a>),
}

impl<'a> AnyFunction<'a> {
    /// The body in braces, or the expression that an arrow function has in place of one. A function without a body is only
    /// declared, and is no value.
    fn body(self) -> Option<Result<&'a FunctionBody<'a>, &'a Expression<'a>>> {
        match self {
            Self::Arrow(function) => Some(match &function.body {
                ArrowFunctionBody::FunctionBody(body) => Ok(body),
                body => Err(body.as_expression()?),
            }),
            Self::Function(function) => function.body.as_deref().map(Ok),
        }
    }

    /// The expressions that the function returns, in the order of the code. That of a function or a class in it is not one of
    /// them.
    pub fn returned(self) -> Vec<&'a Expression<'a>> {
        match self.body() {
            Some(Ok(body)) => Returned::of(body).values,
            Some(Err(expression)) => vec![expression],
            None => vec![],
        }
    }

    /// Whether the function can end without a value: the last statement leaves it open, or a `return` has none.
    pub fn may_return_nothing(self) -> bool {
        match self.body() {
            Some(Ok(body)) => {
                !matches!(body.statements.last(), Some(Statement::ReturnStatement(_))) || Returned::of(body).has_bare
            }
            _ => false,
        }
    }
}

/// The `return` statements of a function.
#[derive(Default)]
struct Returned<'a> {
    values: Vec<&'a Expression<'a>>,
    has_bare: bool,
}

impl<'a> Returned<'a> {
    fn of(body: &FunctionBody<'a>) -> Self {
        let mut returned = Self::default();
        returned.visit_function_body(body);
        returned
    }
}

impl<'a> Visit<'a> for Returned<'a> {
    fn visit_return_statement(&mut self, it: &ReturnStatement<'a>) {
        match &self.alloc(it).argument {
            Some(value) => self.values.push(value),
            None => self.has_bare = true,
        }
    }

    fn visit_expression(&mut self, _: &Expression<'a>) {}

    fn visit_function(&mut self, _: &Function<'a>, _: ScopeFlags) {}

    fn visit_class(&mut self, _: &Class<'a>) {}
}

/// The text of a string. One of its code units can be a surrogate without its other half.
pub fn units(text: JSStr<'_>) -> Vec<u16> {
    text.encode_utf16().collect()
}

/// A string that is a name.
pub fn name_of(text: JSStr<'_>) -> String {
    text.as_str()
        .map_or_else(|| String::from_utf16_lossy(&units(text)), str::to_owned)
}
