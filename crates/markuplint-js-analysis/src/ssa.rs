use oxc_react_compiler::react_compiler_hir::{
    BlockId, HirFunction, IdentifierId, InstructionValue, ParamPattern, SpreadPattern,
    environment::Environment,
    visitors::{each_instruction_lvalue, each_instruction_operand, each_terminal_operand},
};
use rustc_hash::{FxHashMap, FxHashSet};

/// A place in the graph: the index of the block, and that of the instruction in it.
type Position = (usize, usize);

/// Says what breaks the SSA form of `hir`, if anything does: each value has one definition, and each use comes after it on
/// every path. The upstream passes assert only the first half, for the results of instructions.
///
/// A variable that a closure captures and somebody writes keeps one identity for all its writes, so it is left out.
pub fn find_ssa_fault(hir: &HirFunction<'_>, env: &Environment<'_>) -> Option<String> {
    let blocks: Vec<_> = hir.body.blocks.values().collect();
    let index_of: FxHashMap<BlockId, usize> = blocks
        .iter()
        .enumerate()
        .map(|(index, block)| (block.id, index))
        .collect();
    let context = context_variables(hir);

    let mut definitions: FxHashMap<IdentifierId, Position> = FxHashMap::default();
    let mut twice = None;
    let mut define = |id: IdentifierId, position: Position| {
        if !context.contains(&id) && definitions.insert(id, position).is_some() {
            twice.get_or_insert(id);
        }
    };
    for param in &hir.params {
        let (ParamPattern::Place(place) | ParamPattern::Spread(SpreadPattern { place, .. })) = param;
        define(place.identifier, (0, 0));
    }
    // The name of a function expression, inside of it
    if let Some(place) = &hir.self_binding {
        define(place.identifier, (0, 0));
    }
    for (block_index, block) in blocks.iter().enumerate() {
        for phi in &block.phis {
            define(phi.place.identifier, (block_index, 0));
        }
        for (index, id) in block.instructions.iter().enumerate() {
            for place in each_instruction_lvalue(&hir.instructions[id.index()]) {
                define(place.identifier, (block_index, index + 1));
            }
        }
    }
    if let Some(id) = twice {
        return Some(format!("value {} has two definitions", id.index()));
    }

    let dominators = dominators(
        &blocks
            .iter()
            .map(|block| {
                block
                    .preds
                    .iter()
                    .filter_map(|pred| index_of.get(pred).copied())
                    .collect()
            })
            .collect::<Vec<_>>(),
    );
    let reaches = |id: IdentifierId, (block, index): Position| {
        if context.contains(&id) {
            return true;
        }
        let Some(&(from, at)) = definitions.get(&id) else {
            return false;
        };
        if from == block {
            at <= index
        } else {
            dominates(&dominators, from, block)
        }
    };
    for (block_index, block) in blocks.iter().enumerate() {
        for phi in &block.phis {
            for (pred, operand) in &phi.operands {
                if !block.preds.contains(pred) {
                    return Some(format!(
                        "a phi of block {} has an operand for a block that does not lead to it",
                        block.id.index()
                    ));
                }
                if !reaches(operand.identifier, (index_of[pred], usize::MAX)) {
                    return Some(format!("value {} does not reach a phi", operand.identifier.index()));
                }
            }
        }
        for (index, id) in block.instructions.iter().enumerate() {
            for operand in each_instruction_operand(&hir.instructions[id.index()], env) {
                if !reaches(operand.identifier, (block_index, index)) {
                    return Some(format!(
                        "value {} is used before its definition",
                        operand.identifier.index()
                    ));
                }
            }
        }
        for operand in each_terminal_operand(&block.terminal) {
            if !reaches(operand.identifier, (block_index, usize::MAX)) {
                return Some(format!(
                    "value {} does not reach the end of a block",
                    operand.identifier.index()
                ));
            }
        }
    }
    None
}

