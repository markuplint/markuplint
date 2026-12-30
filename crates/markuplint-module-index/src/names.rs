//! Names a dynamic `import('…')` after the component that it loads.
//!
//! What gives it a name is where its result ends up:
//!
//! - the variable that a loader call is assigned to, or the key of the `components` option of Vue: `const X = lazy(() =>
//!   import('./a'))`. The function can read one export (`.then(m => m.Y)`, `.then(m => ({ default: m.Y }))`, or the same
//!   with `await` in two statements), and it can be held by a name that several calls take, each of which gives one
//! - the variable that the awaited import is read into, whole or by one export: `const { Y: X } = await import('./a')`. An
//!   import gives the namespace object of the module, so that is what `import { Y as X } from './a'` binds
//! - the variable that a `.then` assigns it to: `let X; import('./a').then(m => { X = m.default })`
//!
//! An import of any other shape has no name, as what it is used for is not known.

use std::{cell::Cell, rc::Rc};

use oxc_ast::{
    AstKind,
    ast::{
        AssignmentExpression, AssignmentTarget, BindingPattern, CallExpression, Expression, IdentifierReference,
        ImportExpression, Statement, VariableDeclarationKind, VariableDeclarator,
    },
};
use oxc_semantic::{NodeId, Semantic, SymbolId};
use oxc_str::{Ident, JSStr};
use oxc_syntax::operator::AssignmentOperator;
use rustc_hash::FxHashSet;

use crate::{
    loaders::{Loaded, Loaders},
    meaning::{Meaning, Taken, Variable},
    syntax::{
        Body, Callable, Value, first_argument, has_key, identifier_of, key_of, only_default, statements, string_of,
        value_of,
    },
};

/// How many names the imports of a file can have in all, but for the last one, which has all of its own.
///
/// When several functions have one name, each call that takes the name takes all of them here, so that there can be as many
/// names as the square of the length of the source. No file that is written for a purpose comes near this.
const MOST_NAMES: usize = 1 << 16;

/// How many variables that are initialized with one another are followed. Each value starts anew, so that without an end
/// the time would grow with the square of their number.
const MOST_VARIABLES: usize = 100;

/// A name of a dynamic import.
#[derive(Clone, Copy)]
pub struct Name<'a> {
    pub local: JSStr<'a>,
    /// `None` for the whole module.
    pub imported: Option<JSStr<'a>>,
}

/// The loader calls that take an import, and the export of the module that they get.
struct Taking<'a> {
    calls: Rc<[NodeId]>,
    imported: JSStr<'a>,
}

pub struct Names<'a, 's> {
    pub loaders: Loaders<'a, 's>,
    imports: &'s [&'a ImportExpression<'a>],
    /// The names that a statement of the module exports, other than by their declaration.
    exported: FxHashSet<Ident<'a>>,
    given: Cell<usize>,
}

impl<'a, 's> Names<'a, 's> {
    pub fn new(semantic: &'s Semantic<'a>, imports: &'s [&'a ImportExpression<'a>]) -> Self {
        Self {
            loaders: Loaders::new(semantic),
            imports,
            exported: exported(&semantic.nodes().program().body),
            given: Cell::new(0),
        }
    }

