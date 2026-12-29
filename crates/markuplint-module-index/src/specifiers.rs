//! The modules that a file names, which are those that a program of TypeScript with `allowJs` goes on to from it: also for
//! a type, for nothing but the effects of the module, and in the comments of a file of JavaScript that say its types.
//!
//! Left out is what no text of the source tells: a specifier that is not a string, `import source`, and the empty one, which
//! names no module.

use oxc_ast::{
    AstKind,
    ast::{Declaration, Expression, ImportPhase, Statement, TSModuleReference},
};
use oxc_semantic::Semantic;
use oxc_str::JSStr;

use crate::{
    jsdoc,
    module::Language,
    syntax::string_of,
    text::{Text, is_relative},
};

pub fn specifiers(semantic: &Semantic<'_>, language: Language) -> Vec<Text> {
    let program = semantic.nodes().program();
    let mut found: Vec<(u32, Text)> = vec![];
    of_statements(&program.body, &mut |start, source| found.push((start, source.into())));
    for node in semantic.nodes().iter() {
        let named = match node.kind() {
            AstKind::ImportExpression(it) if it.phase != Some(ImportPhase::Source) => {
                string_of(&it.source).map(|source| (it.span.start, source))
            }
            AstKind::TSImportType(it) => Some((it.span.start, it.source.value)),
            AstKind::CallExpression(it) if language == Language::JavaScript && !it.optional => {
                match (&it.callee, it.arguments.as_slice()) {
                    (Expression::Identifier(callee), [only]) if callee.name == "require" => only
                        .as_expression()
                        .and_then(string_of)
                        .map(|source| (it.span.start, source)),
                    _ => None,
                }
            }
            _ => None,
        };
        found.extend(named.map(|(start, source)| (start, source.into())));
    }
    if language == Language::JavaScript {
        jsdoc::modules(semantic, |start, source| found.push((start, source.into())));
    }
    found.sort_by_key(|(start, _)| *start);
    found
        .into_iter()
        .map(|(_, source)| source)
        .filter(|source| !source.is_empty())
        .collect()
}

fn of_statements<'a>(statements: &[Statement<'a>], found: &mut impl FnMut(u32, JSStr<'a>)) {
    let mut is_module = None;
    for statement in statements {
        if let Some((start, source)) = named_by(statement) {
            found(start, source);
        } else if let Statement::TSExternalModuleDeclaration(it) = statement
            && it.declare
            && !*is_module.get_or_insert_with(|| statements.iter().any(is_of_module))
        {
            // It declares a module that is not of the program, which has no place that a relative specifier starts from. In
            // a file that is a module it adds to another one
            for statement in it.body.iter().flat_map(|body| &body.body) {
                if let Some((start, source)) = named_by(statement)
                    && !is_relative(source)
                {
                    found(start, source);
                }
            }
        }
    }
}

fn is_of_module(statement: &Statement<'_>) -> bool {
    match statement {
        Statement::TSImportEqualsDeclaration(it) => {
            matches!(it.module_reference, TSModuleReference::ExternalModuleReference(_))
        }
        Statement::TSNamespaceExportDeclaration(_) => false,
        statement => statement.is_module_declaration(),
    }
}

/// The module that a statement names.
fn named_by<'a>(statement: &Statement<'a>) -> Option<(u32, JSStr<'a>)> {
    let import = match statement {
        Statement::ImportDeclaration(it) if it.phase != Some(ImportPhase::Source) => {
            return Some((it.span.start, it.source.value));
        }
        Statement::ExportFromDeclaration(it) => return Some((it.span.start, it.source.value)),
        Statement::ExportAllDeclaration(it) => return Some((it.span.start, it.source.value)),
        Statement::TSImportEqualsDeclaration(it) => it,
        Statement::ExportDeclaration(it) => match &it.declaration {
            Declaration::TSImportEqualsDeclaration(it) => it,
            _ => return None,
        },
        _ => return None,
    };
    match &import.module_reference {
        TSModuleReference::ExternalModuleReference(it) => Some((import.span.start, it.expression.value)),
        _ => None,
    }
}