fn context_variables(hir: &HirFunction<'_>) -> FxHashSet<IdentifierId> {
    let mut variables: FxHashSet<_> = hir.context.iter().map(|place| place.identifier).collect();
    for block in hir.body.blocks.values() {
        for id in &block.instructions {
            match &hir.instructions[id.index()].value {
                InstructionValue::DeclareContext { lvalue, .. } | InstructionValue::StoreContext { lvalue, .. } => {
                    variables.insert(lvalue.place.identifier);
                }
                InstructionValue::PrefixUpdateContext { lvalue, .. }
                | InstructionValue::PostfixUpdateContext { lvalue, .. } => {
                    variables.insert(lvalue.identifier);
                }
                _ => {}
            }
        }
    }
    variables
}

/// The immediate dominator of each block, by the algorithm of Cooper, Harvey and Kennedy ("A Simple, Fast Dominance
/// Algorithm"). The blocks are in reverse postorder, as the passes keep them; the first one is the entry.
fn dominators(preds: &[Vec<usize>]) -> Vec<Option<usize>> {
    let mut immediate = vec![None; preds.len()];
    if let Some(entry) = immediate.first_mut() {
        *entry = Some(0);
    }
    let mut changed = true;
    while changed {
        changed = false;
        for block in 1..preds.len() {
            let new = preds[block]
                .iter()
                .copied()
                .filter(|&pred| immediate[pred].is_some())
                .reduce(|mut a, mut b| {
                    while a != b {
                        while a > b {
                            a = immediate[a].expect("a block with a dominator has a chain of them up to the entry");
                        }
                        while b > a {
                            b = immediate[b].expect("a block with a dominator has a chain of them up to the entry");
                        }
                    }
                    a
                });
            if immediate[block] != new {
                immediate[block] = new;
                changed = true;
            }
        }
    }
    immediate
}

fn dominates(immediate: &[Option<usize>], dominator: usize, mut block: usize) -> bool {
    while block > dominator {
        match immediate[block] {
            Some(next) => block = next,
            None => return false,
        }
    }
    block == dominator
}

#[cfg(test)]
mod tests {
    use oxc_react_compiler::react_compiler_hir::{BlockId, HirFunction, Terminal};

    use super::{dominates, dominators, find_ssa_fault};
    use crate::function::tests::with_graph;

    const BRANCH: &str = "function A(p) { let x; if (p.a) { x = p.b; } else { x = p.c; } return x; }";

    /// The fault of a graph after `change`, without the number of the value or the block.
    fn fault(source: &str, change: impl FnOnce(&mut HirFunction<'_>)) -> Option<String> {
        with_graph(source, |hir, env| {
            assert_eq!(find_ssa_fault(hir, env), None);
            change(hir);
            find_ssa_fault(hir, env).map(|fault| fault.replace(|c: char| c.is_ascii_digit(), ""))
        })
    }

    /// The two blocks that lead to the phi of [`BRANCH`].
    fn branches(hir: &HirFunction<'_>) -> [BlockId; 2] {
        let phi = hir.body.blocks.values().find_map(|block| block.phis.first()).unwrap();
        phi.operands.keys().copied().collect::<Vec<_>>().try_into().unwrap()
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
    fn finds_a_phi_with_an_operand_for_a_block_that_does_not_lead_to_it() {
        let fault = fault(BRANCH, |hir| {
            let [left, _] = branches(hir);
            let block = hir
                .body
                .blocks
                .values_mut()
                .find(|block| !block.phis.is_empty())
                .unwrap();
            block.preds.shift_remove(&left);
        });
        assert_eq!(
            fault.as_deref(),
            Some("a phi of block  has an operand for a block that does not lead to it")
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
        assert_eq!(fault.as_deref(), Some("value  does not reach a phi"));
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
        assert_eq!(fault.as_deref(), Some("value  does not reach the end of a block"));
    }

    #[test]
    fn finds_the_dominators_of_a_branch_and_a_loop() {
        // 0 → 1 → {2, 3} → 4 → 1, 4 → 5
        let immediate = dominators(&[vec![], vec![0, 4], vec![1], vec![1], vec![2, 3], vec![4]]);

        assert_eq!(immediate, [Some(0), Some(0), Some(1), Some(1), Some(1), Some(4)]);
        assert!(dominates(&immediate, 1, 5));
        assert!(!dominates(&immediate, 2, 4));
        assert!(!dominates(&immediate, 3, 2));
    }
}
