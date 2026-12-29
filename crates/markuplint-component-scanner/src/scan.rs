use std::ops::Range;

use markuplint_js_analysis::{Analysis, stack_for};
use markuplint_jsx_parser::{to_utf8, with_stack_of};
use markuplint_utf16::Utf16Index;
use oxc_allocator::Allocator;
use oxc_ast::{AstKind, ast::Expression};
use oxc_parser::{ParseOptions, Source};
use oxc_semantic::{Scoping, Semantic, SemanticBuilder, SymbolId};
use oxc_span::{SourceType, Span};
use oxc_syntax::operator::AssignmentOperator;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    find::{Declaration, find, wrapped},
    rendered::{File, Node, NodeId, Nodes, Rendering, render},
};

/// How a file is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Language {
    /// JavaScript, or TypeScript with JSX.
    Jsx,
    /// TypeScript without JSX, where `<T>a` is a type assertion.
    TypeScript,
}

/// The components of a file. The places are in UTF-16 code units of the source.
#[derive(Debug, Default)]
pub struct Scan {
    /// Of two with the same name, the first one is taken. One in a function is not among them when its name is one of the
    /// module too.
    pub components: Vec<Component>,
    /// What they render.
    pub nodes: Vec<Node>,
}

/// A declaration that is a component, or can be one by what the options of the scanner say of its template literals and
/// calls.
#[derive(Debug)]
pub struct Component {
    /// `None` for a default export without a name.
    pub name: Option<String>,
    /// Just after the word or the sign before the name, as TypeScript has it, and for one without a name, its start.
    pub offset: usize,
    /// What its function returns, when that is known and has JSX.
    pub rendered: Option<NodeId>,
    /// The tags of the template literals in it, but for those in another one: `styled.a` of `` styled.a`…` ``.
    pub template_tags: Vec<Range<usize>>,
    /// The calls in it, but for those in another one.
    pub calls: Vec<Call>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Call {
    pub callee: Range<usize>,
    pub arguments: Vec<Range<usize>>,
}

/// Finds the components in a source.
///
/// The calls in a component are left out unless they are asked for. Hardly any scanner has an option that is about them, and
/// a declaration with a call in it is nearly every one.
///
/// A source with a syntax error has those that Oxc still finds, which can be none.
#[must_use]
pub fn scan(source: &[u16], language: Language, with_calls: bool) -> Scan {
    let source = to_utf8(source);
    with_stack_of(stack_for(source.len()), || scan_here(&source, language, with_calls))
}

fn scan_here(source: &str, language: Language, with_calls: bool) -> Scan {
    let source_type = match language {
        Language::Jsx => SourceType::tsx(),
        Language::TypeScript => SourceType::ts(),
    };
    let allocator = Allocator::default();
    let options = ParseOptions {
        allow_return_outside_function: true,
        ..ParseOptions::default()
    };
    let parsed = Source::from_str(source, source_type, &allocator).parse_with_options(options);
    let program = &parsed.program;
    let semantic = SemanticBuilder::new().with_build_nodes(true).build(program).semantic;
    let found = find(program, source);
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let file = File {
        analysis: &analysis,
        semantic: &semantic,
        source,
        index: Utf16Index::new(source),
        elements: found.elements,
        imports: found.imports,
    };
    let mut nodes = Nodes::new();
    let range = |span: Span| file.index.get(span.start as usize)..file.index.get(span.end as usize);
    let scoping = semantic.scoping();
    let with_defaults: FxHashSet<_> = found
        .with_defaults
        .iter()
        .filter_map(|reference| scoping.get_reference(*reference).symbol_id())
        .collect();
    // Of several declarations of one name, the last one is what it stands for
    let last: FxHashMap<_, _> = (found.declarations.iter())
        .filter(|declaration| declaration.rendering.is_some())
        .filter_map(|declaration| Some((declaration.variable?, declaration.offset)))
        .collect();
    let mut components = vec![];
    let mut indexes = FxHashMap::default();
    for declaration in found.declarations {
        let Declaration {
            name,
            variable,
            offset,
            is_opted_out,
            is_inner,
            rendering,
            template_tags,
            mut calls,
        } = declaration;
        let is_hidden = variable.is_some_and(|variable| {
            // Something else can be assigned to it before it is rendered
            is_replaced(&semantic, variable)
                || last.get(&variable).is_some_and(|last| *last != offset)
                // The name is that of the module everywhere but in the function
                || (is_inner && is_of_module(scoping, variable))
        });
        if is_opted_out || is_hidden {
            continue;
        }
        if !with_calls {
            calls.clear();
        }
        let rendering = rendering.map(|rendering| Rendering {
            has_defaults: rendering.has_defaults || variable.is_some_and(|variable| with_defaults.contains(&variable)),
            ..rendering
        });
        let rendered = rendering.and_then(|rendering| render(&file, rendering, &mut nodes));
        if rendered.is_none() && template_tags.is_empty() && calls.is_empty() {
            continue;
        }
        if let Some(variable) = variable {
            indexes.entry(variable).or_insert(components.len());
        }
        components.push(Component {
            name,
            offset: file.index.get(offset),
            rendered,
            template_tags: template_tags.into_iter().map(range).collect(),
            calls: calls
                .into_iter()
                .map(|call| Call {
                    callee: range(call.callee),
                    arguments: call.arguments.into_iter().map(range).collect(),
                })
                .collect(),
        });
    }
    Scan {
        components,
        nodes: nodes.into_vec(&indexes),
    }
}

/// Whether something is assigned to a variable that is not what a call gives for it, as `A = memo(A)` is.
fn is_replaced(semantic: &Semantic<'_>, variable: SymbolId) -> bool {
    let scoping = semantic.scoping();
    let is_itself = |expression: &Expression<'_>| {
        matches!(wrapped(expression), Expression::Identifier(name)
            if scoping.get_reference(name.reference_id()).symbol_id() == Some(variable))
    };
    let mut writes = scoping
        .get_resolved_references(variable)
        .filter(|reference| reference.is_write());
    writes.any(|write| {
        !matches!(semantic.nodes().parent_kind(write.node_id()), AstKind::AssignmentExpression(assignment)
            if assignment.operator == AssignmentOperator::Assign && is_itself(&assignment.right))
    })
}

/// Whether the module declares a value with the name of a variable that is in a function.
fn is_of_module(scoping: &Scoping, variable: SymbolId) -> bool {
    let name = scoping.symbol_ident(variable);
    scoping.get_root_binding(name).is_some_and(|of_module| {
        let flags = scoping.symbol_flags(of_module);
        of_module != variable && (flags.is_value() || flags.is_import())
    })
}
