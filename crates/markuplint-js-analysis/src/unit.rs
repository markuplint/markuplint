use std::{cell::OnceCell, mem::replace};

use oxc_ast::ast::{BinaryOperator, LogicalOperator};
use oxc_react_compiler::{
    react_compiler_hir::{
        ArrayPatternElement, BlockId, FunctionExpressionType, FunctionId, HirFunction, IdentifierId, InstructionKind,
        InstructionValue, NonLocalBinding, ObjectPropertyKey, ObjectPropertyOrSpread, ParamPattern, Pattern,
        PlaceOrSpread, PrimitiveValue, PropertyLiteral, Terminal, UnaryOperator, environment::Environment,
        visitors::each_instruction_value_operand_with_functions,
    },
    react_compiler_ssa::enter_ssa::placeholder_function,
};
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    graph::Graph,
    origin::{Imported, Outside},
};

/// A block, and the index of an instruction in it as [`crate::graph::Position`] has it.
pub type Site = (BlockId, usize);

/// A function that was lowered by itself, with those in it, in SSA form: each value has one definition. Nothing here depends
/// on what a function is called with.
pub struct Unit<'a> {
    /// The function, and those in it, each after the one that makes it.
    pub bodies: Vec<Body<'a>>,
    body_of: FxHashMap<FunctionId, usize>,
    definitions: FxHashMap<IdentifierId, Definition<'a>>,
    uses: OnceCell<Uses>,
    pub written: Written<'a>,
}

pub struct Body<'a> {
    pub hir: HirFunction<'a>,
    /// The function that makes it, by its index.
    pub around: Option<usize>,
    is_arrow: bool,
    /// Whether `this` is that of the outermost function in it.
    has_outer_this: bool,
    pub reads: Reads,
    /// Whether it has a branch that [`Flow`] knows the tests of.
    has_branch: bool,
    flow: OnceCell<Flow>,
}

/// What a function reads that is not named among its parameters, itself or in an arrow function in it.
#[derive(Default)]
pub struct Reads {
    pub this: bool,
    pub arguments: bool,
}

/// What decides which blocks run.
pub struct Flow {
    pub graph: Graph,
    /// What has to be true for a block to run, besides that the block before it does.
    guards: FxHashMap<usize, Guard>,
}

#[derive(Clone, Copy)]
pub struct Guard {
    pub tested: IdentifierId,
    pub test: Test,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Test {
    Truthy,
    Falsy,
    Nullish,
    /// Neither `null` nor `undefined`
    Present,
    /// Not `undefined`
    Defined,
}

pub struct Definition<'a> {
    /// The function that has it, by its index in [`Unit::bodies`].
    pub body: usize,
    pub site: Site,
    pub kind: Kind<'a>,
}

pub enum Kind<'a> {
    /// The value of another place.
    Copy(IdentifierId),
    /// The same, for a variable that is assigned.
    Assigned(IdentifierId),
    /// One of the values of the branches that join here, each with the block that it comes from.
    Phi(Vec<(BlockId, IdentifierId)>),
    /// One of the values that are written to a variable without SSA form.
    Variable(Vec<IdentifierId>),
    /// The result of an instruction, by its index.
    Instruction(usize),
    Param(usize),
    /// `...rest` among the parameters.
    RestOfParams(usize),
    Property {
        object: IdentifierId,
        name: &'a str,
    },
    /// `object[key]`
    Computed {
        object: IdentifierId,
        key: IdentifierId,
    },
    /// The item of a list with this index, or any of them.
    Item {
        list: IdentifierId,
        index: Option<usize>,
    },
    Rest {
        object: IdentifierId,
        taken: Vec<&'a str>,
    },
    /// The items of a list that are left (`[a, ...rest] = list`). Which ones they are is not told.
    RestOfList(IdentifierId),
    Undefined,
    /// `true` or `false`
    Boolean,
    Not(IdentifierId),
    /// `left === right`, or `left !== right`
    Equal {
        left: IdentifierId,
        right: IdentifierId,
        is_negated: bool,
    },
    This,
    /// The object of `super.name`. What is written to a property of it goes to `this`.
    Super,
    Outside(Outside<'a>),
}

