use std::{cell::RefCell, fmt, rc::Rc};

use oxc_allocator::Allocator;
use oxc_ast::{
    AstKind,
    ast::{BindingIdentifier, Expression, ObjectPropertyKind},
};
use oxc_diagnostics::OxcDiagnostic;
use oxc_react_compiler::{
    EnvironmentConfig, ErrorCategory,
    react_compiler_hir::{
        HirFunction, assert_consistent_identifiers, assert_terminal_preds_exist, assert_terminal_successors_exist,
        environment::{CompiledEnvironmentTemplate, Environment, EnvironmentBuffers},
    },
    react_compiler_lowering::{FunctionNode, lower},
    react_compiler_optimization::{constant_propagation, merge_consecutive_blocks::merge_consecutive_blocks},
    react_compiler_ssa::{eliminate_redundant_phi, enter_ssa},
    scope::ScopeResolver,
};
use oxc_semantic::{NodeId, Reference, ReferenceId, ScopeId, Semantic, SymbolFlags, SymbolId};
use oxc_span::{GetSpan, Span};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{captures::resolve_captures, function::Function, ssa::check_ssa, unit::Unit};

/// About twice what was found to be needed, by code that is nested as deeply as its length allows and by the values that
/// [`File::max_depth`] allows for that length. A debug build takes some ten times what a release build does.
///
/// `has_the_stack_for_code_that_is_nested_deeply` (`tests/returned/limits.rs`) holds both. CI runs it in a debug build only,
/// so run it with `--release` too after a change here or in the passes.
const STACK_FOR_A_BYTE: usize = if cfg!(debug_assertions) { 32 * 1024 } else { 4 * 1024 };
const LEAST_STACK: usize = if cfg!(debug_assertions) {
    16 * 1024 * 1024
} else {
    2 * 1024 * 1024
};

/// The stack that the analysis of a function can take, and that of its [`Origin`](crate::Origin)s, for a file of this many
/// bytes: it calls itself for what is nested in the code, and the function can call any other one of the file. This sets no
/// limit, because a stack is only reserved, and what is not used costs nothing. But a system can refuse one that is larger
/// than its memory, as Linux does. A smaller one is enough for code that is not nested so deeply.
#[must_use]
pub fn stack_for(length: usize) -> usize {
    length
        .saturating_mul(STACK_FOR_A_BYTE)
        .clamp(LEAST_STACK, isize::MAX as usize)
}

/// The functions of one file, each analysed on request.
pub struct Analysis<'s> {
    semantic: &'s Semantic<'s>,
    /// Holds [`Self::units`].
    memory: &'s Allocator,
    /// The functions that others call, each with nothing when it has no result. Many can call one, and what each of those
    /// calls is a large part of a file that is one bundle.
    units: RefCell<FxHashMap<NodeId, Option<Rc<Unit<'s>>>>>,
    scope: ScopeResolver<'s>,
    /// See [`names_of_functions_in_blocks`].
    functions_in_blocks: Vec<Span>,
}

/// The other functions of the file, for one that calls them.
pub trait File<'a> {
    /// See [`Analysis::function_of`].
    fn function_of(&self, symbol: SymbolId) -> Option<NodeId>;

    /// A function as those that call it share it. Nothing when it has no result.
    fn callee(&self, node: NodeId) -> Option<Rc<Unit<'a>>>;

    /// How many values can be resolved, each for the one before it. What needs more is unknown.
    ///
    /// It grows with the file, as a long chain (`a || b || c …`) has a value for each part, and a part takes a few bytes. One
    /// for ten bytes is what [`stack_for`] has the room for.
    fn max_depth(&self) -> usize;
}

impl<'a, 's: 'a> File<'a> for Analysis<'s> {
    fn function_of(&self, symbol: SymbolId) -> Option<NodeId> {
        self.function_of(symbol)
    }

    fn callee(&self, node: NodeId) -> Option<Rc<Unit<'a>>> {
        if let Some(unit) = self.units.borrow().get(&node) {
            return unit.clone().map(|unit| unit as Rc<Unit<'a>>);
        }
        let unit = self.unit(node, self.memory).and_then(Result::ok).map(Rc::new);
        self.units.borrow_mut().insert(node, unit.clone());
        unit.map(|unit| unit as Rc<Unit<'a>>)
    }

    fn max_depth(&self) -> usize {
        100 + self.semantic.source_text().len() / 10
    }
}

