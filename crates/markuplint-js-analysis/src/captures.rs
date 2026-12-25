use std::mem::{replace, take};

use oxc_allocator::ArenaVec;
use oxc_react_compiler::{
    FxIndexMap,
    react_compiler_hir::{
        BlockId, EvaluationOrder, FunctionId, HirFunction, IdentifierId, Instruction, InstructionId, InstructionKind,
        InstructionValue, LValue, ParamPattern, Place, SpreadPattern, environment::Environment,
        visitors::each_instruction_operand,
    },
    react_compiler_lowering::create_temporary_place,
    react_compiler_ssa::enter_ssa::placeholder_function,
};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::graph::{Graph, place_of};

/// How many blocks and writes to look at for the variables of one function. A variable that is not decided by then is taken
/// for one that is written later: the functions that read it get all its values, which can be too many and never too few. A
/// large function of an application takes some thousands.
const MAX_STEPS: usize = 1_000_000;

/// Makes the variables that a function shares with the functions in it right for SSA form.
///
/// The lowering treats each variable as if it belonged to the function that uses it. In SSA form, a function inside then sees
/// the value that the variable has where that function is made. That is right when the variable has its value by then and
/// never gets another one. Any other variable is read through one without SSA form (`StoreContext`, `LoadContext`), which can
/// hold each of the values that are written to it:
///
/// - A variable that only its own function writes keeps its SSA form there. Its values are written to a second variable as
///   well, for the functions in it to read.
/// - One that another function writes has no SSA form anywhere, as nothing says when that happens.
///
/// Upstream decides this on the syntax tree, for a whole variable: one that is assigned after its declaration and read in
/// another function is of the second kind.
///
/// Returns what is wrong with the graph when it is not one that the lowering makes.
pub fn resolve_captures<'a>(hir: &mut HirFunction<'a>, env: &mut Environment<'a>) -> Result<(), String> {
    if env.functions.is_empty() {
        return Ok(());
    }
    let (bodies, variables) = find_variables(hir, env);
    let plan = plan(hir, env, &bodies, &variables)?;
    if plan.shared.is_empty() && plan.copies.is_empty() {
        return Ok(());
    }
    rewrite(hir, env, 0, &plan)?;
    for (index, body) in bodies.iter().enumerate() {
        if let Some(id) = body.function {
            let mut hir = replace(&mut env.functions[id], placeholder_function(env.allocator));
            rewrite(&mut hir, env, index, &plan)?;
            env.functions[id] = hir;
        }
    }
    Ok(())
}

/// A block, and the index of an instruction in it as [`crate::graph::Position`] has it.
type Site = (BlockId, usize);

/// The function that is analysed, or one in it.
struct Body {
    /// Nothing for the outermost one.
    function: Option<FunctionId>,
    /// The function that makes it, by its index, and where.
    made: Option<(usize, Site)>,
}

struct Write {
    /// The function that does it, by its index.
    body: usize,
    site: Site,
    /// Whether it makes the variable. In a loop, that is a new one each time.
    declares: bool,
}

#[derive(Default)]
struct Variable {
    /// In the order of the blocks.
    writes: Vec<Write>,
    /// The functions that read it, by their index.
    readers: Vec<usize>,
}

impl Variable {
    /// Whether a function reads or writes what another one writes. Nothing writes to the name of a function expression.
    fn is_shared(&self) -> bool {
        let mut bodies = self.writes.iter().map(|write| write.body);
        bodies
            .next()
            .is_some_and(|first| bodies.chain(self.readers.iter().copied()).any(|body| body != first))
    }

    /// The function that declares it, unless another one writes it.
    fn only_writer(&self) -> Option<usize> {
        let declared_in = self.writes.iter().find(|write| write.declares)?.body;
        self.writes
            .iter()
            .all(|write| write.body == declared_in)
            .then_some(declared_in)
    }
}