/// What the function writes to, itself or in a function in it, when that is not an object that it makes. When such a write
/// happens is not followed, so nothing is said of what is there.
#[derive(Default)]
pub struct Written<'a> {
    /// The objects that a property is written of, by what [`Unit::sources`] stops at for them.
    pub objects: FxHashSet<IdentifierId>,
    /// Those from outside of the function: each time that one is read, it is another value.
    pub outside: FxHashSet<Outside<'a>>,
    pub this: bool,
    /// The names of the properties that are written, and of those that hold such an object: `b` and `a` for `p.a.b = 1`.
    /// Each property with the name is unknown, whatever it is one of, as there can be another way to the same object.
    properties: FxHashSet<&'a str>,
    /// Whether one is written of something that no name leads to: `p[key].a = 1`
    is_anywhere: bool,
}

impl Written<'_> {
    pub fn has_property(&self, name: &str) -> bool {
        self.is_anywhere || self.properties.contains(name)
    }
}

/// Where the values are used.
#[derive(Default)]
pub struct Uses {
    of: FxHashMap<IdentifierId, Vec<Use>>,
}

#[derive(Clone, Copy)]
pub struct Use {
    pub body: usize,
    pub by: User,
}

#[derive(Clone, Copy)]
pub enum User {
    /// An instruction, by its index.
    Instruction(usize),
    /// The value where branches join.
    Phi(IdentifierId),
    Return,
    Throw,
}

impl<'a> Unit<'a> {
    /// `is_module` is for the value of a variable of the module, where `this` is not that of a function.
    pub fn new(outer: HirFunction<'a>, env: &mut Environment<'a>, is_module: bool) -> Self {
        let mut unit = Self {
            bodies: vec![Body::new(outer, None, false, !is_module)],
            body_of: FxHashMap::default(),
            definitions: FxHashMap::default(),
            uses: OnceCell::new(),
            written: Written::default(),
        };
        let mut index = 0;
        while index < unit.bodies.len() {
            let made = unit.functions_in(index);
            for (id, is_arrow) in made {
                let hir = replace(&mut env.functions[id], placeholder_function(env.allocator));
                unit.body_of.insert(id, unit.bodies.len());
                let has_outer_this = is_arrow && unit.bodies[index].has_outer_this;
                unit.bodies.push(Body::new(hir, Some(index), is_arrow, has_outer_this));
            }
            index += 1;
        }
        for body in 0..unit.bodies.len() {
            unit.look_for_this(body);
        }
        unit.define();
        unit.written = unit.written();
        unit
    }

    fn look_for_this(&mut self, body: usize) {
        let has = |names: &[&str]| {
            self.instructions_of(body).any(|(_, index)| {
                matches!(self.instruction(body, index), InstructionValue::MetaProperty { meta, .. } if names.contains(&meta.as_str()))
            })
        };
        let (has_this, has_arguments) = (has(&["this", "super"]), has(&["arguments"]));
        // An arrow function has those of the function around it
        let mut own = body;
        while let Body {
            is_arrow: true,
            around: Some(around),
            ..
        } = self.bodies[own]
        {
            own = around;
        }
        self.bodies[own].reads.this |= has_this;
        self.bodies[own].reads.arguments |= has_arguments;
    }

    /// The functions that one of [`Self::bodies`] makes, with whether each is an arrow function.
    fn functions_in(&self, body: usize) -> Vec<(FunctionId, bool)> {
        self.instructions_of(body)
            .filter_map(|(_, index)| match self.instruction(body, index) {
                InstructionValue::FunctionExpression {
                    lowered_func,
                    expr_type,
                    ..
                } => {
                    let is_arrow = *expr_type == FunctionExpressionType::ArrowFunctionExpression;
                    Some((lowered_func.func, is_arrow))
                }
                InstructionValue::ObjectMethod { lowered_func, .. } => Some((lowered_func.func, false)),
                _ => None,
            })
            .collect()
    }

