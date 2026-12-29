//! What the script of a component tells of its props.
//!
//! - Vue (`<script setup>`): `defineProps` as an array, an object, or a type literal; `withDefaults`; `defineModel`; the
//!   result of `defineProps` as an object or a destructuring. A type that is not a literal (`defineProps<Props>()`) says
//!   nothing about the names, as no type is resolved. The Options API (`props: [...]`) is not read.
//! - Svelte: `export let` (Svelte 4); `let { ... } = $props()` (Svelte 5). `$$props` and `$$restProps` are always there.
//! - Astro: `const { ... } = Astro.props`.
//!
//! A prop is not trusted when the script declares the same name otherwise at the top level (a variable, a function, a class,
//! or an import): the template then refers to that. Nothing nested is read, so it is a limited reading of the script, not
//! scope analysis.

use markuplint_jsx_parser::{Language, to_utf8};
use oxc_ast::ast::{
    Argument, ArrayExpressionElement, BindingPattern, CallExpression, Declaration, ExportDefaultDeclarationKind,
    ExportSpecifier, Expression, ModuleExportName, ObjectExpression, ObjectPattern, ObjectPropertyKind, PropertyKey,
    Statement, TSMethodSignatureKind, TSSignature, TSType, VariableDeclaration,
};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::code::{Bare, Framework, name_of, with_program};

/// What the script of a component says about its props, as far as the template can use it. Each list is in the order in which
/// the script says it, and has no name twice, but for [`Self::declared`] and [`Self::omitted`] of an export.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct ScriptProps {
    /// Each name that the template can refer to a prop by, with the name of the prop: `label` is `label`, and the alias of
    /// `{ title: heading }` is `title`. A prop with a default value is not here, as the attribute is still rendered when
    /// the usage site omits the prop.
    pub locals: Vec<(String, String)>,
    /// The expressions that are the whole props object: `props` of `const props = defineProps()`, and `Astro.props`.
    pub objects: Vec<String>,
    /// The expressions whose spread (`{...rest}`) hands the props over to an element: the rest of a destructuring, and the
    /// objects of all the props.
    pub rests: Vec<String>,
    /// What each of the rests leaves out of the props: the ones that the destructuring takes, and those that `$$restProps`
    /// does not have. `None` when the script does not tell (`{ [name]: value, ...rest }`).
    pub omitted: Vec<(String, Option<Vec<String>>)>,
    /// Each name that the script gives to a prop, one with a default value included.
    pub names: Vec<(String, PropName)>,
    /// The names that the script gives to anything else at the top level.
    pub others: Vec<String>,
    /// Those of the others that are imported.
    pub imported: Vec<String>,
    /// The props that a Vue component declares (`defineProps`, `defineModel`), or `None` when it declares some that the
    /// script does not tell (`defineProps<Props>()`). It is empty for a script that is not read, or that declares them in a
    /// way that is not read: whether the source has such a declaration is for the caller to look at.
    pub declared: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PropName {
    pub prop: String,
    pub has_default: bool,
}

/// The rest of the props in Svelte 4: all but those that the component exports.
const REST_PROPS: &str = "$$restProps";

/// Collects the props that the script of a component declares.
///
/// A script that is missing says nothing: the attributes of the template stay the code that is written. One that cannot be
/// read says no more, but that it is not known which props `$$restProps` leaves out.
#[must_use]
pub fn read_script(framework: Framework, source: &[u16], language: Language) -> ScriptProps {
    if source.is_empty() {
        return Collected::new(framework).into_props();
    }
    with_program(&to_utf8(source), language, |program| {
        let mut collected = Collected::new(framework);
        let exported = program.map(|program| {
            for statement in &program.body {
                collected.statement(statement);
            }
            collected.forget_hidden();
            exported_names(&program.body)
        });
        if framework == Framework::Svelte {
            collected.omitted.set(REST_PROPS.to_owned(), exported);
        }
        collected.into_props()
    })
}

/// A map of JavaScript: its entries are in the order in which their names were added first.
struct Ordered<T> {
    entries: Vec<Option<(String, T)>>,
    indexes: FxHashMap<String, usize>,
}

impl<T> Ordered<T> {
    fn new() -> Self {
        Self {
            entries: vec![],
            indexes: FxHashMap::default(),
        }
    }

    fn set(&mut self, name: String, value: T) {
        if let Some(index) = self.indexes.get(&name) {
            self.entries[*index] = Some((name, value));
        } else {
            self.indexes.insert(name.clone(), self.entries.len());
            self.entries.push(Some((name, value)));
        }
    }

