use markuplint_js_analysis::stack_for;
use markuplint_jsx_parser::with_stack_of;
use oxc_allocator::Allocator;
use oxc_ast::{
    AstKind,
    ast::{ImportDeclaration, ImportDeclarationSpecifier, ImportExpression, ImportPhase, Statement},
};
use oxc_parser::{ParseOptions, ParserReturn, Source};
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;
use oxc_str::JSStr;

use crate::{
    declared::{declared, tags},
    exports::export_table,
    globals::globals,
    names::Names,
    options::options,
    recovery::{Outcome, without_errors},
    registrations::registrations,
    specifiers::specifiers,
    syntax::{export_name, string_of},
    text::{Text, to_utf8},
};

/// How a file is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Language {
    /// JavaScript, with or without JSX: `.js`, `.mjs`, `.cjs` and `.jsx`. Only here a call of `require` is an import.
    JavaScript,
    /// TypeScript with JSX: `.tsx`, and the ESM of MDX.
    Tsx,
    /// TypeScript without JSX, where `<T>a` is a type assertion.
    TypeScript,
}

/// What a module imports and exports.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Module {
    /// Whether the parser found a syntax error. The rest is then that of the statements without one.
    pub is_broken: bool,
    /// In the order of the source.
    pub bindings: Vec<Binding>,
    pub exports: ExportTable,
    pub registrations: Vec<Registration>,
    pub options: Options,
    /// What it gives a name to itself.
    pub declared: Vec<Declared>,
    /// What the tags of JSX are that are not what the module has under their names at its top.
    pub tags: Vec<Tag>,
    /// The components that all the templates of an app of Vue can have by their names.
    pub globals: Vec<Component>,
    /// The modules that the file names, in the order of the source, as often as it names them.
    pub specifiers: Vec<Text>,
}

/// A name that an import binds.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Binding {
    /// `*` for a dynamic import that is assigned to no name.
    pub local_name: Text,
    /// `default`, the name of the export, or `*` for a whole module and for a dynamic import without a name.
    pub imported_name: Text,
    pub source: Text,
    pub r#type: BindingType,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BindingType {
    /// `import X from`
    Default,
    /// `import { X } from`
    Named,
    /// `import * as X from`, and `const X = await import('…')`
    Namespace,
    /// `import('…')`
    Dynamic,
}

/// An export of another module.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImportedFrom {
    pub source: Text,
    /// `*` for the whole module.
    pub imported_name: Text,
    /// The file imports it, by a statement or by a loader call, and exports it then. What follows the imports finds the
    /// module already.
    pub via_import: bool,
}

/// What an exported name stands for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ExportEntry {
    Local {
        /// `default` for a default export without a name: no variable can have that name.
        local_name: Text,
        /// The binding that a default export without a name wraps (`memo(Item)`), or the export that a loader call loads.
        wraps: Option<Box<ExportEntry>>,
    },
    ReExport(ImportedFrom),
}

/// What a module exports. An export of a type is left out, as a type is no component.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct ExportTable {
    /// In the order in which each name is first exported. A name that is exported again has what the last one says.
    pub by_name: Vec<(Text, ExportEntry)>,
    /// The modules of `export * from`.
    pub star_re_export_sources: Vec<Text>,
}

/// A component in the `components` option of Vue.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Registration {
    /// What the template names it by.
    pub key: Text,
    /// The binding that holds it.
    pub name: Text,
}

/// What a component of Vue gives a name to by its options.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Options {
    /// The names of the component itself.
    pub names: Vec<Text>,
    /// What is registered in `components`, by its keys.
    pub components: Vec<Component>,
    /// Whether the component has some whose keys are not in the source, such as those of an object that is spread in it.
    pub has_more_components: bool,
}

/// A name of a component, and what is known of the component.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Component {
    /// As it is declared or registered. A template of Vue can write it in other ways.
    pub name: Text,
    /// The module that the component is imported from, and its export, `*` for the whole module. `None` when it is not known
    /// what the component is.
    pub from: Option<(Text, Text)>,
}

/// A name that a module gives to something itself at its top.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Declared {
    pub component: Component,
    /// Whether something that is not in the module can set it to something else than the import that is known: it is a `let` or
    /// a `var`, which the template of a component can set, and in Svelte 4 what uses the component (`export let Icon`).
    pub is_writable: bool,
}

/// A name that tags of JSX have in a part of the module that gives it to something else than the top does.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tag {
    pub component: Component,
    /// Whether a tag can be something else than the component that a scan of the module finds under the name, of which there is
    /// one at most: a parameter has the name too, or a variable of another function.
    pub is_hidden: bool,
}

/// Reads a module.
#[must_use]
pub fn read(source: &[u16], language: Language) -> Module {
    let source = to_utf8(source);
    with_stack_of(stack_for(source.len()), || read_here(&source, language))
}