/// Why a function has no result.
#[derive(Debug)]
pub enum Failure {
    /// The passes do not handle something in it.
    Unsupported(Vec<OxcDiagnostic>),
    /// The passes made a graph that breaks its own rules: a fault in them, whatever the source is.
    Broken(Vec<OxcDiagnostic>),
}

impl<'s> Analysis<'s> {
    /// `semantic` has to be built with its nodes (`SemanticBuilder::with_build_nodes`). `memory` holds what the functions
    /// share: those that are called by another one.
    pub fn new(semantic: &'s Semantic<'s>, memory: &'s Allocator) -> Self {
        Self {
            semantic,
            memory,
            units: RefCell::default(),
            scope: ScopeResolver::new(semantic),
            functions_in_blocks: names_of_functions_in_blocks(semantic),
        }
    }

    /// Analyses the function that a node is, with those in it. That can be any one: a component, a method, one in another
    /// function. The result is in `memory`, which can be reset for the next function when it is no longer needed.
    ///
    /// `None` when the node is not a function, or one without a body (an overload of TypeScript).
    ///
    /// Nothing limits how deep the code can be nested, and a stack that overflows ends the process. So call it, and what the
    /// [`Function`] has, on a stack of the size that [`stack_for`] gives for the length of the file.
    ///
    /// # Errors
    ///
    /// See [`Failure`]. Nothing is known of what the function returns then.
    pub fn function<'a>(&'a self, node: NodeId, memory: &'a Allocator) -> Option<Result<Function<'a>, Failure>> {
        let unit = self.unit(node, memory)?;
        Some(unit.map(|unit| Function::new(self, node, unit)))
    }

    /// Analyses the value of a variable of the module, as what a function without parameters returns: see
    /// [`Outside::Variable`](crate::Outside::Variable). It takes the same stack as [`Self::function`].
    ///
    /// `None` when it can become something else than it was made as. So it is for a `const` with one name (no pattern). A
    /// string, an element and the like never change. Anything else (an object, a list, a call) has to be one that the file
    /// does not export, and all that is done with it has to be one of these:
    ///
    /// - It is in JSX: `{...name}`, `{name}`, `<name.a />`
    /// - It is an object literal whose values are all such as never change, and it is read by `name.a` or `{ ...name }`
    ///
    /// A list that `map` is called of, or an object in an object, is none of it.
    ///
    /// # Errors
    ///
    /// See [`Failure`].
    pub fn variable<'a>(&'a self, symbol: SymbolId, memory: &'a Allocator) -> Option<Result<Function<'a>, Failure>> {
        let scoping = self.semantic.scoping();
        let node = scoping.symbol_declaration(symbol);
        let nodes = self.semantic.nodes();
        let AstKind::VariableDeclarator(declarator) = nodes.kind(node) else {
            return None;
        };
        let value = declarator.init.as_ref()?;
        let is_constant = scoping.symbol_flags(symbol).is_const_variable()
            && declarator.id.is_binding_identifier()
            && scoping.symbol_scope_id(symbol) == scoping.root_scope_id();
        if !is_constant || !never_changes(value) && !self.is_only_read(symbol, node, value) {
            return None;
        }
        let unit = self.analyse_node(node, &FunctionNode::Expression(value), memory);
        Some(unit.map(|unit| Function::new(self, node, unit)))
    }

    /// Whether nothing in the file, and nothing that it gives the variable to, can write to what is in that. What is given to
    /// an element is not written to, and neither is anything through a spread or a property that has nothing to write to.
    fn is_only_read(&self, symbol: SymbolId, declarator: NodeId, value: &Expression<'_>) -> bool {
        let nodes = self.semantic.nodes();
        // Another module can do anything with it
        let mut around = nodes.ancestor_kinds(declarator);
        if around.any(|around| {
            matches!(
                around,
                AstKind::ExportNamedDeclaration(_) | AstKind::ExportDeclaration(_)
            )
        }) {
            return false;
        }
        let is_flat = match value.get_inner_expression() {
            Expression::ObjectExpression(object) => object.properties.iter().all(
                |property| matches!(property, ObjectPropertyKind::ObjectProperty(property) if never_changes(&property.value)),
            ),
            _ => false,
        };
        let mut references = self.semantic.symbol_references(symbol);
        references.all(|reference| {
            if !reference.is_value() {
                return true;
            }
            let node = reference.node_id();
            let parent = nodes.parent_id(node);
            match nodes.kind(parent) {
                AstKind::JSXSpreadAttribute(_)
                | AstKind::JSXExpressionContainer(_)
                | AstKind::JSXMemberExpression(_) => true,
                AstKind::SpreadElement(_) => {
                    is_flat && matches!(nodes.parent_kind(parent), AstKind::ObjectExpression(_))
                }
                AstKind::StaticMemberExpression(_) | AstKind::ComputedMemberExpression(_) => {
                    is_flat && !reference.flags().is_member_write_target()
                }
                _ => false,
            }
        })
    }