    fn delete(&mut self, name: &str) {
        if let Some(index) = self.indexes.remove(name) {
            self.entries[index] = None;
        }
    }

    fn names(&self) -> impl Iterator<Item = &str> {
        self.entries.iter().flatten().map(|(name, _)| name.as_str())
    }

    fn into_entries(self) -> Vec<(String, T)> {
        self.entries.into_iter().flatten().collect()
    }
}

impl Ordered<()> {
    fn add(&mut self, name: String) {
        self.set(name, ());
    }

    fn add_all(&mut self, names: impl IntoIterator<Item = String>) {
        for name in names {
            self.add(name);
        }
    }

    fn into_names(self) -> Vec<String> {
        self.entries.into_iter().flatten().map(|(name, ())| name).collect()
    }
}

struct Collected {
    framework: Framework,
    locals: Ordered<String>,
    objects: Ordered<()>,
    rests: Ordered<()>,
    omitted: Ordered<Option<Vec<String>>>,
    names: Ordered<PropName>,
    others: Ordered<()>,
    imported: Ordered<()>,
    declared: Option<Vec<String>>,
}

/// What an expression declares as props.
#[derive(Default)]
struct Declared {
    /// Empty when the declaration does not say.
    names: Vec<String>,
    /// The names that have a default value.
    defaults: Vec<String>,
    /// Whether the names are all of them.
    is_told: bool,
    is_model: bool,
}

impl Collected {
    fn new(framework: Framework) -> Self {
        let (objects, rests): (&[&str], &[&str]) = match framework {
            Framework::Vue => (&["$props"], &[]),
            Framework::Svelte => (&["$$props"], &[REST_PROPS, "$$props"]),
            Framework::Astro => (&["Astro.props"], &["Astro.props"]),
        };
        let mut collected = Self {
            framework,
            locals: Ordered::new(),
            objects: Ordered::new(),
            rests: Ordered::new(),
            omitted: Ordered::new(),
            names: Ordered::new(),
            others: Ordered::new(),
            imported: Ordered::new(),
            declared: Some(vec![]),
        };
        collected.objects.add_all(objects.iter().map(|name| (*name).to_owned()));
        collected.rests.add_all(rests.iter().map(|name| (*name).to_owned()));
        collected
    }

    fn into_props(self) -> ScriptProps {
        ScriptProps {
            locals: self.locals.into_entries(),
            objects: self.objects.into_names(),
            rests: self.rests.into_names(),
            omitted: self.omitted.into_entries(),
            names: self.names.into_entries(),
            others: self.others.into_names(),
            imported: self.imported.into_names(),
            declared: self.declared,
        }
    }

    /// Drops the props whose names stand for something else in the template.
    fn forget_hidden(&mut self) {
        for name in self.others.names() {
            self.locals.delete(name);
            self.names.delete(name);
        }
    }

    fn statement(&mut self, statement: &Statement<'_>) {
        match statement {
            Statement::ExpressionStatement(statement) => {
                if let Some(declared) = self.props_of(&statement.expression) {
                    self.add(declared);
                }
            }
            Statement::ExportDeclaration(export) => self.declaration(&export.declaration, true),
            Statement::ExportDefaultDeclaration(export) => {
                let id = match &export.declaration {
                    ExportDefaultDeclarationKind::FunctionDeclaration(function) => &function.id,
                    ExportDefaultDeclarationKind::ClassDeclaration(class) => &class.id,
                    _ => return,
                };
                self.others.add_all(id.iter().map(|id| id.name.to_string()));
            }
            Statement::ImportDeclaration(import) => {
                for specifier in import.specifiers.iter().flatten() {
                    let name = specifier.local().name.to_string();
                    self.others.add(name.clone());
                    self.imported.add(name);
                }
            }
            statement => {
                if let Some(declaration) = statement.as_declaration() {
                    self.declaration(declaration, false);
                }
            }
        }
    }

    fn declaration(&mut self, declaration: &Declaration<'_>, is_exported: bool) {
        let id = match declaration {
            Declaration::VariableDeclaration(variables) => return self.variables(variables, is_exported),
            Declaration::FunctionDeclaration(function) => &function.id,
            Declaration::ClassDeclaration(class) => &class.id,
            _ => return,
        };
        self.others.add_all(id.iter().map(|id| id.name.to_string()));
    }

