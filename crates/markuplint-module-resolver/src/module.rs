//! Finds the file of a module by one set of compiler options, as `ts.resolveModuleName()` does.
//!
//! What the compiler does for its messages is left out: the second search that tells whether another `moduleResolution` would
//! find the types, and the names of the packages. So is what depends on whether an import becomes a `require()`, because the
//! mode of an import is not given to it by `@markuplint/pretenders`.
//!
//! The compiler keeps a result for the directories above the importer too, and takes it for a later importer below them even
//! when that has a nearer `node_modules`. What it finds depends on which file came first, then. Here it does not: each importer
//! gets what the compiler finds when it is asked for the first time.

use std::cell::Cell;
use std::ops::{BitAnd, BitOr};
use std::rc::Rc;

use crate::host::{Host, PnpPackage};
use crate::json::{Json, Object};
use crate::options::{ModuleResolution, Options};
use crate::paths::{self, NODE_MODULES};
use crate::project::KNOWN_EXTENSIONS;
use crate::versions;

/// The kinds of files to look for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Kinds(u8);

impl Kinds {
    const NONE: Self = Self(0);
    const TYPESCRIPT: Self = Self(1);
    const JAVASCRIPT: Self = Self(2);
    const DECLARATION: Self = Self(4);
    const JSON: Self = Self(8);
    const TYPES: Self = Self(1 | 4);
    const ALL_BUT_JSON: Self = Self(1 | 2 | 4);

    fn has(self, other: Self) -> bool {
        self & other != Self::NONE
    }

    fn without(self, other: Self) -> Self {
        Self(self.0 & !other.0)
    }
}

impl BitAnd for Kinds {
    type Output = Self;

    fn bitand(self, other: Self) -> Self {
        Self(self.0 & other.0)
    }
}

impl BitOr for Kinds {
    type Output = Self;

    fn bitor(self, other: Self) -> Self {
        Self(self.0 | other.0)
    }
}

const DECLARATIONS: [&str; 3] = [".d.ts", ".d.cts", ".d.mts"];
const IMPLEMENTATIONS: [&str; 4] = [".ts", ".cts", ".mts", ".tsx"];

/// How often `imports` can lead from one name to another in one search, and how deep: a name can lead to itself, or to more and
/// more names. The compiler has no limit, and fails.
const MOST_REDIRECTS: usize = 1000;
const DEEPEST_REDIRECT: usize = 32;

/// The end of a search: a file, or that there is none though others are left to look at.
type Ended = Option<String>;

struct Found {
    path: String,
    /// Whether it is that of a package, whose path is without symbolic links
    is_external: bool,
}

#[expect(
    clippy::struct_excessive_bools,
    reason = "each is an answer to a question of its own"
)]
pub struct Lookup<'a> {
    host: &'a Host<'a>,
    options: Options,
    /// The conditions of `exports` and `imports` that hold
    conditions: Vec<String>,
    use_exports: bool,
    use_imports: bool,
    /// Whether a package can name itself
    use_self_name: bool,
    /// Whether `#/` can start a name in `imports`
    use_root_imports: bool,
    /// Whether it is a config file that another one extends, and no module
    is_for_config: bool,
    redirects: Cell<usize>,
    redirect_depth: Cell<usize>,
}

impl<'a> Lookup<'a> {
    pub fn new(host: &'a Host<'a>, options: Options) -> Self {
        let resolution = options.module_resolution;
        let conditions: &[&str] = match resolution {
            ModuleResolution::Classic | ModuleResolution::Node10 => &[],
            ModuleResolution::Node16 | ModuleResolution::NodeNext => &["require", "types", "node"],
            ModuleResolution::Bundler => &["import", "types"],
        };
        let is_modern = !conditions.is_empty();
        let custom = options.custom_conditions.iter().filter(|_| is_modern).cloned();
        Self {
            host,
            conditions: conditions.iter().map(ToString::to_string).chain(custom).collect(),
            use_exports: is_modern && options.use_exports,
            use_imports: is_modern && options.use_imports,
            use_self_name: is_modern,
            use_root_imports: is_modern && resolution != ModuleResolution::Node16,
            is_for_config: false,
            redirects: Cell::new(0),
            redirect_depth: Cell::new(0),
            options,
        }
    }

    /// For the config file of a package that another config file extends.
    pub fn of_config(host: &'a Host<'a>) -> Self {
        Self {
            is_for_config: true,
            ..Self::new(host, Options::of_resolution(ModuleResolution::NodeNext))
        }
    }

