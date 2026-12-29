use oxc_react_compiler::react_compiler_hir::{
    BlockId, HirFunction, ParamPattern, Place, SpreadPattern, visitors::each_terminal_successor,
};
use rustc_hash::FxHashMap;

/// A place in a graph: the index of a block, and that of an instruction in it. What is there when the block starts comes
/// before its first instruction, which has the index 1.
pub type Position = (usize, usize);

/// Where a function has the value of a parameter, or of `...rest`.
pub fn place_of(param: &ParamPattern) -> &Place {
    let (ParamPattern::Place(place) | ParamPattern::Spread(SpreadPattern { place, .. })) = param;
    place
}

/// The control flow of a function. A block goes by its index in reverse postorder, with those that nothing leads to last.
pub struct Graph {
    index_of: FxHashMap<BlockId, usize>,
    preds: Vec<Vec<usize>>,
    dominators: Dominators,
}

impl Graph {
    pub fn new(hir: &HirFunction<'_>) -> Self {
        let blocks = &hir.body.blocks;
        let mut index_of = FxHashMap::default();
        for (index, id) in reverse_postorder(hir).into_iter().enumerate() {
            index_of.insert(id, index);
        }
        for id in blocks.keys() {
            let next = index_of.len();
            index_of.entry(*id).or_insert(next);
        }
        let mut preds = vec![vec![]; blocks.len()];
        for block in blocks.values() {
            let leading: &mut Vec<usize> = &mut preds[index_of[&block.id]];
            leading.extend(block.preds.iter().filter_map(|pred| index_of.get(pred)));
            leading.sort_unstable();
        }
        let dominators = Dominators::new(&preds);
        Self {
            index_of,
            preds,
            dominators,
        }
    }

    pub fn index(&self, block: BlockId) -> usize {
        self.index_of[&block]
    }

    pub fn preds(&self, block: usize) -> &[usize] {
        &self.preds[block]
    }

    /// The block that every path to `block` goes through last before it. The entry has none.
    pub fn dominator(&self, block: usize) -> Option<usize> {
        self.dominators.immediate[block].filter(|&dominator| dominator != block)
    }

    /// Whether every path to `position` goes through `earlier`.
    pub fn always_after(&self, position: Position, earlier: Position) -> bool {
        if earlier.0 == position.0 {
            earlier.1 < position.1
        } else {
            self.dominators.dominates(earlier.0, position.0)
        }
    }
}

/// The blocks that the entry leads to, each before those that it leads to, but for the way back in a loop.
fn reverse_postorder(hir: &HirFunction<'_>) -> Vec<BlockId> {
    let blocks = &hir.body.blocks;
    let mut order = vec![];
    let mut seen = rustc_hash::FxHashSet::default();
    seen.insert(hir.body.entry);
    let mut pending = vec![(hir.body.entry, false)];
    while let Some((id, is_done)) = pending.pop() {
        if is_done {
            order.push(id);
            continue;
        }
        pending.push((id, true));
        if let Some(block) = blocks.get(&id) {
            for next in each_terminal_successor(&block.terminal) {
                if blocks.contains_key(&next) && seen.insert(next) {
                    pending.push((next, false));
                }
            }
        }
    }
    order.reverse();
    order
}

/// The dominator tree of a graph: a block dominates another one when every path from the entry to that goes through it.
///
/// It is not the one of the passes, although they have one: `enter_ssa` uses that, and [`crate::ssa`] checks with this one
/// what `enter_ssa` did.
struct Dominators {
    /// When a walk of the tree comes to each block. It then goes through those that the block dominates before any other.
    /// The entry has 0, and so do the blocks that it does not lead to, which are not in the tree.
    entered: Vec<usize>,
    /// How many blocks each one dominates, itself included.
    size: Vec<usize>,
    /// See [`immediate_dominators`].
    immediate: Vec<Option<usize>>,
}

impl Dominators {
    /// `preds` is in reverse postorder.
    fn new(preds: &[Vec<usize>]) -> Self {
        let immediate = immediate_dominators(preds);
        let mut size = vec![1; preds.len()];
        for block in (1..preds.len()).rev() {
            if let Some(parent) = immediate[block] {
                size[parent] += size[block];
            }
        }
        let mut entered = vec![0; preds.len()];
        let mut next = vec![1; preds.len()];
        for block in 1..preds.len() {
            if let Some(parent) = immediate[block] {
                entered[block] = next[parent];
                next[parent] += size[block];
                next[block] = entered[block] + 1;
            }
        }
        Self {
            entered,
            size,
            immediate,
        }
    }

    fn dominates(&self, dominator: usize, block: usize) -> bool {
        let (from, at) = (self.entered[dominator], self.entered[block]);
        dominator == block || (from < at && at - from < self.size[dominator])
    }
}

/// The immediate dominator of each block, by the algorithm of Cooper, Harvey and Kennedy ("A Simple, Fast Dominance
/// Algorithm"). The blocks are in reverse postorder; the first one is the entry.
///
/// The blocks that lead to one are sorted, and taken from the last: when they are a chain, as the `break`s of a loop and the
/// calls in a `try` are, the way up from each is then short. In another order, the time grows with the square of them.
fn immediate_dominators(preds: &[Vec<usize>]) -> Vec<Option<usize>> {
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
                .rev()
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

#[cfg(test)]
mod tests {
    use super::{Dominators, immediate_dominators};

    #[test]
    fn finds_the_dominators_of_a_branch_and_a_loop() {
        // 0 → 1 → {2, 3} → 4 → 1, 4 → 5, and nothing → 6
        let preds = [vec![], vec![0, 4], vec![1], vec![1], vec![2, 3], vec![4], vec![]];

        assert_eq!(
            immediate_dominators(&preds),
            [Some(0), Some(0), Some(1), Some(1), Some(1), Some(4), None]
        );
        let dominators = Dominators::new(&preds);
        let dominated = |by| {
            (0..preds.len())
                .filter(|&block| dominators.dominates(by, block))
                .collect::<Vec<_>>()
        };
        assert_eq!(dominated(0), [0, 1, 2, 3, 4, 5]);
        assert_eq!(dominated(1), [1, 2, 3, 4, 5]);
        assert_eq!(dominated(2), [2]);
        assert_eq!(dominated(3), [3]);
        assert_eq!(dominated(4), [4, 5]);
        assert_eq!(dominated(5), [5]);
        assert_eq!(dominated(6), [6]);
    }

    #[test]
    fn finds_the_dominators_of_a_loop_with_two_ways_in() {
        // 0 → {1, 2}, 1 → 4, 2 → 3, 3 → 4, 4 → 3
        let preds = [vec![], vec![0], vec![0], vec![2, 4], vec![1, 3]];

        assert_eq!(immediate_dominators(&preds), [Some(0); 5]);
    }
}
