use oxc_ast::ast::BinaryOperator;
use oxc_react_compiler::react_compiler_hir::{
    ArrayElement, ArrayPatternElement, IdentifierId, InstructionValue, LValue, ObjectPropertyKey,
    ObjectPropertyOrSpread, Pattern, Place, PlaceOrSpread, PrimitiveValue, UnaryOperator,
};
use rustc_hash::FxHashSet;

use crate::{
    graph::place_of,
    unit::{Kind, Unit, Use, User},
};

/// What the changes are looked for of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Subject {
    Object,
    /// The rest of an object, which another function does not write to: the module documentation of the crate says that of
    /// the props, and this is what a component makes of them.
    Rest,
    List,
}

/// What a value has to do with the object or the list whose changes are looked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Role {
    /// Whether it is that. If not, it has that in it, at some depth.
    is_itself: bool,
    /// Whether it is surely a list. The methods of anything else are not known by their names.
    is_list: bool,
    subject: Subject,
}

impl Role {
    pub fn itself(subject: Subject) -> Self {
        Self {
            is_itself: true,
            is_list: subject == Subject::List,
            subject,
        }
    }

    pub fn is_of_rest(self) -> bool {
        self.subject == Subject::Rest
    }

    /// That of an object that has the value in it.
    pub fn holder(self) -> Self {
        Self {
            is_itself: false,
            is_list: false,
            ..self
        }
    }

    /// That of a list that has the value in it.
    pub fn list_with(self) -> Self {
        Self {
            is_list: true,
            ..self.holder()
        }
    }
}

/// The argument of a call.
pub struct Argument {
    /// The result of the call.
    pub call: IdentifierId,
    pub index: usize,
    pub role: Role,
}

/// What happens to an object that a value is, as far as the uses of that in one unit tell.
///
/// An object is either as it was made, or nothing is said of it: a write to it, and a use that is not known to only read it,
/// is enough for that. When it was written, and through which of its names, is not followed. In real components, what is
/// made for an element is hardly ever written to. The one change that is followed is `push`, by which lists of elements are
/// made.
///
/// An element that has the object is not followed: nothing is written through one.
#[derive(Default)]
pub struct Changes {
    pub is_lost: bool,
    /// The arguments of each `push`.
    pub pushed: Vec<Vec<PlaceOrSpread>>,
    /// Where it is given to a function.
    pub arguments: Vec<Argument>,
    /// What the function that has the value returns: the object, or something with it.
    pub returned: Vec<Role>,
}

/// Methods of a list that only read it, and give what is in it to nothing but the functions that they are called with. These
/// return another list with it.
const LISTS: &[&str] = &[
    "concat",
    "filter",
    "flat",
    "flatMap",
    "map",
    "slice",
    "toReversed",
    "toSorted",
    "toSpliced",
    "with",
];

/// And these something else.
const READERS: &[&str] = &[
    "at",
    "every",
    "find",
    "findIndex",
    "findLast",
    "findLastIndex",
    "forEach",
    "includes",
    "indexOf",
    "join",
    "keys",
    "lastIndexOf",
    "some",
    "values",
];

/// Functions that leave what they are given alone, and give nothing of it back.
const HARMLESS: &[&str] = &["Boolean"];
const HARMLESS_METHODS: &[(&str, &[&str])] = &[
    ("Array", &["isArray"]),
    ("console", &["debug", "error", "info", "log", "warn"]),
    ("Object", &["keys"]),
];

struct Walk<'u, 'a> {
    unit: &'u Unit<'a>,
    body: usize,
    changes: Changes,
    pending: Vec<(IdentifierId, Role)>,
    /// The functions that are written where `map` and the like are called with them, and so are called by nothing else. What
    /// they return is in the result of that.
    callbacks: FxHashSet<usize>,
}

