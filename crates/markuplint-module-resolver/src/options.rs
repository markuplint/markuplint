//! The compiler options that have a say in the resolution.

use rustc_hash::FxHashMap;

use crate::json::Json;
use crate::paths;

const CONFIG_DIR: &str = "${configDir}";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModuleResolution {
    Classic,
    Node10,
    Node16,
    NodeNext,
    Bundler,
}

#[derive(Debug, Clone, PartialEq)]
enum Value {
    /// Set, but to nothing. It takes the place of an inherited value all the same.
    Unset,
    Bool(bool),
    Word(String),
    Path(String),
    Paths(Vec<String>),
    Words(Vec<String>),
    Mappings(Json),
}

#[derive(Clone, Copy)]
enum Kind {
    Bool,
    /// One of these words
    Word(&'static [&'static str]),
    Path,
    Paths,
    Words,
    /// Words of which an empty one means something
    AnyWords,
    Mappings,
}

/// `target` is not here: it sets the default of `module`, but to none that is resolved in another way.
const KINDS: &[(&str, Kind)] = &[
    ("allowJs", Kind::Bool),
    ("baseUrl", Kind::Path),
    ("checkJs", Kind::Bool),
    ("customConditions", Kind::Words),
    ("declarationDir", Kind::Path),
    (
        "module",
        Kind::Word(&[
            "none", "commonjs", "amd", "system", "umd", "es6", "es2015", "es2020", "es2022", "esnext", "node16",
            "node18", "node20", "nodenext", "preserve",
        ]),
    ),
    (
        "moduleResolution",
        Kind::Word(&["node10", "node", "classic", "node16", "nodenext", "bundler"]),
    ),
    ("moduleSuffixes", Kind::AnyWords),
    ("outDir", Kind::Path),
    ("paths", Kind::Mappings),
    ("preserveSymlinks", Kind::Bool),
    ("resolveJsonModule", Kind::Bool),
    ("resolvePackageJsonExports", Kind::Bool),
    ("resolvePackageJsonImports", Kind::Bool),
    ("rootDir", Kind::Path),
    ("rootDirs", Kind::Paths),
    ("typeRoots", Kind::Paths),
];

/// What a config file and those that it extends say, before the defaults.
#[derive(Debug, Clone, Default)]
pub struct Written {
    values: FxHashMap<&'static str, Value>,
    /// The directory of the config file that has the `paths`.
    paths_base: Option<String>,
}

impl Written {
    /// The options that a config file has by its name.
    pub fn of_file(name: &str) -> Self {
        let mut written = Self::default();
        if name == "jsconfig.json" {
            written.values.insert("allowJs", Value::Bool(true));
        }
        written
    }

    /// Takes over an option of a config file in a directory. One that has no say in the resolution is passed over.
    pub fn set(&mut self, name: &str, value: &Json, directory: &str) {
        if let Some((name, kind)) = KINDS.iter().find(|(known, _)| *known == name) {
            let value = convert(*kind, value, directory).unwrap_or(Value::Unset);
            self.values.insert(name, value);
        }
    }

    /// To be called when all options of a config file are set.
    pub fn end_of_file(&mut self, directory: &str) {
        if matches!(self.values.get("paths"), Some(Value::Mappings(_))) {
            self.paths_base = Some(directory.to_owned());
        }
    }

    /// Puts the options of another file over these.
    pub fn assign(&mut self, other: &Self) {
        self.values
            .extend(other.values.iter().map(|(name, value)| (*name, value.clone())));
        if other.paths_base.is_some() {
            self.paths_base.clone_from(&other.paths_base);
        }
    }
}

fn convert(kind: Kind, value: &Json, directory: &str) -> Option<Value> {
    let path = |text: &str| {
        if starts_with_config_dir(text) {
            paths::slashes(text).into_owned()
        } else {
            paths::absolute(text, directory)
        }
    };
    Some(match (kind, value) {
        (Kind::Bool, Json::Bool(value)) => Value::Bool(*value),
        (Kind::Word(words), Json::String(text)) => {
            let text = text.to_lowercase();
            Value::Word(words.contains(&text.as_str()).then_some(text)?)
        }
        (Kind::Path, Json::String(text)) => Value::Path(path(text)),
        (Kind::Paths, Json::Array(items)) => Value::Paths(items.iter().filter_map(Json::as_str).map(path).collect()),
        (Kind::Words, Json::Array(items)) => {
            let texts = items.iter().filter_map(Json::as_str);
            Value::Words(texts.filter(|text| !text.is_empty()).map(ToOwned::to_owned).collect())
        }
        (Kind::AnyWords, Json::Array(items)) => {
            // What is no text stays in the list, and is put into the name of the file as JavaScript writes it
            let texts = items.iter().map(|item| item.as_str().unwrap_or("undefined"));
            Value::Words(texts.map(ToOwned::to_owned).collect())
        }
        (Kind::Mappings, Json::Object(_)) => Value::Mappings(value.clone()),
        _ => return None,
    })
}