    /// See [`Self::function`].
    fn unit<'a>(&self, node: NodeId, memory: &'a Allocator) -> Option<Result<Unit<'a>, Failure>>
    where
        's: 'a,
    {
        let function = match self.semantic.nodes().kind(node) {
            AstKind::Function(function) if function.body.is_some() => FunctionNode::Function(function),
            AstKind::ArrowFunctionExpression(arrow) => FunctionNode::Arrow(arrow),
            _ => return None,
        };
        Some(self.analyse_node(node, &function, memory))
    }

    fn analyse_node<'a>(
        &self,
        node: NodeId,
        function: &FunctionNode<'_, 'a>,
        memory: &'a Allocator,
    ) -> Result<Unit<'a>, Failure>
    where
        's: 'a,
    {
        let span = self.semantic.nodes().get_node(node).span();
        let reason = if self.can_have_other_names(node) {
            "What is around the function can give another meaning to the names in it"
        } else if self.has_function_in_block(span) {
            "A function in a block is not supported when it is seen outside"
        } else {
            return self.analyse(function, memory);
        };
        Err(Failure::Unsupported(vec![OxcDiagnostic::error(reason)]))
    }

    /// The function that a variable always is: one that is declared with the name, or the first value of a variable that
    /// nothing writes to.
    fn function_of(&self, symbol: SymbolId) -> Option<NodeId> {
        let scoping = self.semantic.scoping();
        // What a namespace exports can be written to as its property
        if scoping.symbol_is_mutated(symbol)
            || scoping
                .scope_flags(scoping.symbol_scope_id(symbol))
                .is_ts_module_block()
        {
            return None;
        }
        let nodes = self.semantic.nodes();
        let mut functions = scoping.symbol_declarations(symbol).filter_map(|declaration| {
            match nodes.kind(declaration) {
                // An overload has no body
                AstKind::Function(function) => function.body.is_some().then_some(Some(declaration)),
                AstKind::VariableDeclarator(declarator) => Some(declarator.init.as_ref().and_then(|init| {
                    let is_name = declarator.id.is_binding_identifier();
                    match init.get_inner_expression() {
                        Expression::FunctionExpression(function) if is_name => Some(function.node_id()),
                        Expression::ArrowFunctionExpression(arrow) if is_name => Some(arrow.node_id()),
                        _ => None,
                    }
                })),
                _ => Some(None),
            }
        });
        let function = functions.next()??;
        functions.next().is_none().then_some(function)
    }

    /// Whether one of [`names_of_functions_in_blocks`] is in this part of the source.
    fn has_function_in_block(&self, span: Span) -> bool {
        let first = self.functions_in_blocks.partition_point(|name| name.start < span.start);
        self.functions_in_blocks
            .get(first)
            .is_some_and(|name| name.end <= span.end)
    }

    /// Whether something around a function can make a name in it one for something else than Oxc says: a `with`, an `eval`
    /// that declares a variable, and a second declaration of the namespace or the enum that the function is in, as what one
    /// of them exports has its name in all of them. A namespace and an enum become a function, and so can have an `eval` too.
    fn can_have_other_names(&self, function: NodeId) -> bool {
        let scoping = self.semantic.scoping();
        let has_eval = |scope| scoping.scope_flags(scope).contains_direct_eval();
        let is_declared_again = |name: &BindingIdentifier<'_>| {
            let declarations = scoping.symbol_redeclarations(name.symbol_id()).iter();
            // A function or a class with the name of the namespace has no part in this
            let mut declarations =
                declarations.filter(|declaration| declaration.flags.intersects(SymbolFlags::Namespace));
            declarations.nth(1).is_some()
        };
        self.semantic
            .nodes()
            .ancestor_kinds(function)
            .any(|around| match around {
                AstKind::WithStatement(_) => true,
                AstKind::Function(function) => has_eval(function.scope_id()),
                AstKind::ArrowFunctionExpression(arrow) => has_eval(arrow.scope_id()),
                AstKind::TSNamespaceDeclaration(namespace) => {
                    is_declared_again(&namespace.id) || has_eval(namespace.scope_id())
                }
                AstKind::TSEnumDeclaration(declaration) => {
                    is_declared_again(&declaration.id) || has_eval(declaration.body.scope_id())
                }
                _ => false,
            })
    }

    fn analyse<'a>(&self, function: &FunctionNode<'_, 'a>, memory: &'a Allocator) -> Result<Unit<'a>, Failure>
    where
        's: 'a,
    {
        let mut env = environment(memory);
        let mut hir = lower(function, &self.scope, &mut env)?;
        // Only the lowering goes on after an error
        if env.has_errors() {
            return Err(env.take_errors().into_iter().collect::<Vec<_>>().into());
        }
        run(PASSES, &mut hir, &mut env)?;
        Ok(Unit::new(
            hir,
            &mut env,
            matches!(function, FunctionNode::Expression(_)),
        ))
    }
}