    pub fn of_import(&self, import: &'a ImportExpression<'a>) -> Vec<Name<'a>> {
        let node = import.node_id.get();
        let then = self.then_of(node);
        let imported = match then {
            None => Some("default".into()),
            Some((_, then)) => match read_by_then(then, true) {
                None => return self.assigned_by_then(then).into_iter().collect(),
                imported => imported,
            },
        };
        let loaded = then.map_or(node, |(then, _)| then);
        if let Some(function) = self.loaders.function_returning(loaded) {
            let names = self.assigned(&self.loaders.calls_loading(function), imported);
            if !names.is_empty() {
                return names;
            }
        }
        if then.is_none()
            && let Some(taking) = self.read_in_statement(node)
        {
            let names = self.assigned(&taking.calls, Some(taking.imported));
            if !names.is_empty() {
                return names;
            }
        }
        self.read_into(loaded, then.map(|(_, then)| then)).into_iter().collect()
    }

    /// A string, or a constant that is one.
    pub fn text_of(&self, expression: &'a Expression<'a>) -> Option<JSStr<'a>> {
        let mut path = FxHashSet::default();
        let mut current = expression;
        loop {
            if let Some(text) = string_of(current.get_inner_expression()) {
                return Some(text);
            }
            let Value::Identifier(name) = value_of(current) else {
                return None;
            };
            current = self.initializer_of(name, &mut path)?;
        }
    }

    /// What a variable holds, if it always is that.
    pub fn initializer_of(
        &self,
        name: &IdentifierReference<'a>,
        path: &mut FxHashSet<SymbolId>,
    ) -> Option<&'a Expression<'a>> {
        let variable = self.variable_of(name, path)?;
        (variable.taken == Taken::All).then_some(variable.initializer)?
    }

    /// The variable of a name, if it always is what it is declared with.
    pub fn variable_of(&self, name: &IdentifierReference<'a>, path: &mut FxHashSet<SymbolId>) -> Option<Variable<'a>> {
        let (symbol, _) = self.loaders.meaning_of(name)?;
        let variable = self.held_by(symbol)?;
        (path.len() < MOST_VARIABLES && path.insert(symbol)).then_some(variable)
    }

    /// The variable of a symbol, if it always is what it is declared with.
    pub fn held_by(&self, symbol: SymbolId) -> Option<Variable<'a>> {
        match self.loaders.meaning_of_symbol(symbol)? {
            Meaning::Variable(it) if self.loaders.writes(symbol) == 0 => Some(it),
            _ => None,
        }
    }

    /// The module that an expression loads (see [`Loaders::loaded_by`]).
    pub fn loaded_by(&self, expression: &'a Expression<'a>) -> Option<Loaded<'a>> {
        self.loaders.loaded_by(expression, || {
            let mut all = vec![];
            for import in self.imports {
                let Some(source) = string_of(&import.source) else {
                    continue;
                };
                let Some(taking) = self.taking(import) else {
                    continue;
                };
                all.extend(taking.calls.iter().map(|call| {
                    let loaded = Loaded {
                        import,
                        source,
                        imported: taking.imported,
                    };
                    (*call, loaded)
                }));
                if all.len() > MOST_NAMES {
                    break;
                }
            }
            all
        })
    }

    /// The module and its export that a function loads by what it returns, `import('./a')` with a `.then` or without, when
    /// something takes the function that is told by other means than those of [`Loaders`].
    pub fn loaded_from(returned: &'a Expression<'a>) -> Option<(JSStr<'a>, JSStr<'a>)> {
        match value_of(returned) {
            Value::Import(it) => Some((string_of(&it.source)?, "default".into())),
            Value::Call(then) => match value_of(&then.callee) {
                Value::Member(object, method) if method == "then" => match value_of(object) {
                    Value::Import(it) => Some((string_of(&it.source)?, read_by_then(then, true)?)),
                    _ => None,
                },
                _ => None,
            },
            _ => None,
        }
    }

    fn taking(&self, import: &'a ImportExpression<'a>) -> Option<Taking<'a>> {
        let node = import.node_id.get();
        let then = self.then_of(node);
        let (loaded, imported) = match then {
            None => (node, "default".into()),
            Some((loaded, then)) => (loaded, read_by_then(then, true)?),
        };
        let calls = (self.loaders.function_returning(loaded)).map(|function| self.loaders.calls_loading(function));
        match calls.filter(|calls| !calls.is_empty()) {
            Some(calls) => Some(Taking { calls, imported }),
            None if then.is_none() => self.read_in_statement(node),
            None => None,
        }
    }

    /// The call of `.then(…)` on an import.
    fn then_of(&self, import: NodeId) -> Option<(NodeId, &'a CallExpression<'a>)> {
        let tree = self.loaders.tree;
        let member = tree.parent(tree.outer(import));
        if !matches!(tree.kind(member), AstKind::StaticMemberExpression(it) if it.property.name == "then") {
            return None;
        }
        let call = tree.parent(member);
        match tree.kind(call) {
            // Its start is that of the member only when that is what it calls
            AstKind::CallExpression(it) if it.span.start == tree.start(member) => Some((call, it)),
            _ => None,
        }
    }

    /// The names that calls are assigned to, each once.
    fn assigned(&self, calls: &[NodeId], imported: Option<JSStr<'a>>) -> Vec<Name<'a>> {
        if self.given.get() > MOST_NAMES {
            return vec![];
        }
        let mut known = FxHashSet::default();
        let names: Vec<_> = (calls.iter())
            .filter_map(|call| self.assigned_to(*call))
            .filter(|name| known.insert(*name))
            .map(|local| Name { local, imported })
            .collect();
        self.given.set(self.given.get() + calls.len());
        names
    }

    /// The variable that a call initializes, or the key that it is registered under in the `components` option of Vue. A
    /// call can be held by another one, as in `memo(lazy(…))`.
    fn assigned_to(&self, call: NodeId) -> Option<JSStr<'a>> {
        let tree = self.loaders.tree;
        let target = tree.outer(tree.holding(call));
        let holder = tree.parent(target);
        match tree.kind(holder) {
            AstKind::VariableDeclarator(it) => name_of(&it.id).map(JSStr::from),
            AstKind::ObjectProperty(it) => {
                let registry = tree.parent(tree.parent(holder));
                let is_registered =
                    matches!(tree.kind(registry), AstKind::ObjectProperty(it) if has_key(&it.key, "components"));
                // The call can be in the brackets of a computed key, which is no name
                is_registered.then(|| key_of(&it.key)).flatten()
            }
            _ => None,
        }
    }

    /// The declaration that is initialized with an awaited node.
    fn awaited_by(&self, node: NodeId) -> Option<(NodeId, &'a VariableDeclarator<'a>)> {
        let tree = self.loaders.tree;
        let holder = tree.parent(tree.outer(node));
        match tree.kind(holder) {
            AstKind::VariableDeclarator(it) if tree.is_awaited(node) => Some((holder, it)),
            _ => None,
        }
    }

    /// The loader calls that take the function which a declaration is a statement of. Its variable is then no name of the
    /// file.
    fn calls_around(&self, declarator: NodeId) -> Option<(Callable<'a>, Rc<[NodeId]>)> {
        let tree = self.loaders.tree;
        let block = tree.parent(tree.parent(declarator));
        if !matches!(tree.kind(block), AstKind::FunctionBody(_)) {
            return None;
        }
        let function = tree.function(tree.parent(block))?;
        let calls = self.loaders.calls_loading(function);
        (!calls.is_empty()).then_some((function, calls))
    }

    /// Reads `async () => { const m = await import('./a'); return m; }`, which is what `.then` does. A function with
    /// anything else in it is not read.
    fn read_in_statement(&self, import: NodeId) -> Option<Taking<'a>> {
        let (node, declarator) = self.awaited_by(import)?;
        let (function, calls) = self.calls_around(node)?;
        let Some(Body::Block(block)) = function.body() else {
            return None;
        };
        let [
            Statement::VariableDeclaration(first),
            Statement::ReturnStatement(second),
        ] = statements(block)?
        else {
            return None;
        };
        let is_constant = matches!(
            first.kind,
            VariableDeclarationKind::Const | VariableDeclarationKind::AwaitUsing
        );
        if !is_constant || first.declarations.len() != 1 {
            return None;
        }
        let imported = export_read(&declarator.id, second.argument.as_ref()?, true)?;
        Some(Taking { calls, imported })
    }

    /// The variable that an awaited import, or what its `.then` gives, is read into without a loader call.
    fn read_into(&self, loaded: NodeId, then: Option<&'a CallExpression<'a>>) -> Option<Name<'a>> {
        let tree = self.loaders.tree;
        if !tree.is_awaited(loaded) {
            return None;
        }
        if let Some((node, declarator)) = self.awaited_by(loaded) {
            if self.calls_around(node).is_some() {
                return None;
            }
            let Some(local) = name_of(&declarator.id) else {
                return match then {
                    None => taken_export(&declarator.id).map(|(imported, local)| Name {
                        local: local.into(),
                        imported: Some(imported),
                    }),
                    Some(_) => None,
                };
            };
            let imported = match then {
                Some(then) if !returns_module(then) => Some(read_by_then(then, false)?),
                _ => None,
            };
            return Some(Name {
                local: local.into(),
                imported,
            });
        }
        // `(await import('./a')).Y`
        let member = tree.parent(tree.outer(loaded));
        let AstKind::StaticMemberExpression(it) = tree.kind(member) else {
            return None;
        };
        let holder = tree.parent(tree.outer(member));
        let AstKind::VariableDeclarator(declarator) = tree.kind(holder) else {
            return None;
        };
        let local = name_of(&declarator.id)?;
        (then.is_none() && self.calls_around(holder).is_none()).then(|| Name {
            local: local.into(),
            imported: Some(it.property.name.into()),
        })
    }

    /// The variable that the callback of a `.then` assigns the module or an export of it to, when that is all that it does.
    ///
    /// The variable has to hold nothing until then, and nothing else may be assigned to it: which component it stands for
    /// where it is used would not be known. One that is exported is a prop of a component of Svelte, which another file
    /// gives. What the template of the file assigns (`bind:this`) is not seen, as only the script is read.
    fn assigned_by_then(&self, then: &'a CallExpression<'a>) -> Option<Name<'a>> {
        let callback = callback_of(then)?;
        let parameter = callback.only_parameter()?;
        let assignment = only_assignment(callback)?;
        let target = assigned_name(&assignment.left)?;
        if !self.is_free(target) {
            return None;
        }
        let is_module = name_of(parameter).is_some_and(|name| identifier_of(&assignment.right) == Some(name));
        let imported = if is_module {
            None
        } else {
            Some(export_read(parameter, &assignment.right, false)?)
        };
        Some(Name {
            local: target.name.into(),
            imported,
        })
    }

    /// Whether a variable holds nothing but for the one assignment to it.
    fn is_free(&self, target: &IdentifierReference<'a>) -> bool {
        let Some((symbol, Meaning::Variable(variable))) = self.loaders.meaning_of(target) else {
            return false;
        };
        variable.taken == Taken::All
            && !variable.is_exported
            && !self.exported.contains(&target.name)
            && variable.initializer.is_none_or(holds_nothing)
            && self.loaders.writes(symbol) == 1
    }
}