    /// The function that a value is, when it is the result of making one.
    pub fn function(&self, id: IdentifierId) -> Option<usize> {
        match self.result(id)? {
            InstructionValue::FunctionExpression { lowered_func, .. }
            | InstructionValue::ObjectMethod { lowered_func, .. } => self.body_of(lowered_func.func),
            _ => None,
        }
    }

    pub fn body_of(&self, function: FunctionId) -> Option<usize> {
        self.body_of.get(&function).copied()
    }

    /// Whether a function is another one, or in it.
    pub fn is_in(&self, inner: usize, outer: usize) -> bool {
        self.around(inner).any(|body| body == outer)
    }

    /// A function, and those around it.
    pub fn around(&self, body: usize) -> impl Iterator<Item = usize> {
        std::iter::successors(Some(body), |&body| self.bodies[body].around)
    }

    pub fn definition(&self, id: IdentifierId) -> Option<&Definition<'a>> {
        self.definitions.get(&id)
    }

    pub fn instruction(&self, body: usize, index: usize) -> &InstructionValue<'a> {
        &self.bodies[body].hir.instructions[index].value
    }

    /// The instruction that a value is the result of.
    pub fn result(&self, id: IdentifierId) -> Option<&InstructionValue<'a>> {
        let definition = self.definition(id)?;
        match definition.kind {
            Kind::Instruction(index) => Some(self.instruction(definition.body, index)),
            _ => None,
        }
    }

    /// The instructions of a function that can run, by where they are and their index.
    pub fn instructions_of(&self, body: usize) -> impl Iterator<Item = (Site, usize)> {
        self.bodies[body].hir.body.blocks.values().flat_map(|block| {
            let instructions = block.instructions.iter().enumerate();
            instructions.map(|(index, id)| ((block.id, index + 1), id.index()))
        })
    }

    /// The value that `id` is a copy of.
    pub fn original(&self, mut id: IdentifierId) -> IdentifierId {
        // What is not right for SSA form has no result, so this ends
        while let Some(Kind::Copy(value) | Kind::Assigned(value)) =
            self.definition(id).map(|definition| &definition.kind)
        {
            id = *value;
        }
        id
    }

    /// Follows values back through copies and joined branches, to those that something else makes, whatever a function is
    /// called with. Each is visited once, so the work is bounded by the size of the function.
    pub fn sources(&self, from: impl IntoIterator<Item = IdentifierId>) -> Vec<IdentifierId> {
        let mut sources = vec![];
        let mut seen = FxHashSet::default();
        let mut pending: Vec<_> = from.into_iter().collect();
        while let Some(id) = pending.pop() {
            if !seen.insert(id) {
                continue;
            }
            match self.definition(id).map(|definition| &definition.kind) {
                Some(Kind::Copy(value) | Kind::Assigned(value)) => pending.push(*value),
                Some(Kind::Phi(operands)) => pending.extend(operands.iter().map(|(_, operand)| operand)),
                Some(Kind::Variable(values)) => pending.extend(values),
                _ => sources.push(id),
            }
        }
        sources
    }

    /// The string that a value is, whatever a function is called with.
    pub fn text(&self, id: IdentifierId) -> Option<&'a str> {
        match self.result(self.original(id))? {
            InstructionValue::Primitive {
                value: PrimitiveValue::String(text),
                ..
            } => text.as_str(),
            _ => None,
        }
    }

    /// Whether what changes a value is found by its uses ([`Self::uses`]): an object, a list or a function that is made here.
    pub fn is_made_here(&self, id: IdentifierId) -> bool {
        match self.definition(id).map(|definition| &definition.kind) {
            Some(Kind::Rest { .. } | Kind::RestOfParams(_)) => true,
            Some(Kind::Instruction(_)) => matches!(
                self.result(id),
                Some(
                    InstructionValue::ObjectExpression { .. }
                        | InstructionValue::ArrayExpression { .. }
                        | InstructionValue::FunctionExpression { .. }
                        | InstructionValue::ObjectMethod { .. }
                )
            ),
            _ => false,
        }
    }

    /// Whether a value is a list that is made here.
    pub fn is_list(&self, id: IdentifierId) -> bool {
        matches!(
            self.definition(id).map(|definition| &definition.kind),
            Some(Kind::RestOfParams(_))
        ) || matches!(self.result(id), Some(InstructionValue::ArrayExpression { .. }))
    }

    /// Whether something in an object literal can write to the object, or to what is in it, where the code only reads it: a
    /// getter that has a `this`.
    pub fn has_code_of_its_own(&self, properties: &[ObjectPropertyOrSpread]) -> bool {
        properties.iter().any(|property| match property {
            ObjectPropertyOrSpread::Property(property) => self
                .function(self.original(property.place.identifier))
                .is_some_and(|body| self.bodies[body].reads.this),
            // That reads a getter, and does not take it over
            ObjectPropertyOrSpread::Spread(_) => false,
        })
    }

    fn define(&mut self) {
        let mut definitions = FxHashMap::default();
        // The values of each variable without SSA form, each with the function that writes it
        let mut variables: FxHashMap<IdentifierId, Vec<(usize, IdentifierId)>> = FxHashMap::default();
        for (body, Body { hir, .. }) in self.bodies.iter().enumerate() {
            let entry = (hir.body.entry, 0);
            for (index, param) in hir.params.iter().enumerate() {
                let (id, kind) = match param {
                    ParamPattern::Place(place) => (place.identifier, Kind::Param(index)),
                    ParamPattern::Spread(rest) => (rest.place.identifier, Kind::RestOfParams(index)),
                };
                definitions.insert(
                    id,
                    Definition {
                        body,
                        site: entry,
                        kind,
                    },
                );
            }
            for block in hir.body.blocks.values() {
                for phi in &block.phis {
                    let operands = phi.operands.iter().map(|(pred, operand)| (*pred, operand.identifier));
                    let kind = Kind::Phi(operands.collect());
                    let site = (block.id, 0);
                    definitions.insert(phi.place.identifier, Definition { body, site, kind });
                }
            }
            for (site, index) in self.instructions_of(body) {
                let result = hir.instructions[index].lvalue.identifier;
                let mut define = |id, kind| _ = definitions.insert(id, Definition { body, site, kind });
                define(result, self.kind_of(body, index));
                match &hir.instructions[index].value {
                    InstructionValue::StoreLocal { lvalue, value, .. } => {
                        define(lvalue.place.identifier, Kind::Assigned(value.identifier));
                    }
                    InstructionValue::DeclareLocal { lvalue, .. } if lvalue.kind == InstructionKind::Let => {
                        define(lvalue.place.identifier, Kind::Undefined);
                    }
                    InstructionValue::Destructure { lvalue, value, .. } => {
                        if let Pattern::Object(pattern) = &lvalue.pattern
                            && let Some((id, taken)) = rest(&pattern.properties)
                        {
                            let object = value.identifier;
                            define(id, Kind::Rest { object, taken });
                        }
                        if let Pattern::Array(pattern) = &lvalue.pattern
                            && let Some(ArrayPatternElement::Spread(rest)) = pattern.items.last()
                        {
                            define(rest.place.identifier, Kind::RestOfList(value.identifier));
                        }
                    }
                    InstructionValue::StoreContext { lvalue, value, .. } => {
                        let values = variables.entry(lvalue.place.identifier).or_default();
                        values.push((body, value.identifier));
                    }
                    InstructionValue::DeclareContext { lvalue, .. } => {
                        define(result, Kind::Undefined);
                        variables
                            .entry(lvalue.place.identifier)
                            .or_default()
                            .push((body, result));
                    }
                    InstructionValue::PrefixUpdateContext { lvalue, .. }
                    | InstructionValue::PostfixUpdateContext { lvalue, .. } => {
                        variables.entry(lvalue.identifier).or_default().push((body, result));
                    }
                    _ => {}
                }
            }
        }
        for (variable, values) in variables {
            // The function that declares it is around all that write to it
            let around = |outer: usize, body: usize| {
                let mut outer = self.around(outer);
                outer.find(|&outer| self.is_in(body, outer)).unwrap_or(0)
            };
            let body = values.iter().map(|(body, _)| *body).reduce(around).unwrap_or(0);
            let site = (self.bodies[body].hir.body.entry, 0);
            let kind = Kind::Variable(values.into_iter().map(|(_, value)| value).collect());
            definitions.insert(variable, Definition { body, site, kind });
        }
        self.definitions = definitions;
    }

    /// What the result of an instruction is.
    fn kind_of(&self, body: usize, index: usize) -> Kind<'a> {
        match self.instruction(body, index) {
            InstructionValue::LoadLocal { place: value, .. }
            | InstructionValue::LoadContext { place: value, .. }
            | InstructionValue::TypeCastExpression { value, .. } => Kind::Copy(value.identifier),
            InstructionValue::PropertyLoad { object, property, .. } => {
                let object = object.identifier;
                match property {
                    PropertyLiteral::String(name) => Kind::Property {
                        object,
                        name: name.as_str(),
                    },
                    PropertyLiteral::Number(number) => match to_index(number.value()) {
                        Some(index) => Kind::Item {
                            list: object,
                            index: Some(index),
                        },
                        None => Kind::Instruction(index),
                    },
                }
            }
            InstructionValue::ComputedLoad { object, property, .. } => Kind::Computed {
                object: object.identifier,
                key: property.identifier,
            },
            InstructionValue::IteratorNext { collection, .. } => Kind::Item {
                list: collection.identifier,
                index: None,
            },
            InstructionValue::LoadGlobal { binding, .. } => outside(binding),
            InstructionValue::MetaProperty { meta, .. } if self.bodies[body].has_outer_this => match meta.as_str() {
                "this" => Kind::This,
                "super" => Kind::Super,
                _ => Kind::Instruction(index),
            },
            InstructionValue::UnaryExpression { operator, value, .. } => match operator {
                UnaryOperator::Not => Kind::Not(value.identifier),
                UnaryOperator::Void => Kind::Undefined,
                _ => Kind::Instruction(index),
            },
            InstructionValue::BinaryExpression {
                operator, left, right, ..
            } => match operator {
                BinaryOperator::StrictEquality | BinaryOperator::StrictInequality => Kind::Equal {
                    left: left.identifier,
                    right: right.identifier,
                    is_negated: *operator == BinaryOperator::StrictInequality,
                },
                operator if operator.is_compare() || operator.is_equality() || operator.is_relational() => {
                    Kind::Boolean
                }
                _ => Kind::Instruction(index),
            },
            _ => Kind::Instruction(index),
        }
    }

    fn written(&self) -> Written<'a> {
        let mut written = Written::default();
        let mut objects = vec![];
        for body in 0..self.bodies.len() {
            for (_, index) in self.instructions_of(body) {
                let instruction = self.instruction(body, index);
                let Some((object, name)) = self.written_property(instruction) else {
                    continue;
                };
                if self.sources([object]).into_iter().all(|id| self.is_made_here(id)) {
                    continue;
                }
                objects.push(object);
                if let Name::Text(name) = name {
                    written.properties.insert(name);
                }
            }
        }
        for id in self.sources(objects) {
            if self.is_made_here(id) {
                continue;
            }
            match self.definition(id).map(|definition| &definition.kind) {
                Some(Kind::Property { name, .. }) => _ = written.properties.insert(name),
                Some(Kind::Outside(outside)) => _ = written.outside.insert(*outside),
                Some(Kind::This | Kind::Super) => written.this = true,
                Some(Kind::Computed { .. } | Kind::Item { .. }) => written.is_anywhere = true,
                _ => _ = written.objects.insert(id),
            }
        }
        written
    }

    /// The object that an instruction writes a property of or deletes one of, and the name of that.
    fn written_property(&self, instruction: &InstructionValue<'a>) -> Option<(IdentifierId, Name<'a>)> {
        match instruction {
            InstructionValue::PropertyStore { object, property, .. }
            | InstructionValue::PropertyDelete { object, property, .. } => Some((object.identifier, name_of(property))),
            InstructionValue::ComputedStore { object, property, .. }
            | InstructionValue::ComputedDelete { object, property, .. } => {
                Some((object.identifier, self.name(property.identifier)))
            }
            InstructionValue::MethodCall { property, args, .. } if self.is_of_object(property.identifier, WRITERS) => {
                match args.first() {
                    Some(PlaceOrSpread::Place(object)) => Some((object.identifier, Name::Unknown)),
                    _ => None,
                }
            }
            _ => None,
        }
    }

    /// The name that a value is as the key of a property.
    pub fn name(&self, key: IdentifierId) -> Name<'a> {
        match self.text(key) {
            // With such a name, a public property cannot be told from a private one
            Some(text) if !text.starts_with('#') => Name::Text(text),
            _ => Name::Unknown,
        }
    }

    pub fn is_global(&self, value: IdentifierId, name: &str) -> bool {
        matches!(self.outside(value), Some(Outside::Global(global)) if global == name)
    }

    fn outside(&self, value: IdentifierId) -> Option<Outside<'a>> {
        match self.definition(self.original(value))?.kind {
            Kind::Outside(outside) => Some(outside),
            _ => None,
        }
    }

    /// The object and the name of a function that is a property.
    pub fn method(&self, function: IdentifierId) -> Option<(IdentifierId, &'a str)> {
        match self.definition(self.original(function))?.kind {
            Kind::Property { object, name } => Some((object, name)),
            _ => None,
        }
    }

    /// Whether a value is the `Children` of React.
    pub fn is_children(&self, value: IdentifierId) -> bool {
        let import = |value| match self.outside(value) {
            Some(Outside::Import { module, name }) if REACT.contains(&module) => Some(name),
            _ => None,
        };
        match import(value) {
            Some(name) => name == Imported::Export("Children"),
            None => self.method(value).is_some_and(|(object, name)| {
                name == "Children" && matches!(import(object), Some(Imported::Module | Imported::Export("default")))
            }),
        }
    }

    /// Whether a value is one of these functions of the global `Object`.
    pub fn is_of_object(&self, function: IdentifierId, names: &[&str]) -> bool {
        self.method(function)
            .is_some_and(|(object, name)| names.contains(&name) && self.is_global(object, "Object"))
    }

    pub fn uses(&self) -> &Uses {
        self.uses.get_or_init(|| {
            let mut of: FxHashMap<IdentifierId, Vec<Use>> = FxHashMap::default();
            for (body, Body { hir, .. }) in self.bodies.iter().enumerate() {
                let mut add = |id, by| of.entry(id).or_default().push(Use { body, by });
                for block in hir.body.blocks.values() {
                    for phi in &block.phis {
                        for operand in phi.operands.values() {
                            add(operand.identifier, User::Phi(phi.place.identifier));
                        }
                    }
                    match &block.terminal {
                        Terminal::Return { value, .. } => add(value.identifier, User::Return),
                        Terminal::Throw { value, .. } => add(value.identifier, User::Throw),
                        _ => {}
                    }
                }
                for (_, index) in self.instructions_of(body) {
                    let instruction = &hir.instructions[index].value;
                    // What a function inside uses is there, and not here. Without those, nothing is looked up in the list of
                    // the functions.
                    if !matches!(
                        instruction,
                        InstructionValue::FunctionExpression { .. } | InstructionValue::ObjectMethod { .. }
                    ) {
                        for operand in each_instruction_value_operand_with_functions(instruction, Default::default()) {
                            add(operand.identifier, User::Instruction(index));
                        }
                    }
                }
            }
            Uses { of }
        })
    }

    /// What a value has to be, besides what its definition says, because of the branch that it is assigned in:
    /// the `a` of `a && b` that is the value of the whole is not truthy.
    pub fn kept(&self, definition: &Definition<'a>, value: IdentifierId) -> Option<Test> {
        let flow = self.flow(definition.body)?;
        let Guard { tested, test } = flow.guard(flow.graph.index(definition.site.0))?;
        let value = self.original(value);
        // What is read of such a variable now need not be what was tested
        if matches!(self.definition(value)?.kind, Kind::Variable(_)) {
            return None;
        }
        if self.original(tested) == value {
            return Some(test);
        }
        // `value === undefined ? … : value`, which is what a default value becomes
        match self.definition(self.original(tested))?.kind {
            Kind::Equal {
                left,
                right,
                is_negated,
            } if test == if is_negated { Test::Truthy } else { Test::Falsy } => {
                let is_undefined = |id| {
                    let result = self.result(self.original(id));
                    matches!(
                        result,
                        Some(InstructionValue::Primitive {
                            value: PrimitiveValue::Undefined,
                            ..
                        })
                    )
                };
                (self.original(left) == value && is_undefined(right)).then_some(Test::Defined)
            }
            _ => None,
        }
    }

    /// The flow of a function, when it has a branch that says something of the values in it.
    pub fn flow(&self, body: usize) -> Option<&Flow> {
        self.bodies[body].has_branch.then(|| self.full_flow(body))
    }

    pub fn full_flow(&self, body: usize) -> &Flow {
        self.bodies[body].flow.get_or_init(|| Flow::new(&self.bodies[body].hir))
    }
}