/// Whether what an expression gives has nothing that can be written to.
fn never_changes(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::ConditionalExpression(choice) => {
            never_changes(&choice.consequent) && never_changes(&choice.alternate)
        }
        Expression::LogicalExpression(choice) => never_changes(&choice.left) && never_changes(&choice.right),
        Expression::StringLiteral(_)
        | Expression::NumericLiteral(_)
        | Expression::BigIntLiteral(_)
        | Expression::BooleanLiteral(_)
        | Expression::NullLiteral(_)
        | Expression::TemplateLiteral(_)
        | Expression::UnaryExpression(_)
        | Expression::BinaryExpression(_)
        | Expression::JSXElement(_)
        | Expression::JSXFragment(_) => true,
        _ => false,
    }
}

/// The names that can be for a function in a block without Oxc saying so, in the order of the source.
///
/// In sloppy mode, such a function is a variable of the function around the block too (ECMA-262, B.3.2), and Oxc can be wrong
/// about a name that is for either of the two:
///
/// - In TypeScript, it does not know of the second one, and finds something else for the name or nothing.
/// - In JavaScript, it takes both for one, although a write to one of them leaves the other one alone, and the one around the
///   block has the function only from the place where that is declared. And it does not find that one from the block when
///   something between the two has the name.
fn names_of_functions_in_blocks(semantic: &Semantic<'_>) -> Vec<Span> {
    let scoping = semantic.scoping();
    // For each name, the scopes that have such a variable without Oxc saying so
    let mut scopes: FxHashMap<&str, FxHashSet<ScopeId>> = FxHashMap::default();
    // The blocks in which Oxc is right about a name
    let mut blocks = FxHashSet::default();
    for symbol in scoping.symbol_ids() {
        let mut declarations = scoping.symbol_declarations(symbol);
        // In a second block, the name has a symbol of its own
        let Some(block) = declarations.find_map(|declaration| block_of_function(semantic, declaration)) else {
            continue;
        };
        let name = scoping.symbol_ident(symbol);
        let is_one_for_both = scoping.symbol_scope_id(symbol) != block;
        let is_found = scoping.find_binding(block, name) == Some(symbol);
        if is_one_for_both && is_found && !scoping.symbol_is_mutated(symbol) {
            blocks.insert((name.as_str(), block));
        }
        let scopes = scopes.entry(name.as_str()).or_default();
        scopes.extend((!is_found).then_some(block));
        scopes.extend(
            scoping
                .scope_ancestors(block)
                .find(|scope| scoping.scope_flags(*scope).is_var()),
        );
    }
    if scopes.is_empty() {
        return vec![];
    }
    let can_be_for_one = |reference: &Reference| {
        let name = semantic.reference_name(reference);
        let Some(scopes) = scopes.get(name) else {
            return false;
        };
        let found_in = reference.symbol_id().map(|symbol| scoping.symbol_scope_id(symbol));
        // What is nearer than such a variable hides it
        scoping
            .scope_ancestors(reference.scope_id())
            .find(|scope| scopes.contains(scope) || found_in == Some(*scope) || blocks.contains(&(name, *scope)))
            .is_some_and(|scope| scopes.contains(&scope))
    };
    let mut names: Vec<_> = (0..scoping.references_len())
        .map(|index| scoping.get_reference(ReferenceId::from_usize(index)))
        .filter(|reference| can_be_for_one(reference))
        .map(|reference| semantic.reference_span(reference))
        .collect();
    names.sort_unstable_by_key(|name| name.start);
    names
}