fn read_here(source: &str, language: Language) -> Module {
    let allocator = Allocator::default();
    let source_type = match language {
        Language::TypeScript => SourceType::ts(),
        Language::Tsx | Language::JavaScript => SourceType::tsx(),
    };
    let mut parsed = match language {
        // `a<b>(c)` is two comparisons in JavaScript. Only a file that is none of it can have types all the same
        Language::JavaScript => Some(parse(source, SourceType::jsx(), &allocator)),
        Language::Tsx | Language::TypeScript => None,
    }
    .filter(|parsed| parsed.diagnostics.is_empty())
    .unwrap_or_else(|| parse(source, source_type, &allocator));
    let is_broken = !parsed.diagnostics.is_empty();
    let rest;
    if let Outcome::GaveUp { .. } = outcome_of(&parsed, source) {
        rest = without_errors(source, |text| {
            let allocator = Allocator::default();
            let outcome = outcome_of(&parse(text, source_type, &allocator), text);
            if matches!(outcome, Outcome::Read) && text.contains("await") {
                // By itself it can be a name, but not in what has an import or an export
                let module = format!("{text}\n;export {{}};");
                return outcome_of(&parse(&module, source_type, &allocator), &module);
            }
            outcome
        });
        parsed = parse(&rest, source_type, &allocator);
    }
    let program = &parsed.program;
    let semantic = SemanticBuilder::new().with_build_nodes(true).build(program).semantic;

    // The order in which nodes are visited is not everywhere that of the source
    let mut imports: Vec<_> = (semantic.nodes().iter())
        .filter_map(|node| match node.kind() {
            AstKind::ImportExpression(it) if it.phase.is_none() => Some(it),
            _ => None,
        })
        .collect();
    imports.sort_unstable_by_key(|it| it.span.start);

    let names = Names::new(&semantic, &imports);
    let (options, registrations) = options(&semantic, &names, registrations(&semantic, &imports));
    let bindings = bindings(&program.body, &imports, &names);
    Module {
        is_broken,
        declared: declared(&semantic, &names, &bindings),
        tags: tags(&semantic, &names, &bindings),
        bindings,
        exports: export_table(&program.body, &names),
        options,
        registrations,
        globals: globals(&semantic, &names),
        specifiers: specifiers(&semantic, language),
    }
}

fn parse<'a>(source: &'a str, source_type: SourceType, allocator: &'a Allocator) -> ParserReturn<'a> {
    let options = ParseOptions {
        allow_return_outside_function: true,
        ..ParseOptions::default()
    };
    Source::from_str(source, source_type, allocator).parse_with_options(options)
}

/// Whether the parser gives the whole of a text. It also gives a tree where the text is wrong in two ways that change what it
/// has in it: something that is not closed (a comment, a string, a template literal), and an escape that is none.
fn outcome_of(parsed: &ParserReturn<'_>, text: &str) -> Outcome {
    let error = parsed.diagnostics.iter().enumerate().find_map(|(index, error)| {
        let Some(label) = error.labels.first() else {
            return parsed.fatal_error.then_some(text.len());
        };
        let start = label.offset() as usize;
        let is_fatal = parsed.fatal_error && index + 1 == parsed.diagnostics.len()
            || error.message.starts_with("Unterminated")
            || text.get(start..).is_some_and(|it| it.starts_with('\\'));
        // What is not closed is an error from its start on
        is_fatal.then(|| start + (label.len() as usize).saturating_sub(1))
    });
    match error {
        Some(at) => Outcome::GaveUp { at },
        None if parsed.fatal_error => Outcome::GaveUp { at: text.len() },
        None => Outcome::Read,
    }
}

fn bindings<'a>(
    statements: &'a [Statement<'a>],
    imports: &[&'a ImportExpression<'a>],
    names: &Names<'a, '_>,
) -> Vec<Binding> {
    let mut bindings = vec![];
    let mut imports = imports.iter().peekable();
    let mut declarations = statements.iter().filter_map(|statement| match statement {
        Statement::ImportDeclaration(it) => Some(it),
        _ => None,
    });
    loop {
        let declaration = declarations.next();
        let end = declaration.map_or(u32::MAX, |it| it.span.start);
        while let Some(it) = imports.next_if(|it| it.span.start < end) {
            dynamic(it, names, &mut bindings);
        }
        match declaration {
            Some(it) => of_statement(it, &mut bindings),
            None => return bindings,
        }
    }
}

fn dynamic<'a>(it: &'a ImportExpression<'a>, names: &Names<'a, '_>, bindings: &mut Vec<Binding>) {
    let Some(source) = string_of(&it.source) else {
        return;
    };
    let source = Text::from(source);
    let given = names.of_import(it);
    if given.is_empty() {
        bindings.push(Binding {
            local_name: "*".into(),
            imported_name: "*".into(),
            source,
            r#type: BindingType::Dynamic,
        });
        return;
    }
    bindings.extend(given.into_iter().map(|name| Binding {
        local_name: name.local.into(),
        imported_name: name.imported.unwrap_or(JSStr::from("*")).into(),
        source: source.clone(),
        r#type: if name.imported.is_some() {
            BindingType::Dynamic
        } else {
            BindingType::Namespace
        },
    }));
}

fn of_statement(it: &ImportDeclaration<'_>, bindings: &mut Vec<Binding>) {
    // `import source` binds the source of a module, which has no exports
    if it.import_kind.is_type() || it.phase == Some(ImportPhase::Source) {
        return;
    }
    let source = Text::from(it.source.value);
    for specifier in it.specifiers.iter().flatten() {
        let (imported_name, r#type) = match specifier {
            ImportDeclarationSpecifier::ImportSpecifier(it) if it.import_kind.is_type() => continue,
            ImportDeclarationSpecifier::ImportSpecifier(it) => (export_name(&it.imported).into(), BindingType::Named),
            ImportDeclarationSpecifier::ImportDefaultSpecifier(_) => ("default".into(), BindingType::Default),
            ImportDeclarationSpecifier::ImportNamespaceSpecifier(_) => ("*".into(), BindingType::Namespace),
        };
        bindings.push(Binding {
            local_name: JSStr::from(specifier.name()).into(),
            imported_name,
            source: source.clone(),
            r#type,
        });
    }
}
