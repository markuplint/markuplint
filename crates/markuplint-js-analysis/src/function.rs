use oxc_react_compiler::react_compiler_hir::{
    FunctionExpressionType, HirFunction, IdentifierId, InstructionKind, InstructionValue, JsxAttribute, JsxTag,
    NonLocalBinding, ObjectPropertyKey, ObjectPropertyOrSpread, ParamPattern, Pattern, PrimitiveValue, PropertyLiteral,
    Terminal, environment::Environment,
};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::origin::{Attribute, Element, Imported, Literal, Origin, Outside, Tag, Value};

/// A function in SSA form: each value has one definition.
pub struct Function<'a> {
    hir: HirFunction<'a>,
    definitions: FxHashMap<IdentifierId, Definition<'a>>,
    written: Written<'a>,
}

/// What the function writes to, itself or in a function in it. When such a write happens is not followed, so nothing is said
/// of what is there.
struct Written<'a> {
    /// The objects that a property is written of, by what [`Function::origins`] stops at for them.
    objects: FxHashSet<IdentifierId>,
    /// Those from outside of the function: each time that one is read, it is another value.
    outside: FxHashSet<Outside<'a>>,
    this: bool,
    /// The names of the properties that are written, and of those that hold such an object: `b` and `a` for `p.a.b = 1`.
    /// Each property with the name is unknown, whatever it is one of, as there can be another way to the same object.
    properties: FxHashSet<&'a str>,
}

enum Definition<'a> {
    /// The value of another place.
    Copy(IdentifierId),
    /// One of the values of the branches that join here.
    Phi(Vec<IdentifierId>),
    /// The result of an instruction, by its index.
    Instruction(usize),
    Param(usize),
    Property {
        object: IdentifierId,
        name: &'a str,
    },
    Rest {
        object: IdentifierId,
        taken: Vec<&'a str>,
    },
    Undefined,
    This,
    /// The object of `super.name`. What is written to a property of it goes to `this`.
    Super,
    Outside(Outside<'a>),
}

/// Finds what defines each value, and what the function writes to. The functions inside are read too, as they can write to
/// an object of this one: they use its values, and no two of their own are the same.
///
/// A value without a definition is one that [`Function::origins`] does not follow.
fn definitions<'a>(
    outer: &HirFunction<'a>,
    env: &Environment<'a>,
) -> (FxHashMap<IdentifierId, Definition<'a>>, Written<'a>) {
    let mut definitions = FxHashMap::default();
    let mut objects = vec![];
    let mut names = FxHashSet::default();
    for (index, param) in outer.params.iter().enumerate() {
        if let ParamPattern::Place(place) = param {
            definitions.insert(place.identifier, Definition::Param(index));
        }
    }
    for (index, instruction) in outer.instructions.iter().enumerate() {
        definitions.insert(instruction.lvalue.identifier, Definition::Instruction(index));
    }
    // The values of each variable without SSA form
    let mut variables: FxHashMap<IdentifierId, Vec<IdentifierId>> = FxHashMap::default();
    // The functions to read, with whether `this` is that of `outer` in them
    let mut pending = vec![(outer, true)];
    while let Some((hir, has_this)) = pending.pop() {
        for block in hir.body.blocks.values() {
            for phi in &block.phis {
                let operands = phi.operands.values().map(|operand| operand.identifier).collect();
                definitions.insert(phi.place.identifier, Definition::Phi(operands));
            }
            for id in &block.instructions {
                let instruction = &hir.instructions[id.index()];
                let result = instruction.lvalue.identifier;
                if let Some((object, name)) = written_property(&instruction.value) {
                    objects.push(object);
                    names.extend(name);
                }
                match &instruction.value {
                    InstructionValue::LoadLocal { place: value, .. }
                    | InstructionValue::LoadContext { place: value, .. }
                    | InstructionValue::TypeCastExpression { value, .. } => {
                        definitions.insert(result, Definition::Copy(value.identifier));
                    }
                    InstructionValue::StoreLocal { lvalue, value, .. } => {
                        definitions.insert(lvalue.place.identifier, Definition::Copy(value.identifier));
                    }
                    InstructionValue::DeclareLocal { lvalue, .. } if lvalue.kind == InstructionKind::Let => {
                        definitions.insert(lvalue.place.identifier, Definition::Undefined);
                    }
                    InstructionValue::StoreContext { lvalue, value, .. } => {
                        variables
                            .entry(lvalue.place.identifier)
                            .or_default()
                            .push(value.identifier);
                    }
                    InstructionValue::DeclareContext { lvalue, .. } => {
                        definitions.insert(result, Definition::Undefined);
                        variables.entry(lvalue.place.identifier).or_default().push(result);
                    }
                    InstructionValue::PrefixUpdateContext { lvalue, .. }
                    | InstructionValue::PostfixUpdateContext { lvalue, .. } => {
                        variables.entry(lvalue.identifier).or_default().push(result);
                    }
                    InstructionValue::Destructure { lvalue, value, .. } => {
                        if let Pattern::Object(pattern) = &lvalue.pattern {
                            definitions.extend(rest(&pattern.properties, value.identifier));
                        }
                    }
                    InstructionValue::PropertyLoad {
                        object,
                        property: PropertyLiteral::String(name),
                        ..
                    } => {
                        let object = object.identifier;
                        let name = name.as_str();
                        definitions.insert(result, Definition::Property { object, name });
                    }
                    InstructionValue::LoadGlobal { binding, .. } => {
                        definitions.insert(result, outside(binding));
                    }
                    InstructionValue::MetaProperty { meta, .. } if has_this => match meta.as_str() {
                        "this" => _ = definitions.insert(result, Definition::This),
                        "super" => _ = definitions.insert(result, Definition::Super),
                        _ => {}
                    },
                    InstructionValue::FunctionExpression {
                        lowered_func,
                        expr_type,
                        ..
                    } => {
                        let is_arrow = *expr_type == FunctionExpressionType::ArrowFunctionExpression;
                        pending.push((&env.functions[lowered_func.func], has_this && is_arrow));
                    }
                    InstructionValue::ObjectMethod { lowered_func, .. } => {
                        pending.push((&env.functions[lowered_func.func], false));
                    }
                    _ => {}
                }
            }
        }
    }
    definitions.extend(
        variables
            .into_iter()
            .map(|(variable, values)| (variable, Definition::Phi(values))),
    );
    let written = written(&definitions, objects, names);
    (definitions, written)
}

