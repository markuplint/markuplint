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
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    module::{Component, Options, Registration},
    names::Names,
    origin::{Origin, Origins},
    registrations::Registrations,
    syntax::{Value, has_key, key_of, value_of},
    text::Text,
};

/// Reads the options.
///
/// `registered` are the components that are looked for without knowing where the options are, for a file whose options are not
/// found, as those of a file with a syntax error can be. They come back without those that the component has another one for.
pub fn options<'a>(
    semantic: &Semantic<'a>,
    names: &Names<'a, '_>,
    registered: Registrations,
) -> (Options, Vec<Registration>) {
    let mut reader = Reader {
        names,
        origins: Origins { semantic, names },
        found: Options::default(),
        components: vec![],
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
    let Reader {
        mut found, components, ..
    } = reader;
    let Registrations { registry, mut all } = registered;
    if components.is_empty() && !found.has_more_components {
        found.components.extend(all.iter().map(|it| Component {
            name: it.key.clone(),
            from: None,
        }));
        return (found, all);
    }
    for (component, registry_of) in merged(components) {
        if registry_of != Some(registry) {
            all.retain(|it| it.key != component.name);
        }
        found.components.push(component);
    }
    (found, all)
}

/// Merges the components, of which the component takes its own before those of what is merged with it. What it takes of two at
/// one of these levels is not looked for, so that is not known unless they are the same. The other value is the registry that
/// the one is of which is taken.
fn merged(components: Vec<Registered>) -> Vec<(Component, Option<u32>)> {
    let mut found: Vec<Registered> = vec![];
    let mut indexes: FxHashMap<Text, usize> = FxHashMap::default();
    for it in components {
        let Some(index) = indexes.get(&it.component.name) else {
            indexes.insert(it.component.name.clone(), found.len());
            found.push(it);
            continue;
        };
        let known = &mut found[*index];
        if known.is_merged && !it.is_merged {
            *known = it;
        } else if known.is_merged == it.is_merged && known.registry != it.registry {
            known.registry = None;
            known.component.from = known
                .component
                .from
                .take()
                .filter(|from| it.component.from.as_ref() == Some(from));
        }
    }
    found.into_iter().map(|it| (it.component, it.registry)).collect()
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
    /// Those of such another component.
    MergedComponents,
}

/// A component that is registered.
struct Registered {
    component: Component,
    /// Whether it is another component that registers it, whose options are merged with those of the component.
    is_merged: bool,
    /// Where the object ends that it is registered in, `None` when there are more than one of them.
    registry: Option<u32>,
}

struct Reader<'a, 'n, 's> {
    names: &'n Names<'a, 's>,
    origins: Origins<'a, 'n>,
    found: Options,
    components: Vec<Registered>,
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

    /// What a variable has, or the expression itself.
    fn held_by(&self, mut value: &'a Expression<'a>) -> &'a Expression<'a> {
        let mut path = FxHashSet::default();
        while let Value::Identifier(name) = value_of(value) {
            match self.names.initializer_of(name, &mut path) {
                Some(initializer) => value = initializer,
                None => break,
            }
        }
        value
    }

    fn of_value(&mut self, value: &'a Expression<'a>, role: Role) {
        let value = self.held_by(value);
        match value_of(value) {
            Value::Object(it) => {
                if self.seen.insert((it.span.end, role)) {
                    match role {
                        Role::Components | Role::MergedComponents => self.of_components(it, role),
                        Role::Own | Role::Included | Role::Mixin => self.of_options(it, role),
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
                        let role = if role == Role::Mixin {
                            Role::MergedComponents
                        } else {
                            Role::Components
                        };
                        self.open.push((&it.value, role));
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

    /// Of two with one name, the later one is the component, what is spread in the object included.
    fn of_components(&mut self, registry: &'a ObjectExpression<'a>, role: Role) {
        let mut found: Vec<Registered> = vec![];
        let mut indexes: FxHashMap<Text, usize> = FxHashMap::default();
        let mut open = vec![(registry.span.end, registry.properties.iter())];
        while let Some((end, properties)) = open.last_mut() {
            let end = *end;
            let Some(property) = properties.next() else {
                open.pop();
                continue;
            };
            let (key, origin) = match property {
                ObjectPropertyKind::ObjectProperty(it) => (key_of(&it.key), self.origins.of_registered(&it.value)),
                ObjectPropertyKind::MethodProperty(it) => (key_of(&it.key), None),
                ObjectPropertyKind::SpreadProperty(it) => {
                    match value_of(self.held_by(&it.argument)) {
                        Value::Object(it) if self.seen.insert((it.span.end, role)) => {
                            open.push((it.span.end, it.properties.iter()));
                        }
                        Value::Object(_) => {}
                        _ => self.found.has_more_components = true,
                    }
                    continue;
                }
            };
            let Some(key) = key else {
                self.found.has_more_components = true;
                continue;
            };
            let name = Text::from(key);
            let component = Registered {
                component: Component {
                    name: name.clone(),
                    from: origin.and_then(Origin::component).map(Into::into),
                },
                is_merged: role == Role::MergedComponents,
                registry: Some(end),
            };
            if let Some(index) = indexes.get(&name) {
                found[*index] = component;
            } else {
                indexes.insert(name, found.len());
                found.push(component);
            }
        }
        self.components.extend(found);
    }
}