/// The modules that have the `Children` of React.
const REACT: &[&str] = &["react", "preact/compat"];

/// The functions of `Object` that write to what they are given first.
pub const WRITERS: &[&str] = &["assign", "defineProperties", "defineProperty", "setPrototypeOf"];

/// The key of a property.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Name<'a> {
    Text(&'a str),
    /// That of an item of a list.
    Index,
    Unknown,
}

pub fn name_of<'a>(property: &PropertyLiteral<'a>) -> Name<'a> {
    match property {
        PropertyLiteral::String(name) => Name::Text(name.as_str()),
        PropertyLiteral::Number(_) => Name::Index,
    }
}

/// The index of an item that a number is.
fn to_index(number: f64) -> Option<usize> {
    #[expect(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "the range is checked"
    )]
    (number.fract() == 0.0 && (0.0..1e6).contains(&number)).then_some(number as usize)
}

fn outside<'a>(binding: &NonLocalBinding<'a>) -> Kind<'a> {
    let (module, name) = match binding {
        NonLocalBinding::ImportDefault { module, .. } => (module, Imported::Export("default")),
        NonLocalBinding::ImportSpecifier { module, imported, .. } => (module, Imported::Export(imported.as_str())),
        NonLocalBinding::ImportNamespace { module, .. } => (module, Imported::Module),
        NonLocalBinding::ModuleLocal { symbol_id, .. } => return Kind::Outside(Outside::Variable(*symbol_id)),
        // Nothing can write to this one
        NonLocalBinding::Global { name } if name.as_str() == "undefined" => return Kind::Undefined,
        NonLocalBinding::Global { name } => return Kind::Outside(Outside::Global(name.as_str())),
    };
    Kind::Outside(Outside::Import {
        module: module.as_str(),
        name,
    })
}