/// Finds the functions, each after the one that makes it, and the variables of all of them.
fn find_variables(
    outermost: &HirFunction<'_>,
    env: &Environment<'_>,
) -> (Vec<Body>, FxIndexMap<IdentifierId, Variable>) {
    let mut bodies = vec![Body {
        function: None,
        made: None,
    }];
    let mut variables: FxIndexMap<IdentifierId, Variable> = FxIndexMap::default();
    let mut body = 0;
    while body < bodies.len() {
        let hir = bodies[body].function.map_or(outermost, |id| &env.functions[id]);
        let mut write = |place: &Place, site, kind| {
            let variable = variables.entry(place.identifier).or_default();
            let declares = match kind {
                InstructionKind::Reassign => false,
                // With the name of a parameter, a `var` or another function, it is one more value of that variable
                InstructionKind::Function => variable.writes.is_empty(),
                _ => true,
            };
            variable.writes.push(Write { body, site, declares });
        };
        for place in hir.params.iter().map(place_of) {
            write(place, (hir.body.entry, 0), InstructionKind::Let);
        }
        for block in hir.body.blocks.values() {
            for (index, id) in block.instructions.iter().enumerate() {
                let site = (block.id, index + 1);
                match &hir.instructions[id.index()].value {
                    InstructionValue::DeclareLocal { lvalue, .. } | InstructionValue::StoreLocal { lvalue, .. } => {
                        write(&lvalue.place, site, lvalue.kind);
                    }
                    InstructionValue::PrefixUpdateLocal { lvalue, .. }
                    | InstructionValue::PostfixUpdateLocal { lvalue, .. } => {
                        write(lvalue, site, InstructionKind::Reassign);
                    }
                    InstructionValue::FunctionExpression { lowered_func, .. }
                    | InstructionValue::ObjectMethod { lowered_func, .. } => bodies.push(Body {
                        function: Some(lowered_func.func),
                        made: Some((body, site)),
                    }),
                    _ => {}
                }
            }
        }
        for block in hir.body.blocks.values() {
            for id in &block.instructions {
                if let InstructionValue::LoadLocal { place, .. } = &hir.instructions[id.index()].value {
                    let readers = &mut variables.entry(place.identifier).or_default().readers;
                    if readers.last() != Some(&body) {
                        readers.push(body);
                    }
                }
            }
        }
        body += 1;
    }
    (bodies, variables)
}

/// What to do with the variables that more than one function has to do with.
#[derive(Default)]
struct Plan {
    /// Those without SSA form.
    shared: FxHashSet<IdentifierId>,
    /// The second variable of those that keep it.
    copies: FxHashMap<IdentifierId, IdentifierId>,
    /// The functions that read the second one, by their index.
    readers: FxHashSet<(usize, IdentifierId)>,
}

fn plan(
    outermost: &HirFunction<'_>,
    env: &mut Environment<'_>,
    bodies: &[Body],
    variables: &FxIndexMap<IdentifierId, Variable>,
) -> Result<Plan, String> {
    let mut plan = Plan::default();
    let mut graphs: FxHashMap<usize, Graph> = FxHashMap::default();
    let mut steps = MAX_STEPS;
    for (&id, variable) in variables {
        if !variable.is_shared() {
            continue;
        }
        let Some(writer) = variable.only_writer() else {
            plan.shared.insert(id);
            continue;
        };
        let graph = &*graphs
            .entry(writer)
            .or_insert_with(|| Graph::new(bodies[writer].function.map_or(outermost, |id| &env.functions[id])));
        let history = History::new(graph, &variable.writes, &mut steps);
        // The functions that the writer makes itself, with whether the variable is settled where it does
        let mut settled: FxHashMap<usize, bool> = FxHashMap::default();
        for &reader in variable.readers.iter().filter(|&&reader| reader != writer) {
            let (function, site) = made_by(bodies, writer, reader)
                .ok_or_else(|| format!("a function reads variable {}, which is not one around it", id.index()))?;
            let is_settled = settled
                .entry(function)
                .or_insert_with(|| history.is_settled_at(site, &mut steps));
            if !*is_settled {
                plan.readers.insert((reader, id));
            }
        }
        if settled.values().any(|is_settled| !is_settled) {
            let copy = another(id, env);
            plan.copies.insert(id, copy);
        }
    }
    Ok(plan)
}

/// The function around `body`, or `body` itself, that `maker` makes, and where.
fn made_by(bodies: &[Body], maker: usize, mut body: usize) -> Option<(usize, Site)> {
    loop {
        let (made_in, site) = bodies[body].made?;
        if made_in == maker {
            return Some((body, site));
        }
        body = made_in;
    }
}