    /// The file that a specifier stands for in the modules of a directory.
    pub fn find(&self, specifier: &str, directory: &str) -> Option<String> {
        self.redirects.set(0);
        let found = if self.options.module_resolution == ModuleResolution::Classic {
            self.find_classic(specifier, directory)
        } else {
            let kinds = if self.is_for_config {
                Kinds::JSON
            } else if self.options.resolve_json {
                Kinds::ALL_BUT_JSON | Kinds::JSON
            } else {
                Kinds::ALL_BUT_JSON
            };
            self.find_node(kinds, specifier, directory)
        }?;
        Some(self.real_path(found, specifier))
    }

    fn real_path(&self, found: Found, specifier: &str) -> String {
        if self.options.preserve_symlinks || !found.is_external || paths::names_a_place(specifier) {
            return found.path;
        }
        let real = self.host.real_path(&found.path);
        // The case of the specifier is kept when that is all that differs
        if paths::is_same_place(&found.path, &real, self.host.is_case_sensitive) {
            found.path
        } else {
            real
        }
    }

    fn find_node(&self, kinds: Kinds, specifier: &str, directory: &str) -> Option<Found> {
        if self.options.module_resolution == ModuleResolution::Node10 {
            let types = kinds & Kinds::TYPES;
            let others = kinds.without(Kinds::TYPES);
            let find = |kinds| (kinds != Kinds::NONE).then(|| self.find_by_node(kinds, specifier, directory));
            return find(types).flatten().or_else(|| find(others).flatten());
        }
        self.find_by_node(kinds, specifier, directory)
    }

    fn find_by_node(&self, kinds: Kinds, specifier: &str, directory: &str) -> Option<Found> {
        let by_settings = self.find_by_settings(specifier, directory, |path, is_there| {
            self.file_or_directory(kinds, path, is_there, true)
        });
        if let Some(path) = by_settings {
            return Some(Found {
                is_external: path.contains(NODE_MODULES),
                path,
            });
        }
        if paths::names_a_place(specifier) {
            let combined = paths::combine(directory, specifier);
            let parts = paths::components(&combined);
            let mut candidate = paths::normalize(&combined);
            if matches!(parts.last().map(String::as_str), Some("." | "..")) {
                candidate = paths::with_trailing_separator(&candidate);
            }
            let path = self.file_or_directory(kinds, &candidate, true, true)?;
            return Some(Found {
                path,
                is_external: parts.iter().any(|part| part == "node_modules"),
            });
        }
        let of_this_package = |path| {
            Some(Found {
                path,
                is_external: false,
            })
        };
        if self.use_imports
            && specifier.starts_with('#')
            && let Some(ended) = self.of_imports(kinds, specifier, directory)
        {
            return ended.and_then(of_this_package);
        }
        if self.use_self_name
            && let Some(ended) = self.of_self_name(kinds, specifier, directory)
        {
            return ended.and_then(of_this_package);
        }
        if specifier.contains(':') {
            return None;
        }
        let path = self.of_packages(kinds, specifier, directory, false).or_else(|| {
            let is_wanted = kinds.has(Kinds::DECLARATION);
            is_wanted.then(|| self.of_type_roots(specifier)).flatten()
        })?;
        Some(Found {
            path,
            is_external: true,
        })
    }

    fn find_classic(&self, specifier: &str, directory: &str) -> Option<Found> {
        let scripts = if self.options.resolve_json_written {
            Kinds::JAVASCRIPT | Kinds::JSON
        } else {
            Kinds::JAVASCRIPT
        };
        let path = [Kinds::TYPES, scripts]
            .into_iter()
            .find_map(|kinds| self.find_classic_kinds(kinds, specifier, directory))?;
        Some(Found {
            is_external: path.contains(NODE_MODULES),
            path,
        })
    }

    fn find_classic_kinds(&self, kinds: Kinds, specifier: &str, directory: &str) -> Option<String> {
        self.find_by_settings(specifier, directory, |path, is_there| self.file(kinds, path, is_there))
            .or_else(|| {
                let beside = |directory: &str| {
                    let path = paths::normalize(&paths::combine(directory, specifier));
                    self.file(kinds, &path, true)
                };
                if paths::names_a_place(specifier) {
                    return beside(directory);
                }
                ancestors(directory)
                    .find_map(|directory| beside(&directory))
                    .or_else(|| {
                        kinds.has(Kinds::TYPES).then(|| {
                            self.of_packages(Kinds::DECLARATION, specifier, directory, true)
                                .or_else(|| self.of_type_roots(specifier))
                        })?
                    })
            })
    }

