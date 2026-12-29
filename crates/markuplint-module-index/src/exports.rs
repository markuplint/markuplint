use oxc_ast::ast::{
    BindingPattern, ChainElement, Class, Declaration, ExportDefaultDeclarationKind, ExportSpecifier, Expression,
    Function, ImportDeclarationSpecifier, ImportPhase, Statement, VariableDeclaration,
};
use oxc_str::{Ident, JSStr};
use rustc_hash::FxHashMap;

use crate::{
    loaders::Loaded,
    module::{ExportEntry, ExportTable, ImportedFrom},
    names::Names,
    syntax::{export_name, first_argument},
    text::Text,
};

/// The name of a default export without one of its own.
const DEFAULT: &str = "default";

/// What the exports of a module stand for. Only the statements of the module and the initializers of its variables are
/// read, and an export of a type is left out.
pub fn export_table<'a>(statements: &'a [Statement<'a>], names: &Names<'a, '_>) -> ExportTable {
    let file = File::new(statements, names);
    let mut table = Table::default();
    for statement in statements {
        match statement {
            Statement::ExportDefaultDeclaration(it) => match &it.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(it) => table.of_default(function_name(it)),
                ExportDefaultDeclarationKind::ClassDeclaration(it) => table.of_default(class_name(it)),
                declaration => {
                    if let Some(expression) = declaration.as_expression() {
                        table.set(DEFAULT.into(), file.of_default(expression, names));
                    }
                }
            },
            Statement::ExportDeclaration(it) => table.declaration(&it.declaration, &file),
            Statement::ExportNamedDeclaration(it) if !it.export_kind.is_type() => {
                for specifier in &it.specifiers {
                    table.of_this_module(specifier, &file);
                }
            }
            Statement::ExportFromDeclaration(it) if !it.export_kind.is_type() => {
                for specifier in &it.specifiers {
                    if it.source.value.is_empty() {
                        table.of_this_module(specifier, &file);
                    } else if !specifier.export_kind.is_type() {
                        let entry = re_export(it.source.value, export_name(&specifier.local), false);
                        table.set(export_name(&specifier.exported), entry);
                    }
                }
            }
            Statement::ExportAllDeclaration(it) if !it.export_kind.is_type() && !it.source.value.is_empty() => {
                match &it.exported {
                    Some(name) => table.set(export_name(name), re_export(it.source.value, "*".into(), false)),
                    None => table.stars.push(it.source.value.into()),
                }
            }
            _ => {}
        }
    }
    ExportTable {
        by_name: (table.entries.into_iter())
            .map(|(name, entry)| (name.into(), entry))
            .collect(),
        star_re_export_sources: table.stars,
    }
}

fn re_export(source: JSStr<'_>, imported: JSStr<'_>, via_import: bool) -> ExportEntry {
    ExportEntry::ReExport(ImportedFrom {
        source: source.into(),
        imported_name: imported.into(),
        via_import,
    })
}

fn local(name: JSStr<'_>, wraps: Option<ExportEntry>) -> ExportEntry {
    ExportEntry::Local {
        local_name: name.into(),
        wraps: wraps.map(Box::new),
    }
}

#[derive(Default)]
struct Table<'a> {
    entries: Vec<(JSStr<'a>, ExportEntry)>,
    places: FxHashMap<JSStr<'a>, usize>,
    stars: Vec<Text>,
}

impl<'a> Table<'a> {
    fn set(&mut self, name: JSStr<'a>, entry: ExportEntry) {
        if let Some(place) = self.places.get(&name) {
            self.entries[*place].1 = entry;
        } else {
            self.places.insert(name, self.entries.len());
            self.entries.push((name, entry));
        }
    }

    fn of_default(&mut self, name: Option<Ident<'a>>) {
        self.set(DEFAULT.into(), local(name.map_or(DEFAULT.into(), JSStr::from), None));
    }

    fn declaration(&mut self, declaration: &'a Declaration<'a>, file: &File<'a>) {
        match declaration {
            Declaration::VariableDeclaration(it) => {
                for name in variables(it).map(|(name, _)| name) {
                    self.set(name.into(), file.declared(name.into()));
                }
            }
            Declaration::FunctionDeclaration(it) => self.named(function_name(it)),
            Declaration::ClassDeclaration(it) => self.named(class_name(it)),
            _ => {}
        }
    }

    fn named(&mut self, name: Option<Ident<'a>>) {
        if let Some(name) = name {
            self.set(name.into(), local(name.into(), None));
        }
    }

    fn of_this_module(&mut self, specifier: &'a ExportSpecifier<'a>, file: &File<'a>) {
        if !specifier.export_kind.is_type() {
            let exported = export_name(&specifier.exported);
            // A module is no component, which the default export is taken for
            let entry = file.local(export_name(&specifier.local), exported != DEFAULT);
            self.set(exported, entry);
        }
    }
}

