use std::cell::{Cell, RefCell};
use std::collections::{BTreeMap, BTreeSet};

use markuplint_module_resolver::{FileSystem, PnpPackage, Resolver};

/// The path that is expected to be found.
#[expect(clippy::unnecessary_wraps, reason = "it is compared with a path that can be missing")]
pub fn some(path: &str) -> Option<String> {
    Some(path.to_owned())
}

/// A file system in the memory with its resolver.
#[derive(Default)]
pub struct Files {
    texts: RefCell<BTreeMap<String, String>>,
    /// Each path as it was given, by the key of it
    names: RefCell<BTreeMap<String, String>>,
    links: RefCell<BTreeMap<String, String>>,
    plug_and_play: RefCell<BTreeMap<String, String>>,
    is_case_insensitive: bool,
    pub asked: RefCell<Vec<String>>,
    panics: Cell<bool>,
    pub resolver: Resolver,
}

impl Files {
    pub fn new(files: &[(&str, &str)]) -> Self {
        let made = Self::default();
        made.add(files);
        made
    }

    pub fn of_windows(files: &[(&str, &str)]) -> Self {
        let made = Self {
            is_case_insensitive: true,
            ..Self::default()
        };
        made.add(files);
        made
    }

    pub fn add(&self, files: &[(&str, &str)]) {
        for (path, text) in files {
            self.texts.borrow_mut().insert(self.key(path), (*text).to_owned());
            self.names.borrow_mut().insert(self.key(path), (*path).to_owned());
        }
    }

    pub fn link(&self, path: &str, to: &str) {
        self.links.borrow_mut().insert(path.to_owned(), to.to_owned());
    }

    pub fn add_by_pnp(&self, package: &str, directory: &str) {
        let packages = &mut *self.plug_and_play.borrow_mut();
        packages.insert(package.to_owned(), directory.to_owned());
    }

    /// Moves what is in a directory.
    pub fn rename(&self, from: &str, to: &str) {
        let files = std::mem::take(&mut *self.texts.borrow_mut());
        let moved = files.into_iter().map(|(path, text)| match path.strip_prefix(from) {
            Some(rest) => (format!("{to}{rest}"), text),
            None => (path, text),
        });
        self.texts.borrow_mut().extend(moved);
    }

    pub fn panic_from_now(&self) {
        self.panics.set(true);
    }

    pub fn resolve(&self, importer: &str, specifier: &str) -> Option<String> {
        self.resolver.resolve(self, importer, specifier).file
    }

    pub fn configs(&self, importer: &str, specifier: &str) -> Vec<String> {
        self.resolver.resolve(self, importer, specifier).configs
    }

    pub fn is_package(&self, importer: &str, specifier: &str) -> bool {
        self.resolver.is_package_specifier(self, importer, specifier).is_package
    }

    fn key(&self, path: &str) -> String {
        if self.is_case_insensitive {
            path.to_lowercase()
        } else {
            path.to_owned()
        }
    }

    fn real(&self, path: &str) -> String {
        let mut path = path.to_owned();
        for _ in 0..8 {
            let links = self.links.borrow();
            let link = links.iter().find_map(|(link, to)| {
                let rest = path.strip_prefix(link.as_str())?;
                (rest.is_empty() || rest.starts_with('/')).then(|| format!("{to}{rest}"))
            });
            match link {
                Some(real) => path = real,
                None => break,
            }
        }
        path
    }

    fn ask(&self, question: &str, path: &str) {
        assert!(!self.panics.get(), "the file system does not work");
        assert!(!path.contains('\\'), "{path} has a separator of Windows");
        self.asked.borrow_mut().push(format!("{question} {path}"));
    }
}

impl FileSystem for Files {
    /// Of a pattern, it knows only one that is a text at the start, with its `/` escaped.
    fn replace(&self, pattern: &str, _: &str, text: &str, replacement: &str) -> Option<String> {
        let start = pattern.strip_prefix('^')?.replace(r"\/", "/");
        Some(format!("{replacement}{}", text.strip_prefix(&start)?))
    }

    fn is_file(&self, path: &str) -> bool {
        self.ask("is_file", path);
        self.texts.borrow().contains_key(&self.key(&self.real(path)))
    }

    fn is_directory(&self, path: &str) -> bool {
        self.ask("is_directory", path);
        let start = format!("{}/", self.key(&self.real(path)).trim_end_matches('/'));
        let (files, links) = (self.texts.borrow(), self.links.borrow());
        files.keys().chain(links.keys()).any(|path| path.starts_with(&start))
    }

    fn read_file(&self, path: &str) -> Option<String> {
        self.ask("read_file", path);
        self.texts.borrow().get(&self.key(&self.real(path))).cloned()
    }

    fn real_path(&self, path: &str) -> Option<String> {
        self.ask("real_path", path);
        let real = self.real(path);
        let name = self.names.borrow().get(&self.key(&real)).cloned();
        Some(name.unwrap_or(real))
    }

    fn is_case_sensitive(&self) -> bool {
        !self.is_case_insensitive
    }

    fn find_by_pnp(&self, package: &str, directory: &str) -> PnpPackage {
        self.ask("find_by_pnp", &format!("{package} {directory}"));
        let packages = self.plug_and_play.borrow();
        if packages.is_empty() {
            return PnpPackage::NotGoverned;
        }
        let found = packages.get(package).cloned();
        found.map_or(PnpPackage::NotFound, PnpPackage::Found)
    }
}

/// The questions that were asked more than once.
pub fn repeated(asked: &[String]) -> Vec<&String> {
    let mut seen = BTreeSet::new();
    asked.iter().filter(|question| !seen.insert(*question)).collect()
}