    /// `paths`, and `baseUrl` or `rootDirs`.
    fn find_by_settings(
        &self,
        specifier: &str,
        directory: &str,
        load: impl Fn(&str, bool) -> Option<String>,
    ) -> Option<String> {
        let options = &self.options;
        if let Some(mappings) = options.paths.as_ref().filter(|_| !paths::is_relative(specifier)) {
            let ended = self.of_mappings(specifier, &options.paths_base, mappings, true, &load);
            if let Some(ended) = ended {
                return ended;
            }
        }
        if paths::names_a_place(specifier) {
            return self.of_root_dirs(specifier, directory, load);
        }
        let path = paths::normalize(&paths::combine(options.base_url.as_ref()?, specifier));
        load(&path, self.host.is_directory(&paths::directory(&path)))
    }

    /// Nothing when no pattern has the specifier.
    fn of_mappings(
        &self,
        specifier: &str,
        base: &str,
        mappings: &[(String, Vec<String>)],
        is_there: bool,
        load: impl Fn(&str, bool) -> Option<String>,
    ) -> Option<Ended> {
        let exact = mappings
            .iter()
            .find(|(pattern, _)| pattern == specifier && !pattern.contains('*'));
        let (star, targets) = if let Some((_, targets)) = exact {
            ("", targets)
        } else {
            let mut best: Option<(usize, &str, &Vec<String>)> = None;
            for (pattern, targets) in mappings {
                let Some((prefix, suffix)) = pattern.split_once('*').filter(|(_, suffix)| !suffix.contains('*')) else {
                    continue;
                };
                if best.is_none_or(|(length, ..)| prefix.len() > length)
                    && let Some(star) = between(specifier, prefix, suffix)
                {
                    best = Some((prefix.len(), star, targets));
                }
            }
            best.map(|(_, star, targets)| (star, targets))?
        };
        Some(targets.iter().find_map(|target| {
            let path = if star.is_empty() {
                target.clone()
            } else {
                paths::replace_star(target, star, true)
            };
            let candidate = paths::normalize(&paths::combine(base, &path));
            paths::has_one_of(target, &KNOWN_EXTENSIONS)
                .then(|| self.exact_file(&candidate, is_there))
                .flatten()
                .or_else(|| {
                    let is_there = is_there && self.host.is_directory(&paths::directory(&candidate));
                    load(&candidate, is_there)
                })
        }))
    }

    fn of_root_dirs(
        &self,
        specifier: &str,
        directory: &str,
        load: impl Fn(&str, bool) -> Option<String>,
    ) -> Option<String> {
        let root_dirs = &self.options.root_dirs;
        let candidate = paths::normalize(&paths::combine(directory, specifier));
        let mut own: Option<(&String, String)> = None;
        for root_dir in root_dirs {
            let start = paths::with_trailing_separator(&paths::normalize(root_dir));
            if candidate.starts_with(&start) && own.as_ref().is_none_or(|(_, own)| own.len() < start.len()) {
                own = Some((root_dir, start));
            }
        }
        let (own, start) = own?;
        load(&candidate, self.host.is_directory(directory)).or_else(|| {
            let rest = &candidate[start.len()..];
            root_dirs
                .iter()
                .filter(|root_dir| *root_dir != own)
                .find_map(|root_dir| {
                    let candidate = paths::combine(&paths::normalize(root_dir), rest);
                    load(&candidate, self.host.is_directory(&paths::directory(&candidate)))
                })
        })
    }

    fn file_or_directory(&self, kinds: Kinds, path: &str, is_there: bool, use_package: bool) -> Option<String> {
        if !path.ends_with('/') {
            let is_there = is_there && self.host.is_directory(&paths::directory(path));
            if let Some(file) = self.file(kinds, path, is_there) {
                return Some(file);
            }
            if !is_there {
                return None;
            }
        }
        if !is_there || !self.host.is_directory(path) {
            return None;
        }
        let package = if use_package { self.host.package(path) } else { None };
        self.directory(kinds, path, true, package.as_deref().map(|package| (path, package)))
    }

