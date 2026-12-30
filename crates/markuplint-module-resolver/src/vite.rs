//! Reads the aliases of a Vite config. The config is not run: that would run the code of the project to lint it, with all the
//! plugins that it loads.
//!
//! A config is code, and its aliases are paths that it makes. Nearly all configs make them in one of a few ways, and these are
//! followed here: the functions of `node:path` and `node:url` with the directory of the config, texts that
//! are put together, and what the same file declares with `const` or `function`. `defineConfig` and `mergeConfig` are known by
//! their names, wherever they come from, as other tools have their own.
//!
//! Whatever else there is, is unknown ([`Value::Unknown`]): what another file exports, what the environment has, and an object
//! that is written to after it is made (`changes.rs`). It is no error. Where the name of an alias is known and its value is not,
//! the import leads to no package of that name, and otherwise it is resolved as if there were no alias. When a config gives one
//! thing or another (`mode === 'x' ? a : b`, more than one `return`), an alias is known when all of them that have it agree.
//!
//! Vite is taken to be started in the directory of the config, where it looks for it. So this is what `process.cwd()` is.

mod changes;

use std::cell::{Cell, RefCell};
use std::rc::Rc;

use markuplint_js_analysis::stack_for;
use markuplint_jsx_parser::with_stack_of;
use oxc_allocator::Allocator;
use oxc_ast::AstKind;
use oxc_ast::ast::{
    Argument, ArrayExpression, ArrayExpressionElement, ArrowFunctionBody, ArrowFunctionExpression,
    AssignmentExpression, AssignmentOperator, AssignmentTarget, BinaryOperator, BindingPattern, CallExpression,
    ChainElement, ComputedMemberExpression, ExportDefaultDeclarationKind, Expression, FormalParameters, Function,
    IdentifierReference, LogicalOperator, ModuleExportName, NewExpression, ObjectExpression, ObjectPropertyKind,
    PropertyKey, Statement, StaticMemberExpression, TemplateLiteral, UnaryOperator,
};
use oxc_parser::Parser;
use oxc_semantic::{AstNode, NodeId, Semantic, SemanticBuilder, SymbolId};
use oxc_span::SourceType;
use oxc_str::JSStr;
use rustc_hash::FxHashMap;

use crate::aliases::{Alias, Aliased, Aliases, Find, Pattern};
use crate::host::Host;
use crate::paths;

/// The names of a config file, in the order in which Vite looks for them (`DEFAULT_CONFIG_FILES` in its source). They are in
/// `notePretenderFileWritten()` of `packages/@markuplint/pretenders` too.
pub const NAMES: [&str; 6] = [
    "vite.config.js",
    "vite.config.mjs",
    "vite.config.ts",
    "vite.config.cjs",
    "vite.config.mts",
    "vite.config.cts",
];

/// How many expressions are followed for one config, and how deep in one another. No config that is meant has as many: names
/// that stand for each other can go on without an end.
const MOST_STEPS: usize = 20_000;
const DEEPEST: usize = 100;
/// How many configs one can be, and how many values an expression can have.
const MOST_CONFIGS: usize = 64;
const MOST_ALIASES: usize = 2000;
/// No path is as long. A function can make a text twice as long each time.
const LONGEST_TEXT: usize = 10_000;

/// What is known of a config.
#[derive(Debug, Default)]
pub struct Vite {
    /// The aliases of each config that it can be
    configs: Vec<Aliases>,
    /// The directory of the project, if it is known
    root: Option<String>,
    /// The directory of the config
    directory: String,
}

impl Vite {
    pub fn read(host: &Host, path: &str) -> Self {
        let Some(text) = host.text(path) else {
            return Self::default();
        };
        let Ok(source_type) = SourceType::from_path(path) else {
            return Self::default();
        };
        with_stack_of(stack_for(text.len()), || {
            let allocator = Allocator::default();
            let parsed = Parser::new(&allocator, &text, source_type).parse();
            if !parsed.diagnostics.is_empty() {
                return Self::default();
            }
            let program = allocator.alloc(parsed.program);
            let semantic = SemanticBuilder::new().with_build_nodes(true).build(program).semantic;
            Reader::new(&semantic, path).read()
        })
    }

    /// What an import of the project gets in the place of its specifier.
    pub fn alias(&self, host: &Host, specifier: &str) -> Aliased {
        let mut aliased = Aliased::No;
        for config in &self.configs {
            // One without the alias says nothing of it: see `is_left_out`
            match config.apply(host, specifier) {
                Aliased::No => {}
                other if aliased == Aliased::No || aliased == other => aliased = other,
                Aliased::Perhaps => {
                    if matches!(aliased, Aliased::To(_)) {
                        aliased = Aliased::Somewhere;
                    }
                }
                _ => aliased = Aliased::Somewhere,
            }
        }
        aliased
    }

    /// Whether there is a config without an alias for a specifier. Most imports of an alias do not work with such a config, and
    /// are not meant for it. One that does can have another file there.
    pub fn is_left_out(&self, host: &Host, specifier: &str) -> bool {
        let mut configs = self.configs.iter();
        configs.any(|config| config.apply(host, specifier) == Aliased::No)
    }

