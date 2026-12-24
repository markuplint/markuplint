use std::fmt;

use oxc_allocator::Allocator;
use oxc_ast::AstKind;
use oxc_diagnostics::OxcDiagnostic;
use oxc_react_compiler::{
    EnvironmentConfig, ErrorCategory,
    react_compiler_hir::{
        HirFunction, IdentifierId, InstructionKind, InstructionValue, JsxAttribute, JsxTag, ObjectPropertyKey,
        ObjectPropertyOrSpread, ParamPattern, Pattern, PrimitiveValue, PropertyLiteral, ReactFunctionType, Terminal,
        assert_consistent_identifiers, assert_terminal_preds_exist, assert_terminal_successors_exist,
        environment::{CompiledEnvironmentTemplate, Environment, EnvironmentBuffers, OutputMode},
    },
    react_compiler_lowering::{FunctionNode, lower},
    react_compiler_optimization::{
        constant_propagation, merge_consecutive_blocks::merge_consecutive_blocks, prune_maybe_throws,
    },
    react_compiler_ssa::{eliminate_redundant_phi, enter_ssa},
    scope::ScopeResolver,
};
use oxc_semantic::Semantic;
use oxc_span::{GetSpan, Span};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    origin::{Attribute, Element, Literal, Origin, Tag, Value},
    ssa::find_ssa_fault,
};

/// Why a function has no result.
#[derive(Debug)]
pub enum Failure {
    /// The passes do not handle something in it.
    Unsupported(Vec<OxcDiagnostic>),
    /// The passes made a graph that breaks its own rules: a fault in them, whatever the source is.
    Broken(Vec<OxcDiagnostic>),
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let (kind, diagnostics) = match self {
            Self::Unsupported(diagnostics) => ("unsupported", diagnostics),
            Self::Broken(diagnostics) => ("broken", diagnostics),
        };
        for (index, diagnostic) in diagnostics.iter().enumerate() {
            write!(
                f,
                "{}{diagnostic}",
                if index == 0 {
                    format!("{kind}: ")
                } else {
                    "; ".to_owned()
                }
            )?;
        }
        Ok(())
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

/// A function in SSA form: each value has one definition.
pub struct Function<'a> {
    hir: HirFunction<'a>,
    definitions: FxHashMap<IdentifierId, Definition<'a>>,
    written: Written<'a>,
}

/// The objects that the function writes to, itself or in a function in it. When such a write happens is not followed, so
/// nothing is said of what the object holds.
#[derive(Default)]
struct Written<'a> {
    /// What [`Function::origins`] stops at for them.
    values: FxHashSet<IdentifierId>,
    /// The names of those that are properties. Each read of one is a value of its own, so they are told by the name alone,
    /// whatever it is a property of.
    properties: FxHashSet<&'a str>,
}

enum Definition<'a> {
    /// The value of another place.
    Copy(IdentifierId),
    /// One of the values of the branches that join here.
    Phi(Vec<IdentifierId>),
    /// The result of an instruction, by its index.
    Instruction(usize),
    Param(usize),
    Property {
        object: IdentifierId,
        name: &'a str,
    },
    Rest {
        object: IdentifierId,
        taken: Vec<&'a str>,
    },
    Undefined,
}

/// Analyses each function of a module, the nested ones included, in the order of the source.
///
/// `semantic` has to be built with its nodes (`SemanticBuilder::with_build_nodes`). `visit` gets the span of the function
/// and what was found: a function does not outlive the call, because the memory of the graph is used again for the next.
pub fn for_each_function(semantic: &Semantic<'_>, mut visit: impl FnMut(Span, Result<&Function<'_>, Failure>)) {
    let scope = ScopeResolver::new(semantic);
    let shared = Allocator::default();
    let template = CompiledEnvironmentTemplate::for_file(EnvironmentConfig::default(), &shared, false);
    let mut graph = Allocator::default();
    for node in semantic.nodes().iter() {
        let function = match node.kind() {
            AstKind::Function(function) if function.body.is_some() => FunctionNode::Function(function),
            AstKind::ArrowFunctionExpression(arrow) => FunctionNode::Arrow(arrow),
            _ => continue,
        };
        match build(&function, &scope, &template, &graph) {
            Ok(function) => visit(node.kind().span(), Ok(&function)),
            Err(failure) => visit(node.kind().span(), Err(failure)),
        }
        graph.reset();
    }
}