/// The `...rest` of an object pattern, and what it is without. The lowering has a pattern for that alone: the items before
/// the rest are there only to name that.
fn rest<'a>(items: &[ObjectPropertyOrSpread<'a>]) -> Option<(IdentifierId, Vec<&'a str>)> {
    let mut taken = vec![];
    for item in items {
        match item {
            ObjectPropertyOrSpread::Property(property) => match property.key {
                ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. } => {
                    taken.push(name.as_str());
                }
                ObjectPropertyKey::Computed { .. } => return None,
            },
            ObjectPropertyOrSpread::Spread(rest) => return Some((rest.place.identifier, taken)),
        }
    }
    None
}

impl<'a> Body<'a> {
    fn new(hir: HirFunction<'a>, around: Option<usize>, is_arrow: bool, has_outer_this: bool) -> Self {
        let has_branch = hir.body.blocks.values().any(|block| {
            matches!(
                block.terminal,
                Terminal::If { .. } | Terminal::Ternary { .. } | Terminal::Logical { .. }
            )
        });
        Self {
            hir,
            around,
            is_arrow,
            has_outer_this,
            reads: Reads::default(),
            has_branch,
            flow: OnceCell::new(),
        }
    }

    /// The values that it can return, each with its block.
    pub fn returned(&self) -> impl Iterator<Item = (BlockId, IdentifierId)> {
        self.hir.body.blocks.values().filter_map(|block| match &block.terminal {
            Terminal::Return { value, .. } => Some((block.id, value.identifier)),
            _ => None,
        })
    }
}

