//! The names that a module gives to something itself. A tag with such a name is that, and no component of another file that
//! only has the same name.
//!
//! What a tag of a template sees are the names at the top of the script. A tag of JSX is in a scope, and is what the scope
//! says: the parameter in `({ Icon }) => <Icon />`.

use oxc_ast::{
    AstKind,
    ast::{
        AssignmentTarget, AssignmentTargetMaybeDefault, AssignmentTargetProperty, Expression, IdentifierReference,
        JSXElementName, Statement, TSModuleReference,
    },
};
use oxc_semantic::{Semantic, SymbolFlags, SymbolId};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    meaning::symbol_of,
    module::{Binding, Component, Declared, Tag},
    names::Names,
    origin::{Origin, Origins},
};

/// Gives the names at the top, in the order in which they are declared, each with the import that its value leads to.
///
/// One that a dynamic import gives (`const Item = lazy(() => import('./item'))`) is a binding, as those of the import
/// statements are, and is not here.
pub fn declared<'a>(semantic: &Semantic<'a>, names: &Names<'a, '_>, bindings: &[Binding]) -> Vec<Declared> {
    let scoping = semantic.scoping();
    let origins = Origins { semantic, names };
    let bound = names_of(bindings);
    let mut symbols: Vec<_> = (scoping.iter_bindings_in(scoping.root_scope_id()))
        .filter(|symbol| is_declared(origins, *symbol) && !bound.contains(scoping.symbol_name(*symbol)))
        .collect();
    symbols.sort_unstable();
    let of_top = symbols.into_iter().map(|symbol| {
        let from = origin_of(origins, symbol).map(Into::into);
        Declared {
            is_writable: from.is_some() && names.held_by(symbol).is_some_and(|variable| !variable.is_const),
            component: Component {
                name: scoping.symbol_name(symbol).into(),
                from,
            },
        }
    });
    let of_statements = reactive(semantic).into_iter().map(|name| Declared {
        component: Component {
            name: name.into(),
            from: None,
        },
        is_writable: false,
    });
    of_top.chain(of_statements).collect()
}

/// Gives the names of the tags of JSX that are something else in their scope, all or some of them, than the module has under
/// the name at its top.
pub fn tags<'a>(semantic: &Semantic<'a>, names: &Names<'a, '_>, bindings: &[Binding]) -> Vec<Tag> {
    let scoping = semantic.scoping();
    let origins = Origins { semantic, names };
    let mut of_tags: FxHashMap<&str, Vec<SymbolId>> = FxHashMap::default();
    for node in semantic.nodes().iter() {
        if let AstKind::JSXOpeningElement(it) = node.kind()
            && let JSXElementName::IdentifierReference(name) = &it.name
            && let Some(symbol) = symbol_of(scoping, name)
        {
            let symbols = of_tags.entry(scoping.symbol_name(symbol)).or_default();
            if !symbols.contains(&symbol) {
                symbols.push(symbol);
            }
        }
    }
    let bound = names_of(bindings);
    let mut all: Vec<_> = (of_tags.into_iter())
        .filter(|(name, symbols)| match scoping.get_root_binding((*name).into()) {
            Some(of_top) => symbols.iter().any(|symbol| *symbol != of_top),
            // A dynamic import in the function gives it, when it is a binding
            None => !bound.contains(*name),
        })
        .filter(|(_, symbols)| symbols.iter().any(|symbol| is_declared(origins, *symbol)))
        .collect();
    all.sort_unstable_by_key(|(_, symbols)| symbols[0]);
    (all.into_iter())
        .map(|(name, symbols)| {
            let origin = origin_of(origins, symbols[0]);
            // Two scopes can have one name for two things, and which of them a tag is that a selector finds is not known
            let is_one = symbols[1..].iter().all(|symbol| origin_of(origins, *symbol) == origin);
            Tag {
                component: Component {
                    name: name.into(),
                    from: origin.filter(|_| is_one).map(Into::into),
                },
                is_hidden: is_hidden(semantic, &symbols),
            }
        })
        .collect()
}

fn names_of(bindings: &[Binding]) -> FxHashSet<String> {
    bindings.iter().map(|it| it.local_name.to_string()).collect()
}

