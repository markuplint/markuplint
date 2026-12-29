//! Reads a `tsconfig.json` or `jsconfig.json` with what it extends.

use std::rc::Rc;

use rustc_hash::FxHashMap;

use crate::host::Host;
use crate::json::{Json, Object};
use crate::module::Lookup;
use crate::options::{self, Options, Written};
use crate::paths;
use crate::project::Project;

/// How many files can extend each other in a row. The compiler has no limit, and fails when its stack is full.
const LONGEST_CHAIN: usize = 200;

/// A config file that has been read, with what it extends.
pub struct Config {
    /// The file, and those that it extends, by however many steps.
    pub files: Vec<String>,
    /// Nothing for a file that cannot be read or has an error.
    pub content: Option<Content>,
}

pub struct Content {
    pub options: Options,
    /// The config files of the projects that it references.
    pub references: Vec<String>,
    pub project: Project,
}

/// Which files belong to a project, as it is written in the config file.
#[derive(Clone, Default)]
struct Specs {
    files: Option<Json>,
    include: Option<Json>,
    exclude: Option<Json>,
}

impl Specs {
    fn of(config: &Object) -> Self {
        let get = |name: &str| config.get(name).cloned();
        Self {
            files: get("files"),
            include: get("include"),
            exclude: get("exclude"),
        }
    }

    fn all(&mut self) -> [&mut Option<Json>; 3] {
        [&mut self.include, &mut self.exclude, &mut self.files]
    }
}

struct Own {
    specs: Specs,
    options: Written,
    extends: Vec<String>,
}

struct Extended {
    specs: Specs,
    options: Written,
}

/// Each file that is extended, by its [`Host::key`]. Nothing for one that cannot be used.
#[derive(Default)]
struct Chain {
    files: Vec<String>,
    /// The files that are being read, each of which extends the next one.
    open: Vec<String>,
    read: FxHashMap<String, Option<Rc<Extended>>>,
}

pub fn read(host: &Host, path: &str) -> Config {
    let mut files = vec![path.to_owned()];
    let directory = paths::node_directory(path);
    let content = host
        .config(path)
        // An error of any kind makes the compiler give up the file, though not one that is extended
        .filter(|read| !read.has_wrong_value)
        .map(|read| {
            let config = &read.value;
            let mut options = Written::of_file(&paths::base_name(path));
            set_options(&mut options, config.get("compilerOptions"), directory);
            options.end_of_file(directory);
            let own = Own {
                specs: Specs::of(config),
                options,
                extends: extended_paths(host, config.get("extends"), directory),
            };
            let mut chain = Chain {
                open: vec![paths::absolute(path, "")],
                ..Chain::default()
            };
            let has_extended = extend(host, own, directory, &mut chain);
            files.append(&mut chain.files);

            let options = Options::new(&has_extended.options, directory);
            let Specs {
                files,
                include,
                exclude,
            } = has_extended.specs;
            Content {
                references: references(config, directory),
                project: Project::new(
                    files.as_ref(),
                    include.as_ref(),
                    exclude.as_ref(),
                    &options,
                    directory,
                    host.is_case_sensitive,
                ),
                options,
            }
        });
    Config { files, content }
}

fn set_options(options: &mut Written, compiler_options: Option<&Json>, directory: &str) {
    if let Some(Json::Object(object)) = compiler_options {
        for (name, value) in &object.0 {
            options.set(name, value, directory);
        }
    }
}

fn references(config: &Object, directory: &str) -> Vec<String> {
    let Some(Json::Array(references)) = config.get("references") else {
        return Vec::new();
    };
    references
        .iter()
        .filter_map(|reference| reference.as_object()?.get("path")?.as_str())
        .map(|path| {
            let path = paths::absolute(path, directory);
            if paths::has_extension(&path, ".json") {
                path
            } else {
                paths::combine(&path, "tsconfig.json")
            }
        })
        .collect()
}

