//! Views of the syntax in which what only passes a value on is gone.

use oxc_ast::{
    AstKind,
    ast::{
        Argument, ArrowFunctionBody, ArrowFunctionExpression, AssignmentExpression, BindingPattern, CallExpression,
        ChainElement, Expression, FormalParameters, Function, FunctionBody, IdentifierReference, ImportExpression,
        ModuleExportName, ObjectExpression, ObjectPropertyKind, PropertyKey, Statement, TemplateLiteral,
    },
};
use oxc_semantic::{AstNodes, NodeId};
use oxc_span::{GetSpan, Span};
use oxc_str::{Ident, JSStr};

/// What gives an expression its value. Parentheses, `await`, `as`, `satisfies` and `!` pass on what they are written around:
/// `async () => await import('./a')` and `import('./a') as Promise<…>` load a module as `() => import('./a')` does.
#[derive(Clone, Copy)]
pub enum Value<'a> {
    Call(&'a CallExpression<'a>),
    Import(&'a ImportExpression<'a>),
    /// `object.name`
    Member(&'a Expression<'a>, Ident<'a>),
    Identifier(&'a IdentifierReference<'a>),
    Function(Callable<'a>),
    Object(&'a ObjectExpression<'a>),
    Assignment(&'a AssignmentExpression<'a>),
    Null,
    Other,
}

pub fn value_of<'a>(expression: &'a Expression<'a>) -> Value<'a> {
    let mut current = expression;
    loop {
        current = match current {
            Expression::ParenthesizedExpression(it) => &it.expression,
            Expression::AwaitExpression(it) => &it.argument,
            Expression::TSAsExpression(it) => &it.expression,
            Expression::TSSatisfiesExpression(it) => &it.expression,
            Expression::TSNonNullExpression(it) => &it.expression,
            Expression::ChainExpression(it) => match &it.expression {
                ChainElement::CallExpression(it) => return Value::Call(it),
                ChainElement::TSNonNullExpression(it) => &it.expression,
                ChainElement::StaticMemberExpression(it) => return Value::Member(&it.object, it.property.name),
                _ => return Value::Other,
            },
            Expression::CallExpression(it) => return Value::Call(it),
            Expression::ImportExpression(it) => return Value::Import(it),
            Expression::StaticMemberExpression(it) => return Value::Member(&it.object, it.property.name),
            Expression::Identifier(it) => return Value::Identifier(it),
            Expression::ArrowFunctionExpression(it) => return Value::Function(Callable::Arrow(it)),
            Expression::FunctionExpression(it) => return Value::Function(Callable::Function(it)),
            Expression::ObjectExpression(it) => return Value::Object(it),
            Expression::AssignmentExpression(it) => return Value::Assignment(it),
            Expression::NullLiteral(_) => return Value::Null,
            _ => return Value::Other,
        }
    }
}

/// The name of an expression that is one.
pub fn identifier_of<'a>(expression: &'a Expression<'a>) -> Option<Ident<'a>> {
    match value_of(expression) {
        Value::Identifier(it) => Some(it.name),
        _ => None,
    }
}

/// The first argument of a call, unless it is a spread.
pub fn first_argument<'a>(call: &'a CallExpression<'a>) -> Option<&'a Expression<'a>> {
    call.arguments.first().and_then(Argument::as_expression)
}

/// The name of a property that is an identifier or a string. A computed one is none, whatever is in the brackets.
pub fn key_of<'a>(key: &PropertyKey<'a>) -> Option<JSStr<'a>> {
    match key {
        PropertyKey::StaticIdentifier(it) => Some(it.name.into()),
        PropertyKey::StaticStringLiteral(it) => Some(it.value),
        _ => None,
    }
}

pub fn has_key(key: &PropertyKey<'_>, name: &str) -> bool {
    key_of(key).is_some_and(|key| key == name)
}

/// The value of the only property of `{ default: … }`.
pub fn only_default<'a>(object: &'a ObjectExpression<'a>) -> Option<&'a Expression<'a>> {
    match object.properties.as_slice() {
        [ObjectPropertyKind::ObjectProperty(it)] if !it.shorthand && has_key(&it.key, "default") => Some(&it.value),
        _ => None,
    }
}

#[derive(Clone, Copy)]
pub enum Callable<'a> {
    Arrow(&'a ArrowFunctionExpression<'a>),
    Function(&'a Function<'a>),
}

/// What a function does when it is called.
#[derive(Clone, Copy)]
pub enum Body<'a> {
    Expression(&'a Expression<'a>),
    Block(&'a FunctionBody<'a>),
}

impl<'a> Callable<'a> {
    pub fn id(self) -> NodeId {
        match self {
            Self::Arrow(it) => it.node_id.get(),
            Self::Function(it) => it.node_id.get(),
        }
    }

    pub fn span(self) -> Span {
        match self {
            Self::Arrow(it) => it.span,
            Self::Function(it) => it.span,
        }
    }

    fn params(self) -> &'a FormalParameters<'a> {
        match self {
            Self::Arrow(it) => &it.params,
            Self::Function(it) => &it.params,
        }
    }

