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
//! - The `resolve.alias` of a Vite config is followed (`vite.rs`), as the compiler knows only `paths`. Of the config of
//!   TypeScript and that of Vite, the one in the nearer directory is asked first, so that the config in the root of a monorepo
//!   does not win over the `paths` of a package in it. In one directory it is that of Vite, by which the project runs: `paths`
//!   can lead to the types of what the alias leads to. Where the first finds no file, the other one is asked. A name with an
//!   alias that leads to no file, or to one that is not known, is not that of the package in `node_modules`.
//!
//! A mapping that leads out of the project is followed, as the compiler does. An alias of another bundler is not known.

mod aliases;
mod config;
mod host;
mod json;
mod module;
mod options;
mod paths;
mod pattern;
mod project;
mod versions;
mod vite;

use std::cell::RefCell;
use std::cmp::Reverse;
use std::rc::Rc;

use rustc_hash::FxHashMap;

use aliases::Aliased;
use config::{Config, Content};
pub use host::{FileSystem, PnpPackage};
use host::{Host, Memory};
use module::Lookup;
use options::{ModuleResolution, Options};
use vite::Vite;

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

const JS_EXTENSIONS: [&str; 4] = [".js", ".jsx", ".mjs", ".cjs"];

/// The file of an import.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Resolution {
    pub file: Option<String>,
    /// The config files that say so: the one that governs the importer, those of the projects that it references, what these
    /// extend, and the nearest one of Vite. Another file can come of a change of one, or of a file that is made later, which is
    /// not told here. Those in `node_modules` are left out.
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
    vites: RefCell<FxHashMap<String, Rc<Vite>>>,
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
    vite: Option<Rc<Vite>>,
    /// Whether the config of Vite is asked before that of TypeScript
    is_vite_first: bool,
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
    /// What an alias of Vite has is what it stands for: a package when that has the form of one, and none when it is not known.
    /// The alias of another bundler is taken for a package when it has the form of one: `tsc` does not find it either.
    pub fn is_package_specifier(&self, files: &dyn FileSystem, importer: &str, specifier: &str) -> PackageJudgement {
        let host = Host::new(files, &self.memory);
        let governing = self.governing(&host, importer);
        let not_package = |configs: Vec<String>| PackageJudgement {
            is_package: false,
            configs,
        };
        let aliased = governing.vite.as_ref().map(|vite| vite.alias(&host, specifier));
        let name = match &aliased {
            Some(Aliased::To(aliased)) => aliased,
            Some(Aliased::Somewhere) => return not_package(governing.files),
            None if !has_form_of_package(specifier) => return not_package(Vec::new()),
            _ => specifier,
        };
        if !has_form_of_package(name) {
            return not_package(governing.files);
        }
        let others = governing.others.iter().filter_map(|config| config.content.as_ref());
        let mut contents = governing.content().into_iter().chain(others);
        PackageJudgement {
            is_package: !contents.any(|content| {
                [name, specifier]
                    .iter()
                    .any(|name| can_be_alias(&content.options, name))
            }),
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

    fn vite(&self, host: &Host, path: &str) -> Rc<Vite> {
        if let Some(vite) = self.vites.borrow().get(path) {
            return Rc::clone(vite);
        }
        let vite = Rc::new(Vite::read(host, path));
        self.vites.borrow_mut().insert(path.to_owned(), Rc::clone(&vite));
        vite
    }

    fn governing(&self, host: &Host, importer: &str) -> Governing {
        let importer = paths::node_resolve(importer, "");
        let directory = paths::node_directory(&importer);
        let typescript = nearest(host, directory, &["tsconfig.json", "jsconfig.json"]);
        // A package was built with its own config, if with any, and not with that of the project that has it installed
        let packages = importer
            .rfind(paths::NODE_MODULES)
            .map(|start| &importer[..start + paths::NODE_MODULES.len()]);
        let vite = nearest(host, directory, &vite::NAMES)
            .filter(|path| packages.is_none_or(|packages| path.starts_with(packages)));

        let mut governing = Governing::default();
        if let Some(path) = &typescript {
            self.add_typescript(host, &importer, path, &mut governing);
        }
        if let Some(path) = vite {
            // Both are above the importer
            let depth = |path: &str| paths::node_directory(path).len();
            governing.is_vite_first = typescript.is_none_or(|typescript| depth(&path) >= depth(&typescript));
            governing.vite = Some(self.vite(host, &path));
            if packages.is_none() {
                governing.files.push(path);
            }
        }
        governing
    }

    fn add_typescript(&self, host: &Host, importer: &str, path: &str, governing: &mut Governing) {
        let config = self.config(host, path);
        governing.add_files(&config);

        // How much of the path of the importer the directory of the project is
        let mut nearest: Option<(usize, String, Rc<Config>)> = None;
        for path in config.content.iter().flat_map(|content| &content.references) {
            let project = self.config(host, path);
            governing.add_files(&project);
            let has_importer = |content: &Content| content.project.has(host, importer);
            if project.content.as_ref().is_some_and(has_importer) {
                let start = format!("{}/", host.key(paths::node_directory(path)));
                let is_below = host.key(importer).starts_with(&start);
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
            (path.to_owned(), config)
        });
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

/// The first of the names in the nearest directory that has one of them.
fn nearest(host: &Host, directory: &str, names: &[&str]) -> Option<String> {
    let mut directory = directory;
    loop {
        for name in names {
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
    let by_typescript = || find_by_typescript(host, governing, directory, specifier);
    let Some(vite) = &governing.vite else {
        return by_typescript();
    };
    let aliased = vite.alias(host, specifier);
    let is_aliased = matches!(aliased, Aliased::To(_) | Aliased::Somewhere);
    let by_vite = || find_by_vite(host, governing, vite, directory, specifier, aliased);
    if !is_aliased {
        return if governing.is_vite_first {
            by_vite().or_else(by_typescript)
        } else {
            by_typescript().or_else(by_vite)
        };
    }

    // The project gets another file than the compiler: the package of a name that has an alias is not what the name is
    let options = governing.content().map(|content| &content.options);
    let by_typescript = || by_typescript().filter(|file| !is_of_package(options, specifier, file));
    let is_of_typescript = options.is_some_and(|options| {
        has_mapping(options, specifier) || options.base_url.is_some() && !specifier.starts_with('.')
    });
    if !governing.is_vite_first
        && is_of_typescript
        && let Some(file) = by_typescript()
    {
        return Some(file);
    }
    let Some(file) = by_vite() else {
        return by_typescript();
    };
    if vite.is_left_out(host, specifier) {
        let without = find_by_typescript(host, governing, directory, specifier);
        return without.is_none_or(|without| without == file).then_some(file);
    }
    Some(file)
}

/// Whether the file of a specifier is that of a package, and not one that `paths` or `baseUrl` leads to. The file does not tell
/// it: a package of the workspace has its real path, and `paths` can lead to a package.
fn is_of_package(options: Option<&Options>, specifier: &str, file: &str) -> bool {
    if specifier.starts_with(['.', '/', '#']) {
        return false;
    }
    let Some(options) = options else {
        return true;
    };
    let by_base = options.base_url.iter().map(|base| paths::node_resolve(base, specifier));
    let by_paths = options.paths.iter().flatten().flat_map(|(pattern, targets)| {
        let star = star_of(pattern, specifier);
        let targets = star.map(|star| targets.iter().map(move |target| target_of(pattern, target, star)));
        targets.into_iter().flatten()
    });
    let by_paths = by_paths.map(|path| paths::node_resolve(&options.paths_base, &path));
    !by_base.chain(by_paths).any(|path| {
        // TypeScript finds `a.ts` for `a.js`
        let name = JS_EXTENSIONS.iter().find_map(|extension| path.strip_suffix(extension));
        let rest = file.strip_prefix(name.unwrap_or(&path));
        rest.is_some_and(|rest| {
            rest.is_empty() || rest.starts_with('/') || rest.starts_with('.') && !rest.contains('/')
        })
    })
}

/// The path of a target of `paths`, for what the `*` of the pattern stands for.
fn target_of(pattern: &str, target: &str, star: &str) -> String {
    if pattern.contains('*') {
        paths::replace_star(target, star, false)
    } else {
        target.to_owned()
    }
}

fn find_by_typescript(host: &Host, governing: &Governing, directory: &str, specifier: &str) -> Option<String> {
    let options = governing.content().map_or_else(
        || Options::of_resolution(ModuleResolution::Bundler),
        |content| content.options.clone(),
    );
    let lookup = Lookup::new(host, options.clone());
    lookup.find(specifier, directory).or_else(|| {
        if specifier.starts_with('.') {
            return find_by_name(host, &paths::node_resolve(directory, specifier));
        }
        let by_paths = (options.paths.as_ref())
            .and_then(|mappings| find_by_mappings(host, mappings, &options.paths_base, specifier));
        by_paths.or_else(|| {
            let base = options.base_url.as_ref()?;
            find_by_name(host, &paths::node_resolve(base, specifier))
        })
    })
}

/// Finds what an alias of Vite stands for, or a path that starts with `/`, which is one of the project first.
fn find_by_vite(
    host: &Host,
    governing: &Governing,
    vite: &Vite,
    directory: &str,
    specifier: &str,
    aliased: Aliased,
) -> Option<String> {
    let aliased = match aliased {
        Aliased::To(aliased) => aliased,
        Aliased::No | Aliased::Perhaps if specifier.starts_with('/') => specifier.to_owned(),
        _ => return None,
    };
    let aliased = if paths::is_of_windows(directory) {
        paths::slashes(&aliased).into_owned()
    } else {
        aliased
    };
    if !paths::is_rooted(&aliased) {
        return find_by_typescript(host, governing, directory, &aliased).or_else(|| {
            let path = vite.place_of_relative(&aliased);
            host.is_file(&path).then_some(path)
        });
    }
    vite.places_of(&aliased).into_iter().find_map(|path| {
        let path = paths::node_resolve(directory, &path);
        find_by_typescript(host, governing, directory, &path).or_else(|| find_by_name(host, &path))
    })
}

/// Follows the mappings of each pattern that has the specifier, an exact one first, and then by the length of what is before
/// the `*`.
fn find_by_mappings(host: &Host, mappings: &[(String, Vec<String>)], base: &str, specifier: &str) -> Option<String> {
    let mut matched: Vec<_> = mappings
        .iter()
        .filter_map(|(pattern, targets)| Some((pattern, star_of(pattern, specifier)?, targets)))
        .collect();
    matched.sort_by_key(|(pattern, ..)| Reverse(pattern.find('*').unwrap_or(usize::MAX)));
    matched.into_iter().find_map(|(pattern, star, targets)| {
        targets
            .iter()
            .find_map(|target| find_by_name(host, &paths::node_resolve(base, &target_of(pattern, target, star))))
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
    options.base_url.is_some() || has_mapping(options, specifier)
}

/// Whether a pattern of `paths` has the specifier.
fn has_mapping(options: &Options, specifier: &str) -> bool {
    let mut patterns = options.paths.iter().flatten();
    patterns.any(|(pattern, _)| star_of(pattern, specifier).is_some())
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
