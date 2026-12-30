//! What each name of a file stands for, as far as it matters for a component that is loaded.

use oxc_ast::{
    AstKind,
    ast::{
        ArrayPatternElement, BindingPattern, Expression, IdentifierReference, ImportDeclaration,
        ImportDeclarationSpecifier, TSModuleReference, VariableDeclaration, VariableDeclarator,
    },
};
use oxc_semantic::{NodeId, Scoping, Semantic, SymbolFlags, SymbolId};
use oxc_str::{Ident, JSStr};
use rustc_hash::FxHashMap;

use crate::{
    loaders::{is_loader_module, is_loader_name},
    syntax::{export_name, key_of},
};

/// What a name stands for where it is declared.
#[derive(Clone, Copy)]
pub enum Meaning<'a> {
    /// An import of a loader.
    Loader,
    /// A parameter, a class, another import: no loader, whatever its name is, and no function that is known.
    Other,
    Function(NodeId),
    Variable(Variable<'a>),
}

#[derive(Clone, Copy)]
pub struct Variable<'a> {
    pub name: Ident<'a>,
    pub initializer: Option<&'a Expression<'a>>,
    pub taken: Taken,
    pub part: Part<'a>,
    /// `export let Item`, which is a prop of a component of Svelte.
    pub is_exported: bool,
    /// Whether nothing can set it to something else.
    pub is_const: bool,
}

/// What a variable has of its initializer.
#[derive(Clone, Copy)]
pub enum Part<'a> {
    Whole,
    Property(JSStr<'a>),
    /// A property with a default value, which the variable has when there is no such property.
    Unsure,
}

/// Which part of its initializer a variable is, as far as it matters for a loader.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Taken {
    All,
    /// A property with the name of a loader: `const { lazy: l } = React`.
    Loader,
    /// `const { default: l } = require('…')`
    Default,
    /// Another property.
    Property,
}

/// Which declaration a name stands for when a scope has several of it: the greater, and of two that are equal the later.
/// A `var` is written where it is assigned, and the others where they are declared.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Rank {
    Statement,
    Import,
    Var,
}

pub struct Meanings<'a>(FxHashMap<SymbolId, (Rank, Meaning<'a>)>);

impl<'a> Meanings<'a> {
    pub fn new(semantic: &Semantic<'a>) -> Self {
        let mut meanings = Self(FxHashMap::default());
        let nodes = semantic.nodes();
        for node in nodes.iter() {
            match node.kind() {
                AstKind::VariableDeclaration(it) => meanings.variables(it, nodes.parent_kind(node.id())),
                AstKind::Function(it) => {
                    let symbol = it.id.as_ref().and_then(|id| id.symbol_id.get());
                    let is_declared = it.is_declaration();
                    let meaning = if is_declared {
                        Meaning::Function(node.id())
                    } else {
                        Meaning::Other
                    };
                    meanings.declare(symbol, Rank::Statement, meaning);
                }
                AstKind::Class(it) => {
                    let symbol = it.id.as_ref().and_then(|id| id.symbol_id.get());
                    meanings.declare(symbol, Rank::Statement, Meaning::Other);
                }
                AstKind::TSEnumDeclaration(it) => {
                    meanings.declare(it.id.symbol_id.get(), Rank::Statement, Meaning::Other);
                }
                AstKind::FormalParameter(it) => meanings.names(&it.pattern, Rank::Statement),
                AstKind::FormalParameterRest(it) => meanings.names(&it.rest.argument, Rank::Statement),
                AstKind::CatchParameter(it) => meanings.names(&it.pattern, Rank::Statement),
                AstKind::ImportDeclaration(it) => meanings.imports(it),
                AstKind::TSImportEqualsDeclaration(it) => {
                    let is_of_loaders = matches!(&it.module_reference, TSModuleReference::ExternalModuleReference(module)
                        if is_loader_module(module.expression.value));
                    let is_loader = !it.import_kind.is_type() && (is_of_loaders || is_loader_name(it.id.name.into()));
                    meanings.import(it.id.symbol_id.get(), is_loader);
                }
                _ => {}
            }
        }
        meanings
    }

    /// `None` for a name that stands for no value, as that of a type or a namespace, and one that the file does not declare.
    pub fn get(&self, symbol: Option<SymbolId>) -> Option<(SymbolId, Meaning<'a>)> {
        let symbol = symbol?;
        self.0.get(&symbol).map(|(_, meaning)| (symbol, *meaning))
    }

    fn declare(&mut self, symbol: Option<SymbolId>, rank: Rank, meaning: Meaning<'a>) {
        if let Some(symbol) = symbol
            && self.0.get(&symbol).is_none_or(|(of_other, _)| *of_other <= rank)
        {
            self.0.insert(symbol, (rank, meaning));
        }
    }