fn is_declared(origins: Origins<'_, '_>, symbol: SymbolId) -> bool {
    let flags = origins.semantic.scoping().symbol_flags(symbol);
    flags.is_value() || flags.is_import() && origin_of(origins, symbol).is_some()
}

/// Whether the component that a scan finds under the name of the tags can be another one than they are. A scan takes the one at
/// the top, or else the first one in a function.
fn is_hidden(semantic: &Semantic<'_>, of_tags: &[SymbolId]) -> bool {
    let scoping = semantic.scoping();
    let &[of_tag] = of_tags else {
        return true;
    };
    let name = scoping.symbol_name(of_tag);
    scoping.symbol_ids().any(|symbol| {
        symbol != of_tag
            && scoping.symbol_name(symbol) == name
            && scoping.symbol_flags(symbol).is_value()
            && !matches!(
                semantic.nodes().kind(scoping.symbol_declaration(symbol)),
                AstKind::FormalParameter(_) | AstKind::FormalParameterRest(_) | AstKind::CatchParameter(_)
            )
    })
}

fn origin_of<'a>(origins: Origins<'a, '_>, symbol: SymbolId) -> Option<Origin<'a>> {
    if origins
        .semantic
        .scoping()
        .symbol_flags(symbol)
        .contains(SymbolFlags::Import)
    {
        // `import Item = require('./item')`
        let node = origins.semantic.scoping().symbol_declaration(symbol);
        let AstKind::TSImportEqualsDeclaration(it) = origins.semantic.nodes().kind(node) else {
            return None;
        };
        return match &it.module_reference {
            TSModuleReference::ExternalModuleReference(module) if !it.import_kind.is_type() => {
                Origin::required(module.expression.value).component()
            }
            _ => None,
        };
    }
    origins.of_variable(&origins.names.held_by(symbol)?)?.component()
}

/// The variables that the statements of Svelte 4 declare by an assignment, each once: `$: Icon = icons[name]`,
/// `$: ({ Icon } = item)` (<https://svelte.dev/docs/svelte/legacy-reactive-assignments>).
fn reactive<'a>(semantic: &Semantic<'a>) -> Vec<&'a str> {
    let mut targets = vec![];
    for statement in &semantic.nodes().program().body {
        if let Statement::LabeledStatement(it) = statement
            && it.label.name == "$"
            && let Statement::ExpressionStatement(it) = &it.body
            && let Expression::AssignmentExpression(it) = it.expression.get_inner_expression()
        {
            assigned(&it.left, &mut targets);
        }
    }
    let mut known = FxHashSet::default();
    (targets.into_iter())
        .filter(|it| symbol_of(semantic.scoping(), it).is_none())
        .map(|it| it.name.as_str())
        .filter(|name| known.insert(*name))
        .collect()
}

/// Collects the variables that an assignment sets.
fn assigned<'a, 'b>(target: &'b AssignmentTarget<'a>, found: &mut Vec<&'b IdentifierReference<'a>>) {
    let of_part = |it: &'b AssignmentTargetMaybeDefault<'a>, found: &mut Vec<_>| {
        if let AssignmentTargetMaybeDefault::AssignmentTargetWithDefault(it) = it {
            assigned(&it.binding, found);
        } else if let Some(it) = it.as_assignment_target() {
            assigned(it, found);
        }
    };
    let rest = match target {
        AssignmentTarget::AssignmentTargetIdentifier(it) => {
            found.push(it);
            &None
        }
        AssignmentTarget::ObjectAssignmentTarget(it) => {
            for property in &it.properties {
                match property {
                    AssignmentTargetProperty::AssignmentTargetPropertyIdentifier(it) => found.push(&it.binding),
                    AssignmentTargetProperty::AssignmentTargetPropertyProperty(it) => of_part(&it.binding, found),
                }
            }
            &it.rest
        }
        AssignmentTarget::ArrayAssignmentTarget(it) => {
            for element in it
                .elements
                .iter()
                .filter_map(|it| it.as_assignment_target_maybe_default())
            {
                of_part(element, found);
            }
            &it.rest
        }
        _ => &None,
    };
    if let Some(it) = rest {
        assigned(&it.target, found);
    }
}
