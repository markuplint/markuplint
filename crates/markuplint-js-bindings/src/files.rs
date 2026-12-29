//! The file system that JavaScript gives to the resolution of modules.
//!
//! JavaScript answers for it, and not `std::fs`: it records what a result depends on, it knows the archives of Yarn
//! Plug'n'Play, and the module of WebAssembly has no file system.

use markuplint_module_resolver::{FileSystem, PnpPackage};

/// What JavaScript is asked. The other side is `packages/@markuplint/js-native/src/index.ts`.
#[derive(Clone, Copy)]
#[repr(u32)]
pub enum Question {
    IsFile,
    IsDirectory,
    ReadFile,
    RealPath,
    /// Where a package is for the modules in a directory. The path is that of the directory, with a line break and the
    /// name of the package after it. The answer is empty when there is no such package, and nothing when Plug'n'Play has no
    /// say in it.
    FindPackage,
}

/// The file system, as a function that answers each [`Question`] about a path with a text or with nothing.
pub struct Files<Ask> {
    pub ask: Ask,
    pub is_case_sensitive: bool,
}

impl<Ask: Fn(Question, &str) -> Option<String>> FileSystem for Files<Ask> {
    fn is_file(&self, path: &str) -> bool {
        (self.ask)(Question::IsFile, path).is_some()
    }

    fn is_directory(&self, path: &str) -> bool {
        (self.ask)(Question::IsDirectory, path).is_some()
    }

    fn read_file(&self, path: &str) -> Option<String> {
        (self.ask)(Question::ReadFile, path)
    }

    fn real_path(&self, path: &str) -> Option<String> {
        (self.ask)(Question::RealPath, path)
    }

    fn is_case_sensitive(&self) -> bool {
        self.is_case_sensitive
    }

    fn find_by_pnp(&self, package: &str, directory: &str) -> PnpPackage {
        match (self.ask)(Question::FindPackage, &format!("{directory}\n{package}")) {
            None => PnpPackage::NotGoverned,
            Some(path) if path.is_empty() => PnpPackage::NotFound,
            Some(path) => PnpPackage::Found(path),
        }
    }
}
