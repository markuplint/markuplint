use std::{collections::BTreeSet, rc::Rc};

use oxc_react_compiler::react_compiler_hir::{
    ArrayElement, IdentifierId, InstructionValue, ObjectPropertyKey, ObjectPropertyOrSpread, ObjectPropertyType,
    ParamPattern,
};
use rustc_hash::FxHashSet;

use crate::{
    calls::Called,
    changes::{Argument, Changes, Role, Subject},
    function::{Arguments, Frame, FrameId, Function, Node, UNKNOWN},
    origin::{Attribute, Item, Literal, Value},
    unit::{Kind, Name, Unit},
};

/// The value of a property, and whether the object can be without it.
#[derive(Clone)]
pub struct Read {
    values: Rc<[Value]>,
    can_be_absent: bool,
    /// Whether one of the values is `undefined` whenever the object is without it, as the same property of the input is.
    is_absence_said: bool,
}

/// What an object has that has nothing of its own.
const OF_EVERY_OBJECT: &[&str] = &[
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "__proto__",
    "constructor",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString",
    "toString",
    "valueOf",
];

/// What becomes of an object, or of a list, after it is made.
pub struct Fate {
    /// Nothing is known of what is in it.
    is_lost: bool,
    pushed: Vec<Item>,
    /// How the call that has it returns it, by itself or by what other functions give back of it.
    returned: Vec<Role>,
}

impl Fate {
    const LOST: Self = Self {
        is_lost: true,
        pushed: vec![],
        returned: vec![],
    };
}

impl Fate {
    /// Adds what else happens to the object. Nothing when it is lost by that.
    fn add(&mut self, other: &Self) -> Option<()> {
        self.pushed.extend(&other.pushed);
        (!other.is_lost).then_some(())
    }
}

const ANYTHING: Attribute<'_> = Attribute::Spread(UNKNOWN);

impl<'a> Function<'a> {
    /// Whether a source is an object or a list whose content can be asked for.
    pub(crate) fn is_made(&self, source: Value) -> bool {
        match self.node(source) {
            Node::Object(_) | Node::List { .. } => true,
            Node::Place(..) => self
                .defined(source, |_, unit, id, _| {
                    let is_function = unit.function(id).is_some();
                    unit.is_made_here(id) && !is_function
                })
                .unwrap_or(false),
            _ => false,
        }
    }

    pub(crate) fn is_list(&self, source: Value) -> bool {
        match self.node(source) {
            Node::List { .. } => true,
            Node::Place(..) => self
                .defined(source, |_, unit, id, definition| {
                    matches!(definition.kind, Kind::RestOfParams(_))
                        || matches!(unit.result(id), Some(InstructionValue::ArrayExpression { .. }))
                })
                .unwrap_or(false),
            _ => false,
        }
    }

    /// `object.name`. Nothing when that is all that can be said.
    pub(crate) fn property(&self, value: Value, object: Value, name: &'a str) -> Option<Vec<Value>> {
        if self.is_resolving(object) {
            return None;
        }
        let is_written = self.defined(value, |frame, _, _, _| {
            self.is_written(frame, |written| written.has_property(name))
        })?;
        let sources = self.resolve(object);
        let mut values = vec![];
        let mut others = vec![];
        for source in &*sources {
            if matches!(self.node(*source), Node::Literal(Literal::Null | Literal::Undefined)) {
                // To read one of these throws
            } else if self.is_list(*source) || self.is_function(*source) {
                values.push(UNKNOWN);
            } else if self.is_made(*source) {
                let Read {
                    values: of_it,
                    can_be_absent,
                    is_absence_said,
                } = self.read(*source, name);
                // What it has of the input is written to as well
                let is_of_the_input = |value: &Value| matches!(self.node(*value), Node::Property { .. });
                values.extend(of_it.iter().map(|value| {
                    if is_written && is_of_the_input(value) {
                        UNKNOWN
                    } else {
                        *value
                    }
                }));
                if can_be_absent && !is_absence_said {
                    values.push(if OF_EVERY_OBJECT.contains(&name) {
                        UNKNOWN
                    } else {
                        self.literal(Literal::Undefined)
                    });
                }
            } else {
                others.push(*source);
            }
        }
        if is_written && !others.is_empty() {
            values.push(UNKNOWN);
        } else if others.len() == sources.len() && !others.is_empty() {
            return None;
        } else if !others.is_empty() {
            let object = self.one_of(others);
            values.push(self.value(Node::Property { object, name }));
        }
        Some(values)
    }