    /// The main file of a directory.
    fn directory(&self, kinds: Kinds, path: &str, is_there: bool, package: Option<(&str, &Object)>) -> Option<String> {
        let versions = package.and_then(|(_, package)| version_mappings(package));
        let main = package
            .filter(|(directory, _)| paths::is_same_place(directory, path, self.host.is_case_sensitive))
            .and_then(|(directory, package)| {
                let field = |name: &str| {
                    let value = package.get(name)?.as_str()?;
                    (!value.is_empty()).then(|| paths::normalize(&paths::combine(directory, value)))
                };
                if self.is_for_config {
                    return field("tsconfig");
                }
                let types = kinds
                    .has(Kinds::DECLARATION)
                    .then(|| field("typings").or_else(|| field("types")));
                types
                    .flatten()
                    .or_else(|| kinds.has(Kinds::ALL_BUT_JSON).then(|| field("main")).flatten())
            });
        let load = |kinds: Kinds, path: &str, is_there: bool| {
            self.file_as_it_is(kinds, path, is_there).or_else(|| {
                let kinds = if kinds == Kinds::DECLARATION {
                    Kinds::TYPES
                } else {
                    kinds
                };
                self.file_or_directory(kinds, path, is_there, false)
            })
        };

        let is_main_there = main
            .as_ref()
            .is_none_or(|main| self.host.is_directory(&paths::directory(main)));
        let is_there = is_there && self.host.is_directory(path);
        let index = paths::combine(path, if self.is_for_config { "tsconfig" } else { "index" });
        if let Some(mappings) = versions
            && main.as_ref().is_none_or(|main| paths::contains(path, main, true))
        {
            let name = paths::relative(path, main.as_ref().unwrap_or(&index), true);
            let ended = self.of_mappings(&name, path, &mappings, is_main_there && is_there, |path, is_there| {
                load(kinds, path, is_there)
            });
            if let Some(ended) = ended {
                return ended;
            }
        }
        main.and_then(|main| load(kinds, &main, is_main_there))
            .or_else(|| self.file(kinds, &index, is_there))
    }

    fn file(&self, kinds: Kinds, path: &str, is_there: bool) -> Option<String> {
        self.file_by_extension(kinds, path, is_there)
            .or_else(|| self.with_extension(kinds, path, "", is_there))
    }

    /// The file for a path with an extension, which can be that of the file that this is made of.
    fn file_by_extension(&self, kinds: Kinds, path: &str, is_there: bool) -> Option<String> {
        if !paths::base_name(path).contains('.') {
            return None;
        }
        let known = KNOWN_EXTENSIONS
            .iter()
            .find(|extension| paths::has_extension(path, extension));
        let stem = known.map_or_else(
            || path.rfind('.').unwrap_or(0),
            |extension| path.len() - extension.len(),
        );
        self.with_extension(kinds, &path[..stem], &path[stem..], is_there)
    }

    /// A file that a `package.json` names.
    fn file_as_it_is(&self, kinds: Kinds, path: &str, is_there: bool) -> Option<String> {
        if (kinds.has(Kinds::TYPESCRIPT) && paths::has_one_of(path, &IMPLEMENTATIONS))
            || (kinds.has(Kinds::DECLARATION) && paths::has_one_of(path, &DECLARATIONS))
            || (self.is_for_config && kinds == Kinds::JSON && paths::has_extension(path, ".json"))
        {
            // It is the path without the suffix that the compiler gives back
            return self.exact_file(path, is_there).map(|_| path.to_owned());
        }
        self.file_by_extension(kinds, path, is_there)
    }

