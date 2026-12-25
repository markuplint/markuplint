use oxc_react_compiler::react_compiler_hir::{
    HirFunction, IdentifierId, Instruction, InstructionValue, Place,
    environment::Environment,
    visitors::{each_instruction_lvalue, each_instruction_operand, each_terminal_operand, each_terminal_successor},
};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::graph::{Graph, Position, place_of};

/// Checks the graph of `outermost` and of the functions in it, and says what is wrong with it, if anything is:
///
/// - The blocks agree on which one leads to which, and each phi has a value for every block that leads to it.
/// - In SSA form, each value has one definition, and each use comes after it on every path. For a function in another one,
///   the path goes on from where that one makes it.
///
/// Two kinds of variables have no definition. One of `StoreContext` keeps its identity for all its writes
/// ([`crate::captures`]). One that is used where it cannot have a value yet (`a; let a;`) keeps the identity that it had
/// before SSA form.
pub fn check_ssa(outermost: &HirFunction<'_>, env: &Environment<'_>) -> Result<(), String> {
    let mut bodies = vec![Body {
        hir: outermost,
        graph: Graph::new(outermost),
        made: None,
    }];
    let mut definitions = FxHashMap::default();
    let mut index = 0;
    while index < bodies.len() {
        let Body { hir, graph, .. } = &bodies[index];
        check_edges(hir)?;
        let mut define =
            |place: &Place, position: Position| match definitions.insert(place.identifier, (index, position)) {
                Some(_) => Err(format!("value {} has two definitions", place.identifier.index())),
                None => Ok(()),
            };
        // The name of a function expression is one of its values too, inside of it
        for place in hir.self_binding.iter().chain(hir.params.iter().map(place_of)) {
            define(place, (graph.index(hir.body.entry), 0))?;
        }
        let mut made = vec![];
        for block in hir.body.blocks.values() {
            let block_index = graph.index(block.id);
            for phi in &block.phis {
                define(&phi.place, (block_index, 0))?;
            }
            for (at, id) in block.instructions.iter().enumerate() {
                let position = (block_index, at + 1);
                let instruction = &hir.instructions[id.index()];
                for place in defined_by(instruction) {
                    define(&place, position)?;
                }
                if let InstructionValue::FunctionExpression { lowered_func, .. }
                | InstructionValue::ObjectMethod { lowered_func, .. } = &instruction.value
                {
                    made.push((lowered_func.func, position));
                }
            }
        }
        for (function, position) in made {
            let hir = &env.functions[function];
            bodies.push(Body {
                hir,
                graph: Graph::new(hir),
                made: Some((index, position)),
            });
        }
        index += 1;
    }
    let values = Values {
        env,
        bodies,
        definitions,
    };
    (0..values.bodies.len()).try_for_each(|body| values.check_uses_in(body))
}

fn defined_by(instruction: &Instruction<'_>) -> impl Iterator<Item = Place> {
    let has_context_variable = matches!(
        instruction.value,
        InstructionValue::DeclareContext { .. }
            | InstructionValue::StoreContext { .. }
            | InstructionValue::PrefixUpdateContext { .. }
            | InstructionValue::PostfixUpdateContext { .. }
    );
    // The result of the instruction comes first
    each_instruction_lvalue(instruction)
        .into_iter()
        .take(if has_context_variable { 1 } else { usize::MAX })
}

fn check_edges(hir: &HirFunction<'_>) -> Result<(), String> {
    let blocks = &hir.body.blocks;
    let mut edges = FxHashSet::default();
    for block in blocks.values() {
        for next in each_terminal_successor(&block.terminal) {
            edges.insert((block.id, next));
        }
    }
    let mut known = 0;
    for block in blocks.values() {
        known += block.preds.len();
        if let Some(pred) = block.preds.iter().find(|pred| !edges.contains(&(**pred, block.id))) {
            return Err(format!("block {} does not lead to {}", pred.index(), block.id.index()));
        }
        for phi in &block.phis {
            if phi.operands.len() != block.preds.len() || phi.operands.keys().any(|pred| !block.preds.contains(pred)) {
                return Err(format!(
                    "a phi of block {} does not have a value for each block that leads to it",
                    block.id.index()
                ));
            }
        }
    }
    if known == edges.len() {
        Ok(())
    } else {
        Err("a block does not know of one that leads to it".to_owned())
    }
}

