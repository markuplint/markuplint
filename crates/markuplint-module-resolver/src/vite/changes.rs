//! Where a config writes to an object after it has made it.
//!
//! The value of a variable is read from where it is declared, so it has to be known that nothing writes to it later, by whatever
//! name. Each use of the variable is followed for that: into another variable, into an object or a list that has it, through
//! the functions of the file. A use that is not known is a write.
//!
//! What is not thought of: a method of an object that writes to that object, and a function that is given to a function from
//! elsewhere and writes to what this one gives it.

use std::rc::Rc;

use oxc_ast::AstKind;
use oxc_ast::ast::{Argument, BindingIdentifier, BindingPattern, CallExpression, ForStatementLeft, UnaryOperator};
use oxc_semantic::{NodeId, SymbolId};
use oxc_span::{GetSpan, Span};

use super::{Callable, DEEPEST, MOST_STEPS, Reader, Value};

/// How many places are told apart for one variable.
const MOST_PLACES: usize = 64;

/// The names that lead to what is written to: `['a', 'b']` for `it.a.b = 1`. Without a name, it can be anything in it.
pub type Place = Vec<Rc<str>>;

/// The methods that write to what they are called on, or give it to a function that can.
const WRITERS: [&str; 14] = [
    "add",
    "clear",
    "copyWithin",
    "delete",
    "fill",
    "forEach",
    "pop",
    "push",
    "reverse",
    "set",
    "shift",
    "sort",
    "splice",
    "unshift",
];

/// The methods that can give what is in the object or the list that they are called on.
const GIVERS: [&str; 17] = [
    "at",
    "concat",
    "entries",
    "filter",
    "find",
    "findLast",
    "flat",
    "flatMap",
    "map",
    "reduce",
    "reduceRight",
    "slice",
    "toReversed",
    "toSorted",
    "toSpliced",
    "values",
    "with",
];

/// Where a value is while its use is followed.
#[derive(Clone, Default)]
struct Use {
    /// The names that lead to it from the variable
    place: Place,
    /// Whether it is somewhere in what the names lead to
    is_deeper: bool,
    /// The names that lead to it in what has it now. Nothing when they are not known
    within: Option<Place>,
}

impl Use {
    /// Something in the value.
    fn part(&self) -> Self {
        Self {
            place: self.place.clone(),
            is_deeper: true,
            within: Some(Vec::new()),
        }
    }

    fn is_itself(&self) -> bool {
        self.within.as_ref().is_some_and(Vec::is_empty)
    }

    /// The places of the variable that writes to what has the value now lead to.
    fn places(&self, writes: &[Place]) -> Vec<Place> {
        let place_of = |write: &Place| {
            let Some(within) = &self.within else {
                return Some(self.place.clone());
            };
            if !within.iter().zip(write).all(|(name, other)| name == other) {
                return None;
            }
            let deeper = write.get(within.len()..).filter(|_| !self.is_deeper);
            Some([&self.place, deeper.unwrap_or_default()].concat())
        };
        writes.iter().filter_map(place_of).collect()
    }
}