    /// `object[key]`
    pub(crate) fn computed_property(&self, value: Value, object: Value, key: Value) -> Vec<Value> {
        if self.is_resolving(key) {
            return vec![UNKNOWN];
        }
        let mut values = vec![];
        for key in &*self.resolve(key) {
            match self.node(*key) {
                // With such a name, a public property cannot be told from a private one
                Node::Literal(Literal::String(name)) if !name.starts_with('#') => {
                    match self.property(value, object, name) {
                        Some(of_it) => values.extend(of_it),
                        None => values.push(self.value(Node::Property { object, name })),
                    }
                }
                _ => return vec![UNKNOWN],
            }
        }
        values
    }

    fn read(&self, object: Value, name: &'a str) -> Read {
        let unknown = Read {
            values: Rc::new([UNKNOWN]),
            can_be_absent: true,
            is_absence_said: false,
        };
        match self.read.borrow().get(&(object, name)) {
            Some(Some(read)) => return read.clone(),
            Some(None) => return unknown,
            None => {}
        }
        self.read.borrow_mut().insert((object, name), None);
        let mut values = vec![];
        let mut can_be_absent = true;
        // It is without the property when each part of it is, so what one of them says is enough
        let mut is_absence_said = false;
        for part in self.parts(object).iter().rev() {
            match *part {
                Attribute::Named { name: other, value } => {
                    if other == name {
                        values.push(value);
                        can_be_absent = false;
                    }
                }
                Attribute::Spread(value) => {
                    let of_it = self.read_of_any(value, name);
                    values.extend(of_it.values.iter());
                    can_be_absent = of_it.can_be_absent;
                    is_absence_said |= of_it.is_absence_said;
                }
            }
            if !can_be_absent || !self.step() {
                break;
            }
        }
        if !self.has_steps() {
            self.read.borrow_mut().remove(&(object, name));
            return unknown;
        }
        let read = Read {
            values: values.into(),
            can_be_absent,
            is_absence_said,
        };
        self.read.borrow_mut().insert((object, name), Some(read.clone()));
        read
    }

    /// The same for what is spread, which can be anything.
    fn read_of_any(&self, value: Value, name: &'a str) -> Read {
        let mut values = vec![];
        let mut can_be_absent = self.is_resolving(value);
        let mut is_absence_said = !can_be_absent;
        for source in &*self.resolve(value) {
            let mut is_said = false;
            let is_absent = match self.node(*source) {
                Node::Rest { taken, .. } if taken.contains(&name) => true,
                // The items of a list, and the letters of a string, have the index as their name
                Node::Literal(_) => {
                    values.extend(is_index(name).then_some(UNKNOWN));
                    true
                }
                _ if self.is_list(*source) => {
                    values.extend(is_index(name).then_some(UNKNOWN));
                    true
                }
                _ if self.is_function(*source) => {
                    values.push(UNKNOWN);
                    true
                }
                _ if self.is_made(*source) => {
                    let read = self.read(*source, name);
                    values.extend(read.values.iter());
                    is_said = read.is_absence_said;
                    read.can_be_absent
                }
                Node::Unknown => {
                    values.push(UNKNOWN);
                    true
                }
                _ => {
                    let is_object_written = self.defined(*source, |_, unit, id, _| unit.written.objects.contains(&id));
                    let is_written = is_object_written.unwrap_or(false)
                        || self
                            .frame_of(*source)
                            .is_some_and(|frame| self.is_written(frame, |written| written.has_property(name)));
                    is_said = !is_written;
                    values.push(if is_written {
                        UNKNOWN
                    } else {
                        self.value(Node::Property { object: *source, name })
                    });
                    true
                }
            };
            can_be_absent |= is_absent;
            is_absence_said &= is_said || !is_absent;
        }
        Read {
            values: values.into(),
            can_be_absent,
            is_absence_said,
        }
    }

    /// The call that has something of the input.
    fn frame_of(&self, source: Value) -> Option<FrameId> {
        match self.node(source) {
            Node::Place(frame, _) => Some(frame),
            Node::Property { object, .. } | Node::Rest { object, .. } => self.frame_of(object),
            _ => None,
        }
    }