/// The function that is checked, or one in it.
struct Body<'h, 'a> {
    hir: &'h HirFunction<'a>,
    graph: Graph,
    /// The function that makes it, by its index, and where.
    made: Option<(usize, Position)>,
}

struct Values<'h, 'a> {
    env: &'h Environment<'a>,
    bodies: Vec<Body<'h, 'a>>,
    /// The function in which each value is defined, by its index, and where.
    definitions: FxHashMap<IdentifierId, (usize, Position)>,
}

impl Values<'_, '_> {
    fn check_uses_in(&self, body: usize) -> Result<(), String> {
        let Body { hir, graph, .. } = &self.bodies[body];
        for block in hir.body.blocks.values() {
            let index = graph.index(block.id);
            for phi in &block.phis {
                for (pred, operand) in &phi.operands {
                    self.check_use(operand, body, (graph.index(*pred), usize::MAX))?;
                }
            }
            for (at, id) in block.instructions.iter().enumerate() {
                for operand in each_instruction_operand(&hir.instructions[id.index()], self.env) {
                    self.check_use(&operand, body, (index, at + 1))?;
                }
            }
            for operand in each_terminal_operand(&block.terminal) {
                self.check_use(&operand, body, (index, usize::MAX))?;
            }
        }
        Ok(())
    }

    fn check_use(&self, place: &Place, mut body: usize, mut position: Position) -> Result<(), String> {
        let id = place.identifier;
        let Some(&(defined_in, definition)) = self.definitions.get(&id) else {
            let identifier = &self.env.identifiers[id];
            let is_variable = identifier.name.is_some() && identifier.declaration_id.index() == id.index();
            return if is_variable {
                Ok(())
            } else {
                Err(format!("value {} has no definition", id.index()))
            };
        };
        while body != defined_in {
            (body, position) = self.bodies[body]
                .made
                .ok_or_else(|| format!("value {} is one of another function", id.index()))?;
        }
        if self.bodies[body].graph.always_after(position, definition) {
            Ok(())
        } else {
            Err(format!("value {} is used before its definition", id.index()))
        }
    }
}

#[cfg(test)]
mod tests {
    use oxc_react_compiler::react_compiler_hir::{
        BlockId, HirFunction, InstructionValue, Terminal, environment::Environment,
    };

    use super::check_ssa;
    use crate::analysis::tests::with_graph;

    const BRANCH: &str = "function A(p) { let x; if (p.a) { x = p.b; } else { x = p.c; } return x; }";