/// The options of a project.
#[derive(Debug, Clone)]
#[expect(clippy::struct_excessive_bools, reason = "each is an option of the compiler")]
pub struct Options {
    pub module_resolution: ModuleResolution,
    /// The patterns with their mappings
    pub paths: Option<Vec<(String, Vec<String>)>>,
    /// What the mappings are relative to. It says something only with `paths`
    pub paths_base: String,
    pub base_url: Option<String>,
    pub root_dirs: Vec<String>,
    pub type_roots: Vec<String>,
    pub module_suffixes: Vec<String>,
    pub custom_conditions: Vec<String>,
    pub preserve_symlinks: bool,
    pub allow_js: bool,
    /// Whether a `.json` is a module
    pub resolve_json: bool,
    /// `resolveJsonModule` as it is written, which is all that the classic resolution looks at
    pub resolve_json_written: bool,
    pub use_exports: bool,
    pub use_imports: bool,
    /// Where declarations and code are written to
    pub out_dirs: Vec<String>,
    /// `rootDir`, or the directory of the config file
    pub root_dir: String,
}

impl Options {
    /// Those with nothing but `moduleResolution`.
    pub fn of_resolution(module_resolution: ModuleResolution) -> Self {
        Self {
            module_resolution,
            resolve_json: module_resolution == ModuleResolution::Bundler,
            ..Self::new(&Written::default(), "")
        }
    }

    /// Works out the options of the config file in a directory.
    pub fn new(written: &Written, directory: &str) -> Self {
        let get = |name: &str| written.values.get(name);
        let word = |name: &str| match get(name) {
            Some(Value::Word(word)) => Some(word.as_str()),
            _ => None,
        };
        let flag = |name: &str| match get(name) {
            Some(Value::Bool(value)) => Some(*value),
            _ => None,
        };
        let path = |name: &str| match get(name) {
            Some(Value::Path(path)) => Some(with_config_dir(path, directory)),
            _ => None,
        };
        let list = |name: &str| match get(name) {
            Some(Value::Paths(paths)) => paths.iter().map(|path| with_config_dir(path, directory)).collect(),
            Some(Value::Words(words)) => words.clone(),
            _ => Vec::new(),
        };
        let paths = match get("paths") {
            Some(Value::Mappings(Json::Object(paths))) => {
                let mappings = |key: &str| {
                    let value = paths.get(key)?;
                    let texts = value.texts();
                    Some(match value {
                        Json::Array(_) => texts.iter().map(|text| with_config_dir(text, directory)).collect(),
                        _ => texts,
                    })
                };
                let keys = paths.keys().into_iter();
                Some(keys.filter_map(|key| Some((key.to_owned(), mappings(key)?))).collect())
            }
            _ => None,
        };

        let module = word("module");
        let module_resolution = match (word("moduleResolution"), module) {
            (Some("classic"), _) | (None, Some("none" | "amd" | "umd" | "system")) => ModuleResolution::Classic,
            (Some("node10" | "node"), _) => ModuleResolution::Node10,
            (Some("node16"), _) | (None, Some("node16" | "node18" | "node20")) => ModuleResolution::Node16,
            (Some("nodenext"), _) | (None, Some("nodenext")) => ModuleResolution::NodeNext,
            _ => ModuleResolution::Bundler,
        };
        // The resolutions of Node.js do not look at the options that turn these off
        let is_bundler = module_resolution == ModuleResolution::Bundler;
        let is_on = |name: &str| !is_bundler || flag(name).unwrap_or(true);
        let base_url = path("baseUrl");
        let paths_base = base_url.clone().or_else(|| written.paths_base.clone());
        Self {
            module_resolution,
            paths,
            paths_base: paths_base.unwrap_or_default(),
            base_url,
            root_dirs: list("rootDirs"),
            type_roots: list("typeRoots"),
            module_suffixes: list("moduleSuffixes"),
            custom_conditions: list("customConditions"),
            preserve_symlinks: flag("preserveSymlinks").unwrap_or_default(),
            allow_js: flag("allowJs").or_else(|| flag("checkJs")).unwrap_or_default(),
            resolve_json: flag("resolveJsonModule")
                .unwrap_or(is_bundler || matches!(module, Some("node20" | "nodenext"))),
            resolve_json_written: flag("resolveJsonModule").unwrap_or_default(),
            use_exports: is_on("resolvePackageJsonExports"),
            use_imports: is_on("resolvePackageJsonImports"),
            out_dirs: [path("declarationDir"), path("outDir")].into_iter().flatten().collect(),
            root_dir: path("rootDir").unwrap_or_else(|| directory.to_owned()),
        }
    }
}

/// Its case does not matter here, though only the right one is replaced.
pub fn starts_with_config_dir(text: &str) -> bool {
    text.get(..CONFIG_DIR.len())
        .is_some_and(|start| start.eq_ignore_ascii_case(CONFIG_DIR))
}

/// Puts the directory of the config file that is used, and not of the one that has the text, in the place of `${configDir}`.
pub fn with_config_dir(text: &str, directory: &str) -> String {
    if starts_with_config_dir(text) {
        paths::absolute(&text.replacen(CONFIG_DIR, "./", 1), directory)
    } else {
        text.to_owned()
    }
}