/// An identifier like `id`.
fn another(id: IdentifierId, env: &mut Environment<'_>) -> IdentifierId {
    let new = env.next_identifier_id();
    let (name, span) = (env.identifiers[id].name, env.identifiers[id].span);
    env.identifiers[new].name = name;
    env.identifiers[new].span = span;
    new
}

/// The writes of one variable in the graph of the function that does them all.
struct History<'w> {
    graph: &'w Graph,
    writes: &'w [Write],
    /// The last write in each block that has one.
    last_in: FxHashMap<usize, usize>,
    /// The blocks after which the variable can be assigned before it is declared again.
    assigned_after: FxHashSet<usize>,
}

impl<'w> History<'w> {
    fn new(graph: &'w Graph, writes: &'w [Write], steps: &mut usize) -> Self {
        let mut last_in = FxHashMap::default();
        // The blocks that assign the variable before they declare it
        let mut pending = vec![];
        for write in writes {
            let (block, index) = write.site;
            let block = graph.index(block);
            if last_in.insert(block, index).is_none() && !write.declares {
                pending.push(block);
            }
        }
        let mut assigned_after = FxHashSet::default();
        while *steps > 0
            && let Some(block) = pending.pop()
        {
            for &pred in graph.preds(block) {
                *steps = steps.saturating_sub(1);
                if assigned_after.insert(pred) && !last_in.contains_key(&pred) {
                    pending.push(pred);
                }
            }
        }
        Self {
            graph,
            writes,
            last_in,
            assigned_after,
        }
    }

    /// Whether the variable has a value at `site`, and keeps it.
    fn is_settled_at(&self, site: Site, steps: &mut usize) -> bool {
        if *steps == 0 {
            return false;
        }
        *steps = steps.saturating_sub(self.writes.len());
        let position = |(block, index): Site| (self.graph.index(block), index);
        let (block, index) = position(site);
        let is_assigned_later =
            self.last_in.get(&block).is_some_and(|last| *last > index) || self.assigned_after.contains(&block);
        !is_assigned_later
            && self
                .writes
                .iter()
                .any(|write| self.graph.always_after((block, index), position(write.site)))
    }
}

/// Does in one function what `plan` says.
fn rewrite<'a>(hir: &mut HirFunction<'a>, env: &mut Environment<'a>, body: usize, plan: &Plan) -> Result<(), String> {
    let allocator = env.allocator;
    let mut at_the_start = vec![];
    for param in &mut hir.params {
        let (ParamPattern::Place(place) | ParamPattern::Spread(SpreadPattern { place, .. })) = param;
        let variable = *place;
        let copy = if plan.shared.contains(&variable.identifier) {
            place.identifier = another(variable.identifier, env);
            variable
        } else if let Some(&identifier) = plan.copies.get(&variable.identifier) {
            Place { identifier, ..variable }
        } else {
            continue;
        };
        at_the_start.push((0, store(copy, InstructionKind::Let, *place)));
    }

    for block in hir.body.blocks.values_mut() {
        // What to add to the block, each after a number of its instructions
        let mut additions = if block.id == hir.body.entry {
            take(&mut at_the_start)
        } else {
            vec![]
        };
        for (index, id) in block.instructions.iter().enumerate() {
            if let Some(addition) = rewrite_instruction(&mut hir.instructions[id.index()], env, body, plan)? {
                additions.push((index + 1, addition));
            }
        }
        if additions.is_empty() {
            continue;
        }
        let mut instructions = ArenaVec::with_capacity_in(block.instructions.len() + additions.len(), &allocator);
        let mut rest = block.instructions.iter().copied();
        let mut taken = 0;
        for (after, value) in additions {
            instructions.extend(rest.by_ref().take(after - taken));
            taken = after;
            let span = value.span().copied();
            instructions.push(InstructionId::from_usize(hir.instructions.len()));
            hir.instructions.push(Instruction {
                id: EvaluationOrder::UNSET,
                lvalue: create_temporary_place(env, span),
                value,
                span,
                effects: None,
            });
        }
        instructions.extend(rest);
        block.instructions = instructions;
    }
    Ok(())
}

fn store<'a>(place: Place, kind: InstructionKind, value: Place) -> InstructionValue<'a> {
    InstructionValue::StoreContext {
        lvalue: LValue { place, kind },
        value,
        span: place.span,
    }
}