impl Unit<'_> {
    pub fn changes(&self, root: IdentifierId, role: Role) -> Changes {
        let mut walk = Walk {
            unit: self,
            body: self.definition(root).map_or(0, |definition| definition.body),
            changes: Changes::default(),
            pending: vec![(root, role)],
            callbacks: FxHashSet::default(),
        };
        let mut seen = FxHashSet::default();
        while let Some((id, role)) = walk.pending.pop() {
            if !seen.insert((id, role)) {
                continue;
            }
            let mut last = None;
            for one in self.uses().of(id) {
                // An instruction that uses it twice is there twice
                if let User::Instruction(index) = one.by
                    && last.replace((one.body, index)) == Some((one.body, index))
                {
                    continue;
                }
                walk.look_at(*one, id, role);
            }
            if walk.changes.is_lost {
                break;
            }
        }
        walk.changes
    }

    /// Whether a function is known not to touch what it is given.
    fn is_harmless(&self, function: IdentifierId) -> bool {
        if HARMLESS.iter().any(|name| self.is_global(function, name)) {
            return true;
        }
        self.method(function).is_some_and(|(object, name)| {
            HARMLESS_METHODS
                .iter()
                .any(|(global, names)| self.is_global(object, global) && names.contains(&name))
        })
    }
}

impl Walk<'_, '_> {
    fn lose(&mut self) {
        self.changes.is_lost = true;
    }

    /// `id` is something out of what has the object: that, or something else that has it.
    fn add_content(&mut self, id: IdentifierId, role: Role) {
        self.pending
            .extend([(id, Role::itself(role.subject)), (id, role.holder())]);
    }

    fn look_at(&mut self, one: Use, id: IdentifierId, role: Role) {
        let index = match one.by {
            User::Phi(phi) => return self.pending.push((phi, role)),
            User::Return if one.body == self.body => return self.changes.returned.push(role),
            User::Return if self.callbacks.contains(&one.body) => return,
            User::Return | User::Throw => return self.lose(),
            User::Instruction(index) => index,
        };
        let unit = self.unit;
        let result = unit.bodies[one.body].hir.instructions[index].lvalue.identifier;
        let is_itself = role.is_itself;
        let instruction = unit.instruction(one.body, index);
        match instruction {
            InstructionValue::LoadLocal { .. }
            | InstructionValue::LoadContext { .. }
            | InstructionValue::TypeCastExpression { .. }
            | InstructionValue::Await { .. } => self.pending.push((result, role)),
            InstructionValue::StoreLocal {
                lvalue: LValue { place, .. },
                ..
            }
            | InstructionValue::StoreContext {
                lvalue: LValue { place, .. },
                ..
            } => {
                self.pending.extend([(place.identifier, role), (result, role)]);
            }
            InstructionValue::ComputedLoad { property, .. } if property.identifier == id => self.become_text(role),
            InstructionValue::PropertyLoad { .. }
            | InstructionValue::ComputedLoad { .. }
            | InstructionValue::IteratorNext { .. } => {
                if !is_itself {
                    self.add_content(result, role);
                }
            }
            InstructionValue::Destructure { lvalue, .. } => {
                if !is_itself {
                    self.take_apart(&lvalue.pattern, role);
                }
            }
            InstructionValue::PropertyStore { object, value, .. }
            | InstructionValue::ComputedStore { object, value, .. } => {
                if value.identifier == id || object.identifier == id && is_itself {
                    self.lose();
                }
            }
            InstructionValue::PropertyDelete { .. } | InstructionValue::ComputedDelete { .. } => {
                if is_itself {
                    self.lose();
                }
            }
            InstructionValue::ObjectExpression { properties, .. } => self.object(id, role, result, properties),
            InstructionValue::ArrayExpression { elements, .. } => {
                let has_it = elements.iter().any(|element| match element {
                    ArrayElement::Place(place) => place.identifier == id,
                    ArrayElement::Spread(spread) => !is_itself && spread.place.identifier == id,
                    ArrayElement::Hole => false,
                });
                if has_it {
                    self.pending.push((result, role.list_with()));
                }
            }
            InstructionValue::CallExpression { callee, args, .. } => {
                if callee.identifier == id && !role.is_of_rest() {
                    self.lose();
                }
                self.call(id, role, result, callee.identifier, args);
            }
            InstructionValue::MethodCall {
                receiver,
                property,
                args,
                ..
            } => {
                if receiver.identifier == id {
                    self.method(role, result, property.identifier, args);
                }
                self.call(id, role, result, property.identifier, args);
            }
            InstructionValue::TemplateLiteral { .. }
            | InstructionValue::UnaryExpression { .. }
            | InstructionValue::BinaryExpression { .. } => {
                if !self.only_compares(id, instruction) {
                    self.become_text(role);
                }
            }
            InstructionValue::JsxExpression { .. }
            | InstructionValue::JsxFragment { .. }
            | InstructionValue::GetIterator { .. }
            | InstructionValue::NextPropertyOf { .. } => {}
            _ => self.lose(),
        }
    }

