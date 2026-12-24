// The files that are taken in are whole, so they have functions that only the passes left out call.
#![allow(dead_code)]

mod diagnostics;
mod options;
pub mod scope;

pub mod react_compiler_hir;
pub mod react_compiler_lowering;
pub mod react_compiler_optimization;
pub mod react_compiler_ssa;
mod react_compiler_utils;

pub use crate::{
    diagnostics::{ErrorCategory, LintDiagnostic},
    react_compiler_hir::environment_config::EnvironmentConfig,
    react_compiler_utils::FxIndexMap,
};