/// The object that an instruction writes a property of or deletes one of, and the name of that when it is a known one.
fn written_property<'a>(instruction: &InstructionValue<'a>) -> Option<(IdentifierId, Option<&'a str>)> {
    match instruction {
        InstructionValue::PropertyStore { object, property, .. }
        | InstructionValue::PropertyDelete { object, property, .. } => {
            let name = match property {
                PropertyLiteral::String(name) => Some(name.as_str()),
                PropertyLiteral::Number(_) => None,
            };
            Some((object.identifier, name))
        }
        InstructionValue::ComputedStore { object, .. } | InstructionValue::ComputedDelete { object, .. } => {
            Some((object.identifier, None))
        }
        _ => None,
    }
}

fn written<'a>(
    definitions: &FxHashMap<IdentifierId, Definition<'a>>,
    objects: Vec<IdentifierId>,
    names: FxHashSet<&'a str>,
) -> Written<'a> {
    let mut written = Written {
        objects: FxHashSet::default(),
        outside: FxHashSet::default(),
        this: false,
        properties: names,
    };
    for id in sources(definitions, objects) {
        match definitions.get(&id) {
            Some(Definition::Property { name, .. }) => _ = written.properties.insert(name),
            Some(Definition::Outside(outside)) => _ = written.outside.insert(*outside),
            Some(Definition::This | Definition::Super) => written.this = true,
            _ => _ = written.objects.insert(id),
        }
    }
    written
}

fn outside<'a>(binding: &NonLocalBinding<'a>) -> Definition<'a> {
    let (module, name) = match binding {
        NonLocalBinding::ImportDefault { module, .. } => (module, Imported::Export("default")),
        NonLocalBinding::ImportSpecifier { module, imported, .. } => (module, Imported::Export(imported.as_str())),
        NonLocalBinding::ImportNamespace { module, .. } => (module, Imported::Module),
        NonLocalBinding::ModuleLocal { symbol_id, .. } => return Definition::Outside(Outside::Variable(*symbol_id)),
        // Nothing can write to this one
        NonLocalBinding::Global { name } if name.as_str() == "undefined" => return Definition::Undefined,
        NonLocalBinding::Global { name } => return Definition::Outside(Outside::Global(name.as_str())),
    };
    Definition::Outside(Outside::Import {
        module: module.as_str(),
        name,
    })
}

/// Follows values back through copies and joined branches, to those that something else makes, in the order of the source
/// as far as the graph keeps it. Each is visited once, so the work is bounded by the size of the function, whatever the
/// number of paths.
fn sources(
    definitions: &FxHashMap<IdentifierId, Definition<'_>>,
    from: impl IntoIterator<Item = IdentifierId>,
) -> Vec<IdentifierId> {
    let mut sources = vec![];
    let mut seen = FxHashSet::default();
    let mut pending: Vec<_> = from.into_iter().collect();
    pending.reverse();
    while let Some(id) = pending.pop() {
        if !seen.insert(id) {
            continue;
        }
        match definitions.get(&id) {
            Some(Definition::Copy(value)) => pending.push(*value),
            Some(Definition::Phi(operands)) => pending.extend(operands.iter().rev()),
            _ => sources.push(id),
        }
    }
    sources
}

