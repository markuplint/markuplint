//! The cases of the specs of `packages/@markuplint/pretenders`, each with the whole of what a module gives.

mod bindings;
mod declared;
mod dynamic_import_name;
mod export_table;
mod globals;
mod json;
mod limits;
mod options;
mod recovery;
mod registrations;
mod script_imports;
mod specifiers;
mod syntax;

use markuplint_module_index::{Binding, BindingType, Component, ExportEntry, Language, Module, read};

/// What a case is about, its source and what is expected of it.
type Case<'a> = (&'a str, &'a str, &'a [&'a str]);

fn module(source: &str, language: Language) -> Module {
    read(&source.encode_utf16().collect::<Vec<_>>(), language)
}

fn check(language: Language, cases: &[Case<'_>], given: impl Fn(&Module) -> Vec<String>) {
    let wrong: Vec<_> = cases
        .iter()
        .filter_map(|(name, source, expected)| {
            let given = given(&module(source, language));
            (given != *expected).then(|| format!("{name}\n{source}\nexpected {expected:?}\n   given {given:?}"))
        })
        .collect();
    assert!(wrong.is_empty(), "{}", wrong.join("\n\n"));
}

/// Checks the names that a module imports: `<name> = <export> of <module> (<type>)`.
fn check_bindings(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| it.bindings.iter().map(binding).collect());
}

fn binding(it: &Binding) -> String {
    let of_type = match it.r#type {
        BindingType::Default => "default",
        BindingType::Named => "named",
        BindingType::Namespace => "namespace",
        BindingType::Dynamic => "dynamic",
    };
    format!("{} = {} of {} ({of_type})", it.local_name, it.imported_name, it.source)
}

/// Checks the exports of a module: `<name>: <local name>`, `<name>: <export> of <module>`, and `* of <module>`.
fn check_exports(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        let names = it.exports.by_name.iter();
        let stars = it.exports.star_re_export_sources.iter();
        names
            .map(|(name, of_name)| format!("{name}: {}", entry(of_name)))
            .chain(stars.map(|source| format!("* of {source}")))
            .collect()
    });
}

fn entry(it: &ExportEntry) -> String {
    match it {
        ExportEntry::Local { local_name, wraps } => match wraps {
            Some(wraps) => format!("{local_name} wraps {}", entry(wraps)),
            None => local_name.to_string(),
        },
        ExportEntry::ReExport(it) => {
            let how = if it.via_import { " (import)" } else { "" };
            format!("{} of {}{how}", it.imported_name, it.source)
        }
    }
}

/// Checks the components that a module registers: `<key>: <name>`.
fn check_registrations(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        let registrations = it.registrations.iter();
        registrations.map(|it| format!("{}: {}", it.key, it.name)).collect()
    });
}

/// Checks the components that a module gives to all the templates: `<name>: <export> of <module>`, and `<name>: ?`.
fn check_globals(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| it.globals.iter().map(component).collect());
}

/// Checks the names that a module gives to something itself, as [`check_globals`] has them.
fn check_declared(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        (it.declared.iter())
            .map(|it| component(&it.component) + if it.is_writable { " (writable)" } else { "" })
            .collect()
    });
}

/// Checks what the tags of JSX are that are not what the top has, as [`check_declared`] has it.
fn check_tags(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        (it.tags.iter())
            .map(|it| component(&it.component) + if it.is_hidden { " (hidden)" } else { "" })
            .collect()
    });
}

/// Checks what the option `components` registers, as [`check_globals`] has it.
fn check_registered(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        it.options.components.iter().map(component).collect()
    });
}

fn component(it: &Component) -> String {
    match &it.from {
        Some((source, imported_name)) => format!("{}: {imported_name} of {source}", it.name),
        None => format!("{}: ?", it.name),
    }
}

/// Checks what a component names by itself: `<name>` of its own, `components.<key>`, and `components.?`.
fn check_options(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        let it = &it.options;
        let components = it.components.iter().map(|it| format!("components.{}", it.name));
        (it.names.iter().map(ToString::to_string))
            .chain(components)
            .chain(it.has_more_components.then(|| "components.?".to_owned()))
            .collect()
    });
}

/// Checks the modules that a file names.
fn check_specifiers(language: Language, cases: &[Case<'_>]) {
    check(language, cases, |it| {
        it.specifiers.iter().map(ToString::to_string).collect()
    });
}