fn name_of<'a>(pattern: &BindingPattern<'a>) -> Option<Ident<'a>> {
    match pattern {
        BindingPattern::BindingIdentifier(it) => Some(it.name),
        _ => None,
    }
}

/// The callback of a `.then` that takes the module as its one parameter. With a second argument, which handles an error,
/// the value need not be of the module.
fn callback_of<'a>(then: &'a CallExpression<'a>) -> Option<Callable<'a>> {
    if then.arguments.len() != 1 {
        return None;
    }
    let callback = match first_argument(then)? {
        Expression::ArrowFunctionExpression(it) => Callable::Arrow(it),
        Expression::FunctionExpression(it) => Callable::Function(it),
        _ => return None,
    };
    callback.only_parameter().map(|_| callback)
}

/// The export that the callback of a `.then` reads (see [`export_read`]).
fn read_by_then<'a>(then: &'a CallExpression<'a>, is_for_loader: bool) -> Option<JSStr<'a>> {
    let callback = callback_of(then)?;
    export_read(callback.only_parameter()?, callback.only_returns()?, is_for_loader)
}

/// Whether the callback of a `.then` returns the module as it is.
fn returns_module<'a>(then: &'a CallExpression<'a>) -> bool {
    let read = || {
        let callback = callback_of(then)?;
        Some((
            name_of(callback.only_parameter()?)?,
            identifier_of(callback.only_returns()?)?,
        ))
    };
    read().is_some_and(|(parameter, returned)| parameter == returned)
}