fn function_name<'a>(it: &Function<'a>) -> Option<Ident<'a>> {
    it.id.as_ref().map(|id| id.name)
}

fn class_name<'a>(it: &Class<'a>) -> Option<Ident<'a>> {
    it.id.as_ref().map(|id| id.name)
}

fn variables<'a>(it: &'a VariableDeclaration<'a>) -> impl Iterator<Item = (Ident<'a>, Option<&'a Expression<'a>>)> {
    it.declarations.iter().filter_map(|declarator| match &declarator.id {
        BindingPattern::BindingIdentifier(id) => Some((id.name, declarator.init.as_ref())),
        _ => None,
    })
}

/// What the statements of a module say of its names.
struct File<'a> {
    /// Each with the module and the name that it is imported from, which is `*` for a whole module.
    imports: FxHashMap<JSStr<'a>, (JSStr<'a>, JSStr<'a>)>,
    /// The variables that a loader call initializes.
    loads: FxHashMap<JSStr<'a>, Loaded<'a>>,
}

impl<'a> File<'a> {
    fn new(statements: &'a [Statement<'a>], names: &Names<'a, '_>) -> Self {
        let mut file = Self {
            imports: FxHashMap::default(),
            loads: FxHashMap::default(),
        };
        for statement in statements {
            let declaration = match statement {
                Statement::VariableDeclaration(it) => it,
                Statement::ExportDeclaration(it) => match &it.declaration {
                    Declaration::VariableDeclaration(it) => it,
                    _ => continue,
                },
                Statement::ImportDeclaration(it) => {
                    // `import source` binds the source of a module, which has no exports
                    if it.import_kind.is_type() || it.phase == Some(ImportPhase::Source) {
                        continue;
                    }
                    for specifier in it.specifiers.iter().flatten() {
                        let imported = match specifier {
                            ImportDeclarationSpecifier::ImportSpecifier(it) if it.import_kind.is_type() => continue,
                            ImportDeclarationSpecifier::ImportSpecifier(it) => export_name(&it.imported),
                            ImportDeclarationSpecifier::ImportDefaultSpecifier(_) => DEFAULT.into(),
                            ImportDeclarationSpecifier::ImportNamespaceSpecifier(_) => "*".into(),
                        };
                        file.imports
                            .insert(specifier.name().into(), (it.source.value, imported));
                    }
                    continue;
                }
                _ => continue,
            };
            for (name, initializer) in variables(declaration) {
                if let Some(loaded) = initializer.and_then(|initializer| names.loaded_by(initializer)) {
                    file.loads.insert(name.into(), loaded);
                }
            }
        }
        file
    }

    /// The entry of `export default <expression>`.
    fn of_default(&self, expression: &'a Expression<'a>, names: &Names<'a, '_>) -> ExportEntry {
        if let Expression::Identifier(it) = expression {
            return self.local(it.name.into(), false);
        }
        let wraps = match names.loaded_by(expression) {
            Some(loaded) => Some(re_export(loaded.source, loaded.imported, true)),
            None => wrapped(expression).map(|name| self.local(name.into(), false)),
        };
        local(DEFAULT.into(), wraps)
    }

    /// A name of the file. One that it imports is followed to the module that declares it.
    fn local(&self, name: JSStr<'a>, with_modules: bool) -> ExportEntry {
        match self.imports.get(&name) {
            Some((source, imported)) if with_modules || *imported != "*" => re_export(*source, *imported, true),
            _ => self.declared(name),
        }
    }

    fn declared(&self, name: JSStr<'a>) -> ExportEntry {
        let loaded = self.loads.get(&name);
        local(
            name,
            loaded.map(|loaded| re_export(loaded.source, loaded.imported, true)),
        )
    }
}

/// The name that a call wraps: its first argument, or that of the outermost of several calls. A component is given to the
/// outer call and what it is configured with to the inner one (`connect(map)(Item)`), and a call that takes more takes the
/// component first (`Object.assign(Root, { Item })`).
fn wrapped<'a>(expression: &'a Expression<'a>) -> Option<Ident<'a>> {
    let mut current = expression;
    loop {
        current = match current {
            Expression::Identifier(it) => return Some(it.name),
            Expression::ParenthesizedExpression(it) => &it.expression,
            Expression::TSAsExpression(it) => &it.expression,
            Expression::TSSatisfiesExpression(it) => &it.expression,
            Expression::TSNonNullExpression(it) => &it.expression,
            Expression::CallExpression(it) => first_argument(it)?,
            Expression::ImportExpression(it) => &it.source,
            Expression::ChainExpression(it) => match &it.expression {
                ChainElement::CallExpression(it) => first_argument(it)?,
                ChainElement::TSNonNullExpression(it) => &it.expression,
                _ => return None,
            },
            _ => return None,
        }
    }
}