    /// The path that a relative one leads to for Vite, when nothing is there for the importer: it gives the replacement of an
    /// alias on as it is then, and the file is read from where Vite runs.
    pub fn place_of_relative(&self, path: &str) -> String {
        paths::node_resolve(&self.directory, path)
    }

    /// Where Vite looks for a file with a path that starts with `/`: below the root of the project, and then as it is.
    pub fn places_of(&self, path: &str) -> Vec<String> {
        let below = self.root.as_deref().filter(|root| {
            let is_below = path.strip_prefix(*root).is_some_and(|rest| rest.starts_with('/'));
            path.starts_with('/') && !is_below
        });
        let below = below.map(|root| paths::node_resolve(root, path.trim_start_matches('/')));
        below.into_iter().chain([path.to_owned()]).collect()
    }
}

/// What an expression gives, as far as it is needed for an alias.
#[derive(Clone)]
enum Value<'a> {
    Unknown,
    /// `undefined`
    Nothing,
    Null,
    False,
    /// `true`
    Truth,
    Text(Rc<str>),
    /// The path that a URL of a file has
    Url(Rc<str>),
    Pattern(Rc<Pattern>),
    Object(Rc<[Property<'a>]>),
    List(&'a ArrayExpression<'a>, Scope<'a>),
    Function(Callable<'a>, Scope<'a>),
    /// What a module exports, by its name in it. The module itself has an empty one
    Outside(Rc<str>, Rc<str>),
    /// What `mergeConfig()` gives
    Merged(Rc<(Value<'a>, Value<'a>)>),
    OneOf(Rc<[Value<'a>]>),
}

#[derive(Clone)]
enum Property<'a> {
    Written(Rc<str>, &'a Expression<'a>, Scope<'a>),
    /// One with a value that is not known
    Named(Rc<str>),
    /// Any others
    Unknown,
}

#[derive(Clone, Copy)]
enum Callable<'a> {
    Arrow(&'a ArrowFunctionExpression<'a>),
    Function(&'a Function<'a>),
}

/// What a config file exports.
enum Exported<'a> {
    Expression(&'a Expression<'a>),
    Name(&'a IdentifierReference<'a>),
    Function(&'a Function<'a>),
}

/// The parameters of the calls that an expression is in.
type Scope<'a> = Option<Rc<Call<'a>>>;

struct Call<'a> {
    parameters: Vec<(SymbolId, Value<'a>)>,
    outer: Scope<'a>,
}

impl<'a> Callable<'a> {
    fn parameters(self) -> &'a FormalParameters<'a> {
        match self {
            Self::Arrow(it) => &it.params,
            Self::Function(it) => &it.params,
        }
    }

    fn id(self) -> NodeId {
        match self {
            Self::Arrow(it) => it.node_id.get(),
            Self::Function(it) => it.node_id.get(),
        }
    }
}

struct Reader<'a, 's> {
    semantic: &'s Semantic<'a>,
    /// The path of the config
    path: &'s str,
    directory: String,
    /// What each function returns
    returns: FxHashMap<NodeId, Vec<Option<&'a Expression<'a>>>>,
    /// What [`Self::writes`] has found
    writes: RefCell<FxHashMap<SymbolId, Rc<[changes::Place]>>>,
    steps: Cell<usize>,
    depth: Cell<usize>,
}

impl<'a, 's> Reader<'a, 's> {
    fn new(semantic: &'s Semantic<'a>, path: &'s str) -> Self {
        let nodes = semantic.nodes();
        let mut returns: FxHashMap<_, Vec<_>> = FxHashMap::default();
        for node in nodes.iter() {
            if let AstKind::ReturnStatement(it) = node.kind() {
                let function = nodes
                    .ancestors(node.id())
                    .find(|node| matches!(node.kind(), AstKind::Function(_) | AstKind::ArrowFunctionExpression(_)));
                if let Some(function) = function {
                    returns.entry(function.id()).or_default().push(it.argument.as_ref());
                }
            }
        }
        Self {
            semantic,
            path,
            directory: paths::directory(path),
            returns,
            writes: RefCell::default(),
            steps: Cell::new(0),
            depth: Cell::new(0),
        }
    }

    fn read(&self) -> Vite {
        let config = match self.exported() {
            Some(Exported::Expression(it)) => self.value(it, &None),
            Some(Exported::Name(it)) => self.identifier(it, &None),
            Some(Exported::Function(it)) => Value::Function(Callable::Function(it), None),
            None => Value::Unknown,
        };
        let config = self.config_of(config);
        let root = match self.property_of_config(&config, "root") {
            Value::Nothing | Value::Null | Value::False => Some(self.directory.clone()),
            Value::Text(root) => Some(paths::node_resolve(&self.directory, &root)),
            _ => None,
        };
        Vite {
            configs: self.aliases_of_config(&config),
            root,
            directory: self.directory.clone(),
        }
    }

    fn exported(&self) -> Option<Exported<'a>> {
        let nodes = self.semantic.nodes();
        let body = &nodes.program().body;
        let of_module = body.iter().find_map(|statement| match statement {
            Statement::ExportDefaultDeclaration(it) => match &it.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(it) => Some(Exported::Function(it)),
                declaration => declaration.as_expression().map(Exported::Expression),
            },
            Statement::TSExportAssignment(it) => Some(Exported::Expression(&it.expression)),
            Statement::ExportNamedDeclaration(it) => {
                let default = it.specifiers.iter().find(|it| it.exported.name() == "default")?;
                match &default.local {
                    ModuleExportName::IdentifierReference(it) => Some(Exported::Name(it)),
                    _ => None,
                }
            }
            _ => None,
        });
        if of_module.is_some() {
            return of_module;
        }
        // Any other use of `module` or `exports` can write to what is exported
        let is_exporter = |node: &&AstNode<'a>| match node.kind() {
            AstKind::IdentifierReference(it) => {
                matches!(it.name.as_str(), "module" | "exports") && self.semantic.is_reference_to_global_variable(it)
            }
            _ => false,
        };
        if nodes.iter().filter(is_exporter).count() != 1 {
            return None;
        }
        body.iter().find_map(|statement| match statement {
            Statement::ExpressionStatement(it) => match &it.expression {
                Expression::AssignmentExpression(it) if self.is_export(it) => Some(Exported::Expression(&it.right)),
                _ => None,
            },
            _ => None,
        })
    }

    /// `module.exports = config` or `exports.default = config`
    fn is_export(&self, assignment: &AssignmentExpression<'a>) -> bool {
        let AssignmentTarget::StaticMemberExpression(target) = &assignment.left else {
            return false;
        };
        let Expression::Identifier(object) = &target.object else {
            return false;
        };
        let names = (object.name.as_str(), target.property.name.as_str());
        matches!(names, ("module", "exports") | ("exports", "default"))
            && assignment.operator == AssignmentOperator::Assign
            && self.semantic.is_reference_to_global_variable(object)
    }

    /// Goes one deeper, if it is not too deep already.
    fn deeper<T>(&self, go: impl FnOnce() -> T) -> Option<T> {
        if self.steps.get() >= MOST_STEPS || self.depth.get() >= DEEPEST {
            return None;
        }
        self.steps.set(self.steps.get() + 1);
        self.depth.set(self.depth.get() + 1);
        let result = go();
        self.depth.set(self.depth.get() - 1);
        Some(result)
    }

    /// A config that can be a function, for whatever Vite calls it with.
    fn config_of(&self, value: Value<'a>) -> Value<'a> {
        self.deeper(|| self.config_of_value(value)).unwrap_or(Value::Unknown)
    }

    fn config_of_value(&self, value: Value<'a>) -> Value<'a> {
        match value {
            Value::Function(function, scope) => {
                let given = vec![Value::Unknown; function.parameters().items.len()];
                let config = self.call_function(function, &scope, given, true);
                self.config_of(config)
            }
            Value::Merged(both) => {
                let (first, second) = &*both;
                let (first, second) = (self.config_of(first.clone()), self.config_of(second.clone()));
                Value::Merged(Rc::new((first, second)))
            }
            Value::OneOf(all) => one_of(all.iter().map(|value| self.config_of(value.clone())).collect()),
            value => value,
        }
    }

    fn property_of_config(&self, config: &Value<'a>, name: &str) -> Value<'a> {
        match config {
            Value::Merged(both) => match self.property_of_config(&both.1, name) {
                Value::Nothing | Value::Null => self.property_of_config(&both.0, name),
                value => value,
            },
            Value::OneOf(all) => one_of(all.iter().map(|config| self.property_of_config(config, name)).collect()),
            config => self.property(config, name),
        }
    }

    fn aliases_of_config(&self, config: &Value<'a>) -> Vec<Aliases> {
        let all: Vec<_> = match config {
            Value::Merged(both) => {
                let later = self.aliases_of_config(&both.1);
                let first = self.aliases_of_config(&both.0).into_iter();
                first
                    .flat_map(|first| later.iter().map(move |later| first.clone().merge(later.clone())))
                    .take(MOST_CONFIGS + 1)
                    .collect()
            }
            Value::OneOf(all) => {
                let all = all.iter().flat_map(|config| self.aliases_of_config(config));
                all.take(MOST_CONFIGS + 1).collect()
            }
            config => self.aliases(&self.property(&self.property(config, "resolve"), "alias")),
        };
        if all.len() > MOST_CONFIGS {
            return vec![Aliases::unknown()];
        }
        all
    }

    fn aliases(&self, value: &Value<'a>) -> Vec<Aliases> {
        vec![match value {
            Value::Nothing | Value::Null | Value::False => Aliases::default(),
            Value::Object(properties) if properties.len() <= MOST_ALIASES => {
                let mut aliases = Aliases::default();
                for property in &**properties {
                    match property {
                        Property::Written(key, value, scope) => {
                            aliases.set(key.to_string(), text_of(&self.value(value, scope)));
                        }
                        Property::Named(key) => aliases.set(key.to_string(), None),
                        Property::Unknown => aliases.add_unknown(),
                    }
                }
                aliases
            }
            Value::List(list, scope) => {
                return self.entries(list, scope).into_iter().map(Aliases::of_list).collect();
            }
            Value::OneOf(all) => return all.iter().flat_map(|value| self.aliases(value)).collect(),
            _ => Aliases::unknown(),
        }]
    }

    /// The aliases of a list, for each list that it can be.
    fn entries(&self, list: &'a ArrayExpression<'a>, scope: &Scope<'a>) -> Vec<Vec<Alias>> {
        let entries = self.deeper(|| self.entries_of_list(list, scope));
        entries.unwrap_or_else(|| vec![vec![self.entry(&Value::Unknown)]])
    }

    fn entries_of_list(&self, list: &'a ArrayExpression<'a>, scope: &Scope<'a>) -> Vec<Vec<Alias>> {
        let mut lists = vec![Vec::new()];
        for element in &list.elements {
            let more = match element {
                ArrayExpressionElement::SpreadElement(it) => match self.value(&it.argument, scope) {
                    Value::List(list, scope) => self.entries(list, &scope),
                    Value::OneOf(all) if all.iter().all(|value| matches!(value, Value::List(..))) => all
                        .iter()
                        .flat_map(|value| match value {
                            Value::List(list, scope) => self.entries(list, scope),
                            _ => Vec::new(),
                        })
                        .collect(),
                    _ => vec![vec![self.entry(&Value::Unknown)]],
                },
                element => {
                    let value = element.as_expression().map(|it| self.value(it, scope));
                    vec![vec![self.entry(&value.unwrap_or(Value::Unknown))]]
                }
            };
            let length = lists[0].len() + more.first().map_or(0, Vec::len);
            if lists.len() * more.len() > MOST_CONFIGS || length > MOST_ALIASES {
                for list in &mut lists {
                    list.push(self.entry(&Value::Unknown));
                }
                return lists;
            }
            lists = pairs(&lists, &more);
        }
        lists
    }

    fn entry(&self, value: &Value<'a>) -> Alias {
        let find = match self.property(value, "find") {
            Value::Text(text) => Find::Text(text.to_string()),
            Value::Pattern(pattern) => Find::Pattern((*pattern).clone()),
            _ => Find::Unknown,
        };
        // With a resolver of its own, the replacement is not all that there is
        let is_plain = is_truthy(&self.property(value, "customResolver")) == Some(false);
        let replacement = text_of(&self.property(value, "replacement")).filter(|_| is_plain);
        Alias { find, replacement }
    }

    fn value(&self, expression: &'a Expression<'a>, scope: &Scope<'a>) -> Value<'a> {
        let value = self.deeper(|| self.value_of(expression.get_inner_expression(), scope));
        value.unwrap_or(Value::Unknown)
    }

    fn value_of(&self, expression: &'a Expression<'a>, scope: &Scope<'a>) -> Value<'a> {
        match expression {
            Expression::StringLiteral(it) => it.value.as_str().map_or(Value::Unknown, text),
            Expression::TemplateLiteral(it) => self.template(it, scope),
            Expression::NullLiteral(_) => Value::Null,
            Expression::BooleanLiteral(it) => truth(it.value),
            Expression::RegExpLiteral(it) => pattern(&it.regex.pattern.text, &it.regex.flags.to_string()),
            Expression::Identifier(it) => self.identifier(it, scope),
            Expression::StaticMemberExpression(it) => self.member(it, scope),
            Expression::ComputedMemberExpression(it) => self.computed_member(it, scope),
            Expression::ChainExpression(it) => match &it.expression {
                ChainElement::StaticMemberExpression(it) => self.member(it, scope),
                ChainElement::ComputedMemberExpression(it) => self.computed_member(it, scope),
                ChainElement::CallExpression(it) => self.call(it, scope),
                _ => Value::Unknown,
            },
            Expression::UnaryExpression(it) if it.operator == UnaryOperator::LogicalNot => {
                let is_true = is_truthy(&self.value(&it.argument, scope));
                is_true.map_or(Value::Unknown, |is_true| truth(!is_true))
            }
            Expression::BinaryExpression(it) if it.operator == BinaryOperator::Addition => {
                match (self.value(&it.left, scope), self.value(&it.right, scope)) {
                    (Value::Text(left), Value::Text(right)) => text(&format!("{left}{right}")),
                    _ => Value::Unknown,
                }
            }
            Expression::BinaryExpression(it) if it.operator.is_equality() => {
                match (self.value(&it.left, scope), self.value(&it.right, scope)) {
                    (Value::Text(left), Value::Text(right)) => {
                        let is_not = matches!(
                            it.operator,
                            BinaryOperator::Inequality | BinaryOperator::StrictInequality
                        );
                        truth((left == right) != is_not)
                    }
                    _ => Value::Unknown,
                }
            }
            Expression::LogicalExpression(it) => {
                let left = self.value(&it.left, scope);
                let is_left = match it.operator {
                    LogicalOperator::Or => is_truthy(&left),
                    LogicalOperator::And => is_truthy(&left).map(|is_truthy| !is_truthy),
                    LogicalOperator::Coalesce => {
                        is_truthy(&left).map(|_| !matches!(left, Value::Nothing | Value::Null))
                    }
                };
                match is_left {
                    Some(true) => left,
                    Some(false) => self.value(&it.right, scope),
                    // What is not true is taken for `false`, and not for an empty text
                    None if it.operator == LogicalOperator::And => {
                        one_of(vec![Value::False, self.value(&it.right, scope)])
                    }
                    None => Value::Unknown,
                }
            }
            Expression::ConditionalExpression(it) => match is_truthy(&self.value(&it.test, scope)) {
                Some(true) => self.value(&it.consequent, scope),
                Some(false) => self.value(&it.alternate, scope),
                None => one_of(vec![
                    self.value(&it.consequent, scope),
                    self.value(&it.alternate, scope),
                ]),
            },
            Expression::ObjectExpression(it) => self.object(it, scope),
            Expression::ArrayExpression(it) => Value::List(it, scope.clone()),
            Expression::ArrowFunctionExpression(it) => Value::Function(Callable::Arrow(it), scope.clone()),
            Expression::FunctionExpression(it) => Value::Function(Callable::Function(it), scope.clone()),
            Expression::CallExpression(it) => self.call(it, scope),
            Expression::NewExpression(it) => self.made(it, scope),
            _ => Value::Unknown,
        }
    }

    fn member(&self, it: &'a StaticMemberExpression<'a>, scope: &Scope<'a>) -> Value<'a> {
        if matches!(it.object, Expression::ImportMeta(_)) {
            return match it.property.name.as_str() {
                "dirname" => text(&self.directory),
                "filename" => text(self.path),
                "url" => Value::Url(self.path.into()),
                _ => Value::Unknown,
            };
        }
        self.property(&self.value(&it.object, scope), &it.property.name)
    }

    fn computed_member(&self, it: &'a ComputedMemberExpression<'a>, scope: &Scope<'a>) -> Value<'a> {
        match self.value(&it.expression, scope) {
            Value::Text(name) => self.property(&self.value(&it.object, scope), &name),
            _ => Value::Unknown,
        }
    }

    fn template(&self, template: &'a TemplateLiteral<'a>, scope: &Scope<'a>) -> Value<'a> {
        let mut made = String::new();
        for (index, quasi) in template.quasis.iter().enumerate() {
            let Some(part) = quasi.value.cooked.and_then(JSStr::as_str) else {
                return Value::Unknown;
            };
            made.push_str(part);
            if let Some(expression) = template.expressions.get(index) {
                let Value::Text(part) = self.value(expression, scope) else {
                    return Value::Unknown;
                };
                made.push_str(&part);
            }
        }
        text(&made)
    }

    fn object(&self, object: &'a ObjectExpression<'a>, scope: &Scope<'a>) -> Value<'a> {
        // One for each object that it can be
        let mut objects = vec![Vec::new()];
        for property in &object.properties {
            let property = match property {
                ObjectPropertyKind::SpreadProperty(it) => {
                    let properties_of = |value: &Value<'a>| match value {
                        Value::Object(properties) => properties.to_vec(),
                        Value::Nothing | Value::Null | Value::False => Vec::new(),
                        _ => vec![Property::Unknown],
                    };
                    let more = match self.value(&it.argument, scope) {
                        Value::OneOf(all) if all.len() * objects.len() <= MOST_CONFIGS => {
                            all.iter().map(properties_of).collect()
                        }
                        value => vec![properties_of(&value)],
                    };
                    let count: usize = more.iter().map(Vec::len).sum();
                    self.steps.set(self.steps.get() + count * objects.len());
                    if self.steps.get() >= MOST_STEPS {
                        return Value::Unknown;
                    }
                    objects = pairs(&objects, &more);
                    continue;
                }
                ObjectPropertyKind::ObjectProperty(it) => self.key(&it.key, scope).map_or(Property::Unknown, |key| {
                    Property::Written(key, &it.value, scope.clone())
                }),
                ObjectPropertyKind::MethodProperty(it) => {
                    self.key(&it.key, scope).map_or(Property::Unknown, Property::Named)
                }
            };
            for object in &mut objects {
                object.push(property.clone());
            }
        }
        one_of(objects.into_iter().map(|object| Value::Object(object.into())).collect())
    }

    fn key(&self, key: &'a PropertyKey<'a>, scope: &Scope<'a>) -> Option<Rc<str>> {
        match key {
            PropertyKey::StaticIdentifier(it) => Some(it.name.as_str().into()),
            PropertyKey::StaticStringLiteral(it) => it.value.as_str().map(Into::into),
            PropertyKey::NumericLiteral(it) => {
                let is_plain = it.value.fract() == 0.0 && (0.0..1e9).contains(&it.value);
                is_plain.then(|| it.value.to_string().into())
            }
            key => match self.value(key.as_expression()?, scope) {
                Value::Text(key) => Some(key),
                _ => None,
            },
        }
    }

    fn property(&self, value: &Value<'a>, name: &str) -> Value<'a> {
        match value {
            Value::Object(properties) => {
                for property in properties.iter().rev() {
                    match property {
                        Property::Written(key, value, scope) if **key == *name => return self.value(value, scope),
                        Property::Named(key) if **key == *name => return Value::Unknown,
                        Property::Unknown => return Value::Unknown,
                        _ => {}
                    }
                }
                Value::Nothing
            }
            Value::Nothing | Value::Null | Value::False => Value::Nothing,
            Value::Url(path) if name == "pathname" => {
                // In what it is written with, any other character is another one
                let is_plain = |char: char| char.is_ascii_alphanumeric() || "/._~-@+".contains(char);
                if path.starts_with('/') && path.chars().all(is_plain) {
                    Value::Text(path.clone())
                } else {
                    Value::Unknown
                }
            }
            Value::Outside(module, outer) if name == "sep" && &**module == "path" && outer.is_empty() => {
                text(if paths::is_of_windows(&self.directory) {
                    "\\"
                } else {
                    "/"
                })
            }
            Value::Outside(module, outer) => {
                let is_itself = name == "default" || (&**module == "path" && name == "posix");
                let name = match (is_itself, outer.is_empty()) {
                    (true, _) => outer.clone(),
                    (false, true) => name.into(),
                    (false, false) => format!("{outer}.{name}").into(),
                };
                Value::Outside(module.clone(), name)
            }
            Value::OneOf(all) => one_of(all.iter().map(|value| self.property(value, name)).collect()),
            _ => Value::Unknown,
        }
    }

    fn identifier(&self, reference: &'a IdentifierReference<'a>, scope: &Scope<'a>) -> Value<'a> {
        let scoping = self.semantic.scoping();
        let symbol = reference
            .reference_id
            .get()
            .and_then(|id| scoping.get_reference(id).symbol_id());
        let Some(symbol) = symbol else {
            return match reference.name.as_str() {
                "__dirname" => text(&self.directory),
                "__filename" => text(self.path),
                "undefined" => Value::Nothing,
                "process" => outside("process", ""),
                "URL" => outside("url", "URL"),
                "Object" | "RegExp" | "console" | "JSON" => outside("", &reference.name),
                _ => Value::Unknown,
            };
        };
        if scoping.symbol_is_mutated(symbol) || !scoping.symbol_redeclarations(symbol).is_empty() {
            return Value::Unknown;
        }
        let value = given(scope, symbol).unwrap_or_else(|| self.declared(symbol, scope));
        match value {
            Value::Object(_) | Value::List(..) | Value::Merged(_) | Value::OneOf(_) => {
                Self::without(value, &self.writes(symbol))
            }
            value => value,
        }
    }

    /// What is known of a value that is written to at some places.
    fn without(value: Value<'a>, places: &[changes::Place]) -> Value<'a> {
        if places.is_empty() {
            return value;
        }
        let names: Option<Vec<_>> = places.iter().map(|place| place.first().cloned()).collect();
        match (value, names) {
            (Value::Object(properties), Some(names)) => {
                let names = names.into_iter().map(Property::Named);
                Value::Object(properties.iter().cloned().chain(names).collect())
            }
            (value @ Value::Merged(_), Some(names)) => {
                let names = Value::Object(names.into_iter().map(Property::Named).collect());
                Value::Merged(Rc::new((value, names)))
            }
            (Value::OneOf(all), Some(_)) => {
                one_of(all.iter().map(|value| Self::without(value.clone(), places)).collect())
            }
            (value @ (Value::Text(_) | Value::Nothing | Value::Null | Value::False | Value::Truth), _) => value,
            _ => Value::Unknown,
        }
    }

    fn declared(&self, symbol: SymbolId, scope: &Scope<'a>) -> Value<'a> {
        let nodes = self.semantic.nodes();
        let declaration = self.semantic.scoping().symbol_declaration(symbol);
        let source = || match nodes.parent_kind(declaration) {
            AstKind::ImportDeclaration(it) => it.source.value.as_str(),
            _ => None,
        };
        match nodes.kind(declaration) {
            AstKind::VariableDeclarator(it) => {
                let Some(init) = &it.init else {
                    return Value::Unknown;
                };
                match &it.id {
                    BindingPattern::BindingIdentifier(_) => self.value(init, scope),
                    BindingPattern::ObjectPattern(pattern) => {
                        let property = pattern.properties.iter().find(
                            |it| matches!(&it.value, BindingPattern::BindingIdentifier(it) if it.symbol_id() == symbol),
                        );
                        let key = property.and_then(|it| self.key(&it.key, scope));
                        key.map_or(Value::Unknown, |key| self.property(&self.value(init, scope), &key))
                    }
                    _ => Value::Unknown,
                }
            }
            AstKind::Function(it) => Value::Function(Callable::Function(it), scope.clone()),
            AstKind::ImportSpecifier(it) => {
                let name = match &it.imported {
                    ModuleExportName::IdentifierName(it) => Some(it.name.as_str()),
                    ModuleExportName::IdentifierReference(it) => Some(it.name.as_str()),
                    ModuleExportName::StringLiteral(it) => it.value.as_str(),
                };
                let module = source().map(|source| outside(source, ""));
                module
                    .zip(name)
                    .map_or(Value::Unknown, |(module, name)| self.property(&module, name))
            }
            AstKind::ImportDefaultSpecifier(_) | AstKind::ImportNamespaceSpecifier(_) => {
                source().map_or(Value::Unknown, |source| outside(source, ""))
            }
            _ => Value::Unknown,
        }
    }

    fn arguments(&self, arguments: &'a [Argument<'a>], scope: &Scope<'a>) -> Option<Vec<Value<'a>>> {
        let expressions = arguments.iter().map(Argument::as_expression);
        expressions.map(|it| Some(self.value(it?, scope))).collect()
    }

    fn call(&self, call: &'a CallExpression<'a>, scope: &Scope<'a>) -> Value<'a> {
        let Some(given) = self.arguments(&call.arguments, scope) else {
            return Value::Unknown;
        };
        if let (Expression::Identifier(it), [Value::Text(module)]) = (&call.callee, given.as_slice())
            && it.name == "require"
            && self.semantic.is_reference_to_global_variable(it)
        {
            return outside(module, "");
        }
        match self.value(&call.callee, scope) {
            Value::Function(function, scope) => self.call_function(function, &scope, given, false),
            Value::Outside(module, name) => self.call_outside(&module, &name, given),
            _ => Value::Unknown,
        }
    }

    fn call_function(
        &self,
        function: Callable<'a>,
        outer: &Scope<'a>,
        given: Vec<Value<'a>>,
        is_config: bool,
    ) -> Value<'a> {
        let (is_async, is_generator) = match function {
            Callable::Arrow(it) => (it.r#async, false),
            Callable::Function(it) => (it.r#async, it.generator),
        };
        if is_generator || (is_async && !is_config) {
            return Value::Unknown;
        }
        let mut given = given.into_iter();
        let mut parameters = Vec::new();
        for parameter in &function.parameters().items {
            let value = match (given.next().unwrap_or(Value::Nothing), &parameter.initializer) {
                (Value::Nothing, Some(initial)) => self.value(initial, outer),
                (Value::OneOf(all), Some(_)) if all.iter().any(|value| matches!(value, Value::Nothing)) => {
                    Value::Unknown
                }
                (value, _) => value,
            };
            if let BindingPattern::BindingIdentifier(name) = &parameter.pattern {
                parameters.push((name.symbol_id(), value));
            }
        }
        let scope = Some(Rc::new(Call {
            parameters,
            outer: outer.clone(),
        }));
        if let Callable::Arrow(it) = function
            && !matches!(it.body, ArrowFunctionBody::FunctionBody(_))
        {
            let body = it.body.as_expression();
            return body.map_or(Value::Unknown, |body| self.value(body, &scope));
        }
        let returned = self.returns.get(&function.id()).map_or(&[][..], Vec::as_slice);
        let returned = returned
            .iter()
            .map(|it| it.map_or(Value::Nothing, |it| self.value(it, &scope)));
        // A config is there whenever Vite asks for it
        let end = (!is_config && function.can_end()).then_some(Value::Nothing);
        one_of(returned.chain(end).collect())
    }

    fn call_outside(&self, module: &str, name: &str, mut given: Vec<Value<'a>>) -> Value<'a> {
        if module.starts_with('.') {
            return Value::Unknown;
        }
        if name == "defineConfig" && !given.is_empty() {
            return given.swap_remove(0);
        }
        if (module, name, given.len()) == ("", "Object.freeze", 1) {
            return given.swap_remove(0);
        }
        if name == "mergeConfig" && given.len() >= 2 {
            let second = given.swap_remove(1);
            return Value::Merged(Rc::new((given.swap_remove(0), second)));
        }
        if let ("url", "fileURLToPath", [Value::Url(path)]) = (module, name, given.as_slice()) {
            return Value::Text(path.clone());
        }
        let texts: Option<Vec<_>> = given
            .iter()
            .map(|value| match value {
                Value::Text(text) => Some(&**text),
                _ => None,
            })
            .collect();
        let Some(texts) = texts else {
            return Value::Unknown;
        };
        match (module, name, texts.as_slice()) {
            ("process", "cwd", _) => text(&self.directory),
            ("", "RegExp", [source]) => pattern(source, ""),
            ("", "RegExp", [source, flags]) => pattern(source, flags),
            ("path", "resolve", parts) => {
                let start = self.directory.clone();
                text(&parts.iter().fold(start, |path, part| paths::node_resolve(&path, part)))
            }
            ("path", "join", parts) => text(&self.join(parts)),
            ("path", "normalize", [path]) => text(&self.join(&[path])),
            ("path", "dirname", [path]) if paths::is_rooted(path) => text(&paths::directory(path)),
            ("vite", "normalizePath", [path]) => text(&self.slashes(path)),
            _ => Value::Unknown,
        }
    }

    /// `path.join()` of Node.js, with `/` in the result.
    fn join(&self, parts: &[&str]) -> String {
        let parts: Vec<_> = parts.iter().filter(|part| !part.is_empty()).copied().collect();
        let mut joined = self.slashes(&parts.join("/"));
        if !paths::is_of_windows(self.path) {
            while joined.contains("//") {
                joined = joined.replace("//", "/");
            }
        }
        let path = paths::normalize(&joined);
        if path.is_empty() { ".".to_owned() } else { path }
    }

    /// The path with the separators of the system that the config is on, as `/`.
    fn slashes(&self, path: &str) -> String {
        if paths::is_of_windows(self.path) {
            paths::slashes(path).into_owned()
        } else {
            path.to_owned()
        }
    }

    fn made(&self, it: &'a NewExpression<'a>, scope: &Scope<'a>) -> Value<'a> {
        let (Value::Outside(module, name), Some(given)) =
            (self.value(&it.callee, scope), self.arguments(&it.arguments, scope))
        else {
            return Value::Unknown;
        };
        match (&*module, &*name, given.as_slice()) {
            ("url", "URL", [Value::Text(place), Value::Url(base)]) => Self::url(place, base),
            ("", "RegExp", _) => self.call_outside(&module, &name, given),
            _ => Value::Unknown,
        }
    }

    /// `new URL('./src', import.meta.url)`
    fn url(place: &str, base: &str) -> Value<'a> {
        // An escape, a query, a hash, or a scheme
        if place.contains(['%', '?', '#', ':', '\\']) || place.is_empty() || place.starts_with("//") {
            return Value::Unknown;
        }
        let directory = if base.ends_with('/') {
            base.to_owned()
        } else {
            paths::directory(base)
        };
        let path = paths::node_resolve(&directory, place);
        let is_directory = matches!(place.rsplit('/').next(), Some("" | "." | ".."));
        Value::Url(if is_directory {
            paths::with_trailing_separator(&path).into()
        } else {
            path.into()
        })
    }
}

fn text<'a>(text: &str) -> Value<'a> {
    if text.len() > LONGEST_TEXT {
        return Value::Unknown;
    }
    Value::Text(text.into())
}

fn truth<'a>(is_true: bool) -> Value<'a> {
    if is_true { Value::Truth } else { Value::False }
}

fn pattern<'a>(source: &str, flags: &str) -> Value<'a> {
    if flags.contains(['g', 'y']) {
        // It goes on from where the last match was
        return Value::Unknown;
    }
    let (source, flags) = (source.to_owned(), flags.to_owned());
    Value::Pattern(Rc::new(Pattern { source, flags }))
}

/// Each of the first lists with each of the second ones after it.
fn pairs<T: Clone>(first: &[Vec<T>], second: &[Vec<T>]) -> Vec<Vec<T>> {
    let pairs = first
        .iter()
        .flat_map(|first| second.iter().map(move |second| [&first[..], second].concat()));
    pairs.collect()
}

fn text_of(value: &Value<'_>) -> Option<String> {
    match value {
        Value::Text(text) => Some(text.to_string()),
        _ => None,
    }
}

fn outside<'a>(module: &str, name: &str) -> Value<'a> {
    let module = match module.strip_prefix("node:").unwrap_or(module) {
        // It has the functions of `path`, with `/` on Windows too, which is how the paths are here
        "path/posix" | "pathe" => "path",
        module => module,
    };
    Value::Outside(module.into(), name.into())
}

fn given<'a>(scope: &Scope<'a>, symbol: SymbolId) -> Option<Value<'a>> {
    let mut scope = scope.as_ref();
    while let Some(call) = scope {
        if let Some((_, value)) = call.parameters.iter().find(|(parameter, _)| *parameter == symbol) {
            return Some(value.clone());
        }
        scope = call.outer.as_ref();
    }
    None
}

/// Whether JavaScript takes a value for true, if that is known.
fn is_truthy(value: &Value<'_>) -> Option<bool> {
    match value {
        Value::Nothing | Value::Null | Value::False => Some(false),
        Value::Text(text) => Some(!text.is_empty()),
        Value::Truth | Value::Url(_) | Value::Pattern(_) | Value::Object(_) | Value::List(..) | Value::Function(..) => {
            Some(true)
        }
        Value::Unknown | Value::Outside(..) | Value::Merged(_) | Value::OneOf(_) => None,
    }
}

/// One value for those that are the same.
fn one_of(all: Vec<Value<'_>>) -> Value<'_> {
    fn is_same(first: &Value<'_>, second: &Value<'_>) -> bool {
        match (first, second) {
            (Value::Unknown, Value::Unknown)
            | (Value::Nothing, Value::Nothing)
            | (Value::Null, Value::Null)
            | (Value::False, Value::False)
            | (Value::Truth, Value::Truth) => true,
            (Value::Text(first), Value::Text(second)) => first == second,
            (Value::Object(first), Value::Object(second)) => Rc::ptr_eq(first, second),
            _ => false,
        }
    }
    let mut kinds: Vec<Value<'_>> = Vec::new();
    for value in all {
        let values = match value {
            Value::OneOf(values) => values.to_vec(),
            value => vec![value],
        };
        for value in values {
            if !kinds.iter().any(|kind| is_same(kind, &value)) {
                kinds.push(value);
            }
        }
        if kinds.len() > MOST_CONFIGS {
            return Value::Unknown;
        }
    }
    if kinds.len() > 1 {
        return Value::OneOf(kinds.into());
    }
    kinds.pop().unwrap_or(Value::Nothing)
}