/// Returns what has to come after the instruction.
fn rewrite_instruction<'a>(
    instruction: &mut Instruction<'a>,
    env: &Environment<'a>,
    body: usize,
    plan: &Plan,
) -> Result<Option<InstructionValue<'a>>, String> {
    let is_shared = |place: &Place| plan.shared.contains(&place.identifier);
    let reads_copy = |place: &Place| plan.readers.contains(&(body, place.identifier));
    let copy = |place: &Place| {
        let identifier = *plan.copies.get(&place.identifier)?;
        Some(Place { identifier, ..*place })
    };
    let (value, addition) = match instruction.value {
        InstructionValue::LoadLocal { place, span } => {
            let place = if is_shared(&place) {
                place
            } else if reads_copy(&place)
                && let Some(copy) = copy(&place)
            {
                copy
            } else {
                return Ok(None);
            };
            let is_compound_assignment_result = false;
            let value = InstructionValue::LoadContext {
                place,
                span,
                is_compound_assignment_result,
            };
            (Some(value), None)
        }
        InstructionValue::DeclareLocal { lvalue, span } => {
            let declare = |place| InstructionValue::DeclareContext {
                lvalue: LValue { place, ..lvalue },
                span,
            };
            if is_shared(&lvalue.place) {
                (Some(declare(lvalue.place)), None)
            } else {
                (None, copy(&lvalue.place).map(declare))
            }
        }
        InstructionValue::StoreLocal { lvalue, value, .. } => {
            if is_shared(&lvalue.place) {
                (Some(store(lvalue.place, lvalue.kind, value)), None)
            } else {
                (None, copy(&lvalue.place).map(|copy| store(copy, lvalue.kind, value)))
            }
        }
        InstructionValue::PrefixUpdateLocal {
            lvalue,
            operation,
            value,
            span,
        } if is_shared(&lvalue) => {
            let value = InstructionValue::PrefixUpdateContext {
                lvalue,
                operation,
                value,
                span,
            };
            (Some(value), None)
        }
        InstructionValue::PostfixUpdateLocal {
            lvalue,
            operation,
            value,
            span,
        } if is_shared(&lvalue) => {
            let value = InstructionValue::PostfixUpdateContext {
                lvalue,
                operation,
                value,
                span,
            };
            (Some(value), None)
        }
        InstructionValue::PrefixUpdateLocal { lvalue, .. } | InstructionValue::PostfixUpdateLocal { lvalue, .. } => {
            let store = |copy| store(copy, InstructionKind::Reassign, lvalue);
            (None, copy(&lvalue).map(store))
        }
        _ => {
            let read = each_instruction_operand(instruction, env)
                .into_iter()
                .find(|operand| is_shared(operand) || reads_copy(operand));
            return read.map_or(Ok(None), |operand| {
                Err(format!(
                    "variable {} is used without a load",
                    operand.identifier.index()
                ))
            });
        }
    };
    if let Some(value) = value {
        instruction.value = value;
    }
    Ok(addition)
}

#[cfg(test)]
mod tests {
    use oxc_react_compiler::react_compiler_hir::{IdentifierName, InstructionValue};

    use super::resolve_captures;
    use crate::analysis::tests::{with_graph, with_graph_after};

    /// Whether the reads of `x` in a function inside of the one with this body (and the parameter `p`) are those of a
    /// variable without SSA form, each time that this changes.
    fn reads_the_variable(body: &str) -> Vec<bool> {
        let mut reads = reads_of_the_variable(body);
        reads.dedup();
        reads
    }

    fn reads_of_the_variable(body: &str) -> Vec<bool> {
        with_graph(&format!("function A(p) {{ {body} }}"), |_, env| {
            let instructions = env.functions.iter().flat_map(|function| &function.instructions);
            instructions
                .filter_map(|instruction| {
                    let (place, is_variable) = match &instruction.value {
                        InstructionValue::LoadLocal { place, .. } => (place, false),
                        InstructionValue::LoadContext { place, .. } => (place, true),
                        _ => return None,
                    };
                    let name = env.identifiers[place.identifier].name?;
                    matches!(name, IdentifierName::Named(name) if name == "x").then_some(is_variable)
                })
                .collect()
        })
    }