    fn with_extension(&self, kinds: Kinds, stem: &str, extension: &str, is_there: bool) -> Option<String> {
        const TS: Kinds = Kinds::TYPESCRIPT;
        const JS: Kinds = Kinds::JAVASCRIPT;
        const D: Kinds = Kinds::DECLARATION;

        let directory = paths::directory(stem);
        let is_there = is_there && (directory.is_empty() || self.host.is_directory(&directory));
        let find = |candidates: &[(Kinds, &str)]| {
            candidates
                .iter()
                .filter(|(kind, _)| kinds.has(*kind))
                .find_map(|(_, extension)| self.exact_file(&format!("{stem}{extension}"), is_there))
        };
        match extension {
            ".mjs" | ".mts" | ".d.mts" => find(&[(TS, ".mts"), (D, ".d.mts"), (JS, ".mjs")]),
            ".cjs" | ".cts" | ".d.cts" => find(&[(TS, ".cts"), (D, ".d.cts"), (JS, ".cjs")]),
            ".json" => find(&[(D, ".d.json.ts"), (Kinds::JSON, ".json")]),
            ".tsx" | ".jsx" => find(&[(TS, ".tsx"), (TS, ".ts"), (D, ".d.ts"), (JS, ".jsx"), (JS, ".js")]),
            ".ts" | ".d.ts" | ".js" | "" => {
                let found = find(&[(TS, ".ts"), (TS, ".tsx"), (D, ".d.ts"), (JS, ".js"), (JS, ".jsx")]);
                found.or_else(|| self.is_for_config.then(|| find(&[(Kinds::JSON, ".json")])).flatten())
            }
            extension if !is_declaration(&format!("{stem}{extension}")) => find(&[(D, &format!(".d{extension}.ts"))]),
            _ => None,
        }
    }

    /// A file of this name, or with one of `moduleSuffixes` in it.
    fn exact_file(&self, path: &str, is_there: bool) -> Option<String> {
        if !is_there {
            return None;
        }
        let suffixes = &self.options.module_suffixes;
        if suffixes.is_empty() {
            return self.host.is_file(path).then(|| path.to_owned());
        }
        let extension = KNOWN_EXTENSIONS
            .iter()
            .find(|extension| paths::has_extension(path, extension))
            .map_or(0, |extension| extension.len());
        let (stem, extension) = path.split_at(path.len() - extension);
        suffixes
            .iter()
            .map(|suffix| format!("{stem}{suffix}{extension}"))
            .find(|path| self.host.is_file(path))
    }

    /// The nearest `package.json`, with its directory.
    fn scope(&self, directory: &str) -> Option<(String, Rc<Object>)> {
        ancestors(&paths::absolute(directory, ""))
            .find_map(|directory| self.host.package(&directory).map(|package| (directory, package)))
    }

    fn of_self_name(&self, kinds: Kinds, specifier: &str, directory: &str) -> Option<Ended> {
        let (scope, package) = self.scope(directory)?;
        if !package.get("exports").is_some_and(Json::is_truthy) {
            return None;
        }
        let name = paths::components(package.get("name")?.as_str()?);
        let parts = paths::components(specifier);
        let rest = parts.strip_prefix(name.as_slice())?;
        let subpath = if rest.is_empty() {
            ".".to_owned()
        } else {
            format!("./{}", rest.join("/"))
        };
        if self.options.allow_js && !directory.contains(NODE_MODULES) {
            return self.of_exports(kinds, &subpath, &scope, &package);
        }
        self.of_exports(kinds & Kinds::TYPES, &subpath, &scope, &package)
            .or_else(|| self.of_exports(kinds.without(Kinds::TYPES), &subpath, &scope, &package))
    }

    fn of_exports(&self, kinds: Kinds, subpath: &str, scope: &str, package: &Object) -> Option<Ended> {
        let exports = package.get("exports").filter(|exports| exports.is_truthy())?;
        if subpath != "." {
            let table = exports.as_object()?;
            if !table.0.iter().all(|(key, _)| key.starts_with('.')) {
                return None;
            }
            return self.of_table(kinds, subpath, table, scope, false);
        }
        let main = match exports {
            Json::Object(table) if table.0.iter().any(|(key, _)| key.starts_with('.')) => table.get(".")?,
            Json::String(_) | Json::Array(_) | Json::Object(_) => exports,
            _ => return None,
        };
        let is_set = main.is_truthy();
        is_set.then(|| self.of_target(kinds, main, "", false, scope, false))?
    }

    fn of_imports(&self, kinds: Kinds, specifier: &str, directory: &str) -> Option<Ended> {
        if specifier == "#" || (specifier.starts_with("#/") && !self.use_root_imports) {
            return None;
        }
        let (scope, package) = self.scope(directory)?;
        let imports = package.get("imports")?.as_object()?;
        self.of_table(kinds, specifier, imports, &scope, true)
    }

