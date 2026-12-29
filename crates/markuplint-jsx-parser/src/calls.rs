//! What is known of a call by its name, or by the function that is written in it.
//!
//! `findGivenElements` of `@markuplint/parser-utils` reads the same of `ESTree` for the other parsers, so a change of what
//! counts as rendered in place is one there. Two things are other here: the functions of React are known (`useMemo`,
//! `cloneElement`, `Children.toArray`, `createPortal`), and an element in the callback of `filter`, which is rendered
//! nowhere, is not taken for one that is rendered in place.

use oxc_ast::ast::{ArrowFunctionExpression, CallExpression, Expression, Function};

/// What a call gives back of what it is given, so that an element among that is rendered where the call is. Of anything
/// else that a call is given, nothing is known.
///
/// The arguments are told as the first one and the one after the last one.
#[derive(Default)]
pub(crate) struct InPlace {
    /// Among which the first one that is a function, written there, is the one whose results are rendered.
    callbacks: (usize, usize),
    /// Those that are rendered themselves.
    arguments: (usize, usize),
    /// Whether it gives the items of the list that it is a method of, or some of them.
    pub is_list: bool,
}

impl InPlace {
    pub fn of(call: &CallExpression<'_>) -> Self {
        let callbacks = |start, end| Self {
            callbacks: (start, end),
            ..Self::default()
        };
        let arguments = |start, end| Self {
            arguments: (start, end),
            ..Self::default()
        };
        let list = Self {
            is_list: true,
            ..Self::default()
        };
        match (object_of_method(call), name_of_method(call)) {
            // `React.Children.map` takes it after the children
            (_, Some("map" | "flatMap")) => callbacks(0, 2),
            // What separates the items is put between them: `(all, item) => [all, <br />, item]`
            (_, Some("reduce" | "reduceRight")) => Self {
                callbacks: (0, 1),
                arguments: (1, 2),
                is_list: false,
            },
            (Some("Array"), Some("from")) if call.arguments.len() > 1 => callbacks(1, 2),
            // `Promise.all` is for the items of a list that each have to be waited for: `items.map(async item => <li />)`
            (Some("Array"), Some("from")) | (Some("Children"), Some("toArray")) | (Some("Promise"), Some("all")) => {
                arguments(0, 1)
            }
            (Some("Array"), Some("of")) => arguments(0, usize::MAX),
            (
                _,
                Some(
                    "filter" | "slice" | "flat" | "reverse" | "toReversed" | "sort" | "toSorted" | "at" | "find"
                    | "findLast",
                ),
            ) => list,
            // `Array(3).fill(<br />)`
            (_, Some("fill")) => Self {
                arguments: (0, 1),
                ..list
            },
            (_, Some("concat")) => Self {
                arguments: (0, usize::MAX),
                ..list
            },
            _ => match name_of_function(call) {
                Some("useMemo") => callbacks(0, 1),
                Some("cloneElement") => arguments(0, 1),
                _ => Self::default(),
            },
        }
    }

    /// The functions whose results are rendered, and which argument they are.
    pub fn callback<'b, 'a>(&self, call: &'b CallExpression<'a>) -> Option<(usize, Vec<FunctionInPlace<'b, 'a>>)> {
        let (start, end) = self.callbacks;
        let arguments = call.arguments.iter().enumerate().take(end).skip(start);
        arguments
            .filter_map(|(index, argument)| Some((index, functions_written_in(argument.as_expression()?))))
            .find(|(_, functions)| !functions.is_empty())
    }

    /// Whether the argument is rendered itself.
    pub fn has(&self, index: usize) -> bool {
        (self.arguments.0..self.arguments.1).contains(&index)
    }
}

/// What `createPortal` of React renders in another place of the document. Where that is, its second argument says, which is
/// code.
pub(crate) fn portal<'b, 'a>(call: &'b CallExpression<'a>) -> Option<&'b Expression<'a>> {
    let content = call.arguments.first()?.as_expression()?;
    (name_of_function(call) == Some("createPortal")).then_some(content)
}

/// The name of a function that is called by itself or as one of a module: `useMemo()`, `React.useMemo()`
fn name_of_function<'b>(call: &'b CallExpression<'_>) -> Option<&'b str> {
    match call.callee.without_parentheses() {
        Expression::Identifier(name) => Some(name.name.as_str()),
        Expression::StaticMemberExpression(member) if matches!(member.object, Expression::Identifier(_)) => {
            Some(member.property.name.as_str())
        }
        _ => None,
    }
}

