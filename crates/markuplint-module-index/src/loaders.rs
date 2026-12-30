//! Which calls load a component, and what they load.
//!
//! React has `lazy`, which takes a function that loads a module with the component as its default export
//! (<https://react.dev/reference/react/lazy>). Vue has `defineAsyncComponent`, which takes a function or an object with one
//! as its `loader` (<https://vuejs.org/guide/components/async.html>), as `Loadable` of react-loadable does. Next.js has
//! `dynamic`, and Loadable Components `loadable`.
//!
//! A loader is known by its name, or by where another name comes from (`const l = React.lazy`). Its shape does not tell it:
//! `useMemo(() => import('./X'), [])` gives a promise and no component. The import of a loader can be missing altogether,
//! as Nuxt adds it by itself, so a function that only has the name of one is taken for it.

use std::{
    cell::{OnceCell, RefCell},
    rc::Rc,
};

use oxc_ast::{
    AstKind,
    ast::{BindingPattern, CallExpression, Expression, IdentifierReference, ImportExpression, ObjectPropertyKind},
};
use oxc_semantic::{NodeId, Reference, Scoping, Semantic, SymbolId};
use oxc_span::GetSpan;
use oxc_str::JSStr;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    meaning::{Meaning, Meanings, Taken, Variable, symbol_of},
    syntax::{Callable, Tree, Value, first_argument, has_key, string_of, value_of},
};

const LOADERS: [&str; 5] = ["lazy", "defineAsyncComponent", "dynamic", "loadable", "Loadable"];

/// The modules whose default export is a loader.
const LOADER_MODULES: [&str; 2] = ["next/dynamic", "@loadable/component"];

pub fn is_loader_name(name: JSStr<'_>) -> bool {
    LOADERS.iter().any(|loader| name == *loader)
}

pub fn is_loader_module(module: JSStr<'_>) -> bool {
    LOADER_MODULES.iter().any(|loaders| module == *loaders)
}

/// The loader calls of a file. What is found of a name is kept, because every use of it asks again.
pub struct Loaders<'a, 's> {
    pub tree: Tree<'a, 's>,
    scoping: &'s Scoping,
    meanings: Meanings<'a>,
    verdicts: RefCell<FxHashMap<SymbolId, bool>>,
    functions: RefCell<FxHashMap<SymbolId, Option<Callable<'a>>>>,
    calls: RefCell<FxHashMap<SymbolId, Rc<[NodeId]>>>,
    writes: RefCell<FxHashMap<SymbolId, usize>>,
    loaded: OnceCell<FxHashMap<NodeId, Vec<Loaded<'a>>>>,
}

/// A module that a loader call loads.
#[derive(Clone, Copy)]
pub struct Loaded<'a> {
    pub import: &'a ImportExpression<'a>,
    pub source: JSStr<'a>,
    /// The export that is the component.
    pub imported: JSStr<'a>,
}

impl<'a, 's> Loaders<'a, 's> {
    pub fn new(semantic: &'s Semantic<'a>) -> Self {
        Self {
            tree: Tree(semantic.nodes()),
            scoping: semantic.scoping(),
            meanings: Meanings::new(semantic),
            verdicts: RefCell::default(),
            functions: RefCell::default(),
            calls: RefCell::default(),
            writes: RefCell::default(),
            loaded: OnceCell::new(),
        }
    }

    pub fn meaning_of(&self, reference: &IdentifierReference<'a>) -> Option<(SymbolId, Meaning<'a>)> {
        self.meanings.get(symbol_of(self.scoping, reference))
    }