    fn of_table(&self, kinds: Kinds, name: &str, table: &Object, scope: &str, is_imports: bool) -> Option<Ended> {
        if !name.ends_with('/')
            && !name.contains('*')
            && let Some(target) = table.get(name)
        {
            return self.of_target(kinds, target, "", false, scope, is_imports);
        }
        let mut keys = table.keys();
        keys.retain(|key| key.matches('*').count() == 1 || key.ends_with('/'));
        // The longest start before the `*` first, then the longest key
        keys.sort_by_key(|key| {
            let star = key.find('*');
            let length = star.map_or(key.len(), |star| star + 1);
            std::cmp::Reverse((length, star.is_some(), key.len()))
        });
        for key in keys {
            let target = table.get(key).unwrap_or(&Json::Undefined);
            let star = key.split_once('*');
            if let Some((prefix, suffix)) = star.filter(|(_, suffix)| !suffix.is_empty())
                && name.starts_with(prefix)
                && name.ends_with(suffix)
            {
                // The two can lie over each other, and JavaScript takes the ends of a text in either order
                let ends = (prefix.len(), name.len() - suffix.len());
                let subpath = &name[ends.0.min(ends.1)..ends.0.max(ends.1)];
                return self.of_target(kinds, target, subpath, true, scope, is_imports);
            }
            if let Some((prefix, "")) = star {
                if let Some(subpath) = name.strip_prefix(prefix) {
                    return self.of_target(kinds, target, subpath, true, scope, is_imports);
                }
            } else if let Some(subpath) = name.strip_prefix(key) {
                return self.of_target(kinds, target, subpath, false, scope, is_imports);
            }
        }
        None
    }

    fn of_target(
        &self,
        kinds: Kinds,
        target: &Json,
        subpath: &str,
        is_pattern: bool,
        scope: &str,
        is_imports: bool,
    ) -> Option<Ended> {
        match target {
            Json::String(target) => self
                .of_target_path(kinds, target, subpath, is_pattern, scope, is_imports)
                .map(Some),
            Json::Object(by_condition) => by_condition.keys().into_iter().find_map(|condition| {
                let holds = condition == "default"
                    || self.conditions.iter().any(|known| known == condition)
                    || self.is_types_of_compiler(condition);
                let target = by_condition.get(condition).filter(|_| holds)?;
                self.of_target(kinds, target, subpath, is_pattern, scope, is_imports)
            }),
            Json::Array(targets) => targets
                .iter()
                .find_map(|target| self.of_target(kinds, target, subpath, is_pattern, scope, is_imports)),
            Json::Null => Some(None),
            _ => None,
        }
    }

    fn is_types_of_compiler(&self, condition: &str) -> bool {
        self.conditions.iter().any(|known| known == "types")
            && condition
                .strip_prefix("types@")
                .and_then(versions::has_compiler)
                .unwrap_or_default()
    }

    fn of_target_path(
        &self,
        kinds: Kinds,
        target: &str,
        subpath: &str,
        is_pattern: bool,
        scope: &str,
        is_imports: bool,
    ) -> Option<String> {
        if !is_pattern && !subpath.is_empty() && !target.ends_with('/') {
            return None;
        }
        let with_subpath = |target: &str| {
            if is_pattern {
                paths::replace_star(target, subpath, false)
            } else {
                format!("{target}{subpath}")
            }
        };
        if !target.starts_with("./") {
            if !is_imports || target.starts_with("../") || target.starts_with('/') || paths::is_rooted(target) {
                return None;
            }
            let specifier = with_subpath(target);
            let (redirects, depth) = (self.redirects.get(), self.redirect_depth.get());
            if redirects == MOST_REDIRECTS || depth == DEEPEST_REDIRECT {
                return None;
            }
            self.redirects.set(redirects + 1);
            self.redirect_depth.set(depth + 1);
            let found = self.find_node(kinds, &specifier, &paths::with_trailing_separator(scope));
            self.redirect_depth.set(depth);
            return Some(self.real_path(found?, &specifier));
        }
        let is_way_out = |part: &String| matches!(part.as_str(), ".." | "." | "node_modules");
        if paths::components(target).iter().skip(2).any(is_way_out) || paths::components(subpath).iter().any(is_way_out)
        {
            return None;
        }
        let path = paths::absolute(&with_subpath(&paths::combine(scope, target)), "");
        self.source_of_output(kinds, &path)
            .or_else(|| self.file_as_it_is(kinds, &path, true))
    }

