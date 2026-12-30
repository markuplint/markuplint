//! What a component of Vue names by itself, by its options: a tag of its template is that before it is a component of the app
//! (`resolveAsset` of `@vue/runtime-core`).
//!
//! The options are the object that the file exports as its default, by itself or in a call (`defineComponent({ … })`,
//! `Vue.extend({ … })`), and those of `defineOptions` and of the decorator of a class. A mixin, and the component that is
//! extended, register components for it too (`resolveMergedOptions`).
//!
//! What is not in the source is said to be so, but for a mixin: a project can have one in most of its files, and seldom to
//! register components, so nothing would be left to check.

use oxc_ast::{
    AstKind,
    ast::{
        Argument, ArrayExpressionElement, Class, ExportDefaultDeclarationKind, Expression, ObjectExpression,
        ObjectPropertyKind, Statement,
    },
};
use oxc_semantic::Semantic;
use oxc_str::JSStr;
use rustc_hash::FxHashSet;

use crate::{
    module::{Options, Registration},
    names::Names,
    syntax::{Value, has_key, key_of, value_of},
    text::Text,
};

/// Reads the options.
///
/// `registered` are the components that are looked for without knowing where the options are, for a file whose options are not
/// found, as those of a file with a syntax error can be.
pub fn options<'a>(semantic: &Semantic<'a>, names: &Names<'a, '_>, registered: &[Registration]) -> Options {
    let mut reader = Reader {
        names,
        found: Options::default(),
        has_object: false,
        open: vec![],
        seen: FxHashSet::default(),
    };
    for statement in &semantic.nodes().program().body {
        match statement {
            Statement::ExportDefaultDeclaration(it) => match &it.declaration {
                ExportDefaultDeclarationKind::ClassDeclaration(class) => reader.of_class(class),
                declaration => {
                    reader
                        .open
                        .extend(declaration.as_expression().map(|it| (it, Role::Own)));
                    reader.read();
                    reader.found.has_more_components |= !reader.has_object;
                }
            },
            // `export { default } from './item'`
            Statement::ExportFromDeclaration(it) => {
                reader.found.has_more_components |= it.specifiers.iter().any(|it| it.exported.name() == "default");
            }
            Statement::ExportNamedDeclaration(it) => {
                reader.found.has_more_components |= it.specifiers.iter().any(|it| it.exported.name() == "default");
            }
            _ => {}
        }
    }
    for node in semantic.nodes().iter() {
        if let AstKind::CallExpression(it) = node.kind()
            && matches!(&it.callee, Expression::Identifier(name) if name.name == "defineOptions")
        {
            reader.add_arguments(&it.arguments, Role::Own);
            reader.read();
        }
    }
    let mut found = reader.found;
    if found.components.is_empty() && !found.has_more_components {
        found.components.extend(registered.iter().map(|it| it.key.clone()));
    }
    found
}

/// What an expression is to the component.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
enum Role {
    /// Its options.
    Own,
    /// What is spread in its options.
    Included,
    /// Another component whose options are merged with its own, or more than one of them.
    Mixin,
    /// Its components, by their names.
    Components,
}

struct Reader<'a, 'n, 's> {
    names: &'n Names<'a, 's>,
    found: Options,
    /// Whether the options are found.
    has_object: bool,
    open: Vec<(&'a Expression<'a>, Role)>,
    /// By where they end, as a call starts where the one does that it is made on. A variable can be named in more than one
    /// place, itself included.
    seen: FxHashSet<(u32, Role)>,
}

impl<'a> Reader<'a, '_, '_> {
    /// `@Component({ … }) export default class Item extends Vue {}`, which has the name of the class unless it says another
    /// one.
    fn of_class(&mut self, class: &'a Class<'a>) {
        self.open
            .extend(class.decorators.iter().map(|it| (&it.expression, Role::Own)));
        self.read();
        if let Some(id) = &class.id {
            self.found.names.push(JSStr::from(id.name).into());
        }
    }

    fn add_arguments(&mut self, arguments: &'a [Argument<'a>], role: Role) {
        let arguments = arguments.iter().filter_map(Argument::as_expression);
        self.open.extend(arguments.map(|it| (it, role)));
    }

    fn read(&mut self) {
        while let Some((value, role)) = self.open.pop() {
            self.of_value(value, role);
        }
    }

    fn of_value(&mut self, mut value: &'a Expression<'a>, role: Role) {
        let mut path = FxHashSet::default();
        while let Value::Identifier(name) = value_of(value) {
            match self.names.initializer_of(name, &mut path) {
                Some(initializer) => value = initializer,
                None => break,
            }
        }
        match value_of(value) {
            Value::Object(it) => {
                if self.seen.insert((it.span.end, role)) {
                    if role == Role::Components {
                        self.of_components(it);
                    } else {
                        self.of_options(it, role);
                    }
                }
            }
            Value::Call(call) if matches!(role, Role::Own | Role::Mixin) => {
                if self.seen.insert((call.span.end, role)) {
                    self.add_arguments(&call.arguments, role);
                    // `Vue.extend({ … }).extend({ … })`
                    if let Value::Member(object, _) = value_of(&call.callee) {
                        self.open.push((object, role));
                    }
                }
            }
            _ if role == Role::Mixin => {
                if let Expression::ArrayExpression(it) = value.get_inner_expression() {
                    let all = it.elements.iter().filter_map(ArrayExpressionElement::as_expression);
                    self.open.extend(all.map(|it| (it, role)));
                }
            }
            _ if role == Role::Own => {}
            _ => self.found.has_more_components = true,
        }
    }

    fn of_options(&mut self, object: &'a ObjectExpression<'a>, role: Role) {
        self.has_object |= role == Role::Own;
        for property in &object.properties {
            match property {
                ObjectPropertyKind::ObjectProperty(it) => {
                    if has_key(&it.key, "name") && role != Role::Mixin {
                        self.found.names.extend(self.names.text_of(&it.value).map(Text::from));
                    } else if has_key(&it.key, "components") {
                        self.open.push((&it.value, Role::Components));
                    } else if has_key(&it.key, "mixins") || has_key(&it.key, "extends") {
                        self.open.push((&it.value, Role::Mixin));
                    }
                }
                ObjectPropertyKind::SpreadProperty(it) => {
                    let role = if role == Role::Own { Role::Included } else { role };
                    self.open.push((&it.argument, role));
                }
                ObjectPropertyKind::MethodProperty(_) => {}
            }
        }
    }

    fn of_components(&mut self, registry: &'a ObjectExpression<'a>) {
        for property in &registry.properties {
            let key = match property {
                ObjectPropertyKind::ObjectProperty(it) => key_of(&it.key),
                ObjectPropertyKind::MethodProperty(it) => key_of(&it.key),
                ObjectPropertyKind::SpreadProperty(it) => {
                    self.open.push((&it.argument, Role::Components));
                    continue;
                }
            };
            match key {
                Some(key) => self.found.components.push(key.into()),
                None => self.found.has_more_components = true,
            }
        }
    }
}