    pub fn meaning_of_symbol(&self, symbol: SymbolId) -> Option<Meaning<'a>> {
        self.meanings.get(Some(symbol)).map(|(_, meaning)| meaning)
    }

    /// How often something is assigned to a variable. What it is declared with does not count.
    pub fn writes(&self, symbol: SymbolId) -> usize {
        *(self.writes.borrow_mut().entry(symbol)).or_insert_with(|| {
            let references = self.scoping.get_resolved_references(symbol);
            references.filter(|reference| reference.is_write()).count()
        })
    }

    fn is_loader_call(&self, call: &'a CallExpression<'a>) -> bool {
        match value_of(&call.callee) {
            Value::Member(_, name) => is_loader_name(name.into()),
            Value::Identifier(name) => self.is_loader(name),
            _ => false,
        }
    }

    /// Whether a name stands for a loader where it is written. One that no scope declares does when it is the name of one.
    fn is_loader(&self, reference: &'a IdentifierReference<'a>) -> bool {
        let mut verdicts = self.verdicts.borrow_mut();
        // The variables that are initialized with one another, each with whether it has the name of a loader
        let mut path: Vec<(SymbolId, bool)> = vec![];
        let mut places = FxHashMap::default();
        let mut reference = reference;
        let mut is_loader = loop {
            let (symbol, variable) = match self.meaning_of(reference) {
                None => break is_loader_name(reference.name.into()),
                Some((_, Meaning::Loader)) => break true,
                Some((_, Meaning::Other | Meaning::Function(_))) => break false,
                Some((symbol, Meaning::Variable(variable))) => (symbol, variable),
            };
            if let Some(known) = verdicts.get(&symbol) {
                break *known;
            }
            if let Some(place) = places.get(&symbol) {
                break path[*place..].iter().any(|(_, has_name)| *has_name);
            }
            match holds_loader(&variable) {
                Holds::Loader(is_loader) => {
                    verdicts.insert(symbol, is_loader);
                    break is_loader;
                }
                Holds::Name(name) => {
                    places.insert(symbol, path.len());
                    path.push((symbol, is_loader_name(variable.name.into())));
                    reference = name;
                }
            }
        };
        for (symbol, has_name) in path.into_iter().rev() {
            is_loader |= has_name;
            verdicts.insert(symbol, is_loader);
        }
        is_loader
    }

    /// The function that returns the node and does nothing else, or that returns a call which takes the node first
    /// (`delayForDemo(import('./a'))`, as the page of `lazy` has it).
    pub fn function_returning(&self, node: NodeId) -> Option<Callable<'a>> {
        let tree = self.tree;
        let parent = tree.parent(tree.outer(tree.holding(node)));
        match tree.kind(parent) {
            AstKind::ArrowFunctionExpression(it) => Some(Callable::Arrow(it)),
            AstKind::ReturnStatement(_) => {
                let block = tree.parent(parent);
                if !matches!(tree.kind(block), AstKind::FunctionBody(_)) {
                    return None;
                }
                tree.function(tree.parent(block))
                    .filter(|function| function.only_returns().is_some())
            }
            _ => None,
        }
    }

    /// The loader call that takes a function, or a name of it, as its first argument or as the `loader` of its options.
    fn call_loading(&self, function: NodeId) -> Option<NodeId> {
        let tree = self.tree;
        let mut argument = tree.outer(function);
        let mut holder = tree.parent(argument);
        if matches!(tree.kind(holder), AstKind::ObjectProperty(it) if has_key(&it.key, "loader")) {
            argument = tree.parent(holder);
            holder = tree.parent(argument);
        }
        let AstKind::CallExpression(call) = tree.kind(holder) else {
            return None;
        };
        let is_first = (call.arguments.first()).is_some_and(|first| first.span().start == tree.start(argument));
        (is_first && self.is_loader_call(call)).then_some(holder)
    }

    /// The loader calls that take a function: the one that it is written in, or all that take a name of it, in the order
    /// of the source.
    pub fn calls_loading(&self, function: Callable<'a>) -> Rc<[NodeId]> {
        if let Some(call) = self.call_loading(function.id()) {
            return Rc::new([call]);
        }
        let Some(symbol) = self.name_of(function) else {
            return Rc::new([]);
        };
        if let Some(calls) = self.calls.borrow().get(&symbol) {
            return Rc::clone(calls);
        }
        let calls: Rc<[NodeId]> = self.calls_taking(symbol).into();
        self.calls.borrow_mut().insert(symbol, Rc::clone(&calls));
        calls
    }

    /// The variable that a function initializes, or the name that it is declared with.
    fn name_of(&self, function: Callable<'a>) -> Option<SymbolId> {
        match function {
            Callable::Function(it) if it.is_declaration() => it.id.as_ref()?.symbol_id.get(),
            _ => self.variable_holding(function.id()),
        }
    }

    /// The variable that is initialized with a node.
    fn variable_holding(&self, node: NodeId) -> Option<SymbolId> {
        let tree = self.tree;
        match tree.kind(tree.parent(tree.outer(node))) {
            AstKind::VariableDeclarator(it) => match &it.id {
                BindingPattern::BindingIdentifier(id) => id.symbol_id.get(),
                _ => None,
            },
            _ => None,
        }
    }

    /// The loader calls that take a name, or a variable that is initialized with it. A name that something is assigned to
    /// later stands for more than one function, and which one a call sees is not known, so it is not followed.
    fn calls_taking(&self, symbol: SymbolId) -> Vec<NodeId> {
        let mut calls = vec![];
        let mut visited = FxHashSet::default();
        let mut open = vec![];
        let mut next = Some(symbol);
        loop {
            if let Some(symbol) = next.take()
                && self.writes(symbol) == 0
                && visited.insert(symbol)
            {
                let references = self.scoping.get_resolved_references(symbol);
                let mut nodes: Vec<_> = references.map(Reference::node_id).collect();
                nodes.sort_unstable_by_key(|node| self.tree.start(*node));
                open.push(nodes.into_iter());
            }
            let Some(references) = open.last_mut() else {
                return calls;
            };
            match references.next() {
                None => {
                    open.pop();
                }
                Some(reference) => match self.call_loading(reference) {
                    Some(call) => calls.push(call),
                    None => next = self.variable_holding(reference),
                },
            }
        }
    }

    /// The function that a name stands for where it is written.
    fn function_of(&self, reference: &'a IdentifierReference<'a>) -> Option<Callable<'a>> {
        let mut functions = self.functions.borrow_mut();
        let mut path = FxHashSet::default();
        let mut reference = reference;
        let function = loop {
            let Some((symbol, meaning)) = self.meaning_of(reference) else {
                break None;
            };
            if let Some(known) = functions.get(&symbol) {
                break *known;
            }
            if !path.insert(symbol) || self.writes(symbol) > 0 {
                break None;
            }
            let initializer = match meaning {
                Meaning::Function(node) => break self.tree.function(node),
                Meaning::Variable(it) if it.taken == Taken::All => it.initializer.map(value_of),
                _ => break None,
            };
            match initializer {
                Some(Value::Function(function)) => break Some(function),
                Some(Value::Identifier(name)) => reference = name,
                _ => break None,
            }
        };
        functions.extend(path.into_iter().map(|symbol| (symbol, function)));
        function
    }

    /// The function that a loader call takes by a name.
    fn function_taken(&self, call: &'a CallExpression<'a>) -> Option<Callable<'a>> {
        let argument = match value_of(first_argument(call)?) {
            Value::Object(options) => {
                let loader = options.properties.iter().find_map(|property| match property {
                    ObjectPropertyKind::ObjectProperty(it) if has_key(&it.key, "loader") => Some(&it.value),
                    _ => None,
                });
                value_of(loader?)
            }
            argument => argument,
        };
        match argument {
            Value::Identifier(name) => self.function_of(name),
            _ => None,
        }
    }

    /// The module that an expression loads when it is a loader call, or a call that holds one as its first argument
    /// (`memo(lazy(…))`). It stands for the component of that module, as an `import` of it would.
    ///
    /// `all` gives what each loader call of the file loads, in the order of the source. It is asked once, and only when
    /// there is such a call.
    pub fn loaded_by(
        &self,
        expression: &'a Expression<'a>,
        all: impl FnOnce() -> Vec<(NodeId, Loaded<'a>)>,
    ) -> Option<Loaded<'a>> {
        let mut current = expression;
        let call = loop {
            match value_of(current) {
                Value::Call(call) if self.is_loader_call(call) => break call,
                Value::Call(call) => current = first_argument(call)?,
                Value::Import(import) => current = &import.source,
                _ => return None,
            }
        };
        let of_calls = self.loaded.get_or_init(|| {
            let mut of_calls: FxHashMap<_, Vec<_>> = FxHashMap::default();
            for (call, loaded) in all() {
                of_calls.entry(call).or_default().push(loaded);
            }
            of_calls
        });
        let of_call = of_calls.get(&call.node_id.get())?;
        let first_in = |start: u32, end: u32| {
            let next = of_call.partition_point(|loaded| loaded.import.span.start < start);
            of_call
                .get(next)
                .copied()
                .filter(|loaded| loaded.import.span.start < end)
        };
        first_in(call.span.start, call.span.end).or_else(|| {
            let span = self.function_taken(call)?.span();
            first_in(span.start, span.end)
        })
    }
}