/// The block that a function is declared in, when the function is a variable of the function around that block too.
fn block_of_function(semantic: &Semantic<'_>, declaration: NodeId) -> Option<ScopeId> {
    let AstKind::Function(function) = semantic.nodes().kind(declaration) else {
        return None;
    };
    if !function.is_declaration() || function.r#async || function.generator {
        return None;
    }
    let scoping = semantic.scoping();
    let block = scoping.scope_parent_id(function.scope_id())?;
    let flags = scoping.scope_flags(block);
    (!flags.is_var() && !flags.is_strict_mode()).then_some(block)
}

fn environment(memory: &Allocator) -> Environment<'_> {
    let template = CompiledEnvironmentTemplate::for_file(EnvironmentConfig::default(), memory, false);
    Environment::from_template_and_buffers(memory, &template, &mut EnvironmentBuffers::default())
}

type Pass = for<'a> fn(&mut HirFunction<'a>, &mut Environment<'a>) -> Result<(), Failure>;

/// What happens to the graph of a function after the lowering, in this order.
const PASSES: &[Pass] = &[
    |hir, env| Ok(merge_consecutive_blocks(hir, &mut env.functions, env.allocator)?),
    |hir, env| resolve_captures(hir, env).map_err(broken),
    |hir, env| {
        enter_ssa(hir, env)?;
        eliminate_redundant_phi(hir, env);
        Ok(())
    },
    |hir, env| Ok(constant_propagation(hir, env)?),
    |hir, env| check_ssa(hir, env).map_err(broken),
];

/// What the passes rely on is checked before each of them, so that a fault in the graph gives no result instead of a wrong
/// one. The rest is checked at the end, by [`check_ssa`].
fn run<'a>(passes: &[Pass], hir: &mut HirFunction<'a>, env: &mut Environment<'a>) -> Result<(), Failure> {
    for pass in passes {
        assert_consistent_identifiers(hir, &env.identifiers)?;
        assert_terminal_successors_exist(hir)?;
        assert_terminal_preds_exist(hir)?;
        pass(hir, env)?;
    }
    Ok(())
}

fn broken(fault: String) -> Failure {
    Failure::Broken(vec![OxcDiagnostic::error(fault)])
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let (kind, diagnostics) = match self {
            Self::Unsupported(diagnostics) => ("unsupported", diagnostics),
            Self::Broken(diagnostics) => ("broken", diagnostics),
        };
        let diagnostics: Vec<_> = diagnostics.iter().map(ToString::to_string).collect();
        write!(f, "{kind}: {}", diagnostics.join("; "))
    }
}

impl From<Vec<OxcDiagnostic>> for Failure {
    fn from(diagnostics: Vec<OxcDiagnostic>) -> Self {
        if diagnostics
            .iter()
            .any(|diagnostic| ErrorCategory::Invariant.matches(diagnostic))
        {
            Self::Broken(diagnostics)
        } else {
            Self::Unsupported(diagnostics)
        }
    }
}

impl From<OxcDiagnostic> for Failure {
    fn from(diagnostic: OxcDiagnostic) -> Self {
        vec![diagnostic].into()
    }
}

#[cfg(test)]
pub mod tests {
    use oxc_parser::Source;
    use oxc_semantic::SemanticBuilder;
    use oxc_span::SourceType;

    use super::*;

    #[test]
    fn tells_a_fault_of_the_passes_from_what_they_do_not_support() {
        let diagnostic = |category| OxcDiagnostic::error(category).with_error_code("react-compiler", category);
        for (categories, failure) in [
            (vec!["Todo"], "unsupported: Todo"),
            (vec!["Invariant"], "broken: Invariant"),
            (vec!["Todo", "Invariant"], "broken: Todo; Invariant"),
        ] {
            let diagnostics: Vec<_> = categories.into_iter().map(diagnostic).collect();
            assert_eq!(Failure::from(diagnostics).to_string(), failure);
        }
    }

