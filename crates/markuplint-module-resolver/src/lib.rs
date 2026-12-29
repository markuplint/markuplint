//! Finds the file that an import names, as the TypeScript compiler does.
//!
//! It gives the file that `ts.resolveModuleName()` of TypeScript gives (`versions.rs` has the version) with the options of the
//! `tsconfig.json` or `jsconfig.json` that governs the importer. That can be a declaration (`.d.ts`): what a package shows to TypeScript, and not
//! what a bundler or Node.js would load, is wanted by `packages/@markuplint/pretenders`. The resolver of Oxc follows the types
//! for `moduleResolution: "bundler"` only.
//!
//! What is added to the compiler:
//!
//! - TypeScript does not know `.vue`, `.svelte` and `.astro`. When it finds nothing, a relative specifier, and one that `paths`
//!   or `baseUrl` leads to a path, is looked for by its name and by a list of extensions.
//! - A config file with `references` need not have the options that apply to the importer: those of the referenced project that
//!   the importer belongs to are used, of the one in the nearest directory when there is more than one. The compiler is started
//!   for one project, and does not choose.
//! - The nearest of `tsconfig.json` and `jsconfig.json` governs, and the first of the two in one directory.
//!
//! A mapping that leads out of the project is followed, as the compiler does. An alias that only a bundler knows (Vite's
//! `resolve.alias`) is not.

mod config;
mod host;
mod json;
mod module;
mod options;
mod paths;
mod pattern;
mod project;
mod versions;

use std::cell::RefCell;
use std::cmp::Reverse;
use std::rc::Rc;

use rustc_hash::FxHashMap;

use config::{Config, Content};
pub use host::{FileSystem, PnpPackage};
use host::{Host, Memory};
use module::Lookup;
use options::{ModuleResolution, Options};

/// What a path can have at its end, when TypeScript finds nothing at it.
const FALLBACK_EXTENSIONS: [&str; 10] = [
    "", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".vue", ".svelte", ".astro",
];
const FALLBACK_INDEXES: [&str; 9] = [
    "index.tsx",
    "index.ts",
    "index.jsx",
    "index.js",
    "index.mjs",
    "index.cjs",
    "index.vue",
    "index.svelte",
    "index.astro",
];

/// The file of an import.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Resolution {
    pub file: Option<String>,
    /// The config files that say so: the one that governs the importer, those of the projects that it references, and what these
    /// extend. Another file can come of a change of one, or of a file that is made later, which is not told here. Those in
    /// `node_modules` are left out.
    pub configs: Vec<String>,
}

/// Whether a specifier is that of a package.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackageJudgement {
    pub is_package: bool,
    /// As [`Resolution::configs`]. There are none when the form of the specifier tells it.
    pub configs: Vec<String>,
}

/// Finds the files of imports, and keeps what it has found and read.
///
/// It does not notice a change on the disk: it is to be cleared then. The file system is given to each call, and has to be the
/// same one as long as the resolver is not cleared.
#[derive(Default)]
pub struct Resolver {
    memory: Memory,
    configs: RefCell<FxHashMap<String, Rc<Config>>>,
    /// By the path of the config file, the directory of the importer and the specifier, with a line break between them
    found: RefCell<FxHashMap<String, Option<String>>>,
}

/// What governs an importer.
#[derive(Default)]
struct Governing {
    /// The path of the config file with what is in it. Nothing without one
    config: Option<(String, Rc<Config>)>,
    /// The projects that the config file references, when none of them has the importer
    others: Vec<Rc<Config>>,
    /// See [`Resolution::configs`]
    files: Vec<String>,
}

impl Governing {
    fn content(&self) -> Option<&Content> {
        self.config.as_ref()?.1.content.as_ref()
    }
}

impl Resolver {
    pub fn new() -> Self {
        Self::default()
    }

    /// Forgets everything.
    pub fn clear(&mut self) {
        *self = Self::default();
    }