    /// Whether an operator only looks at which object, or what kind of thing, a value is, or at the names in it.
    fn only_compares(&self, id: IdentifierId, instruction: &InstructionValue<'_>) -> bool {
        let is_nothing = |place: &Place| {
            let value = self.unit.original(place.identifier);
            matches!(
                self.unit.definition(value).map(|definition| &definition.kind),
                Some(Kind::Undefined)
            ) || matches!(
                self.unit.result(value),
                Some(InstructionValue::Primitive {
                    value: PrimitiveValue::Null | PrimitiveValue::Undefined,
                    ..
                })
            )
        };
        match instruction {
            InstructionValue::UnaryExpression { operator, .. } => {
                matches!(
                    operator,
                    UnaryOperator::Not | UnaryOperator::TypeOf | UnaryOperator::Void
                )
            }
            InstructionValue::BinaryExpression {
                operator, left, right, ..
            } => match operator {
                BinaryOperator::StrictEquality | BinaryOperator::StrictInequality => true,
                BinaryOperator::In => right.identifier == id && left.identifier != id,
                BinaryOperator::Equality | BinaryOperator::Inequality => is_nothing(left) || is_nothing(right),
                _ => false,
            },
            _ => false,
        }
    }

    /// A string or a number is made of the value, which calls the `toString` and the like of it, wherever it has that from.
    /// What a list has of these only calls those of its items.
    fn become_text(&mut self, role: Role) {
        if !(role.is_itself && role.is_list) {
            self.lose();
        }
    }

    /// `id` can be in an object literal.
    fn object(&mut self, id: IdentifierId, role: Role, result: IdentifierId, properties: &[ObjectPropertyOrSpread]) {
        let mut has_it = false;
        for property in properties {
            match property {
                ObjectPropertyOrSpread::Property(property) => {
                    if matches!(&property.key, ObjectPropertyKey::Computed { name, .. } if name.identifier == id) {
                        self.become_text(role);
                    }
                    has_it |= property.place.identifier == id;
                }
                ObjectPropertyOrSpread::Spread(spread) => has_it |= !role.is_itself && spread.place.identifier == id,
            }
        }
        if has_it && self.unit.has_code_of_its_own(properties) {
            self.lose();
        } else if has_it {
            self.pending.push((result, role.holder()));
        }
    }

    /// What has the object is destructured.
    fn take_apart(&mut self, pattern: &Pattern, role: Role) {
        match pattern {
            Pattern::Object(pattern) => {
                for property in &pattern.properties {
                    match property {
                        ObjectPropertyOrSpread::Property(property) => {
                            self.add_content(property.place.identifier, role);
                        }
                        ObjectPropertyOrSpread::Spread(rest) => {
                            self.pending.push((rest.place.identifier, role.holder()));
                        }
                    }
                }
            }
            Pattern::Array(pattern) => {
                for item in &pattern.items {
                    match item {
                        ArrayPatternElement::Place(place) => self.add_content(place.identifier, role),
                        ArrayPatternElement::Spread(rest) => {
                            self.pending.push((rest.place.identifier, role.list_with()));
                        }
                        ArrayPatternElement::Hole => {}
                    }
                }
            }
        }
    }