    /// The name or the pattern of the only parameter.
    pub fn only_parameter(self) -> Option<&'a BindingPattern<'a>> {
        if matches!(self, Self::Function(it) if it.this_param.is_some()) {
            return None;
        }
        let params = self.params();
        match (params.items.as_slice(), &params.rest) {
            ([only], None) => Some(&only.pattern),
            ([], Some(rest)) => Some(&rest.rest.argument),
            _ => None,
        }
    }

    pub fn body(self) -> Option<Body<'a>> {
        match self {
            Self::Arrow(it) => Some(match &it.body {
                ArrowFunctionBody::FunctionBody(it) => Body::Block(it),
                body => Body::Expression(body.as_expression()?),
            }),
            Self::Function(it) => it.body.as_deref().map(Body::Block),
        }
    }

    /// What the function returns when that is all that it does.
    pub fn only_returns(self) -> Option<&'a Expression<'a>> {
        match self.body()? {
            Body::Expression(it) => Some(it),
            Body::Block(block) => match statements(block)? {
                [Statement::ReturnStatement(it)] => it.argument.as_ref(),
                _ => None,
            },
        }
    }
}

/// The statements of a function, unless it has a directive, which is a statement that is not looked for.
pub fn statements<'a>(block: &'a FunctionBody<'a>) -> Option<&'a [Statement<'a>]> {
    block.directives.is_empty().then_some(block.statements.as_slice())
}

/// The nodes around a node. A chain (`a?.b`) is no node of its own here.
#[derive(Clone, Copy)]
pub struct Tree<'a, 's>(pub &'s AstNodes<'a>);

impl<'a> Tree<'a, '_> {
    pub fn kind(self, node: NodeId) -> AstKind<'a> {
        self.0.kind(node)
    }

    pub fn start(self, node: NodeId) -> u32 {
        self.kind(node).span().start
    }

    pub fn parent(self, node: NodeId) -> NodeId {
        let mut parent = self.0.parent_id(node);
        while matches!(self.kind(parent), AstKind::ChainExpression(_)) {
            parent = self.0.parent_id(parent);
        }
        parent
    }

    /// The node with what only passes its value on around it (see [`Value`]).
    pub fn outer(self, node: NodeId) -> NodeId {
        let mut current = node;
        loop {
            let parent = self.parent(current);
            match self.kind(parent) {
                AstKind::ParenthesizedExpression(_)
                | AstKind::AwaitExpression(_)
                | AstKind::TSAsExpression(_)
                | AstKind::TSSatisfiesExpression(_)
                | AstKind::TSNonNullExpression(_) => current = parent,
                _ => return current,
            }
        }
    }

    pub fn is_awaited(self, node: NodeId) -> bool {
        let outer = self.outer(node);
        let mut current = node;
        while current != outer {
            current = self.parent(current);
            if matches!(self.kind(current), AstKind::AwaitExpression(_)) {
                return true;
            }
        }
        false
    }

    /// The call that takes the node as its first argument.
    pub fn call_taking(self, node: NodeId) -> Option<NodeId> {
        let target = self.outer(node);
        let parent = self.parent(target);
        let first = match self.kind(parent) {
            AstKind::CallExpression(it) => it.arguments.first()?.span(),
            AstKind::ImportExpression(it) => it.source.span(),
            _ => return None,
        };
        (first.start == self.start(target)).then_some(parent)
    }

    /// The node, or the outermost of the calls that hold it as the first argument of each.
    pub fn holding(self, node: NodeId) -> NodeId {
        let mut held = node;
        while let Some(holding) = self.call_taking(held) {
            held = holding;
        }
        held
    }

    /// A function that is written as a value or declared, but not the one of a method or an accessor.
    pub fn function(self, node: NodeId) -> Option<Callable<'a>> {
        match self.kind(node) {
            AstKind::ArrowFunctionExpression(it) => Some(Callable::Arrow(it)),
            AstKind::Function(it)
                if !matches!(
                    self.kind(self.0.parent_id(node)),
                    AstKind::MethodDefinition(_) | AstKind::ObjectMethodProperty(_)
                ) =>
            {
                Some(Callable::Function(it))
            }
            _ => None,
        }
    }
}

/// The name in an `import` or an `export`, which can be a string.
pub fn export_name<'a>(name: &ModuleExportName<'a>) -> JSStr<'a> {
    match name {
        ModuleExportName::IdentifierName(it) => it.name.into(),
        ModuleExportName::IdentifierReference(it) => it.name.into(),
        ModuleExportName::StringLiteral(it) => it.value,
    }
}

/// The text of a string, or of a template without anything in it, which is the same value
/// (<https://tc39.es/ecma262/#sec-template-literals-runtime-semantics-evaluation>).
pub fn string_of<'a>(expression: &Expression<'a>) -> Option<JSStr<'a>> {
    match expression {
        Expression::StringLiteral(it) => Some(it.value),
        Expression::TemplateLiteral(it) => only_text(it),
        _ => None,
    }
}

fn only_text<'a>(it: &TemplateLiteral<'a>) -> Option<JSStr<'a>> {
    match it.quasis.as_slice() {
        [only] => only.value.cooked,
        _ => None,
    }
}