/// What defines the `...rest` of an object pattern. The lowering has a pattern for that alone: the items before the rest are
/// there only to name what it is without.
fn rest<'a>(items: &[ObjectPropertyOrSpread<'a>], object: IdentifierId) -> Option<(IdentifierId, Definition<'a>)> {
    let mut taken = vec![];
    for item in items {
        match item {
            ObjectPropertyOrSpread::Property(property) => match property.key {
                ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. } => {
                    taken.push(name.as_str());
                }
                ObjectPropertyKey::Computed { .. } => return None,
            },
            ObjectPropertyOrSpread::Spread(rest) => {
                return Some((rest.place.identifier, Definition::Rest { object, taken }));
            }
        }
    }
    None
}

impl<'a> Function<'a> {
    pub(crate) fn new(hir: HirFunction<'a>, env: &Environment<'a>) -> Self {
        let (definitions, written) = definitions(&hir, env);
        Self {
            hir,
            definitions,
            written,
        }
    }

    /// What a call of the function can give: the origins of the value of each `return`, and `undefined` when its end is
    /// reached. For an `async` function, that is what its promise resolves to. There is none when the function always throws.
    pub fn returned(&self) -> Vec<Origin<'a>> {
        if self.hir.generator {
            // An iterator, and not what it returns
            return vec![Origin::Unknown];
        }
        self.trace(self.hir.body.blocks.values().filter_map(|block| match &block.terminal {
            Terminal::Return { value, .. } => Some(value.identifier),
            _ => None,
        }))
    }

    /// What can make `value`, in the order of the source as far as the graph keeps it, each origin once.
    ///
    /// In a loop, an element can have itself in it (`x = <a>{x}</a>`): what follows the parts has to stop at a value that it
    /// is following already.
    pub fn origins(&self, value: Value) -> Vec<Origin<'a>> {
        self.trace([value.0])
    }

    fn trace(&self, from: impl IntoIterator<Item = IdentifierId>) -> Vec<Origin<'a>> {
        let mut seen = FxHashSet::default();
        sources(&self.definitions, from)
            .into_iter()
            .map(|id| self.origin(id))
            .filter(|origin| seen.insert(origin.clone()))
            .collect()
    }

    /// What makes a value that is neither a copy nor a choice of others.
    fn origin(&self, id: IdentifierId) -> Origin<'a> {
        if self.written.objects.contains(&id) {
            return Origin::Unknown;
        }
        match self.definitions.get(&id) {
            Some(Definition::Instruction(index)) => self.result(*index),
            Some(Definition::Param(index)) => Origin::Param(*index),
            Some(Definition::Property { object, name }) if !self.written.properties.contains(name) => {
                Origin::Property {
                    object: Value(*object),
                    name,
                }
            }
            Some(Definition::Rest { object, taken }) => Origin::Rest {
                object: Value(*object),
                taken: taken.clone(),
            },
            Some(Definition::Undefined) => Origin::Literal(Literal::Undefined),
            Some(Definition::This) if !self.written.this => Origin::This,
            Some(Definition::Outside(outside)) if !self.written.outside.contains(outside) => Origin::Outside(*outside),
            _ => Origin::Unknown,
        }
    }

    fn result(&self, index: usize) -> Origin<'a> {
        let instruction = &self.hir.instructions[index];
        match &instruction.value {
            InstructionValue::Primitive { value, .. } => match value {
                PrimitiveValue::String(text) => text
                    .as_str()
                    .map_or(Origin::Unknown, |text| Origin::Literal(Literal::String(text))),
                PrimitiveValue::Boolean(value) => Origin::Literal(Literal::Boolean(*value)),
                PrimitiveValue::Null => Origin::Literal(Literal::Null),
                PrimitiveValue::Undefined => Origin::Literal(Literal::Undefined),
                PrimitiveValue::Number(_) | PrimitiveValue::BigInt { .. } => Origin::Unknown,
            },
            InstructionValue::JSXText { value, .. } => value
                .as_str()
                .map_or(Origin::Unknown, |text| Origin::Literal(Literal::String(text))),
            InstructionValue::JsxFragment { children, .. } => Origin::Fragment {
                children: children.iter().map(|child| Value(child.identifier)).collect(),
                span: instruction.span,
            },
            InstructionValue::JsxExpression {
                tag, props, children, ..
            } => Origin::Element(Element {
                tag: match tag {
                    JsxTag::Builtin(tag) => Tag::Name(tag.name.as_str()),
                    JsxTag::Place(place) => Tag::Value(Value(place.identifier)),
                },
                attributes: props
                    .iter()
                    .map(|prop| match prop {
                        JsxAttribute::Attribute { name, place, .. } => Attribute::Named {
                            name: name.as_str(),
                            value: Value(place.identifier),
                        },
                        JsxAttribute::SpreadAttribute { argument, .. } => Attribute::Spread(Value(argument.identifier)),
                    })
                    .collect(),
                children: children.iter().flatten().map(|child| Value(child.identifier)).collect(),
                span: instruction.span,
            }),
            _ => Origin::Unknown,
        }
    }
}