impl Uses {
    pub fn of(&self, id: IdentifierId) -> &[Use] {
        self.of.get(&id).map_or(&[], Vec::as_slice)
    }
}

impl Flow {
    fn new(hir: &HirFunction<'_>) -> Self {
        let graph = Graph::new(hir);
        // What the branch at the end of the test of an expression is for, by the block that comes after the expression. A
        // branch that is not for one of these tests something else: in `a?.b`, whether `a` is nullish.
        let mut expressions = FxHashMap::default();
        for block in hir.body.blocks.values() {
            match block.terminal {
                Terminal::Ternary { fallthrough, .. } => _ = expressions.insert(fallthrough, None),
                Terminal::Logical {
                    operator, fallthrough, ..
                } => _ = expressions.insert(fallthrough, Some(operator)),
                _ => {}
            }
        }
        let mut guards = FxHashMap::default();
        for block in hir.body.blocks.values() {
            let (tested, consequent, alternate, operator) = match &block.terminal {
                Terminal::If {
                    test,
                    consequent,
                    alternate,
                    ..
                } => (test, consequent, alternate, None),
                Terminal::Branch {
                    test,
                    consequent,
                    alternate,
                    fallthrough,
                    ..
                } => match expressions.get(fallthrough) {
                    Some(operator) => (test, consequent, alternate, *operator),
                    None => continue,
                },
                _ => continue,
            };
            // Of a logical expression, the first block has the left side, and the second one evaluates the right side
            let tests = match operator {
                None | Some(LogicalOperator::Or) => (Test::Truthy, Test::Falsy),
                Some(LogicalOperator::And) => (Test::Falsy, Test::Truthy),
                Some(LogicalOperator::Coalesce) => (Test::Present, Test::Nullish),
            };
            for (block, test) in [(consequent, tests.0), (alternate, tests.1)] {
                let index = graph.index(*block);
                if consequent != alternate && graph.preds(index).len() == 1 {
                    let tested = tested.identifier;
                    guards.insert(index, Guard { tested, test });
                }
            }
        }
        Self { graph, guards }
    }

    pub fn guard(&self, block: usize) -> Option<Guard> {
        self.guards.get(&block).copied()
    }
}