impl<'a> Reader<'a, '_> {
    /// The places of the object or the list of a variable that something can write to.
    pub(super) fn writes(&self, symbol: SymbolId) -> Rc<[Place]> {
        if let Some(known) = self.writes.borrow().get(&symbol) {
            return Rc::clone(known);
        }
        // For a variable that leads to itself
        let anywhere: Rc<[Place]> = Rc::new([Place::new()]);
        self.writes.borrow_mut().insert(symbol, Rc::clone(&anywhere));
        let mut places = Vec::new();
        for reference in self.semantic.scoping().get_resolved_references(symbol) {
            let start = Use {
                within: Some(Vec::new()),
                ..Use::default()
            };
            places.extend(self.follow(reference.node_id(), start));
        }
        places.sort();
        places.dedup();
        let places = if places.len() > MOST_PLACES {
            anywhere
        } else {
            places.into()
        };
        self.writes.borrow_mut().insert(symbol, Rc::clone(&places));
        places
    }

    fn follow(&self, node: NodeId, value: Use) -> Vec<Place> {
        if self.steps.get() >= MOST_STEPS || self.depth.get() >= DEEPEST {
            return vec![value.place];
        }
        self.steps.set(self.steps.get() + 1);
        self.depth.set(self.depth.get() + 1);
        let places = self.follow_up(node, value);
        self.depth.set(self.depth.get() - 1);
        places
    }

    fn follow_up(&self, mut node: NodeId, mut value: Use) -> Vec<Place> {
        let nodes = self.semantic.nodes();
        loop {
            let span = nodes.kind(node).span();
            let parent = nodes.parent_id(node);
            match nodes.kind(parent) {
                AstKind::StaticMemberExpression(_) | AstKind::ComputedMemberExpression(_) if !value.is_itself() => {
                    return vec![value.place];
                }
                AstKind::StaticMemberExpression(it) => {
                    if !value.is_deeper {
                        value.place.push(it.property.name.as_str().into());
                    }
                }
                AstKind::ComputedMemberExpression(it) if it.object.span() == span => {
                    match self.value(&it.expression, &None) {
                        Value::Text(name) if !value.is_deeper => value.place.push(name),
                        _ => value.is_deeper = true,
                    }
                }
                AstKind::ParenthesizedExpression(_)
                | AstKind::TSAsExpression(_)
                | AstKind::TSSatisfiesExpression(_)
                | AstKind::TSNonNullExpression(_)
                | AstKind::TSTypeAssertion(_)
                | AstKind::ChainExpression(_)
                | AstKind::AwaitExpression(_)
                | AstKind::SequenceExpression(_)
                | AstKind::LogicalExpression(_)
                | AstKind::ObjectExpression(_)
                | AstKind::SpreadElement(_) => {}
                AstKind::ConditionalExpression(it) => {
                    if it.test.span() == span {
                        return Vec::new();
                    }
                }
                AstKind::ObjectProperty(it) => {
                    if it.value.span() != span {
                        return Vec::new();
                    }
                    let name = self.key(&it.key, &None);
                    value.within = value.within.zip(name).map(|(mut within, name)| {
                        within.insert(0, name);
                        within
                    });
                }
                AstKind::ArrayExpression(_) => value.within = None,
                AstKind::VariableDeclarator(it) => return self.places_of_pattern(&it.id, &value),
                AstKind::CallExpression(it) if it.callee.span() == span => {
                    return self.places_of_callee(it, node, value);
                }
                AstKind::CallExpression(it) => {
                    if let Some(places) = self.places_of_argument(it, span, &value) {
                        return places;
                    }
                }
                AstKind::ReturnStatement(_) => {
                    let function = nodes
                        .ancestors(parent)
                        .find(|node| matches!(node.kind(), AstKind::Function(_) | AstKind::ArrowFunctionExpression(_)));
                    return function.map_or_else(Vec::new, |function| self.places_of_result(function.id(), &value));
                }
                AstKind::ArrowFunctionExpression(it) if it.body.span() == span => {
                    return self.places_of_result(parent, &value);
                }
                AstKind::UnaryExpression(it) if it.operator != UnaryOperator::Delete => return Vec::new(),
                AstKind::BinaryExpression(_)
                | AstKind::TemplateLiteral(_)
                | AstKind::ComputedMemberExpression(_)
                | AstKind::ExpressionStatement(_)
                | AstKind::IfStatement(_)
                | AstKind::SwitchStatement(_)
                | AstKind::ForInStatement(_)
                | AstKind::ExportDefaultDeclaration(_)
                | AstKind::ExportSpecifier(_)
                | AstKind::TSExportAssignment(_)
                | AstKind::TSTypeQuery(_) => return Vec::new(),
                AstKind::ForOfStatement(it) => {
                    value.is_deeper = true;
                    return match &it.left {
                        ForStatementLeft::VariableDeclaration(it) => it
                            .declarations
                            .iter()
                            .flat_map(|it| self.places_of_pattern(&it.id, &value))
                            .collect(),
                        _ => vec![value.place],
                    };
                }
                AstKind::AssignmentExpression(it) => {
                    let is_variable = value.is_itself() && value.place.is_empty() && !value.is_deeper;
                    if it.right.span() == span && self.is_export(it) || it.left.span() == span && is_variable {
                        return Vec::new();
                    }
                    return vec![value.place];
                }
                _ => return vec![value.place],
            }
            node = parent;
        }
    }

    /// What a call of the value, or of a method of it, writes to.
    fn places_of_callee(&self, call: &'a CallExpression<'a>, callee: NodeId, mut value: Use) -> Vec<Place> {
        let kind = self.semantic.nodes().kind(callee);
        if matches!(kind, AstKind::IdentifierReference(_)) {
            return Vec::new();
        }
        // A method is not a part of what it is called on
        let method = match kind {
            _ if !value.is_deeper => value.place.pop(),
            AstKind::StaticMemberExpression(it) => Some(it.property.name.as_str().into()),
            _ => None,
        };
        let Some(method) = method.filter(|name| !WRITERS.contains(&&**name)) else {
            return vec![value.place];
        };
        // A function that it is called with gets what is in it
        let mut places = Vec::new();
        for argument in call.arguments.iter().filter_map(Argument::as_expression) {
            if let Value::Function(function, _) = self.value(argument, &None) {
                let parameters = &function.parameters().items;
                places.extend(
                    parameters
                        .iter()
                        .flat_map(|it| self.places_of_pattern(&it.pattern, &value.part())),
                );
            }
        }
        if GIVERS.contains(&&*method) {
            places.extend(self.follow(call.node_id.get(), value.part()));
        }
        places
    }

    /// What a function writes to of what it is given. Nothing when it gives that back, so that it is to be followed on.
    fn places_of_argument(&self, call: &'a CallExpression<'a>, argument: Span, value: &Use) -> Option<Vec<Place>> {
        let anything = || vec![value.place.clone()];
        match self.value(&call.callee, &None) {
            Value::Outside(module, name) => match (&*module, &*name) {
                (_, "defineConfig" | "mergeConfig") | ("", "Object.freeze") => None,
                ("", "Object.values" | "Object.entries") => Some(self.follow(call.node_id.get(), value.part())),
                ("", name) if !is_reader(name) => Some(anything()),
                // Functions from elsewhere are taken not to write to what they are given
                _ => Some(Vec::new()),
            },
            Value::Function(function, _) => {
                let index = call.arguments.iter().position(|it| it.span() == argument);
                let has_spread = call.arguments.iter().any(Argument::is_spread);
                let parameters = &function.parameters().items;
                let parameter = index.filter(|_| !has_spread).and_then(|index| parameters.get(index));
                Some(parameter.map_or_else(anything, |it| self.places_of_pattern(&it.pattern, value)))
            }
            _ => Some(anything()),
        }
    }

    /// What is written to by the names that a pattern gives to a value.
    fn places_of_pattern(&self, pattern: &BindingPattern<'a>, value: &Use) -> Vec<Place> {
        match pattern {
            BindingPattern::BindingIdentifier(name) => return value.places(&self.writes(name.symbol_id())),
            BindingPattern::ObjectPattern(it) if it.rest.is_none() && value.is_itself() => {
                let mut places = Vec::new();
                for property in &it.properties {
                    let BindingPattern::BindingIdentifier(name) = &property.value else {
                        return self.places_of_any(pattern, value);
                    };
                    let mut value = value.clone();
                    match self.key(&property.key, &None) {
                        Some(key) if !value.is_deeper => value.place.push(key),
                        _ => value.is_deeper = true,
                    }
                    places.extend(value.places(&self.writes(name.symbol_id())));
                }
                return places;
            }
            _ => {}
        }
        self.places_of_any(pattern, value)
    }

    fn places_of_any(&self, pattern: &BindingPattern<'a>, value: &Use) -> Vec<Place> {
        let names = pattern.get_binding_identifiers();
        let is_written = names.iter().any(|name| !self.writes(name.symbol_id()).is_empty());
        if is_written {
            vec![value.place.clone()]
        } else {
            Vec::new()
        }
    }

    /// What is written to where a function of the file is called that gives the value.
    fn places_of_result(&self, function: NodeId, value: &Use) -> Vec<Place> {
        let nodes = self.semantic.nodes();
        let call_of = |node: NodeId| {
            let parent = nodes.parent_id(node);
            let span = nodes.kind(node).span();
            let is_call = matches!(nodes.kind(parent), AstKind::CallExpression(it) if it.callee.span() == span);
            is_call.then_some(parent)
        };
        let mut node = function;
        while matches!(
            nodes.parent_kind(node),
            AstKind::ParenthesizedExpression(_) | AstKind::TSAsExpression(_) | AstKind::TSSatisfiesExpression(_)
        ) {
            node = nodes.parent_id(node);
        }
        let symbol = match (nodes.kind(node), nodes.parent_kind(node)) {
            (_, AstKind::VariableDeclarator(it)) => match &it.id {
                BindingPattern::BindingIdentifier(name) => Some(name.symbol_id()),
                _ => None,
            },
            (AstKind::Function(it), _) if it.is_declaration() => it.id.as_ref().map(BindingIdentifier::symbol_id),
            // What calls a method is not looked for
            (_, AstKind::ObjectProperty(_)) => return vec![value.place.clone()],
            _ => return call_of(node).map_or_else(Vec::new, |call| self.follow(call, value.clone())),
        };
        let Some(symbol) = symbol else {
            return Vec::new();
        };
        let mut places = Vec::new();
        for reference in self.semantic.scoping().get_resolved_references(symbol) {
            let node = reference.node_id();
            match (call_of(node), nodes.parent_kind(node)) {
                (Some(call), _) => places.extend(self.follow(call, value.clone())),
                // It has another name then
                (None, AstKind::VariableDeclarator(_) | AstKind::ObjectProperty(_)) => places.push(value.place.clone()),
                (None, _) => {}
            }
        }
        places
    }
}