/// The name of what a method is called of: `Children` of `Children.map()` and of `React.Children.map()`
fn object_of_method<'b>(call: &'b CallExpression<'_>) -> Option<&'b str> {
    let Expression::StaticMemberExpression(member) = call.callee.without_parentheses() else {
        return None;
    };
    match member.object.without_parentheses() {
        Expression::Identifier(name) => Some(name.name.as_str()),
        Expression::StaticMemberExpression(object) => Some(object.property.name.as_str()),
        _ => None,
    }
}

/// The body of an arrow function that has no block. A promise is an object that something else makes the nodes of.
pub(crate) fn result_of_arrow_function<'b, 'a>(expression: &'b Expression<'a>) -> Option<&'b Expression<'a>> {
    match expression.without_parentheses() {
        Expression::ArrowFunctionExpression(function) if !function.r#async => function.body.as_expression(),
        _ => None,
    }
}

/// A function that is written where its result is rendered.
#[derive(Clone, Copy)]
pub(crate) enum FunctionInPlace<'b, 'a> {
    Arrow(&'b ArrowFunctionExpression<'a>),
    Function(&'b Function<'a>),
}

impl FunctionInPlace<'_, '_> {
    pub(crate) fn span(self) -> oxc_span::Span {
        match self {
            Self::Arrow(function) => function.span,
            Self::Function(function) => function.span,
        }
    }
}

/// The function that an expression is, or the ones of a condition: `a ? b => <b /> : c => <i />`. What an `async` one gives
/// is rendered when it is there, as it is when `await` or `Promise.all` waits for it.
pub(crate) fn functions_written_in<'b, 'a>(expression: &'b Expression<'a>) -> Vec<FunctionInPlace<'b, 'a>> {
    match expression.get_inner_expression() {
        Expression::ArrowFunctionExpression(function) => vec![FunctionInPlace::Arrow(function)],
        Expression::FunctionExpression(function) if !function.generator => vec![FunctionInPlace::Function(function)],
        Expression::ConditionalExpression(condition) => {
            let mut functions = functions_written_in(&condition.consequent);
            let others = functions_written_in(&condition.alternate);
            if functions.is_empty() || others.is_empty() {
                return vec![];
            }
            functions.extend(others);
            functions
        }
        _ => vec![],
    }
}

/// A function that gives its result itself. An `async` one gives a promise, and a generator an iterator.
pub(crate) fn function_in_place<'b, 'a>(expression: &'b Expression<'a>) -> Option<FunctionInPlace<'b, 'a>> {
    match expression.get_inner_expression() {
        Expression::ArrowFunctionExpression(function) if !function.r#async => Some(FunctionInPlace::Arrow(function)),
        Expression::FunctionExpression(function) if !function.r#async && !function.generator => {
            Some(FunctionInPlace::Function(function))
        }
        _ => None,
    }
}

/// The functions of an object that is written where one of them is called: `{ a: () => <b /> }[c]()`
pub(crate) fn functions_of_table<'b, 'a>(callee: &'b Expression<'a>) -> Vec<FunctionInPlace<'b, 'a>> {
    let object = match callee.without_parentheses() {
        Expression::ComputedMemberExpression(member) => &member.object,
        Expression::StaticMemberExpression(member) => &member.object,
        _ => return vec![],
    };
    let Expression::ObjectExpression(object) = object.without_parentheses() else {
        return vec![];
    };
    let properties = object.properties.iter().filter_map(|property| property.as_property());
    properties
        .flat_map(|property| functions_written_in(&property.value))
        .collect()
}

/// The function whose results `map` or `flatMap` gives. `React.Children.map` takes it after the children.
pub(crate) fn callback_of_map<'b, 'a>(call: &'b CallExpression<'a>) -> Option<FunctionInPlace<'b, 'a>> {
    if !is_named_map(call) {
        return None;
    }
    call.arguments
        .iter()
        .take(2)
        .filter_map(|argument| argument.as_expression())
        .find(|argument| {
            matches!(
                argument.get_inner_expression(),
                Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
            )
        })
        .and_then(function_in_place)
}

pub(crate) fn is_named_map(call: &CallExpression<'_>) -> bool {
    matches!(name_of_method(call), Some("map" | "flatMap"))
}

/// The name of the method that is called. What `a[map]()` calls is not told.
pub(crate) fn name_of_method<'b>(call: &'b CallExpression<'_>) -> Option<&'b str> {
    match call.callee.without_parentheses() {
        Expression::StaticMemberExpression(member) => Some(member.property.name.as_str()),
        _ => None,
    }
}
