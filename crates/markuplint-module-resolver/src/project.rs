//! Tells whether a file belongs to a project, by the `files`, `include` and `exclude` of its config file.
//!
//! The TypeScript compiler lists the files of the project for that, which takes a second in a large one. Here the path of the
//! one file is held against the patterns, step by step as the compiler goes down the directories: it does not enter one that
//! the patterns do not lead into, nor one with a real path where it has been, and a file with another one of the same name
//! beside it (`a.js` with `a.ts`) can be left out for that.

use crate::host::Host;
use crate::json::Json;
use crate::options::{self, Options};
use crate::paths;
use crate::pattern::{Patterns, Text, Usage};

/// The extensions that stand for one module each, the first one before the others. TypeScript does not know the languages of
/// components: they are given to it.
const TYPESCRIPT: [&[&str]; 3] = [&[".ts", ".tsx", ".d.ts"], &[".cts", ".d.cts"], &[".mts", ".d.mts"]];
const WITH_JAVASCRIPT: [&[&str]; 3] = [
    &[".ts", ".tsx", ".d.ts", ".js", ".jsx"],
    &[".cts", ".d.cts", ".cjs"],
    &[".mts", ".d.mts", ".mjs"],
];
const COMPONENTS: [&[&str]; 3] = [&[".vue"], &[".svelte"], &[".astro"]];

/// In the order in which the end of a name is held against them.
pub const KNOWN_EXTENSIONS: [&str; 12] = [
    ".d.ts", ".d.mts", ".d.cts", ".mjs", ".mts", ".cjs", ".cts", ".ts", ".js", ".tsx", ".jsx", ".json",
];

pub struct Project {
    /// The [`Host::key`] of each of the `files`
    files: Vec<String>,
    /// Nothing without an `include`
    include: Option<Patterns>,
    include_json: Patterns,
    directories: Patterns,
    exclude: Patterns,
    /// Where the compiler starts to look
    bases: Vec<String>,
    allow_js: bool,
    resolve_json: bool,
}

impl Project {
    pub fn new(
        files: Option<&Json>,
        include: Option<&Json>,
        exclude: Option<&Json>,
        options: &Options,
        directory: &str,
        is_case_sensitive: bool,
    ) -> Self {
        let directory = paths::normalize(directory);
        let list = |spec: Option<&Json>| match spec {
            Some(value @ Json::Array(_)) => Some(value.texts()),
            _ => None,
        };
        let with_directory = |specs: Vec<String>| -> Vec<String> {
            let specs = specs.into_iter();
            specs.map(|spec| options::with_config_dir(&spec, &directory)).collect()
        };
        let files = list(files);
        let include = match list(include) {
            None if files.is_none() => Some(vec!["**/*".to_owned()]),
            include => include,
        };
        let include = with_directory(
            include
                .unwrap_or_default()
                .into_iter()
                .filter(|spec| !ends_in_any_directory(spec) && !goes_up_from_any_directory(spec))
                .collect(),
        );
        let exclude = match exclude {
            None => options.out_dirs.clone(),
            Some(value) if value.is_nullish() => options.out_dirs.clone(),
            value => list(value).unwrap_or_default(),
        };
        let exclude = exclude.into_iter().filter(|spec| !goes_up_from_any_directory(spec));
        let exclude = with_directory(exclude.collect());

        let compile = |specs: &[String], usage| Patterns::new(specs, &directory, usage, is_case_sensitive);
        let json: Vec<String> = include
            .iter()
            .filter(|spec| paths::has_extension(spec, ".json"))
            .cloned()
            .collect();
        let key = |path: String| if is_case_sensitive { path } else { paths::lower(&path) };
        Self {
            files: with_directory(files.unwrap_or_default())
                .iter()
                .map(|file| key(paths::absolute(file, &directory)))
                .collect(),
            include_json: compile(&json, Usage::Files),
            directories: compile(&include, Usage::Directories),
            exclude: compile(&exclude, Usage::Exclude),
            bases: bases(&directory, &include, is_case_sensitive),
            include: (!include.is_empty()).then(|| compile(&include, Usage::Files)),
            allow_js: options.allow_js,
            resolve_json: options.resolve_json,
        }
    }