    /// What is in an object. Of two parts with the same name, the later one wins.
    pub(crate) fn parts(&self, object: Value) -> Rc<[Attribute<'a>]> {
        match self.parts.borrow().get(&object) {
            Some(Some(parts)) => return parts.clone(),
            Some(None) => return Rc::new([ANYTHING]),
            None => {}
        }
        self.parts.borrow_mut().insert(object, None);
        let parts: Rc<[_]> = self.parts_of(object).into();
        if !self.has_steps() {
            self.parts.borrow_mut().remove(&object);
            return Rc::new([ANYTHING]);
        }
        self.parts.borrow_mut().insert(object, Some(parts.clone()));
        parts
    }

    fn parts_of(&self, object: Value) -> Vec<Attribute<'a>> {
        match self.node(object) {
            Node::Object(parts) => parts.to_vec(),
            Node::Place(frame, id) if !self.is_list(object) => {
                let is_rest = self.defined(object, |_, _, _, definition| {
                    matches!(definition.kind, Kind::Rest { .. })
                });
                let subject = if is_rest == Some(true) {
                    Subject::Rest
                } else {
                    Subject::Object
                };
                if self.fate(frame, id, Role::itself(subject), true).is_lost {
                    vec![ANYTHING]
                } else {
                    self.first_parts(object)
                }
            }
            _ => vec![ANYTHING],
        }
    }

    /// What an object has when it is made.
    fn first_parts(&self, object: Value) -> Vec<Attribute<'a>> {
        let parts = self.defined(object, |frame, unit, id, definition| {
            if let Kind::Rest { object, taken } = &definition.kind {
                let rest = self.value(Node::Rest {
                    object: self.place(frame, *object),
                    taken: taken.as_slice().into(),
                });
                return vec![Attribute::Spread(rest)];
            }
            let Some(InstructionValue::ObjectExpression { properties, .. }) = unit.result(id) else {
                return vec![ANYTHING];
            };
            if unit.has_code_of_its_own(properties) {
                return vec![ANYTHING];
            }
            let parts = properties.iter().map(|property| match property {
                ObjectPropertyOrSpread::Spread(spread) => Attribute::Spread(self.place(frame, spread.place.identifier)),
                ObjectPropertyOrSpread::Property(property) => {
                    let value = match property.property_type {
                        ObjectPropertyType::Property | ObjectPropertyType::Method => {
                            self.place(frame, property.place.identifier)
                        }
                        ObjectPropertyType::Getter | ObjectPropertyType::Setter => UNKNOWN,
                    };
                    match &property.key {
                        key if is_prototype(key) => ANYTHING,
                        ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. } => {
                            let name = name.as_str();
                            Attribute::Named { name, value }
                        }
                        ObjectPropertyKey::Computed { name, .. } => match unit.name(name.identifier) {
                            Name::Text(name) => Attribute::Named { name, value },
                            Name::Index | Name::Unknown => ANYTHING,
                        },
                    }
                }
            });
            parts.collect()
        });
        parts.unwrap_or_else(|| vec![ANYTHING])
    }

    /// The alternatives of the rest of an object, when the code makes that.
    pub(crate) fn rest(&self, object: Value, taken: &Rc<[&'a str]>) -> Option<Vec<Value>> {
        if self.is_resolving(object) {
            return None;
        }
        let sources = self.resolve(object);
        if !sources.iter().any(|source| self.is_made(*source)) {
            return None;
        }
        let mut values = vec![];
        let mut others = vec![];
        for source in &*sources {
            // To take apart one of these throws, but the rest can also be that of a part: `const { a, ...b } = { ...undefined }`
            if matches!(self.node(*source), Node::Literal(Literal::Null | Literal::Undefined)) {
                values.push(self.value(Node::Object(Rc::new([]))));
                continue;
            }
            if matches!(self.node(*source), Node::Rest { .. }) {
                values.push(self.without(*source, taken));
                continue;
            }
            if !self.is_made(*source) {
                others.push(*source);
                continue;
            }
            let parts = self.parts(*source);
            let left = parts.iter().filter_map(|part| match *part {
                Attribute::Named { name, .. } if taken.contains(&name) => None,
                Attribute::Named { .. } | ANYTHING => Some(*part),
                Attribute::Spread(object) => Some(Attribute::Spread(self.without(object, taken))),
            });
            values.push(self.value(Node::Object(left.collect())));
        }
        if !others.is_empty() {
            values.push(self.without(self.one_of(others), taken));
        }
        Some(values)
    }

    /// The rest of an object. That of another rest is one of the object itself, so that there are only so many of them, also
    /// for an object that a loop makes of its own rest.
    fn without(&self, object: Value, taken: &Rc<[&'a str]>) -> Value {
        let (object, taken) = match self.node(object) {
            Node::Rest { object, taken: before } => {
                let taken: BTreeSet<_> = before.iter().chain(&**taken).copied().collect();
                (object, taken.into_iter().collect())
            }
            _ => (object, taken.clone()),
        };
        self.value(Node::Rest { object, taken })
    }

    /// What happens to the object that a value is or has in it. When that is asked for from outside of the call that made it
    /// (`outlives`), what happens to the result of the call is a part of it.
    fn fate(&self, frame: FrameId, id: IdentifierId, role: Role, outlives: bool) -> Rc<Fate> {
        let key = (frame, id, role, outlives);
        match self.fates.borrow().get(&key) {
            Some(Some(fate)) => return fate.clone(),
            Some(None) => return Rc::new(Fate::LOST),
            None => {}
        }
        self.fates.borrow_mut().insert(key, None);
        let fate = Rc::new(self.fate_of(frame, id, role, outlives).unwrap_or(Fate::LOST));
        if !self.has_steps() {
            self.fates.borrow_mut().remove(&key);
            return Rc::new(Fate::LOST);
        }
        self.fates.borrow_mut().insert(key, Some(fate.clone()));
        fate
    }

    /// Nothing for an object that is lost.
    fn fate_of(&self, frame: FrameId, id: IdentifierId, role: Role, outlives: bool) -> Option<Fate> {
        let Frame { unit: index, call, .. } = self.frame(frame);
        let unit = self.unit(index);
        let changes = self.changes(index, &unit, id, role);
        if changes.is_lost || !self.step() {
            return None;
        }
        let mut fate = Fate {
            is_lost: false,
            pushed: vec![],
            returned: changes.returned.clone(),
        };
        for args in &changes.pushed {
            fate.pushed.extend(self.given(frame, args).iter());
        }
        for Argument { call, index, role } in &changes.arguments {
            let call = self.place(frame, *call);
            let Called { frames, has_others } = self.called(call);
            if has_others && !role.is_of_rest() {
                return None;
            }
            for called in &*frames {
                let Frame { unit, body, .. } = self.frame(*called);
                let inside = self.unit(unit);
                if inside.bodies[body].reads.arguments {
                    return None;
                }
                let params = &inside.bodies[body].hir.params;
                let (id, role) = match params.get(*index).or(params.last()) {
                    Some(ParamPattern::Spread(rest)) => (rest.place.identifier, role.list_with()),
                    Some(ParamPattern::Place(place)) if *index < params.len() => (place.identifier, *role),
                    _ => continue,
                };
                let inside = self.fate(*called, id, role, false);
                fate.add(&inside)?;
                let Node::Place(at, result) = self.node(call) else {
                    continue;
                };
                for role in &inside.returned {
                    let result = self.fate(at, result, *role, false);
                    fate.add(&result)?;
                    fate.returned.extend(&result.returned);
                }
            }
        }
        let mut seen = FxHashSet::default();
        fate.returned.retain(|role| seen.insert(*role));
        if outlives && !fate.returned.is_empty() {
            match call.map(|call| self.node(call)) {
                Some(Node::Place(caller, id)) => {
                    let is_result = self.called(call?).frames.contains(&frame);
                    for role in fate.returned.clone() {
                        // The result of `map` has it as an item
                        let role = if is_result { role } else { role.list_with() };
                        fate.add(&self.fate(caller, id, role, true))?;
                    }
                }
                // Something that is not known has the object
                _ if frame != FrameId::OWN && !role.is_of_rest() => return None,
                _ => {}
            }
        }
        Some(fate)
    }

    fn changes(&self, index: usize, unit: &Unit<'a>, id: IdentifierId, role: Role) -> Rc<Changes> {
        if let Some(changes) = self.changes.borrow().get(&(index, id, role)) {
            return changes.clone();
        }
        let changes = Rc::new(unit.changes(id, role));
        self.changes.borrow_mut().insert((index, id, role), changes.clone());
        changes
    }

    /// What is in a list, as it is at any time: what is pushed to it can be there or not.
    pub(crate) fn items(&self, list: Value) -> Option<Rc<[Item]>> {
        match self.lists.borrow().get(&list) {
            Some(Some(items)) => return items.clone(),
            Some(None) => return None,
            None => {}
        }
        self.lists.borrow_mut().insert(list, None);
        let items = self.items_of(list).map(Rc::from);
        if !self.has_steps() {
            self.lists.borrow_mut().remove(&list);
            return None;
        }
        self.lists.borrow_mut().insert(list, Some(items.clone()));
        items
    }

    fn items_of(&self, list: Value) -> Option<Vec<Item>> {
        let (made, mut items) = match self.node(list) {
            Node::List { call, items } => (call, items.to_vec()),
            Node::Place(..) => (list, self.first_items(list)?),
            _ => return None,
        };
        let Node::Place(frame, id) = self.node(made) else {
            return None;
        };
        let fate = self.fate(frame, id, Role::itself(Subject::List), true);
        items.extend(fate.pushed.iter().map(|item| match *item {
            Item::One(value) | Item::Any(value) => Item::Any(value),
            Item::Each(list) => Item::Any(self.value(Node::Item { list, index: None })),
        }));
        (!fate.is_lost).then_some(items)
    }

    fn first_items(&self, list: Value) -> Option<Vec<Item>> {
        self.defined(list, |frame, unit, id, definition| {
            if let (Kind::RestOfParams(index), Arguments::Given(arguments)) =
                (&definition.kind, self.frame(frame).arguments)
            {
                let is_one = |item: &Item| matches!(item, Item::One(_));
                let before = &arguments[..arguments.len().min(*index)];
                return before.iter().all(is_one).then(|| arguments[before.len()..].to_vec());
            }
            let Some(InstructionValue::ArrayExpression { elements, .. }) = unit.result(id) else {
                return None;
            };
            let items = elements.iter().map(|element| match element {
                ArrayElement::Place(place) => Item::One(self.place(frame, place.identifier)),
                ArrayElement::Spread(spread) => Item::Each(self.place(frame, spread.place.identifier)),
                // `map` and the like leave it out
                ArrayElement::Hole => Item::Any(self.literal(Literal::Undefined)),
            });
            Some(items.collect())
        })?
    }

    /// The values that an item of a list can be: the one with this index, or any of them.
    pub(crate) fn item(&self, list: Value, index: Option<usize>) -> Vec<Value> {
        if self.is_resolving(list) {
            return vec![UNKNOWN];
        }
        let mut values = vec![];
        for source in &*self.resolve(list) {
            if matches!(self.node(*source), Node::Literal(Literal::Null | Literal::Undefined)) {
                continue;
            }
            let Some(items) = self.is_list(*source).then(|| self.items(*source)).flatten() else {
                values.push(UNKNOWN);
                continue;
            };
            let value = |item: &Item| match *item {
                Item::One(value) | Item::Any(value) => value,
                Item::Each(list) => self.value(Node::Item { list, index: None }),
            };
            let Some(index) = index else {
                values.extend(items.iter().map(value));
                continue;
            };
            let known = items.iter().take_while(|item| matches!(item, Item::One(_))).count();
            if index < known {
                values.push(value(&items[index]));
            } else {
                values.extend(items[known..].iter().map(value));
                values.push(self.literal(Literal::Undefined));
            }
        }
        values
    }

    /// The items of the lists that a value can be, and the value when it is no list. When it is deep, the items of a list in
    /// it too.
    pub(crate) fn flat(&self, value: Value, is_deep: bool) -> Vec<Value> {
        if self.is_resolving(value) {
            return vec![UNKNOWN];
        }
        let mut values = vec![];
        for source in &*self.resolve(value) {
            values.push(if self.is_list(*source) {
                let list = *source;
                let value = self.value(Node::Item { list, index: None });
                if is_deep {
                    self.value(Node::Flat { value, is_deep })
                } else {
                    value
                }
            } else if self.is_object(*source) || matches!(self.node(*source), Node::Literal(_)) {
                *source
            } else {
                UNKNOWN
            });
        }
        values
    }

    /// Whether a source is a function that the code makes.
    fn is_function(&self, source: Value) -> bool {
        self.defined(source, |_, unit, id, _| unit.function(id).is_some())
            .unwrap_or(false)
    }
}

/// Whether a property can be an item of a list.
fn is_index(name: &str) -> bool {
    name.starts_with(|first: char| first.is_ascii_digit())
}

/// Whether a property of an object literal is what the object inherits from, and none of its own.
fn is_prototype(key: &ObjectPropertyKey<'_>) -> bool {
    matches!(key, ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. }
        if name.as_str() == "__proto__")
}