impl Callable<'_> {
    /// Whether a call can end without a `return`.
    pub(super) fn can_end(self) -> bool {
        use oxc_ast::ast::{ArrowFunctionBody, Statement};

        fn always_returns(statements: &[Statement]) -> bool {
            statements.iter().any(|statement| match statement {
                Statement::ReturnStatement(_) | Statement::ThrowStatement(_) => true,
                Statement::BlockStatement(it) => always_returns(&it.body),
                Statement::IfStatement(it) => {
                    let is_always = |statement| always_returns(std::slice::from_ref(statement));
                    is_always(&it.consequent) && it.alternate.as_ref().is_some_and(is_always)
                }
                Statement::SwitchStatement(it) => {
                    let has_default = it.cases.iter().any(|case| case.test.is_none());
                    let is_last = |index: usize| index + 1 == it.cases.len();
                    let mut cases = it.cases.iter().enumerate();
                    // An empty one goes on in the next one
                    let is_always = cases.all(|(index, case)| {
                        case.consequent.is_empty() && !is_last(index) || always_returns(&case.consequent)
                    });
                    has_default && is_always
                }
                Statement::TryStatement(it) => {
                    let is_handled = it.handler.as_ref().is_none_or(|it| always_returns(&it.body.body));
                    let is_last = it.finalizer.as_ref().is_some_and(|it| always_returns(&it.body));
                    is_last || always_returns(&it.block.body) && is_handled
                }
                _ => false,
            })
        }

        let body = match self {
            Self::Arrow(it) => match &it.body {
                ArrowFunctionBody::FunctionBody(body) => Some(body),
                _ => return false,
            },
            Self::Function(it) => it.body.as_ref(),
        };
        body.is_none_or(|body| !always_returns(&body.statements))
    }
}

/// Whether a function of JavaScript itself does not write to what it is given.
fn is_reader(name: &str) -> bool {
    let is_of = |object: &str| name.strip_prefix(object).is_some_and(|rest| rest.starts_with('.'));
    let is_of_object = matches!(name, "Object.keys" | "Object.fromEntries");
    is_of_object || is_of("console") || is_of("JSON")
}