/// What tells whether a variable holds a loader.
enum Holds<'a> {
    /// It does, or it does not.
    Loader(bool),
    /// It holds what this name stands for.
    Name(&'a IdentifierReference<'a>),
}

/// A variable with the name of a loader holds one, as the name is all that is known of `require('react-loadable')`, unless
/// it is a function of the file or what another call gives.
fn holds_loader<'a>(variable: &Variable<'a>) -> Holds<'a> {
    let has_name = is_loader_name(variable.name.into());
    let Some(initializer) = variable.initializer.map(value_of) else {
        return Holds::Loader(has_name);
    };
    let is_loader = match variable.taken {
        Taken::Loader => true,
        Taken::Property => false,
        Taken::Default => requires_loader(&initializer),
        Taken::All => match initializer {
            Value::Identifier(name) => return Holds::Name(name),
            Value::Member(object, name) => {
                is_loader_name(name.into()) || (name == "default" && requires_loader(&value_of(object)))
            }
            _ => requires_loader(&initializer),
        },
    };
    Holds::Loader(match initializer {
        Value::Function(_) => false,
        Value::Import(_) => is_loader,
        Value::Call(call) => is_loader || (has_name && is_require(call)),
        _ => is_loader || has_name,
    })
}

fn is_require(call: &CallExpression<'_>) -> bool {
    matches!(&call.callee, Expression::Identifier(it) if it.name == "require")
}

/// Whether this is `require('next/dynamic')`.
fn requires_loader(value: &Value<'_>) -> bool {
    let Value::Call(call) = *value else {
        return false;
    };
    is_require(call) && first_argument(call).and_then(string_of).is_some_and(is_loader_module)
}