    /// The fault of a graph after `change`, without the number of the value or the block.
    fn fault(source: &str, change: impl FnOnce(&mut HirFunction<'_>)) -> Option<String> {
        fault_with(source, |hir, _| change(hir))
    }

    fn fault_with(
        source: &str,
        change: impl for<'a> FnOnce(&mut HirFunction<'a>, &mut Environment<'a>),
    ) -> Option<String> {
        with_graph(source, |hir, env| {
            assert_eq!(check_ssa(hir, env), Ok(()));
            change(hir, env);
            let fault = check_ssa(hir, env).err()?;
            Some(fault.replace(|c: char| c.is_ascii_digit(), ""))
        })
    }

    /// The two blocks that lead to the phi of [`BRANCH`].
    fn branches(hir: &HirFunction<'_>) -> [BlockId; 2] {
        let phi = hir.body.blocks.values().find_map(|block| block.phis.first()).unwrap();
        phi.operands.keys().copied().collect::<Vec<_>>().try_into().unwrap()
    }

    #[test]
    fn goes_by_the_edges_and_not_by_the_order_of_the_blocks() {
        let fault = fault(
            "function A(p) { if (p.a) { const x = p.b; if (x) return x; } }",
            |hir| {
                let blocks: Vec<_> = hir.body.blocks.drain(..).collect();
                for (id, block) in blocks.into_iter().rev() {
                    hir.body.blocks.insert(id, block);
                }
            },
        );
        assert_eq!(fault, None);
    }

    #[test]
    fn finds_a_value_with_two_definitions() {
        let fault = fault(BRANCH, |hir| {
            let block = hir.body.blocks.values_mut().next().unwrap();
            let first = block.instructions[0];
            block.instructions.push(first);
        });
        assert_eq!(fault.as_deref(), Some("value  has two definitions"));
    }

    #[test]
    fn finds_a_value_that_is_used_before_its_definition() {
        let fault = fault(BRANCH, |hir| {
            hir.body.blocks.values_mut().next().unwrap().instructions.reverse();
        });
        assert_eq!(fault.as_deref(), Some("value  is used before its definition"));
    }

    #[test]
    fn finds_a_value_that_an_unknown_one_is_made_of_before_its_definition() {
        let fault = fault("function* A(p) { yield p.a; }", |hir| {
            let opaque = hir
                .instructions
                .iter_mut()
                .find_map(|instruction| match &mut instruction.value {
                    InstructionValue::Opaque { operands, .. } => Some((instruction.lvalue, operands)),
                    _ => None,
                });
            let (result, operands) = opaque.unwrap();
            operands[0] = result;
        });
        assert_eq!(fault.as_deref(), Some("value  is used before its definition"));
    }

    #[test]
    fn finds_a_fault_in_a_function_inside() {
        let fault = fault_with("function A(p) { return () => p.a; }", |_, env| {
            let inside = env.functions.iter_mut().next().unwrap();
            inside.body.blocks.values_mut().next().unwrap().instructions.reverse();
        });
        assert_eq!(fault.as_deref(), Some("value  is used before its definition"));
    }

    #[test]
    fn finds_a_value_without_a_definition() {
        let fault = fault(BRANCH, |hir| {
            hir.body.blocks.values_mut().next().unwrap().instructions.clear();
        });
        assert_eq!(fault.as_deref(), Some("value  has no definition"));
    }

    #[test]
    fn finds_a_variable_with_its_name_but_without_a_definition() {
        let fault = fault(BRANCH, |hir| {
            let block = hir
                .body
                .blocks
                .values_mut()
                .find(|block| !block.phis.is_empty())
                .unwrap();
            block.phis.clear();
        });
        assert_eq!(fault.as_deref(), Some("value  has no definition"));
    }

    #[test]
    fn finds_an_edge_that_only_one_of_its_blocks_knows() {
        let after = |change: fn(&mut HirFunction<'_>, BlockId)| {
            fault(BRANCH, |hir| {
                let [left, _] = branches(hir);
                change(hir, left);
            })
        };
        let without = after(|hir, left| hir.body.blocks.get_mut(&left).unwrap().preds.clear());
        assert_eq!(
            without.as_deref(),
            Some("a block does not know of one that leads to it")
        );
        let with_another = after(|hir, left| _ = hir.body.blocks.get_mut(&left).unwrap().preds.insert(left));
        assert_eq!(with_another.as_deref(), Some("block  does not lead to "));
    }

    #[test]
    fn finds_a_phi_without_a_value_for_a_block_that_leads_to_it() {
        let fault = fault(BRANCH, |hir| {
            let [left, _] = branches(hir);
            let block = hir
                .body
                .blocks
                .values_mut()
                .find(|block| !block.phis.is_empty())
                .unwrap();
            let value = block.phis[0].operands.shift_remove(&left).unwrap();
            // The number of values alone does not show it
            block.phis[0].operands.insert(block.id, value);
        });
        assert_eq!(
            fault.as_deref(),
            Some("a phi of block  does not have a value for each block that leads to it")
        );
    }

    #[test]
    fn finds_a_value_of_one_branch_that_a_phi_takes_from_the_other() {
        let fault = fault(BRANCH, |hir| {
            let [left, right] = branches(hir);
            let block = hir
                .body
                .blocks
                .values_mut()
                .find(|block| !block.phis.is_empty())
                .unwrap();
            let operands = &mut block.phis[0].operands;
            let value = operands[&left].identifier;
            operands.get_mut(&right).unwrap().identifier = value;
        });
        assert_eq!(fault.as_deref(), Some("value  is used before its definition"));
    }

    #[test]
    fn finds_a_value_of_one_branch_that_is_returned_after_the_branches() {
        let fault = fault(BRANCH, |hir| {
            let [left, _] = branches(hir);
            let block = hir
                .body
                .blocks
                .values_mut()
                .find(|block| !block.phis.is_empty())
                .unwrap();
            let of_a_branch = block.phis[0].operands[&left].identifier;
            let Terminal::Return { value, .. } = &mut block.terminal else {
                panic!("the function returns after the branches");
            };
            value.identifier = of_a_branch;
        });
        assert_eq!(fault.as_deref(), Some("value  is used before its definition"));
    }
}