/// Puts what a config file says over what it extends.
fn extend(host: &Host, own: Own, directory: &str, chain: &mut Chain) -> Extended {
    let Own {
        mut specs,
        options,
        extends,
    } = own;
    let mut inherited = Specs::default();
    let mut all_options = Written::default();
    for path in extends {
        let Some(extended) = read_extended(host, &path, chain) else {
            continue;
        };
        let way = paths::relative(directory, &paths::directory(&path), host.is_case_sensitive);
        let mut from = extended.specs.clone();
        for ((own, inherited), from) in specs.all().into_iter().zip(inherited.all()).zip(from.all()) {
            let is_set = |spec: &Option<Json>| spec.as_ref().is_some_and(Json::is_truthy);
            if is_set(own) || !is_set(from) {
                continue;
            }
            let texts = from.as_ref().map_or_else(Vec::new, Json::texts);
            let of_this = texts.into_iter().map(|text| {
                Json::String(if options::starts_with_config_dir(&text) || paths::is_rooted(&text) {
                    text
                } else {
                    paths::combine(&way, &text)
                })
            });
            *inherited = Some(Json::Array(of_this.collect()));
        }
        all_options.assign(&extended.options);
    }
    for (own, inherited) in specs.all().into_iter().zip(inherited.all()) {
        if inherited.is_some() {
            *own = inherited.take();
        }
    }
    all_options.assign(&options);
    Extended {
        specs,
        options: all_options,
    }
}

fn read_extended(host: &Host, path: &str, chain: &mut Chain) -> Option<Rc<Extended>> {
    let key = host.key(path);
    if let Some(known) = chain.read.get(&key) {
        return known.clone();
    }
    let extended = host.config(path).and_then(|read| {
        let directory = paths::directory(path);
        let resolved = paths::absolute(path, "");
        if chain.open.len() == LONGEST_CHAIN || chain.open.contains(&resolved) {
            return None;
        }
        // Unlike in the file that is read first, one property that is written twice does not take the place of the other
        let mut options = Written::of_file(&paths::base_name(path));
        let mut extends = Vec::new();
        for (name, value) in &read.value.0 {
            match name.as_str() {
                "compilerOptions" => set_options(&mut options, Some(value), &directory),
                "extends" => extends = extended_paths(host, Some(value), &directory),
                _ => {}
            }
        }
        options.end_of_file(&directory);
        let own = Own {
            specs: Specs::of(&read.value),
            options,
            extends,
        };
        chain.open.push(resolved);
        let extended = extend(host, own, &directory, chain);
        chain.open.pop();
        Some(Rc::new(extended))
    });
    if chain.read.insert(key.clone(), extended.clone()).is_none() {
        chain.files.push(path.to_owned());
    } else if let Some(file) = chain.files.iter_mut().find(|file| host.key(file) == key) {
        // It was read with a name in another case while it was open, and the compiler keeps the name that it is done with last
        path.clone_into(file);
    }
    extended
}

fn extended_paths(host: &Host, extends: Option<&Json>, directory: &str) -> Vec<String> {
    match extends {
        Some(Json::String(path)) => extended_path(host, path, directory).into_iter().collect(),
        Some(Json::Array(items)) => {
            let paths = items.iter().filter_map(Json::as_str);
            paths.filter_map(|path| extended_path(host, path, directory)).collect()
        }
        _ => Vec::new(),
    }
}

fn extended_path(host: &Host, extends: &str, directory: &str) -> Option<String> {
    let extends = paths::slashes(extends);
    if paths::is_rooted(&extends) || extends.starts_with("./") || extends.starts_with("../") {
        let path = paths::absolute(&extends, directory);
        if host.is_file(&path) || paths::has_extension(&path, ".json") {
            return Some(path);
        }
        return Some(format!("{path}.json")).filter(|path| host.is_file(path));
    }
    Lookup::of_config(host).find(&extends, directory)
}