    /// `id` can be among the arguments of a call.
    fn call(
        &mut self,
        id: IdentifierId,
        role: Role,
        result: IdentifierId,
        callee: IdentifierId,
        args: &[PlaceOrSpread],
    ) {
        let unit = self.unit;
        let is_itself = role.is_itself;
        let mut has_spread = false;
        for (index, arg) in args.iter().enumerate() {
            let place = match arg {
                PlaceOrSpread::Place(place) => place,
                PlaceOrSpread::Spread(spread) => {
                    has_spread = true;
                    // Of the list itself, only the items are given
                    if spread.place.identifier == id && !is_itself && !role.is_of_rest() {
                        self.lose();
                    }
                    continue;
                }
            };
            if place.identifier != id || unit.is_harmless(callee) {
                continue;
            }
            if ["Number", "String"].iter().any(|name| unit.is_global(callee, name)) {
                self.become_text(role);
                continue;
            }
            match unit.method(callee) {
                // A second argument can be a function that is given what is in the object
                Some((object, "stringify")) if args.len() == 1 && unit.is_global(object, "JSON") => {
                    self.become_text(role);
                }
                // These read the object, and give away what is in it. But `assign` writes to the first one
                Some((object, name @ ("assign" | "entries" | "values"))) if unit.is_global(object, "Object") => {
                    if !is_itself || index == 0 && name == "assign" {
                        self.lose();
                    }
                }
                Some((list, "push")) => {
                    let lists = unit.sources([list]);
                    if !lists.iter().all(|list| unit.is_list(*list)) {
                        self.lose();
                    }
                    self.pending
                        .extend(lists.into_iter().map(|list| (list, role.list_with())));
                }
                Some((object, "map")) if index == 0 && unit.is_children(object) => {
                    if !is_itself {
                        self.pending.push((result, role.list_with()));
                        self.give_items(&args[1..], role);
                    }
                }
                _ if has_spread && role.is_of_rest() => {}
                _ if has_spread => self.lose(),
                _ => self.changes.arguments.push(Argument {
                    call: result,
                    index,
                    role,
                }),
            }
        }
    }

    /// A method of a value that is or has the object is called.
    fn method(&mut self, role: Role, result: IdentifierId, function: IdentifierId, args: &[PlaceOrSpread]) {
        let method = self.unit.method(function).map(|(_, name)| name);
        // A method of an object has that as its `this`
        let Some(name) = method.filter(|_| role.is_list) else {
            if !role.is_of_rest() {
                self.lose();
            }
            return;
        };
        // These make strings of the items
        if ["join", "toSorted"].contains(&name) && !role.is_itself {
            return self.lose();
        }
        if name == "push" {
            if role.is_itself {
                self.changes.pushed.push(args.to_vec());
            }
        } else if !LISTS.contains(&name) && !READERS.contains(&name) {
            self.lose();
        } else if !role.is_itself {
            if LISTS.contains(&name) {
                self.pending.push((result, role.list_with()));
            } else {
                self.add_content(result, role);
            }
            self.give_items(args, role);
        }
    }

    /// What is in the list is given to these functions, with the list.
    fn give_items(&mut self, functions: &[PlaceOrSpread], role: Role) {
        for function in functions {
            let PlaceOrSpread::Place(function) = function else {
                return self.lose();
            };
            if self.unit.is_harmless(function.identifier) {
                continue;
            }
            match self.unit.function(self.unit.original(function.identifier)) {
                Some(body) => {
                    if self.unit.function(function.identifier).is_some() {
                        self.callbacks.insert(body);
                    }
                    for param in &self.unit.bodies[body].hir.params {
                        self.add_content(place_of(param).identifier, role);
                    }
                }
                None => self.lose(),
            }
        }
    }
}