    #[test]
    fn gives_a_function_the_value_that_a_variable_keeps() {
        for body in [
            "const x = p.a; return () => x;",
            "let x; x = p.a; return () => x;",
            "let x = p.a; if (p.b) x = p.c; return () => x;",
            "let x = p.a; while (p.b()) x = p.c; return () => x;",
            "const x = p.a; return () => () => x;",
            "const { a: [x] } = p; return { b() { return x; } };",
            "return (x) => () => x;",
            "return function x() { p.f(x); return () => x; };",
            "function x() {} return () => x;",
            "class x {} return () => x;",
            "enum x {} return () => x;",
            "for (const x of p.a) p.f(() => x);",
            "for (;;) { let x = p.a; x = p.b; p.f(() => x); }",
            "for (;;) { let x = p.a; if (p.b) x = p.c; p.f(() => x); }",
            "try { p.f(); } catch (x) { return () => x; }",
            "p.f(() => x); for (const x of p.a); var x;",
        ] {
            assert_eq!(reads_the_variable(body), [false], "{body}");
        }
    }

    #[test]
    fn gives_a_function_the_variable_when_it_can_change_after_that() {
        for body in [
            "let x = p.a; const f = () => x; x = p.b; return f;",
            "let x = p.a; const f = () => () => x; x = p.b; return f;",
            "let x = p.a; const f = () => x; if (p.b) x = p.c; return f;",
            "let x = p.a; while (p.b(() => x)) x = p.c;",
            "for (let x = 0; p.f(() => x); x++);",
            "let x = 0; const f = () => x; x++; return f;",
            "let x = p.a; const f = () => x; [x] = p.b; return f;",
            "let x = p.a; const f = () => x; for (x of p.b); return f;",
            // One variable for the whole function, not one for each time
            "for (;;) { var x = p.a; p.f(() => x); }",
            "for (var x of p.a) p.f(() => x);",
        ] {
            assert_eq!(reads_the_variable(body), [true], "{body}");
        }
    }

    #[test]
    fn gives_a_function_the_variable_when_it_has_no_value_yet() {
        for body in [
            "const f = () => x; const x = p.a; return f;",
            "function f() { return x; } const x = p.a; return f;",
            "if (p.a) { var f = () => x; } const x = p.b; return f;",
            "for (;;) { p.f(() => x); const x = p.a; }",
            // Its declaration is never reached, so that the graph does not have it
            "p.f(() => { x = p.a; return () => x; }); return p; let x;",
        ] {
            assert_eq!(reads_the_variable(body), [true], "{body}");
        }
    }

    #[test]
    fn gives_every_function_the_variable_when_one_of_them_writes_to_it() {
        assert_eq!(
            reads_the_variable("let x = p.a; const f = () => x, g = () => { x = p.b; }, h = () => x; return f;"),
            [true]
        );
    }

    #[test]
    fn finds_a_variable_that_an_instruction_takes_without_a_load() {
        let source = "function A(p) { let x = p.a; p.f(() => { x; x; }); x = p.b; }";
        with_graph_after(&[], source, |hir, env| {
            let inside = env.functions.iter_mut().next().unwrap();
            let InstructionValue::LoadLocal { place: value, span } = inside.instructions[1].value else {
                panic!("the function loads the variable twice");
            };
            inside.instructions[1].value = InstructionValue::Await { value, span };
            let fault = resolve_captures(hir, env).unwrap_err();
            assert!(fault.ends_with("is used without a load"), "{fault}");
        });
    }

    #[test]
    fn gives_a_function_the_variable_when_there_is_too_much_to_look_at() {
        let each = |part: &dyn Fn(usize) -> String| (0..2000).map(part).collect::<Vec<_>>().concat();
        // Each write is looked at for each function
        let reads = reads_the_variable(&format!(
            "let x; {} {}",
            "x = p.a;".repeat(1000),
            "p.f(() => x);".repeat(2000)
        ));
        assert_eq!(reads, [false, true]);

        // Each block is looked at for each variable
        assert_eq!(
            reads_the_variable(&format!(
                "{} {} {} {} const x = p.a; return () => x;",
                each(&|i| format!("let v{i};")),
                "if (p.a);".repeat(1000),
                each(&|i| format!("v{i} = p.a;")),
                each(&|i| format!("p.f(() => v{i});")),
            )),
            [true]
        );
    }

    #[test]
    fn decides_for_each_function_by_the_place_that_makes_it() {
        assert_eq!(
            reads_the_variable("let x = p.a; const f = () => x; x = p.b; const g = () => x; return [f, g];"),
            [true, false]
        );
    }
}