    /// Whether a file, which need not be there, is one of the project.
    pub fn has(&self, host: &Host, path: &str) -> bool {
        let key = host.key(path);
        if self.files.contains(&key) {
            return true;
        }
        let known = if self.allow_js { WITH_JAVASCRIPT } else { TYPESCRIPT };
        let group = known
            .into_iter()
            .chain(COMPONENTS)
            .find(|group| paths::has_one_of(path, group));
        let is_json = group.is_none() && self.resolve_json && paths::has_extension(path, ".json");
        if (group.is_none() && !is_json)
            || self.place(path).is_none()
            || !host.is_file_by_now(path)
            || !self.is_reached(host, &paths::directory(path))
        {
            return false;
        }
        let Some(group) = group else {
            return paths::has_extension(&host.path_on_disk(path), ".json")
                && self.include_json.find(&self.include_json.text(path)).is_some();
        };
        if let [_] = group {
            return paths::has_one_of(&host.path_on_disk(path), group);
        }

        let stem = KNOWN_EXTENSIONS
            .iter()
            .find(|extension| paths::has_extension(path, extension))
            .map_or(path, |extension| &path[..path.len() - extension.len()]);
        let mut listed: Vec<(usize, String)> = group
            .iter()
            .map(|extension| format!("{stem}{extension}"))
            .filter_map(|sibling| Some((self.place(&sibling)?, sibling)))
            .filter(|(_, sibling)| host.is_file(sibling))
            .map(|(place, sibling)| (place, host.path_on_disk(&sibling)))
            .filter(|(_, sibling)| paths::has_one_of(sibling, group))
            .collect();
        listed.sort();
        // The key of each
        let mut kept: Vec<String> = Vec::new();
        for (_, sibling) in listed {
            let rank = group.iter().position(|extension| is_of(&sibling, extension));
            let rank = rank.unwrap_or(group.len());
            let is_script = paths::has_one_of(&sibling, &[".js", ".jsx"]);
            let is_known = |path: &str| {
                let key = host.key(path);
                self.files.contains(&key) || kept.contains(&key)
            };
            // A declaration is not in the way of the script that it is for
            let has_better = group[..rank]
                .iter()
                .filter(|extension| !(is_script && **extension == ".d.ts"))
                .any(|extension| is_known(&format!("{stem}{extension}")));
            if !has_better {
                let worse = group.get(rank + 1..).unwrap_or_default();
                kept.retain(|kept| {
                    !worse
                        .iter()
                        .any(|extension| *kept == host.key(&format!("{stem}{extension}")))
                });
                kept.push(host.key(&sibling));
            }
        }
        kept.contains(&key)
    }

    /// Which pattern of `include` a file is found by. The compiler has the files of the first one before the others.
    fn place(&self, path: &str) -> Option<usize> {
        let include = self.include.as_ref()?;
        let text = include.text(path);
        include.find(&text).filter(|_| self.exclude.find(&text).is_none())
    }

    /// Whether the compiler comes into a directory.
    fn is_reached(&self, host: &Host, directory: &str) -> bool {
        self.bases.iter().any(|base| {
            let is_root = paths::root_length(base) == base.len();
            let base = if is_root {
                &paths::with_trailing_separator(base)
            } else {
                base
            };
            if !paths::contains(base, directory, host.is_case_sensitive) {
                return false;
            }
            let depth = paths::components(base).len();
            let mut current = base.clone();
            let mut visited = vec![host.key(&host.real_path(base))];
            paths::components(directory).iter().skip(depth).all(|name| {
                current = paths::combine(&current, name);
                let text = self.directories.text(&current);
                if self.directories.find(&text).is_none() || self.exclude.find(&text).is_some() {
                    return false;
                }
                // A link to where the compiler is already
                let real = host.key(&host.real_path(&current));
                let is_new = !visited.contains(&real);
                visited.push(real);
                is_new
            })
        })
    }
}

fn is_of(path: &str, extension: &str) -> bool {
    paths::has_extension(path, extension) && (extension != ".ts" || !paths::has_extension(path, ".d.ts"))
}

/// Whether a pattern ends with `**`, which the compiler refuses in `include`.
fn ends_in_any_directory(spec: &str) -> bool {
    let spec = spec.strip_suffix('/').unwrap_or(spec);
    spec == "**" || spec.ends_with("/**")
}

/// Whether a pattern has a `..` after `**`, which the compiler refuses.
fn goes_up_from_any_directory(spec: &str) -> bool {
    let any = if spec.starts_with("**/") {
        Some(0)
    } else {
        spec.find("/**/")
    };
    let up = if spec.ends_with("/..") {
        Some(spec.len())
    } else {
        spec.rfind("/../")
    };
    any.is_some_and(|any| up.is_some_and(|up| up > any))
}

fn bases(directory: &str, include: &[String], is_case_sensitive: bool) -> Vec<String> {
    let mut starts: Vec<String> = include
        .iter()
        .map(|spec| {
            let path = if paths::is_rooted(spec) {
                spec.clone()
            } else {
                paths::normalize(&paths::combine(directory, spec))
            };
            match path.find(['*', '?']) {
                Some(wildcard) => path[..path[..wildcard].rfind('/').unwrap_or(0)].to_owned(),
                None if paths::base_name(&path).contains('.') => {
                    paths::without_trailing_separator(&paths::directory(&path)).to_owned()
                }
                None => path,
            }
        })
        .collect();
    starts.sort_by_cached_key(|start| {
        if is_case_sensitive {
            start.clone()
        } else {
            start.to_uppercase()
        }
    });
    let mut bases = vec![directory.to_owned()];
    for start in starts {
        let start = paths::combine(directory, &start);
        if !bases
            .iter()
            .any(|base| paths::contains(base, &start, is_case_sensitive))
        {
            bases.push(start);
        }
    }
    bases
}

/// The text to hold against the patterns, which can be one text for more than one of them.
impl Patterns {
    fn text(&self, path: &str) -> Text {
        Text::new(path, self.is_case_sensitive())
    }
}