    #[test]
    fn the_stack_grows_with_the_function_without_a_limit() {
        assert_eq!(stack_for(0), LEAST_STACK);
        assert_eq!(stack_for(1_500_000), 1_500_000 * STACK_FOR_A_BYTE);
        assert_eq!(stack_for(usize::MAX), isize::MAX as usize);
    }

    /// There can be thousands of both in a minified file, so there is not to be one for each pair of them.
    #[test]
    fn has_each_name_once_whatever_the_number_of_functions_in_blocks() {
        let source = "function A() { { function f() {} } f(1); { function f() {} } f(2); } function B() { f(3); }";
        for source_type in [SourceType::tsx(), SourceType::jsx().with_script(true)] {
            let allocator = Allocator::default();
            let parsed = Source::from_str(source, source_type, &allocator).parse();
            let semantic = SemanticBuilder::new()
                .with_build_nodes(true)
                .build(&parsed.program)
                .semantic;
            let names: Vec<_> = names_of_functions_in_blocks(&semantic)
                .iter()
                .map(|name| &source[name.start as usize..][..4])
                .collect();
            assert_eq!(names, ["f(1)", "f(2)"], "{source_type:?}");
        }
    }

    /// Ways to break a graph, one for each thing that is checked before a pass.
    const FAULTS: [fn(&mut HirFunction<'_>); 3] = [
        |hir| {
            let block = hir.body.blocks.values_mut().next().unwrap();
            let first = block.instructions[0];
            block.instructions.push(first);
        },
        |hir| {
            let last = *hir.body.blocks.keys().next_back().unwrap();
            hir.body.blocks.shift_remove(&last);
        },
        |hir| {
            let last = hir.body.blocks.values_mut().next_back().unwrap();
            last.preds.insert(last.id);
        },
    ];

    #[test]
    fn stops_before_a_pass_when_the_graph_is_broken() {
        let source = "function A(p) { if (p.a) { if (p.b) return p.c; } }";
        for (index, fault) in FAULTS.into_iter().enumerate() {
            with_graph_after(PASSES, source, |hir, env| {
                assert!(run(&[|_, _| Ok(())], hir, env).is_ok());
                fault(hir);
                let result = run(&[|_, _| panic!("the pass runs")], hir, env);
                assert!(matches!(result, Err(Failure::Broken(_))), "fault {index}: {result:?}");
            });
        }
    }

    #[test]
    fn has_no_result_for_a_graph_that_is_broken_at_the_end() {
        with_graph("function A(p) { return p.a; }", |hir, env| {
            hir.body.blocks.values_mut().next().unwrap().instructions.reverse();
            let last = &PASSES[PASSES.len() - 1..];
            let result = run(last, hir, env);
            assert!(matches!(result, Err(Failure::Broken(_))), "{result:?}");
        });
    }

    /// Gives `then` the graph of the first function of `source`, as the analysis has it at the end.
    pub fn with_graph<R>(
        source: &str,
        then: impl for<'a> FnOnce(&mut HirFunction<'a>, &mut Environment<'a>) -> R,
    ) -> R {
        with_graph_after(PASSES, source, then)
    }

    pub fn with_graph_after<R>(
        passes: &[Pass],
        source: &str,
        then: impl for<'a> FnOnce(&mut HirFunction<'a>, &mut Environment<'a>) -> R,
    ) -> R {
        let allocator = Allocator::default();
        let parsed = Source::from_str(source, SourceType::tsx(), &allocator).parse();
        let semantic = SemanticBuilder::new()
            .with_build_nodes(true)
            .build(&parsed.program)
            .semantic;
        let function = semantic
            .nodes()
            .iter()
            .find_map(|node| match node.kind() {
                AstKind::Function(function) => Some(FunctionNode::Function(function)),
                _ => None,
            })
            .expect("the source has a function");
        let memory = Allocator::default();
        let mut env = environment(&memory);
        let scope = ScopeResolver::new(&semantic);
        let mut hir = lower(&function, &scope, &mut env).expect("the function is supported");
        run(passes, &mut hir, &mut env).expect("the graph is right");
        then(&mut hir, &mut env)
    }
}
