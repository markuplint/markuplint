pub mod constant_propagation;
pub mod merge_consecutive_blocks;
pub mod prune_maybe_throws;

pub use constant_propagation::constant_propagation;
pub use prune_maybe_throws::prune_maybe_throws;