    /// The source of a file that the compiler writes, for a package that names what is built from the project itself.
    fn source_of_output(&self, kinds: Kinds, path: &str) -> Option<String> {
        if self.is_for_config || path.contains(NODE_MODULES) {
            return None;
        }
        let root = paths::absolute(&self.options.root_dir, "");
        self.options.out_dirs.iter().find_map(|out_dir| {
            let out_dir = paths::absolute(&paths::combine(&root, out_dir), "");
            if !paths::contains(&out_dir, path, self.host.is_case_sensitive) {
                return None;
            }
            let source = paths::combine(&root, path.get(out_dir.len() + 1..).unwrap_or_default());
            let built = [".mjs", ".cjs", ".js", ".json", ".d.mts", ".d.cts", ".d.ts"];
            built
                .iter()
                .filter(|extension| paths::has_extension(&source, extension))
                .find_map(|extension| {
                    let stem = &source[..source.len() - extension.len()];
                    let sources: &[(Kinds, &str)] = match *extension {
                        ".mjs" | ".d.mts" => &[(Kinds::TYPESCRIPT, ".mts"), (Kinds::JAVASCRIPT, ".mjs")],
                        ".cjs" | ".d.cts" => &[(Kinds::TYPESCRIPT, ".cts"), (Kinds::JAVASCRIPT, ".cjs")],
                        _ => &[
                            (Kinds::TYPESCRIPT, ".tsx"),
                            (Kinds::TYPESCRIPT, ".ts"),
                            (Kinds::JAVASCRIPT, ".jsx"),
                            (Kinds::JAVASCRIPT, ".js"),
                        ],
                    };
                    let mut sources = sources.iter().filter(|(kind, _)| kinds.has(*kind));
                    let source = sources.find_map(|(_, extension)| {
                        Some(format!("{stem}{extension}")).filter(|path| self.host.is_file(path))
                    })?;
                    self.file_as_it_is(kinds, &source, true)
                })
        })
    }

    /// The nearest package that has the module. Its types are looked for in all directories first.
    fn of_packages(&self, kinds: Kinds, specifier: &str, directory: &str, is_types_only: bool) -> Option<String> {
        let find = |kinds: Kinds| {
            if kinds == Kinds::NONE {
                return None;
            }
            if !matches!(
                self.host.find_by_pnp(package_name(specifier).0, directory),
                PnpPackage::NotGoverned
            ) {
                return self.of_pnp(kinds, specifier, directory, is_types_only);
            }
            ancestors(directory)
                .filter(|directory| paths::base_name(directory) != "node_modules")
                .find_map(|directory| self.of_node_modules(kinds, specifier, &directory, is_types_only))
        };
        find(kinds & Kinds::TYPES).or_else(|| {
            let is_wanted = !is_types_only;
            is_wanted.then(|| find(kinds.without(Kinds::TYPES))).flatten()
        })
    }

    fn of_node_modules(&self, kinds: Kinds, specifier: &str, directory: &str, is_types_only: bool) -> Option<String> {
        let folder = paths::combine(directory, "node_modules");
        let is_there = self.host.is_directory(&folder);
        if !is_there {
            return None;
        }
        let find = |kinds, folder: &str, specifier: &str| {
            let (name, rest) = package_name(specifier);
            let path = paths::normalize(&paths::combine(folder, specifier));
            self.of_package(kinds, &path, rest, &paths::combine(folder, name))
        };
        let own = (!is_types_only).then(|| find(kinds, &folder, specifier)).flatten();
        own.or_else(|| {
            let types = paths::combine(&folder, "@types");
            (kinds.has(Kinds::DECLARATION) && self.host.is_directory(&types))
                .then(|| find(Kinds::DECLARATION, &types, &name_of_types(specifier)))?
        })
    }

    fn of_pnp(&self, kinds: Kinds, specifier: &str, directory: &str, is_types_only: bool) -> Option<String> {
        let find = |kinds, name: &str, rest: &str| {
            let PnpPackage::Found(package) = self.host.find_by_pnp(name, directory) else {
                return None;
            };
            let package = paths::without_trailing_separator(&paths::slashes(&package)).to_owned();
            self.of_package(
                kinds,
                &paths::normalize(&paths::combine(&package, rest)),
                rest,
                &package,
            )
        };
        let (name, rest) = package_name(specifier);
        let own = (!is_types_only).then(|| find(kinds, name, rest)).flatten();
        own.or_else(|| {
            kinds.has(Kinds::DECLARATION).then(|| {
                let types = format!("@types/{}", name_of_types(specifier));
                let (name, rest) = package_name(&types);
                find(Kinds::DECLARATION, name, rest)
            })?
        })
    }

