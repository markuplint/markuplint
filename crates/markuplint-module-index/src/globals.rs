//! The components that a module makes known to all the templates of an app of Vue, each by the name that it gets there.
//!
//! - A call of `component` with a name and a component, on whatever it is a method of: `app.component('Item', Item)`, one
//!   after another on what each returns, and `Vue.component('item', Item)` of Vue 2
//!   (<https://vuejs.org/guide/components/registration.html#global-registration>). The name of the app tells nothing, as a
//!   plugin gets it as a parameter
//! - The members of the interface `GlobalComponents`, which the tools that import components by themselves write for the
//!   type checker: `Item: typeof import('./Item.vue')['default']`
//!
//! What a registration is of is followed to an import. One of anything else is given without it: the name is taken, and by
//! what is not known. One whose name is not in the source, as in a loop over a list, is no registration here.

use oxc_ast::{
    AstKind,
    ast::{
        CallExpression, Expression, IdentifierReference, TSImportTypeQualifier, TSInterfaceDeclaration, TSLiteral,
        TSSignature, TSType, TSTypeName, TSTypeQueryExprName,
    },
};
use oxc_semantic::Semantic;
use oxc_span::GetSpan;
use oxc_str::{Ident, JSStr};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    meaning::symbol_of,
    module::Global,
    names::Names,
    syntax::{Value, export_name, first_argument, key_of, string_of, value_of},
};

/// The whole of a module, as `import * as` binds it.
const WHOLE: &str = "*";

/// An export of a module.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Origin<'a> {
    source: JSStr<'a>,
    /// [`WHOLE`] for the module.
    imported: JSStr<'a>,
}

impl<'a> Origin<'a> {
    fn whole(source: JSStr<'a>) -> Self {
        Self {
            source,
            imported: WHOLE.into(),
        }
    }

    /// An export of what this is, which only a module has.
    fn member(self, name: JSStr<'a>) -> Option<Self> {
        (self.imported == WHOLE).then_some(Self { imported: name, ..self })
    }
}

/// The registrations of a module, in the order of the source.
pub fn globals<'a>(semantic: &Semantic<'a>, names: &Names<'a, '_>) -> Vec<Global> {
    let mut interfaces: FxHashMap<_, Vec<_>> = FxHashMap::default();
    for node in semantic.nodes().iter() {
        if let AstKind::TSInterfaceDeclaration(it) = node.kind() {
            interfaces.entry(it.id.name).or_default().push(it);
        }
    }
    let reader = Reader {
        semantic,
        names,
        interfaces,
    };
    let mut found = vec![];
    for node in semantic.nodes().iter() {
        if let AstKind::CallExpression(it) = node.kind() {
            found.extend(reader.registered_by(it));
        }
    }
    reader.declared(&mut found);
    found.sort_by_key(|(start, ..)| *start);
    (found.into_iter())
        .map(|(_, name, origin)| Global {
            name: name.into(),
            from: origin.map(|it| (it.source.into(), it.imported.into())),
        })
        .collect()
}

type Found<'a> = (u32, JSStr<'a>, Option<Origin<'a>>);

struct Reader<'a, 's> {
    semantic: &'s Semantic<'a>,
    names: &'s Names<'a, 's>,
    /// An interface can be declared in several parts.
    interfaces: FxHashMap<Ident<'a>, Vec<&'a TSInterfaceDeclaration<'a>>>,
}

