use oxc_ast::{
    AstKind,
    ast::{Expression, ImportExpression, ObjectPropertyKind},
};
use oxc_semantic::Semantic;
use oxc_span::GetSpan;
use oxc_str::JSStr;

use crate::{
    module::Registration,
    syntax::{has_key, key_of},
};

pub struct Registrations {
    /// Where the object ends that has them.
    pub registry: u32,
    pub all: Vec<Registration>,
}

/// The components of the first `components: { … }` in the source. Vue resolves a tag to one by its key, and by none of the
/// names that an import gives, so a value that is neither a name nor loads a module gives nothing.
pub fn registrations<'a>(semantic: &Semantic<'a>, imports: &[&'a ImportExpression<'a>]) -> Registrations {
    let registry = (semantic.nodes().iter())
        .filter_map(|node| match node.kind() {
            AstKind::ObjectProperty(it) if !it.shorthand && has_key(&it.key, "components") => match &it.value {
                Expression::ObjectExpression(registry) => Some((it.span.start, registry)),
                _ => None,
            },
            _ => None,
        })
        .min_by_key(|(start, _)| *start);
    let Some((_, registry)) = registry else {
        return Registrations {
            registry: 0,
            all: vec![],
        };
    };
    let mut registrations = vec![];
    for property in &registry.properties {
        let ObjectPropertyKind::ObjectProperty(it) = property else {
            continue;
        };
        let key = key_of(&it.key);
        if let Expression::Identifier(value) = &it.value {
            let name = JSStr::from(value.name);
            registrations.push(Registration {
                key: key.unwrap_or(name).into(),
                name: name.into(),
            });
        } else if let Some(key) = key.filter(|key| !key.is_empty()) {
            let value = it.value.span();
            let next = imports.partition_point(|import| import.span.start < value.start);
            // It is bound under the key, as the import is named after it
            if imports.get(next).is_some_and(|import| import.span.start < value.end) {
                registrations.push(Registration {
                    key: key.into(),
                    name: key.into(),
                });
            }
        }
    }
    Registrations {
        registry: registry.span.end,
        all: registrations,
    }
}