    /// A module of the package in a directory. `path` is where it would be, and `rest` its name in the package.
    fn of_package(&self, kinds: Kinds, path: &str, rest: &str, directory: &str) -> Option<String> {
        let own = self.host.package(path);
        let root = if rest.is_empty() {
            own.clone()
        } else {
            self.host.package(directory)
        };
        if !rest.is_empty()
            && let Some(own) = &own
            && !(self.use_exports && root.as_ref().is_some_and(|root| root.get("exports").is_some()))
        {
            // A directory of the package with a `package.json` of its own
            return self
                .file(kinds, path, true)
                .or_else(|| self.directory(kinds, path, true, Some((path, own))));
        }
        if self.use_exports
            && let Some(root) = &root
            && root.get("exports").is_some_and(Json::is_truthy)
        {
            let subpath = if rest.is_empty() {
                ".".to_owned()
            } else {
                format!("./{rest}")
            };
            return self.of_exports(kinds, &subpath, directory, root).flatten();
        }
        let load = |path: &str, is_there: bool| {
            self.file(kinds, path, is_there)
                .or_else(|| self.directory(kinds, path, is_there, root.as_deref().map(|root| (directory, root))))
        };
        if !rest.is_empty()
            && let Some(mappings) = root.as_deref().and_then(version_mappings)
        {
            let is_there = self.host.is_directory(directory);
            if let Some(ended) = self.of_mappings(rest, directory, &mappings, is_there, load) {
                return ended;
            }
        }
        load(path, true)
    }

    fn of_type_roots(&self, specifier: &str) -> Option<String> {
        self.options.type_roots.iter().find_map(|root| {
            let is_types = root.strip_suffix('/').unwrap_or(root).ends_with("/node_modules/@types");
            let name = if is_types {
                name_of_types(specifier)
            } else {
                specifier.to_owned()
            };
            let path = paths::combine(root, &name);
            if !self.host.is_directory(root) {
                return None;
            }
            self.file(Kinds::DECLARATION, &path, true).or_else(|| {
                let package = self.host.package(&path);
                self.directory(
                    Kinds::DECLARATION,
                    &path,
                    true,
                    package.as_deref().map(|package| (path.as_str(), package)),
                )
            })
        })
    }
}

/// A directory and those above it.
fn ancestors(directory: &str) -> impl Iterator<Item = String> {
    std::iter::successors(Some(paths::slashes(directory).into_owned()), |directory| {
        Some(paths::directory(directory)).filter(|parent| parent != directory)
    })
}

/// What a `*` between the two stands for.
fn between<'t>(text: &'t str, prefix: &str, suffix: &str) -> Option<&'t str> {
    text.strip_prefix(prefix)?.strip_suffix(suffix)
}

/// The mappings of `typesVersions` for the version of the compiler.
fn version_mappings(package: &Object) -> Option<Vec<(String, Vec<String>)>> {
    let versions = package.get("typesVersions")?.as_object()?;
    let mut keys = versions.keys().into_iter();
    let version = keys.find(|key| versions::has_compiler(key).unwrap_or_default())?;
    let mappings = versions.get(version)?;
    let mappings = match mappings {
        Json::Object(mappings) => mappings,
        Json::Array(_) => return Some(Vec::new()),
        _ => return None,
    };
    let keys = mappings.keys().into_iter();
    Some(
        keys.filter_map(|key| Some((key.to_owned(), mappings.get(key)?.texts())))
            .collect(),
    )
}

/// The name of the package in a specifier, and the rest.
fn package_name(specifier: &str) -> (&str, &str) {
    let first = specifier.find('/');
    let end = if specifier.starts_with('@') {
        let from = first.map_or(0, |first| first + 1);
        specifier[from..].find('/').map(|at| at + from)
    } else {
        first
    };
    end.map_or((specifier, ""), |end| (&specifier[..end], &specifier[end + 1..]))
}

/// The name in `@types` of a package, or of a module of it.
fn name_of_types(specifier: &str) -> String {
    match specifier.strip_prefix('@') {
        Some(name) if name.contains('/') => name.replacen('/', "__", 1),
        _ => specifier.to_owned(),
    }
}

fn is_declaration(path: &str) -> bool {
    paths::has_one_of(path, &DECLARATIONS)
        || (paths::has_extension(path, ".ts") && paths::base_name(path).contains(".d."))
}