fn build<'a>(
    function: &FunctionNode<'_, 'a>,
    scope: &ScopeResolver<'_>,
    template: &'a CompiledEnvironmentTemplate<'_>,
    allocator: &'a Allocator,
) -> Result<Function<'a>, Failure> {
    if matches!(function, FunctionNode::Function(function) if function.generator) {
        let reason = OxcDiagnostic::error("A call of a generator gives an iterator, and not what it returns");
        return Err(Failure::Unsupported(vec![reason]));
    }

    let mut env = Environment::from_template_and_buffers(allocator, template, &mut EnvironmentBuffers::default());
    env.fn_type = ReactFunctionType::Other;
    // The mode in which upstream goes on after syntax that it cannot write back
    env.output_mode = OutputMode::Lint;

    let hir = graph(function, scope, &mut env)?;
    if let Some(fault) = find_ssa_fault(&hir, &env) {
        return Err(Failure::Broken(vec![OxcDiagnostic::error(fault)]));
    }
    let (definitions, objects) = definitions(&hir, &env);
    let mut written = Written::default();
    for id in sources(&definitions, objects) {
        match definitions.get(&id) {
            Some(Definition::Property { name, .. }) => written.properties.insert(name),
            _ => written.values.insert(id),
        };
    }
    Ok(Function {
        hir,
        definitions,
        written,
    })
}

/// Runs the passes on a function.
fn graph<'a>(
    function: &FunctionNode<'_, 'a>,
    scope: &ScopeResolver<'_>,
    env: &mut Environment<'a>,
) -> Result<HirFunction<'a>, Failure> {
    let mut hir = lower(function, scope, env)?;
    if env.has_errors() {
        return Err(env.take_errors().into_iter().collect::<Vec<_>>().into());
    }
    prune_maybe_throws(&mut hir, env)?;
    merge_consecutive_blocks(&mut hir, &mut env.functions, env.allocator)?;
    check(&hir, env)?;
    enter_ssa(&mut hir, env)?;
    eliminate_redundant_phi(&mut hir, env);
    check(&hir, env)?;
    constant_propagation(&mut hir, env)?;
    check(&hir, env)?;
    if env.has_errors() {
        return Err(env.take_errors().into_iter().collect::<Vec<_>>().into());
    }
    Ok(hir)
}

/// Checks what the later passes and [`Function::origins`] rely on, so that a fault in the graph gives no result instead of
/// a wrong one. That each value has one definition, which comes before its uses, is what `find_ssa_fault` checks.
fn check(hir: &HirFunction<'_>, env: &Environment<'_>) -> Result<(), OxcDiagnostic> {
    assert_consistent_identifiers(hir, &env.identifiers)?;
    assert_terminal_successors_exist(hir)?;
    assert_terminal_preds_exist(hir)
}