    /// The file that a specifier stands for in a module.
    ///
    /// `importer` is the absolute path of the module, on Windows with `/` or `\`. The result has `/`.
    pub fn resolve(&self, files: &dyn FileSystem, importer: &str, specifier: &str) -> Resolution {
        let host = Host::new(files, &self.memory);
        let governing = self.governing(&host, importer);
        let path = governing.config.as_ref().map(|(path, _)| path.as_str());
        let directory = paths::directory(importer);
        let key = [path.unwrap_or_default(), &directory, specifier].join("\n");
        let known = self.found.borrow().get(&key).cloned();
        let file = known.unwrap_or_else(|| {
            let file = find(&host, &governing, &directory, specifier);
            self.found.borrow_mut().insert(key, file.clone());
            file
        });
        Resolution {
            file,
            configs: governing.files,
        }
    }

    /// Whether a specifier that [`resolve`](Self::resolve) finds nothing for can only be a package that is not installed.
    ///
    /// It is one when it has the form of the name of a package (`@/x`, `~/x`, `#x` and `node:x` have not), when no pattern of
    /// `paths` has it, and when there is no `baseUrl`, by which any name can be a path. When the config file references projects
    /// and none of them has the importer, this has to be true of each. The name has to be in lower case, as npm requires it of a
    /// new package: one with an upper case is more likely the alias of a bundler than an old package.
    ///
    /// Such an alias is taken for a package when it has the form of one: `tsc` does not find it either.
    pub fn is_package_specifier(&self, files: &dyn FileSystem, importer: &str, specifier: &str) -> PackageJudgement {
        if !has_form_of_package(specifier) {
            return PackageJudgement {
                is_package: false,
                configs: Vec::new(),
            };
        }
        let governing = self.governing(&Host::new(files, &self.memory), importer);
        let others = governing.others.iter().filter_map(|config| config.content.as_ref());
        let mut contents = governing.content().into_iter().chain(others);
        PackageJudgement {
            is_package: !contents.any(|content| can_be_alias(&content.options, specifier)),
            configs: governing.files,
        }
    }

    fn config(&self, host: &Host, path: &str) -> Rc<Config> {
        if let Some(config) = self.configs.borrow().get(path) {
            return Rc::clone(config);
        }
        let config = Rc::new(config::read(host, path));
        self.configs.borrow_mut().insert(path.to_owned(), Rc::clone(&config));
        config
    }

    fn governing(&self, host: &Host, importer: &str) -> Governing {
        let importer = paths::node_resolve(importer, "");
        let mut governing = Governing::default();
        let Some(path) = nearest_config(host, paths::node_directory(&importer)) else {
            return governing;
        };
        let config = self.config(host, &path);
        governing.add_files(&config);

        // How much of the path of the importer the directory of the project is
        let mut nearest: Option<(usize, String, Rc<Config>)> = None;
        for path in config.content.iter().flat_map(|content| &content.references) {
            let project = self.config(host, path);
            governing.add_files(&project);
            let has_importer = |content: &Content| content.project.has(host, &importer);
            if project.content.as_ref().is_some_and(has_importer) {
                let start = format!("{}/", host.key(paths::node_directory(path)));
                let is_below = host.key(&importer).starts_with(&start);
                let score = if is_below { start.len() } else { 0 };
                if nearest.as_ref().is_none_or(|(best, ..)| score > *best) {
                    nearest = Some((score, path.clone(), project));
                }
            } else {
                governing.others.push(project);
            }
        }
        governing.config = Some(if let Some((_, path, project)) = nearest {
            governing.others.clear();
            (path, project)
        } else {
            (path, config)
        });
        governing
    }
}

impl Governing {
    fn add_files(&mut self, config: &Config) {
        for file in &config.files {
            if !file.contains(paths::NODE_MODULES) && !self.files.contains(file) {
                self.files.push(file.clone());
            }
        }
    }
}