    fn variables(&mut self, variables: &VariableDeclaration<'_>, is_exported: bool) {
        for variable in &variables.declarations {
            // Svelte 4: `export let label;` is a prop; with an initial value it is not trusted
            if self.framework == Framework::Svelte
                && is_exported
                && let BindingPattern::BindingIdentifier(id) = &variable.id
            {
                let name = id.name.to_string();
                let has_default = variable.init.is_some();
                if !has_default {
                    self.locals.set(name.clone(), name.clone());
                }
                let prop = name.clone();
                self.names.set(name, PropName { prop, has_default });
                continue;
            }
            let Some(declared) = variable.init.as_ref().and_then(|value| self.props_of(value)) else {
                self.others.add_all(bound_names(&variable.id));
                continue;
            };
            let is_model = declared.is_model;
            self.add(declared);
            match &variable.id {
                // The name is the value of the prop, in a ref that the template reads the value of
                id if is_model => self.others.add_all(bound_names(id)),
                BindingPattern::BindingIdentifier(id) => {
                    self.objects.add(id.name.to_string());
                    self.rests.add(id.name.to_string());
                }
                BindingPattern::ObjectPattern(pattern) => self.destructuring(pattern),
                _ => {}
            }
        }
    }

    fn add(&mut self, props: Declared) {
        match &mut self.declared {
            Some(declared) if props.is_told => declared.extend(props.names.iter().cloned()),
            declared => *declared = None,
        }
        if props.is_model {
            return;
        }
        let defaults: FxHashSet<_> = props.defaults.into_iter().collect();
        for name in props.names {
            let has_default = defaults.contains(&name);
            let prop = name.clone();
            self.names.set(name.clone(), PropName { prop, has_default });
            if !has_default {
                self.locals.set(name.clone(), name);
            }
        }
    }

    /// `const { label, title: heading, size = 1, ...rest } = props`
    fn destructuring(&mut self, pattern: &ObjectPattern<'_>) {
        let mut taken = Some(vec![]);
        for property in &pattern.properties {
            let prop = key_name(&property.key);
            match (&mut taken, &prop) {
                (Some(taken), Some(prop)) => taken.push(prop.clone()),
                _ => taken = None,
            }
            let (value, has_default) = match &property.value {
                BindingPattern::AssignmentPattern(assignment) => (&assignment.left, true),
                value => (value, false),
            };
            let (Some(prop), BindingPattern::BindingIdentifier(id)) = (prop, value) else {
                continue;
            };
            let name = id.name.to_string();
            if has_default {
                // A default value is rendered when the usage site omits the prop
                self.locals.delete(&prop);
                self.locals.delete(&name);
            } else {
                self.locals.set(name.clone(), prop.clone());
            }
            self.names.set(name, PropName { prop, has_default });
        }
        if let Some(rest) = &pattern.rest
            && let BindingPattern::BindingIdentifier(id) = &rest.argument
        {
            self.rests.add(id.name.to_string());
            self.omitted.set(id.name.to_string(), taken);
        }
    }

    /// What an expression that declares the props is: `defineProps(...)` (with `withDefaults`), `defineModel(...)`,
    /// `$props()`, or `Astro.props`.
    fn props_of(&self, expression: &Expression<'_>) -> Option<Declared> {
        match (self.framework, Bare::of(expression)) {
            (Framework::Astro, Bare::Member(member)) => {
                (member.property.name == "props" && is_named(&member.object, "Astro")).then(Declared::default)
            }
            (Framework::Svelte, Bare::Call(call)) => is_named(&call.callee, "$props").then(Declared::default),
            (Framework::Vue, Bare::Call(call)) => {
                let Expression::Identifier(callee) = &call.callee else {
                    return None;
                };
                match callee.name.as_str() {
                    "defineProps" => Some(define_props(call)),
                    "defineModel" => Some(define_model(call)),
                    "withDefaults" => {
                        let mut declared = self.props_of(call.arguments.first()?.as_expression()?)?;
                        if let Some(Argument::ObjectExpression(defaults)) = call.arguments.get(1) {
                            declared.defaults.extend(keys_of(defaults));
                        }
                        declared.is_model = false;
                        Some(declared)
                    }
                    _ => None,
                }
            }
            _ => None,
        }
    }
}

fn is_named(expression: &Expression<'_>, name: &str) -> bool {
    matches!(expression, Expression::Identifier(id) if id.name == name)
}

/// See <https://vuejs.org/guide/components/v-model.html#v-model-arguments>.
fn define_model(call: &CallExpression<'_>) -> Declared {
    let (name, is_told) = match call.arguments.first() {
        Some(Argument::StringLiteral(name)) => (name_of(name.value), true),
        argument => (
            "modelValue".to_owned(),
            matches!(argument, None | Some(Argument::ObjectExpression(_))),
        ),
    };
    Declared {
        names: vec![name],
        defaults: vec![],
        is_told,
        is_model: true,
    }
}