/// Finds what defines each value, and the objects that a property is set or deleted of. The functions inside are read
/// too, as they can write to an object of this one: they use its values, and no two of their own are the same.
///
/// A value that is not in the result is one that [`Function::origins`] does not follow: a variable that a closure captures
/// and somebody writes (`StoreContext`) has no single definition even in SSA form.
fn definitions<'a>(
    outer: &HirFunction<'a>,
    env: &Environment<'a>,
) -> (FxHashMap<IdentifierId, Definition<'a>>, Vec<IdentifierId>) {
    let mut definitions = FxHashMap::default();
    let mut objects = vec![];
    for (index, param) in outer.params.iter().enumerate() {
        if let ParamPattern::Place(place) = param {
            definitions.insert(place.identifier, Definition::Param(index));
        }
    }
    for (index, instruction) in outer.instructions.iter().enumerate() {
        definitions.insert(instruction.lvalue.identifier, Definition::Instruction(index));
    }
    let mut pending = vec![outer];
    while let Some(hir) = pending.pop() {
        for block in hir.body.blocks.values() {
            for phi in &block.phis {
                let operands = phi.operands.values().map(|operand| operand.identifier).collect();
                definitions.insert(phi.place.identifier, Definition::Phi(operands));
            }
            for id in &block.instructions {
                let instruction = &hir.instructions[id.index()];
                let result = instruction.lvalue.identifier;
                match &instruction.value {
                    InstructionValue::LoadLocal { place: value, .. }
                    | InstructionValue::TypeCastExpression { value, .. } => {
                        definitions.insert(result, Definition::Copy(value.identifier));
                    }
                    InstructionValue::StoreLocal { lvalue, value, .. } => {
                        definitions.insert(result, Definition::Copy(value.identifier));
                        definitions.insert(lvalue.place.identifier, Definition::Copy(value.identifier));
                    }
                    InstructionValue::DeclareLocal { lvalue, .. } if lvalue.kind == InstructionKind::Let => {
                        definitions.insert(lvalue.place.identifier, Definition::Undefined);
                    }
                    InstructionValue::Destructure { lvalue, value, .. } => {
                        if let Pattern::Object(pattern) = &lvalue.pattern {
                            define_properties(&mut definitions, &pattern.properties, value.identifier);
                        }
                    }
                    InstructionValue::PropertyLoad {
                        object,
                        property: PropertyLiteral::String(name),
                        ..
                    } => {
                        let object = object.identifier;
                        let name = name.as_str();
                        definitions.insert(result, Definition::Property { object, name });
                    }
                    InstructionValue::PropertyStore { object, .. }
                    | InstructionValue::PropertyDelete { object, .. }
                    | InstructionValue::ComputedStore { object, .. }
                    | InstructionValue::ComputedDelete { object, .. } => objects.push(object.identifier),
                    InstructionValue::FunctionExpression { lowered_func, .. }
                    | InstructionValue::ObjectMethod { lowered_func, .. } => {
                        pending.push(&env.functions[lowered_func.func]);
                    }
                    _ => {}
                }
            }
        }
    }
    (definitions, objects)
}

/// Follows values back through copies and joined branches, to those that something else makes, in the order of the source
/// as far as the graph keeps it. Each is visited once, so the work is bounded by the size of the function, whatever the
/// number of paths.
fn sources(
    definitions: &FxHashMap<IdentifierId, Definition<'_>>,
    from: impl IntoIterator<Item = IdentifierId>,
) -> Vec<IdentifierId> {
    let mut sources = vec![];
    let mut seen = FxHashSet::default();
    let mut pending: Vec<_> = from.into_iter().collect();
    pending.reverse();
    while let Some(id) = pending.pop() {
        if !seen.insert(id) {
            continue;
        }
        match definitions.get(&id) {
            Some(Definition::Copy(value)) => pending.push(*value),
            Some(Definition::Phi(operands)) => pending.extend(operands.iter().rev()),
            _ => sources.push(id),
        }
    }
    sources
}

fn define_properties<'a>(
    definitions: &mut FxHashMap<IdentifierId, Definition<'a>>,
    properties: &[ObjectPropertyOrSpread<'a>],
    object: IdentifierId,
) {
    // What `...rest` leaves out, as long as every key is known: the lowering refuses a computed one so far
    let mut taken = Some(vec![]);
    for property in properties {
        match property {
            ObjectPropertyOrSpread::Property(property) => match property.key {
                ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. } => {
                    definitions.insert(
                        property.place.identifier,
                        Definition::Property {
                            object,
                            name: name.as_str(),
                        },
                    );
                    if let Some(taken) = &mut taken {
                        taken.push(name.as_str());
                    }
                }
                ObjectPropertyKey::Computed { .. } => taken = None,
            },
            ObjectPropertyOrSpread::Spread(rest) => {
                if let Some(taken) = &taken {
                    definitions.insert(
                        rest.place.identifier,
                        Definition::Rest {
                            object,
                            taken: taken.clone(),
                        },
                    );
                }
            }
        }
    }
}