impl<'a> Reader<'a, '_> {
    fn registered_by(&self, call: &'a CallExpression<'a>) -> Option<Found<'a>> {
        // With only a name, it gives the component of that name
        let [name, component, ..] = call.arguments.as_slice() else {
            return None;
        };
        if !matches!(value_of(&call.callee), Value::Member(_, method) if method == "component") {
            return None;
        }
        let name = self.names.text_of(name.as_expression()?)?;
        let origin = component.as_expression().and_then(|it| self.origin_of(it));
        // The start of a call in a chain is that of the chain
        Some((call.arguments.first()?.span().start, name, origin))
    }

    fn origin_of(&self, component: &'a Expression<'a>) -> Option<Origin<'a>> {
        let mut path = FxHashSet::default();
        // The names that are read of what `current` is, the last one first
        let mut members = vec![];
        let mut current = component;
        let origin = loop {
            if members.is_empty()
                && let Some(loaded) = self.names.loaded_by(current)
            {
                break Origin {
                    source: loaded.source,
                    imported: loaded.imported,
                };
            }
            match value_of(current) {
                Value::Member(object, name) => {
                    members.push(name);
                    current = object;
                }
                Value::Identifier(name) => match self.imported_as(name) {
                    Some(origin) => break origin,
                    None => current = self.names.initializer_of(name, &mut path)?,
                },
                Value::Import(it) => break Origin::whole(string_of(&it.source)?),
                Value::Call(call) => {
                    let is_require = matches!(&call.callee, Expression::Identifier(it) if it.name == "require");
                    break Origin::whole(is_require.then(|| first_argument(call).and_then(string_of))??);
                }
                // In Vue 2, a function that loads the component is one that is loaded when it is needed
                // (https://v2.vuejs.org/v2/guide/components-dynamic-async.html#Async-Components)
                Value::Function(function) if members.is_empty() => {
                    let (source, imported) = Names::loaded_from(function.only_returns()?)?;
                    break Origin { source, imported };
                }
                _ => return None,
            }
        };
        (members.into_iter().rev()).try_fold(origin, |origin, name| origin.member(name.into()))
    }

    /// The export that an import binds to a name.
    fn imported_as(&self, name: &IdentifierReference<'a>) -> Option<Origin<'a>> {
        let symbol = symbol_of(self.semantic.scoping(), name)?;
        let nodes = self.semantic.nodes();
        let node = self.semantic.scoping().symbol_declaration(symbol);
        let imported = match nodes.kind(node) {
            AstKind::ImportSpecifier(it) => export_name(&it.imported),
            AstKind::ImportDefaultSpecifier(_) => "default".into(),
            AstKind::ImportNamespaceSpecifier(_) => WHOLE.into(),
            _ => return None,
        };
        let AstKind::ImportDeclaration(it) = nodes.parent_kind(node) else {
            return None;
        };
        (it.phase.is_none()).then_some(Origin {
            source: it.source.value,
            imported,
        })
    }

    /// The members of `GlobalComponents`, with those of the interfaces that it extends. Nuxt has them in one of its own.
    fn declared(&self, found: &mut Vec<Found<'a>>) {
        let mut visited = FxHashSet::default();
        let mut open = vec![Ident::from("GlobalComponents")];
        while let Some(name) = open.pop() {
            if !visited.insert(name) {
                continue;
            }
            for interface in self.interfaces.get(&name).into_iter().flatten() {
                for member in &interface.body.body {
                    if let TSSignature::TSPropertySignature(it) = member
                        && let Some(name) = key_of(&it.key)
                    {
                        let r#type = it.type_annotation.as_ref().map(|it| &it.type_annotation);
                        found.push((it.span.start, name, r#type.and_then(|it| self.origin_of_type(it))));
                    }
                }
                open.extend(interface.extends.iter().filter_map(|it| match &it.type_name {
                    TSTypeName::IdentifierReference(name) => Some(name.name),
                    _ => None,
                }));
            }
        }
    }

    fn origin_of_type(&self, r#type: &TSType<'a>) -> Option<Origin<'a>> {
        match r#type {
            TSType::TSParenthesizedType(it) => self.origin_of_type(&it.type_annotation),
            // `typeof import('./a')['default']`
            TSType::TSIndexedAccessType(it) => match &it.index_type {
                TSType::TSLiteralType(index) => match &index.literal {
                    TSLiteral::StringLiteral(name) => self.origin_of_type(&it.object_type)?.member(name.value),
                    _ => None,
                },
                _ => None,
            },
            TSType::TSTypeQuery(it) => match &it.expr_name {
                TSTypeQueryExprName::TSImportType(it) => {
                    let module = Origin::whole(it.source.value);
                    match &it.qualifier {
                        None => Some(module),
                        Some(TSImportTypeQualifier::Identifier(name)) => module.member(name.name.into()),
                        Some(TSImportTypeQualifier::QualifiedName(_)) => None,
                    }
                }
                TSTypeQueryExprName::IdentifierReference(name) => self.imported_as(name),
                TSTypeQueryExprName::QualifiedName(it) => match &it.left {
                    TSTypeName::IdentifierReference(name) => self.imported_as(name)?.member(it.right.name.into()),
                    _ => None,
                },
                TSTypeQueryExprName::ThisExpression(_) => None,
            },
            // What is done to the type of a component is still of that component: `LazyComponent<typeof import('./a')…>`
            TSType::TSTypeReference(it) => match it.type_arguments.as_ref()?.params.as_slice() {
                [only] => self.origin_of_type(only),
                _ => None,
            },
            _ => None,
        }
    }
}