fn nearest_config(host: &Host, directory: &str) -> Option<String> {
    let mut directory = directory;
    loop {
        for name in ["tsconfig.json", "jsconfig.json"] {
            let path = paths::combine(directory, name);
            if host.is_file(&path) {
                return Some(path);
            }
        }
        let parent = paths::node_directory(directory);
        if parent.len() >= directory.len() {
            return None;
        }
        directory = parent;
    }
}

fn find(host: &Host, governing: &Governing, directory: &str, specifier: &str) -> Option<String> {
    let options = governing.content().map_or_else(
        || Options::of_resolution(ModuleResolution::Bundler),
        |content| content.options.clone(),
    );
    let lookup = Lookup::new(host, options.clone());
    lookup.find(specifier, directory).or_else(|| {
        if specifier.starts_with('.') {
            return find_by_name(host, &paths::node_resolve(directory, specifier));
        }
        let by_paths = options.paths.as_ref().and_then(|mappings| {
            let (config, _) = governing.config.as_ref()?;
            let base = (options.base_url.as_deref()).unwrap_or_else(|| paths::node_directory(config));
            find_by_mappings(host, mappings, base, specifier)
        });
        by_paths.or_else(|| {
            let base = options.base_url.as_ref()?;
            find_by_name(host, &paths::node_resolve(base, specifier))
        })
    })
}

/// Follows the mappings of each pattern that has the specifier, an exact one first, and then by the length of what is before
/// the `*`.
fn find_by_mappings(host: &Host, mappings: &[(String, Vec<String>)], base: &str, specifier: &str) -> Option<String> {
    let mut matched: Vec<_> = mappings
        .iter()
        .filter_map(|(pattern, targets)| Some((pattern.find('*'), star_of(pattern, specifier)?, targets)))
        .collect();
    matched.sort_by_key(|(length, ..)| Reverse(length.unwrap_or(usize::MAX)));
    matched.into_iter().find_map(|(length, star, targets)| {
        targets.iter().find_map(|target| {
            let path = if length.is_some() {
                paths::replace_star(target, star, false)
            } else {
                target.clone()
            };
            find_by_name(host, &paths::node_resolve(base, &path))
        })
    })
}

fn find_by_name(host: &Host, path: &str) -> Option<String> {
    let names = FALLBACK_EXTENSIONS.iter().map(|extension| format!("{path}{extension}"));
    let indexes = FALLBACK_INDEXES.iter().map(|index| paths::combine(path, index));
    let file = names.chain(indexes).find(|path| host.is_file(path))?;
    Some(paths::slashes(&file).into_owned())
}

/// What the `*` of a pattern stands for in a specifier, which is nothing for a pattern without one. No value when the pattern
/// does not have the specifier.
fn star_of<'s>(pattern: &str, specifier: &'s str) -> Option<&'s str> {
    match pattern.split_once('*') {
        None => (pattern == specifier).then_some(""),
        Some((prefix, suffix)) => specifier.strip_prefix(prefix)?.strip_suffix(suffix),
    }
}

fn can_be_alias(options: &Options, specifier: &str) -> bool {
    let mut patterns = options.paths.iter().flatten();
    options.base_url.is_some() || patterns.any(|(pattern, _)| star_of(pattern, specifier).is_some())
}

fn has_form_of_package(specifier: &str) -> bool {
    let is_first = |char: char| char.is_ascii_lowercase() || char.is_ascii_digit();
    let is_name =
        |name: &str| name.starts_with(is_first) && name.chars().all(|char| is_first(char) || "._~-".contains(char));
    let mut parts = specifier.split('/');
    let has_name = if specifier.starts_with('@') {
        let scope = parts.next().and_then(|scope| scope.strip_prefix('@'));
        scope.is_some_and(is_name) && parts.next().is_some_and(is_name)
    } else {
        parts.next().is_some_and(is_name)
    };
    let has_line_break = |part: &str| part.contains(['\n', '\r', '\u{2028}', '\u{2029}']);
    has_name && parts.all(|part| part != "." && part != ".." && !has_line_break(part))
}
