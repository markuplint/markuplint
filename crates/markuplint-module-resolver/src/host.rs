use std::cell::RefCell;
use std::rc::Rc;

use rustc_hash::FxHashMap;

use crate::aliases::Pattern;
use crate::json::{self, Object};
use crate::paths;

/// What the resolver asks of a file system. Every path is absolute and has `/` between the names, on Windows too.
///
/// Nothing is asked twice until [`crate::Resolver::clear`], so that a host can record each question with its answer. The
/// exceptions are [`is_case_sensitive`](FileSystem::is_case_sensitive), [`is_file`](FileSystem::is_file) of an importer that
/// was not there, and [`replace`](FileSystem::replace), which is not about the file system.
///
/// There is no way to give back a failure: for the resolver, what cannot be looked at is not there. A host that must not lose a
/// failure keeps it, looks for it after each call of the resolver, and clears the resolver then.
pub trait FileSystem {
    fn is_file(&self, path: &str) -> bool;

    fn is_directory(&self, path: &str) -> bool;

    /// The text of a file, or nothing when it cannot be read.
    fn read_file(&self, path: &str) -> Option<String>;

    /// The path without symbolic links, or nothing when there is none.
    fn real_path(&self, path: &str) -> Option<String>;

    /// Whether two names that differ only in their case are two files.
    fn is_case_sensitive(&self) -> bool;

    /// Where Yarn Plug'n'Play has a package, for the modules in a directory.
    fn find_by_pnp(&self, _package: &str, _directory: &str) -> PnpPackage {
        PnpPackage::NotGoverned
    }

    /// `text.replace(new RegExp(pattern, flags), replacement)` of JavaScript, or nothing when the text does not match, or
    /// when the pattern is not a valid regular expression. The host does this, because this crate has no engine for the regular
    /// expressions of JavaScript.
    fn replace(&self, pattern: &str, flags: &str, text: &str, replacement: &str) -> Option<String>;
}

/// What Yarn Plug'n'Play says of a package.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PnpPackage {
    /// Plug'n'Play has no say in the directory: packages are looked for in `node_modules`.
    NotGoverned,
    NotFound,
    /// The directory of the package.
    Found(String),
}

type Answers<T> = RefCell<FxHashMap<String, T>>;

/// The answers of the file system so far.
#[derive(Default)]
pub struct Memory {
    is_file: Answers<bool>,
    is_directory: Answers<bool>,
    real_paths: Answers<String>,
    packages: Answers<Option<Rc<Object>>>,
    configs: Answers<Option<Rc<json::Read>>>,
    /// By the directory, with a line break and the package after it.
    by_pnp: Answers<PnpPackage>,
}

fn remember<T: Clone>(answers: &Answers<T>, key: &str, ask: impl FnOnce() -> T) -> T {
    if let Some(answer) = answers.borrow().get(key) {
        return answer.clone();
    }
    let answer = ask();
    answers.borrow_mut().insert(key.to_owned(), answer.clone());
    answer
}

/// One name for a directory, whether a separator is at its end or not.
fn without_end(directory: &str) -> &str {
    let is_root = paths::root_length(directory) == directory.len();
    if is_root {
        directory
    } else {
        paths::without_trailing_separator(directory)
    }
}

/// A file system that is asked only for what is not known.
pub struct Host<'a> {
    files: &'a dyn FileSystem,
    memory: &'a Memory,
    pub is_case_sensitive: bool,
}

impl<'a> Host<'a> {
    pub fn new(files: &'a dyn FileSystem, memory: &'a Memory) -> Self {
        Self {
            files,
            memory,
            is_case_sensitive: files.is_case_sensitive(),
        }
    }

    pub fn is_file(&self, path: &str) -> bool {
        remember(&self.memory.is_file, path, || self.files.is_file(path))
    }

    /// [`Self::is_file`] for a file that may have been made since it was not there.
    pub fn is_file_by_now(&self, path: &str) -> bool {
        if self.memory.is_file.borrow().get(path) == Some(&false) {
            self.memory.is_file.borrow_mut().remove(path);
        }
        self.is_file(path)
    }

    pub fn is_directory(&self, path: &str) -> bool {
        let path = without_end(path);
        remember(&self.memory.is_directory, path, || self.files.is_directory(path))
    }

    pub fn real_path(&self, path: &str) -> String {
        remember(&self.memory.real_paths, path, || {
            let real = self.files.real_path(path);
            real.map_or_else(|| path.to_owned(), |real| paths::normalize(&real))
        })
    }

    /// The path of a file with its name in the case that it has on the disk, as far as a link does not hide it.
    pub fn path_on_disk(&self, path: &str) -> String {
        if !self.is_case_sensitive {
            let real = self.real_path(path);
            let (name, real) = (paths::base_name(path), paths::base_name(&real));
            if name != real && paths::lower(&name) == paths::lower(&real) {
                return paths::combine(&paths::directory(path), &real);
            }
        }
        path.to_owned()
    }

    /// The `package.json` of a directory.
    pub fn package(&self, directory: &str) -> Option<Rc<Object>> {
        let directory = without_end(directory);
        remember(&self.memory.packages, directory, || {
            let path = paths::combine(directory, "package.json");
            (self.is_directory(directory) && self.is_file(&path)).then(|| {
                let text = self.files.read_file(&path).unwrap_or_default();
                Rc::new(json::read_package(&text))
            })
        })
    }

    pub fn replace(&self, find: &Pattern, text: &str, replacement: &str) -> Option<String> {
        self.files.replace(&find.source, &find.flags, text, replacement)
    }

    /// The text of a file that is kept by what is made of it, and not here.
    pub fn text(&self, path: &str) -> Option<String> {
        self.files.read_file(path)
    }

    /// A config file, or nothing when it cannot be read or has an error of the syntax.
    pub fn config(&self, path: &str) -> Option<Rc<json::Read>> {
        remember(&self.memory.configs, path, || {
            let text = self.files.read_file(path)?;
            json::read_config(&text).map(Rc::new)
        })
    }

    pub fn find_by_pnp(&self, package: &str, directory: &str) -> PnpPackage {
        remember(&self.memory.by_pnp, &format!("{directory}\n{package}"), || {
            self.files.find_by_pnp(package, directory)
        })
    }

    /// A path to compare with others.
    pub fn key(&self, path: &str) -> String {
        if self.is_case_sensitive {
            path.to_owned()
        } else {
            paths::lower(path)
        }
    }
}