/// The export of a module that is returned, when a name or a pattern has the module.
///
/// What a loader returns is an object with the component as its `default`: the module itself, or `{ default: m.Y }`. That is
/// no component where no loader takes it.
fn export_read<'a>(
    module: &'a BindingPattern<'a>,
    returned: &'a Expression<'a>,
    is_for_loader: bool,
) -> Option<JSStr<'a>> {
    let default = match value_of(returned) {
        Value::Object(it) if is_for_loader => only_default(it),
        _ => None,
    };
    let read = default.unwrap_or(returned);
    let Some(name) = name_of(module) else {
        let (imported, local) = taken_export(module)?;
        return (identifier_of(read) == Some(local)).then_some(imported);
    };
    match value_of(read) {
        Value::Identifier(it) if default.is_none() && is_for_loader && it.name == name => Some("default".into()),
        Value::Member(Expression::Identifier(object), member) if object.name == name => Some(member.into()),
        _ => None,
    }
}

/// The only export that a pattern takes from a module, and the variable that it declares for it.
fn taken_export<'a>(pattern: &'a BindingPattern<'a>) -> Option<(JSStr<'a>, Ident<'a>)> {
    let BindingPattern::ObjectPattern(pattern) = pattern else {
        return None;
    };
    let ([only], None) = (pattern.properties.as_slice(), &pattern.rest) else {
        return None;
    };
    let local = match &only.value {
        BindingPattern::AssignmentPattern(it) => name_of(&it.left),
        pattern => name_of(pattern),
    };
    Some((key_of(&only.key)?, local?))
}