    /// Declares each name of a pattern as a value that is not known.
    fn names(&mut self, pattern: &BindingPattern<'a>, rank: Rank) {
        match pattern {
            BindingPattern::BindingIdentifier(it) => self.declare(it.symbol_id.get(), rank, Meaning::Other),
            BindingPattern::AssignmentPattern(it) => self.names(&it.left, rank),
            BindingPattern::ObjectPattern(it) => {
                for property in &it.properties {
                    self.names(&property.value, rank);
                }
                if let Some(rest) = &it.rest {
                    self.names(&rest.argument, rank);
                }
            }
            BindingPattern::ArrayPattern(it) => {
                for pattern in it.elements.iter().filter_map(ArrayPatternElement::as_binding_pattern) {
                    self.names(pattern, rank);
                }
                if let Some(rest) = &it.rest {
                    self.names(&rest.argument, rank);
                }
            }
        }
    }

    fn variables(&mut self, it: &'a VariableDeclaration<'a>, parent: AstKind<'a>) {
        let rank = if it.kind.is_var() { Rank::Var } else { Rank::Statement };
        let is_exported = matches!(parent, AstKind::ExportDeclaration(_));
        let is_of_loop = matches!(parent, AstKind::ForInStatement(_) | AstKind::ForOfStatement(_));
        for declarator in &it.declarations {
            if is_of_loop {
                self.names(&declarator.id, rank);
            } else {
                self.variable(declarator, rank, is_exported, it.kind.is_const());
            }
        }
    }

    fn variable(&mut self, it: &'a VariableDeclarator<'a>, rank: Rank, is_exported: bool, is_const: bool) {
        let with = |name, taken, part| {
            Meaning::Variable(Variable {
                name,
                initializer: it.init.as_ref(),
                taken,
                part,
                is_exported,
                is_const,
            })
        };
        let pattern = match &it.id {
            BindingPattern::BindingIdentifier(id) => {
                return self.declare(id.symbol_id.get(), rank, with(id.name, Taken::All, Part::Whole));
            }
            BindingPattern::ObjectPattern(pattern) => pattern,
            pattern => return self.names(pattern, rank),
        };
        for property in &pattern.properties {
            let (name, has_default) = match &property.value {
                BindingPattern::AssignmentPattern(it) => (&it.left, true),
                pattern => (pattern, false),
            };
            match (name, key_of(&property.key)) {
                (BindingPattern::BindingIdentifier(id), Some(key)) => {
                    let part = if has_default { Part::Unsure } else { Part::Property(key) };
                    self.declare(id.symbol_id.get(), rank, with(id.name, taken(key), part));
                }
                _ => self.names(name, rank),
            }
        }
        if let Some(rest) = &pattern.rest {
            self.names(&rest.argument, rank);
        }
    }

    fn import(&mut self, symbol: Option<SymbolId>, is_loader: bool) {
        self.declare(
            symbol,
            Rank::Import,
            if is_loader { Meaning::Loader } else { Meaning::Other },
        );
    }

    /// The module that a name is imported from is not asked, as it can be one that exports the loaders of another again.
    /// Only a default import can have any name, and is then told by its module.
    fn imports(&mut self, it: &'a ImportDeclaration<'a>) {
        for specifier in it.specifiers.iter().flatten() {
            let local = specifier.local();
            let has_name = is_loader_name(local.name.into());
            let is_loader = !it.import_kind.is_type()
                && it.phase.is_none()
                && match specifier {
                    ImportDeclarationSpecifier::ImportSpecifier(it) => {
                        !it.import_kind.is_type() && (is_loader_name(export_name(&it.imported)) || has_name)
                    }
                    ImportDeclarationSpecifier::ImportDefaultSpecifier(_) => {
                        is_loader_module(it.source.value) || has_name
                    }
                    ImportDeclarationSpecifier::ImportNamespaceSpecifier(_) => false,
                };
            self.import(local.symbol_id.get(), is_loader);
        }
    }
}

fn taken(key: JSStr<'_>) -> Taken {
    if key == "default" {
        Taken::Default
    } else if is_loader_name(key) {
        Taken::Loader
    } else {
        Taken::Property
    }
}

/// The variable of a reference. That a value is asked of an import of a type is an error of the type checker, and the name
/// is still that of the import.
pub fn symbol_of(scoping: &Scoping, reference: &IdentifierReference<'_>) -> Option<SymbolId> {
    let symbol = (reference.reference_id.get()).and_then(|reference| scoping.get_reference(reference).symbol_id());
    symbol.or_else(|| {
        scoping
            .get_root_binding(reference.name)
            .filter(|symbol| scoping.symbol_flags(*symbol).contains(SymbolFlags::TypeImport))
    })
}