fn define_props(call: &CallExpression<'_>) -> Declared {
    let type_argument = call.type_arguments.as_ref().and_then(|types| types.params.first());
    let (names, defaults): (Vec<_>, Vec<_>) = match (call.arguments.first(), type_argument) {
        (Some(Argument::ArrayExpression(array)), _) => {
            let names = array.elements.iter().map(|element| match element {
                ArrayExpressionElement::StringLiteral(name) => Some(name_of(name.value)),
                _ => None,
            });
            (names.collect(), vec![])
        }
        (Some(Argument::ObjectExpression(object)), _) => {
            let defaults = object.properties.iter().filter_map(|property| match property {
                ObjectPropertyKind::ObjectProperty(property) if !property.shorthand => match &property.value {
                    Expression::ObjectExpression(options) if keys_of(options).any(|key| key == "default") => {
                        key_name(&property.key)
                    }
                    _ => None,
                },
                _ => None,
            });
            (
                object.properties.iter().map(property_name).collect(),
                defaults.collect(),
            )
        }
        (_, Some(TSType::TSTypeLiteral(literal))) => {
            let names = literal.members.iter().map(|member| match member {
                TSSignature::TSPropertySignature(property) => key_name(&property.key),
                TSSignature::TSMethodSignature(method) if method.kind == TSMethodSignatureKind::Method => {
                    key_name(&method.key)
                }
                _ => None,
            });
            (names.collect(), vec![])
        }
        _ => return Declared::default(),
    };
    Declared {
        is_told: names.iter().all(Option::is_some),
        names: names.into_iter().flatten().collect(),
        defaults,
        is_model: false,
    }
}

fn keys_of(object: &ObjectExpression<'_>) -> impl Iterator<Item = String> {
    object.properties.iter().filter_map(property_name)
}

fn property_name(property: &ObjectPropertyKind<'_>) -> Option<String> {
    match property {
        ObjectPropertyKind::ObjectProperty(property) => key_name(&property.key),
        ObjectPropertyKind::MethodProperty(method) => key_name(&method.key),
        ObjectPropertyKind::SpreadProperty(_) => None,
    }
}

fn key_name(key: &PropertyKey<'_>) -> Option<String> {
    match key {
        PropertyKey::StaticIdentifier(name) => Some(name.name.to_string()),
        PropertyKey::StaticStringLiteral(name) => Some(name_of(name.value)),
        _ => None,
    }
}

/// The names that a pattern gives to something, in the order of the code.
fn bound_names(pattern: &BindingPattern<'_>) -> Vec<String> {
    let mut names = vec![];
    add_bound_names(pattern, &mut names);
    names
}

fn add_bound_names(pattern: &BindingPattern<'_>, names: &mut Vec<String>) {
    let rest = match pattern {
        BindingPattern::BindingIdentifier(id) => {
            names.push(id.name.to_string());
            return;
        }
        BindingPattern::AssignmentPattern(assignment) => return add_bound_names(&assignment.left, names),
        BindingPattern::ObjectPattern(pattern) => {
            for property in &pattern.properties {
                add_bound_names(&property.value, names);
            }
            &pattern.rest
        }
        BindingPattern::ArrayPattern(pattern) => {
            for element in &pattern.elements {
                if let Some(element) = element.as_binding_pattern() {
                    add_bound_names(element, names);
                }
            }
            &pattern.rest
        }
    };
    if let Some(rest) = rest {
        add_bound_names(&rest.argument, names);
    }
}

/// The props of a component of Svelte 4: what it exports (`export let label`, `export { className as class }`).
fn exported_names(statements: &[Statement<'_>]) -> Vec<String> {
    let of_specifiers = |specifiers: &[ExportSpecifier<'_>]| {
        let names = specifiers.iter().map(|specifier| match &specifier.exported {
            ModuleExportName::IdentifierName(name) => name.name.to_string(),
            ModuleExportName::IdentifierReference(name) => name.name.to_string(),
            ModuleExportName::StringLiteral(name) => name_of(name.value),
        });
        names.collect::<Vec<_>>()
    };
    let names = statements.iter().flat_map(|statement| match statement {
        Statement::ExportDeclaration(export) => match &export.declaration {
            Declaration::VariableDeclaration(variables) => variables
                .declarations
                .iter()
                .flat_map(|variable| bound_names(&variable.id))
                .collect(),
            _ => vec![],
        },
        Statement::ExportNamedDeclaration(export) => of_specifiers(&export.specifiers),
        Statement::ExportFromDeclaration(export) => of_specifiers(&export.specifiers),
        _ => vec![],
    });
    names.collect()
}