impl<'a> Function<'a> {
    /// What the function can return: the origins of the value of each `return`, and `undefined` when its end is reached.
    /// For an `async` function, that is what a renderer gets that waits for it.
    pub fn returned(&self) -> Vec<Origin<'a>> {
        self.trace(self.hir.body.blocks.values().filter_map(|block| match &block.terminal {
            Terminal::Return { value, .. } => Some(value.identifier),
            _ => None,
        }))
    }

    /// What can make `value`, in the order of the source as far as the graph keeps it, each origin once.
    pub fn origins(&self, value: Value) -> Vec<Origin<'a>> {
        self.trace([value.0])
    }

    fn trace(&self, from: impl IntoIterator<Item = IdentifierId>) -> Vec<Origin<'a>> {
        let mut origins = vec![];
        for id in sources(&self.definitions, from) {
            let origin = self.origin(id);
            if !origins.contains(&origin) {
                origins.push(origin);
            }
        }
        origins
    }

    /// What makes a value that is neither a copy nor a choice of others.
    fn origin(&self, id: IdentifierId) -> Origin<'a> {
        if self.written.values.contains(&id) {
            return Origin::Unknown;
        }
        match self.definitions.get(&id) {
            Some(Definition::Instruction(index)) => self.result(*index),
            Some(Definition::Param(index)) => Origin::Param(*index),
            Some(Definition::Property { object, name }) if !self.written.properties.contains(name) => {
                Origin::Property {
                    object: Value(*object),
                    name,
                }
            }
            Some(Definition::Rest { object, taken }) => Origin::Rest {
                object: Value(*object),
                taken: taken.clone(),
            },
            Some(Definition::Undefined) => Origin::Literal(Literal::Undefined),
            _ => Origin::Unknown,
        }
    }

    fn result(&self, index: usize) -> Origin<'a> {
        let instruction = &self.hir.instructions[index];
        match &instruction.value {
            InstructionValue::Primitive { value, .. } => match value {
                PrimitiveValue::String(text) => text
                    .as_str()
                    .map_or(Origin::Unknown, |text| Origin::Literal(Literal::String(text))),
                PrimitiveValue::Boolean(value) => Origin::Literal(Literal::Boolean(*value)),
                PrimitiveValue::Null => Origin::Literal(Literal::Null),
                PrimitiveValue::Undefined => Origin::Literal(Literal::Undefined),
                PrimitiveValue::Number(_) | PrimitiveValue::BigInt { .. } => Origin::Unknown,
            },
            InstructionValue::JSXText { value, .. } => value
                .as_str()
                .map_or(Origin::Unknown, |text| Origin::Literal(Literal::String(text))),
            InstructionValue::JsxFragment { children, .. } => {
                Origin::Fragment(children.iter().map(|child| Value(child.identifier)).collect())
            }
            InstructionValue::JsxExpression {
                tag, props, children, ..
            } => Origin::Element(Element {
                tag: match tag {
                    JsxTag::Builtin(tag) => Tag::Name(tag.name.as_str()),
                    JsxTag::Place(place) => Tag::Value(Value(place.identifier)),
                },
                attributes: props
                    .iter()
                    .map(|prop| match prop {
                        JsxAttribute::Attribute { name, place, .. } => Attribute::Named {
                            name: name.as_str(),
                            value: Value(place.identifier),
                        },
                        JsxAttribute::SpreadAttribute { argument, .. } => Attribute::Spread(Value(argument.identifier)),
                    })
                    .collect(),
                children: children.iter().flatten().map(|child| Value(child.identifier)).collect(),
                span: instruction.span,
            }),
            _ => Origin::Unknown,
        }
    }
}

#[cfg(test)]
pub mod tests {
    use oxc_parser::Source;
    use oxc_semantic::SemanticBuilder;
    use oxc_span::SourceType;

    use super::*;

    /// Gives `run` the graph of the first function of `source`, to be broken.
    pub fn with_graph<R>(source: &str, run: impl FnOnce(&mut HirFunction<'_>, &Environment<'_>) -> R) -> R {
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
        let shared = Allocator::default();
        let template = CompiledEnvironmentTemplate::for_file(EnvironmentConfig::default(), &shared, false);
        let memory = Allocator::default();
        let mut env = Environment::from_template_and_buffers(&memory, &template, &mut EnvironmentBuffers::default());
        env.fn_type = ReactFunctionType::Other;
        env.output_mode = OutputMode::Lint;
        let mut hir = graph(&function, &ScopeResolver::new(&semantic), &mut env).expect("the function is supported");
        run(&mut hir, &env)
    }
}
