//! Where a component comes from that a module gives a name to without an import of that name: the import that its value
//! leads to.

use oxc_ast::{
    AstKind,
    ast::{Expression, IdentifierReference},
};
use oxc_semantic::Semantic;
use oxc_str::JSStr;
use rustc_hash::FxHashSet;

use crate::{
    meaning::{Part, Variable, symbol_of},
    names::Names,
    syntax::{Value, export_name, first_argument, string_of, value_of},
    text::Text,
};

/// The whole of a module, as `import * as` binds it.
const WHOLE: &str = "*";

/// An export of a module.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Origin<'a> {
    pub source: JSStr<'a>,
    /// [`WHOLE`] for the module.
    pub imported: JSStr<'a>,
    /// Whether `require` gives it.
    is_required: bool,
}

impl<'a> Origin<'a> {
    pub fn whole(source: JSStr<'a>) -> Self {
        Self {
            source,
            imported: WHOLE.into(),
            is_required: false,
        }
    }

    pub fn required(source: JSStr<'a>) -> Self {
        Self {
            is_required: true,
            ..Self::whole(source)
        }
    }

    /// An export of what this is, which only a module has.
    pub fn member(self, name: JSStr<'a>) -> Option<Self> {
        (self.imported == WHOLE).then_some(Self { imported: name, ..self })
    }

    /// The export that is a component. `require` gives what the module sets as its `module.exports`, which can be a component
    /// as a default export is. No other whole module is one.
    pub fn component(self) -> Option<Self> {
        if self.imported != WHOLE {
            return Some(self);
        }
        self.is_required.then_some(Self {
            imported: "default".into(),
            ..self
        })
    }
}

impl From<Origin<'_>> for (Text, Text) {
    fn from(it: Origin<'_>) -> Self {
        (it.source.into(), it.imported.into())
    }
}

#[derive(Clone, Copy)]
pub struct Origins<'a, 's> {
    pub semantic: &'s Semantic<'a>,
    pub names: &'s Names<'a, 's>,
}

impl<'a> Origins<'a, '_> {
    /// The origin of what is registered as a component. In Vue 2, a function that loads the component is one that is loaded
    /// when it is needed (<https://v2.vuejs.org/v2/guide/components-dynamic-async.html#Async-Components>).
    pub fn of_registered(self, component: &'a Expression<'a>) -> Option<Origin<'a>> {
        self.follow(component, vec![], true)
    }

    /// The origin of what a variable holds.
    pub fn of_variable(self, variable: &Variable<'a>) -> Option<Origin<'a>> {
        let mut members = vec![];
        self.follow(read(variable, &mut members)?, members, false)
    }

    /// `members` are the names that are read of what the expression is, the last one first.
    fn follow(
        self,
        expression: &'a Expression<'a>,
        mut members: Vec<JSStr<'a>>,
        is_registered: bool,
    ) -> Option<Origin<'a>> {
        let mut path = FxHashSet::default();
        let mut current = expression;
        let origin = loop {
            if members.is_empty()
                && let Some(loaded) = self.names.loaded_by(current)
            {
                break Origin::whole(loaded.source).member(loaded.imported)?;
            }
            match value_of(current) {
                Value::Member(object, name) => {
                    members.push(name.into());
                    current = object;
                }
                Value::Identifier(name) => {
                    if let Some(origin) = self.imported_as(name) {
                        break origin;
                    }
                    current = read(&self.names.variable_of(name, &mut path)?, &mut members)?;
                }
                Value::Import(it) => break Origin::whole(string_of(&it.source)?),
                Value::Call(call) => {
                    let is_require = matches!(&call.callee, Expression::Identifier(it) if it.name == "require");
                    break Origin::required(is_require.then(|| first_argument(call).and_then(string_of))??);
                }
                Value::Function(function) if is_registered && members.is_empty() => {
                    let (source, imported) = Names::loaded_from(function.only_returns()?)?;
                    break Origin::whole(source).member(imported)?;
                }
                _ => return None,
            }
        };
        members.into_iter().rev().try_fold(origin, Origin::member)
    }

    /// The export that an import binds to a name.
    pub fn imported_as(self, name: &IdentifierReference<'a>) -> Option<Origin<'a>> {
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
            is_required: false,
        })
    }
}

/// What a variable is initialized with, of which it can be a property.
fn read<'a>(variable: &Variable<'a>, members: &mut Vec<JSStr<'a>>) -> Option<&'a Expression<'a>> {
    match variable.part {
        Part::Whole => {}
        Part::Property(name) => members.push(name),
        Part::Unsure => return None,
    }
    variable.initializer
}
