use std::fmt;

use oxc_allocator::Allocator;
use oxc_ast::{AstKind, ast::BindingIdentifier};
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
use oxc_semantic::{NodeId, Reference, ReferenceId, ScopeId, Semantic, SymbolFlags};
use oxc_span::{GetSpan, Span};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{captures::resolve_captures, function::Function, ssa::check_ssa};

/// About twice what was found to be needed. A debug build takes some ten times what a release build does.
///
/// `has_the_stack_for_code_that_is_nested_deeply` (`tests/returned/limits.rs`) holds both. CI runs it in a debug build only,
/// so run it with `--release` too after a change here or in the passes.
const STACK_FOR_A_BYTE: usize = if cfg!(debug_assertions) { 32 * 1024 } else { 4 * 1024 };
const LEAST_STACK: usize = 1024 * 1024;

/// The stack that [`Analysis::function`] can take for a function of this many bytes: it calls itself for what is nested in
/// the code. This sets no limit, because a stack is only reserved, and what is not used costs nothing. But a system can
/// refuse one that is larger than its memory, as Linux does. A smaller one is enough for code that is not nested so deeply.
#[must_use]
pub fn stack_for(length: usize) -> usize {
    length
        .saturating_mul(STACK_FOR_A_BYTE)
        .clamp(LEAST_STACK, isize::MAX as usize)
}

/// The functions of one file, each analysed on request.
pub struct Analysis<'s> {
    semantic: &'s Semantic<'s>,
    scope: ScopeResolver<'s>,
    /// See [`names_of_functions_in_blocks`].
    functions_in_blocks: Vec<Span>,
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
    /// `semantic` has to be built with its nodes (`SemanticBuilder::with_build_nodes`).
    pub fn new(semantic: &'s Semantic<'s>) -> Self {
        Self {
            semantic,
            scope: ScopeResolver::new(semantic),
            functions_in_blocks: names_of_functions_in_blocks(semantic),
        }
    }

    /// Analyses the function that a node is, with those in it. That can be any one: a component, a method, one in another
    /// function. The result is in `memory`, which can be reset for the next function when it is no longer needed.
    ///
    /// `None` when the node is not a function, or one without a body (an overload of TypeScript).
    ///
    /// Nothing limits how deep the code can be nested, and a stack that overflows ends the process. So call it on a stack of
    /// the size that [`stack_for`] gives for the length of the function.
    ///
    /// # Errors
    ///
    /// See [`Failure`]. Nothing is known of what the function returns then.
    pub fn function<'a>(&'a self, node: NodeId, memory: &'a Allocator) -> Option<Result<Function<'a>, Failure>> {
        let function = match self.semantic.nodes().kind(node) {
            AstKind::Function(function) if function.body.is_some() => FunctionNode::Function(function),
            AstKind::ArrowFunctionExpression(arrow) => FunctionNode::Arrow(arrow),
            _ => return None,
        };
        let span = self.semantic.nodes().get_node(node).span();
        let reason = if self.can_have_other_names(node) {
            "What is around the function can give another meaning to the names in it"
        } else if self.has_function_in_block(span) {
            "A function in a block is not supported when it is seen outside"
        } else {
            return Some(self.analyse(&function, memory));
        };
        Some(Err(Failure::Unsupported(vec![OxcDiagnostic::error(reason)])))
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

    fn analyse<'a>(&'a self, function: &FunctionNode<'_, 'a>, memory: &'a Allocator) -> Result<Function<'a>, Failure> {
        let mut env = environment(memory);
        let mut hir = lower(function, &self.scope, &mut env)?;
        // Only the lowering goes on after an error
        if env.has_errors() {
            return Err(env.take_errors().into_iter().collect::<Vec<_>>().into());
        }
        run(PASSES, &mut hir, &mut env)?;
        Ok(Function::new(hir, &env))
    }
}

/// The names that can be for a function in a block without Oxc saying so, in the order of the source.
///
/// In sloppy mode, such a function is a variable of the function around the block too (ECMA-262, B.3.2), and Oxc can be wrong
/// about a name that is for either of the two:
///
/// - In TypeScript, it does not know of the second one, and finds something else for the name or nothing.
/// - In JavaScript, it takes both for one, although a write to one of them leaves the other one alone. And it does not find
///   that one from the block when something between the two has the name.
fn names_of_functions_in_blocks(semantic: &Semantic<'_>) -> Vec<Span> {
    let scoping = semantic.scoping();
    // For each name, the scopes that have such a variable without Oxc saying so
    let mut scopes: FxHashMap<&str, FxHashSet<ScopeId>> = FxHashMap::default();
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
            continue;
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
        let Some(scopes) = scopes.get(semantic.reference_name(reference)) else {
            return false;
        };
        let found_in = reference.symbol_id().map(|symbol| scoping.symbol_scope_id(symbol));
        // What is nearer than such a variable hides it
        scoping
            .scope_ancestors(reference.scope_id())
            .find(|scope| scopes.contains(scope) || found_in == Some(*scope))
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