/// The assignment that a function is.
fn only_assignment(function: Callable<'_>) -> Option<&AssignmentExpression<'_>> {
    let expression = match function.body()? {
        Body::Expression(it) => it,
        Body::Block(block) => match statements(block)? {
            [Statement::ExpressionStatement(it)] => &it.expression,
            _ => return None,
        },
    };
    match value_of(expression) {
        Value::Assignment(it) if it.operator == AssignmentOperator::Assign => Some(it),
        _ => None,
    }
}

fn assigned_name<'a>(target: &'a AssignmentTarget<'a>) -> Option<&'a IdentifierReference<'a>> {
    let expression = match target {
        AssignmentTarget::AssignmentTargetIdentifier(it) => return Some(it),
        AssignmentTarget::TSAsExpression(it) => &it.expression,
        AssignmentTarget::TSSatisfiesExpression(it) => &it.expression,
        AssignmentTarget::TSNonNullExpression(it) => &it.expression,
        _ => return None,
    };
    match value_of(expression) {
        Value::Identifier(it) => Some(it),
        _ => None,
    }
}

/// Whether an initializer is `null`, `undefined`, or the state of Svelte 5 that holds one of them or nothing: where Svelte
/// 4 has `let Item`, it has `let Item = $state()` (<https://svelte.dev/docs/svelte/$state>).
fn holds_nothing<'a>(initializer: &'a Expression<'a>) -> bool {
    let call = match value_of(initializer) {
        Value::Call(call) => call,
        value => return is_nothing(&value),
    };
    let is_state = match value_of_callee(&call.callee) {
        Value::Identifier(it) => it.name == "$state",
        Value::Member(Expression::Identifier(object), name) => object.name == "$state" && name == "raw",
        _ => false,
    };
    is_state
        && match call.arguments.as_slice() {
            [] => true,
            [only] => only.as_expression().is_some_and(|only| is_nothing(&value_of(only))),
            _ => false,
        }
}

/// What is called, unless it is in parentheses: `$state` is a word of Svelte and no value.
fn value_of_callee<'a>(callee: &'a Expression<'a>) -> Value<'a> {
    match callee {
        Expression::Identifier(_) | Expression::StaticMemberExpression(_) => value_of(callee),
        _ => Value::Other,
    }
}

fn is_nothing(value: &Value<'_>) -> bool {
    match value {
        Value::Null => true,
        Value::Identifier(it) => it.name == "undefined",
        _ => false,
    }
}

fn exported<'a>(statements: &'a [Statement<'a>]) -> FxHashSet<Ident<'a>> {
    let mut exported = FxHashSet::default();
    for statement in statements {
        let expression = match statement {
            Statement::ExportNamedDeclaration(it) => {
                exported.extend(it.specifiers.iter().filter_map(|it| it.local.identifier_name()));
                continue;
            }
            Statement::ExportDefaultDeclaration(it) => it.declaration.as_expression(),
            Statement::TSExportAssignment(it) => Some(&it.expression),
            _ => None,
        };
        exported.extend(expression.and_then(identifier_of));
    }
    exported
}
